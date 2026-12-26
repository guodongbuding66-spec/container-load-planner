import {quarterTurnOrientation} from "./cargo-body";
import type {ModelBody} from "./model-body";
import type {V3} from "./solid-math";
import type {StudioItem} from "./studio-types";

// Positive yaw is counterclockwise looking down Z. Local coordinates start
// at the oriented model minimum, before yaw. The stored box is its world AABB.
export type RotationBody=ModelBody & {yawDeg?:number;unrotated?:V3};
function turn(degrees:number){
  const angle=degrees*Math.PI/180;
  const clean=(n:number)=>Math.abs(n)<1e-14?0:n;
  return {c:clean(Math.cos(angle)),s:clean(Math.sin(angle))};
}
export function studioLocalVectorToWorld(item:{yawDeg?:number},[x,y,z]:V3):V3{
  const {c,s}=turn(item.yawDeg??0);
  return [x*c-y*s,x*s+y*c,z];
}
export function studioLocalPointToWorld(item:RotationBody,[x,y,z]:V3):V3{
  const [w,h]=item.unrotated??[item.dx,item.dy];
  const [u,v]=studioLocalVectorToWorld(item,[x-w/2,y-h/2,0]);
  return [item.x+item.dx/2+u,item.y+item.dy/2+v,item.z+z];
}
export function studioWorldPointToLocal(item:RotationBody,[x,y,z]:V3):V3{
  const [w,h]=item.unrotated??[item.dx,item.dy];
  const [u,v]=studioLocalVectorToWorld({yawDeg:-(item.yawDeg??0)},[x-item.x-item.dx/2,y-item.y-item.dy/2,0]);
  return [w/2+u,h/2+v,z-item.z];
}

export function normalizedYaw(degrees:number){
  if(!Number.isFinite(degrees))throw Error("invalid");
  // Round before the final wrap: 359.9999999999° is a full turn.
  const cycle=360e9,ticks=Math.round((degrees%360)*1e9);
  return ((ticks+cycle)%cycle)/1e9;
}
export function snapYaw(angle:number,step:number){
  if(!Number.isFinite(step)||step<.001||step>180)throw Error("invalid");
  return normalizedYaw(Math.round(angle/step)*step);
}
export function referenceYaw(a:{x:number;y:number},b:{x:number;y:number}){
  if(Math.hypot(b.y-a.y,b.x-a.x)<1e-6)throw Error("invalid");
  return normalizedYaw(Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI);
}
function envelope([w,h,dz]:V3,angle:number){
  const {c,s}=turn(angle);
  return {dx:w*Math.abs(c)+h*Math.abs(s),dy:w*Math.abs(s)+h*Math.abs(c),dz};
}
export function validStudioRotation(b:RotationBody){
  if(![b.dx,b.dy,b.dz].every(d=>Number.isFinite(d)&&d>0))return false;
  if(b.yawDeg===undefined)return b.unrotated===undefined;
  if(!Number.isFinite(b.yawDeg)||b.yawDeg<=0||b.yawDeg>=360||
    !Array.isArray(b.unrotated)||b.unrotated.length!==3||b.unrotated.some(d=>!Number.isFinite(d)||d<=0))return false;
  const e=envelope(b.unrotated,b.yawDeg);
  return Math.abs(e.dx-b.dx)<1e-6&&Math.abs(e.dy-b.dy)<1e-6&&e.dz===b.dz;
}

// Both the input bearing and the pivot belong to the deck, regardless of
// inventory order. Unrelated multi-selections retain their own group pivot.
export function rotationDeck(items:readonly StudioItem[]){
  const decks=items.filter(i=>i.kind==="pallet");
  return decks.length===1&&items.every(i=>i===decks[0]||i.kind==="box"&&i.palletIds?.includes(decks[0].id))?decks[0]:undefined;
}

// Unlike the centre of a world AABB, a centroid is invariant as an asymmetric
// group turns. Turning backwards therefore also restores all world positions.
export function rotateStudioBy(items:StudioItem[],degrees:number):StudioItem[]{
  if(!items.length||!Number.isFinite(degrees)||items.some(i=>!validStudioRotation(i)||i.staged!==items[0].staged))throw Error("invalid");
  if(items.some(i=>i.locked))throw Error("locked");
  const angle=normalizedYaw(degrees);
  const {c,s}=turn(angle);
  // For a loaded pallet the deck is the rotation fixture. Adding one more
  // carton on one side must not displace the centre of the pallet itself.
  const deck=rotationDeck(items);
  const pivots=deck?[deck]:items;
  let px=0,py=0;
  for(const i of pivots){px+=i.x+i.dx/2;py+=i.y+i.dy/2;}
  px/=pivots.length;py/=pivots.length;
  return items.map(i=>{
    const x=i.x+i.dx/2-px,y=i.y+i.dy/2-py;
    const yawDeg=normalizedYaw((i.yawDeg??0)+angle);
    const unrotated:V3=i.unrotated??[i.dx,i.dy,i.dz];
    const size=envelope(unrotated,yawDeg);
    const next={...i,...size,x:px+x*c-y*s-size.dx/2,y:py+x*s+y*c-size.dy/2};
    if(yawDeg)return {...next,yawDeg,unrotated};
    delete next.yawDeg;delete next.unrotated;
    return next;
  });
}

// The audited planner encodes only orthogonal permutations, including the
// signs for asymmetric geometry. Never substitute the wider AABB for cargo.
export function orthogonalStudioItem(item:StudioItem):StudioItem{
  if(!validStudioRotation(item))throw Error("invalid");
  if(!item.yawDeg)return item;
  if(item.yawDeg%90)throw Error("oblique");
  const turns=(4-item.yawDeg/90)%4; // quarterTurnOrientation is clockwise
  const output={...item};
  delete output.yawDeg;delete output.unrotated;
  if(output.kind==="pallet"){
    const start=output.quarterTurns??(output.orientation==="WLH"?1:0);
    output.quarterTurns=((start+turns)%4) as 0|1|2|3;
    output.orientation=output.quarterTurns%2?"WLH":"LWH";
  }else{
    for(let k=0;k<turns;k++)Object.assign(output,quarterTurnOrientation(output));
  }
  return output;
}

// A pallet is picked board by board. Rotate each board in the same frame as
// the whole deck, preserving empty lift pockets between the solid pieces.
export function studioRotatedPart(owner:RotationBody,part:ModelBody):RotationBody{
  const angle=owner.yawDeg??0;
  if(!angle)return {...part,x:owner.x+part.x,y:owner.y+part.y,z:owner.z+part.z};
  const unrotated:V3=[part.dx,part.dy,part.dz];
  const size=envelope(unrotated,angle);
  const [x,y,z]=studioLocalPointToWorld(owner,[part.x+part.dx/2,part.y+part.dy/2,part.z]);
  return {...size,x:x-size.dx/2,y:y-size.dy/2,z,yawDeg:angle,unrotated};
}
