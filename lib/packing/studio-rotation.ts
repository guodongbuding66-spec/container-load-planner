import {quarterTurnOrientation} from "./cargo-body";
import type {ModelBody} from "./model-body";
import type {V3} from "./solid-math";
import type {StudioItem} from "./studio-types";

// Positive yaw is counterclockwise looking down Z. Local coordinates start
// at the oriented model minimum, before yaw. The stored box is its world AABB.
export type RotationBody=ModelBody & {yawDeg?:number;unrotated?:V3};
import {hasTilt,hasPose,poseAxes,forward,inverse,fromAxes,normalizedYaw,rotatedBounds,studioLocalVectorToWorld,studioWorldVectorToLocal,type Angles,type Basis} from "./rotation-math";
export {hasTilt,hasPose,normalizedYaw,studioLocalVectorToWorld,studioWorldVectorToLocal};
export function studioLocalPointToWorld(item:RotationBody,[x,y,z]:V3):V3{
  const [w,h,d]=item.unrotated??[item.dx,item.dy,item.dz];
  const [u,v,t]=studioLocalVectorToWorld(item,[x-w/2,y-h/2,z-d/2]);
  return [item.x+item.dx/2+u,item.y+item.dy/2+v,item.z+item.dz/2+t];
}
export function studioWorldPointToLocal(item:RotationBody,[x,y,z]:V3):V3{
  const [w,h,d]=item.unrotated??[item.dx,item.dy,item.dz];
  const [u,v,t]=studioWorldVectorToLocal(item,[x-item.x-item.dx/2,y-item.y-item.dy/2,z-item.z-item.dz/2]);
  return [w/2+u,h/2+v,d/2+t];
}
export function snapYaw(angle:number,step:number){
  if(!Number.isFinite(step)||step<.001||step>180)throw Error("invalid");
  return normalizedYaw(Math.round(angle/step)*step);
}
export function referenceYaw(a:{x:number;y:number;z?:number},b:{x:number;y:number;z?:number},axis:"x"|"y"|"z"="z"){
  if(axis==="x")return referenceYaw({x:a.y,y:a.z??0},{x:b.y,y:b.z??0});
  if(axis==="y")return referenceYaw({x:a.z??0,y:a.x},{x:b.z??0,y:b.x});
  if(Math.hypot(b.y-a.y,b.x-a.x)<1e-6)throw Error("invalid");
  return normalizedYaw(Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI);
}
export function validStudioRotation(b:RotationBody){
  if(![b.dx,b.dy,b.dz].every(d=>Number.isFinite(d)&&d>0))return false;
  for(const n of [b.rollDeg,b.pitchDeg,b.yawDeg])if(n!==undefined&&(!Number.isFinite(n)||n<=0||n>=360))return false;
  if(!hasPose(b))return b.unrotated===undefined;
  if(hasTilt(b)&&("presetId" in b||"kind" in b&&b.kind==="pallet"))return false;
  if(!Array.isArray(b.unrotated)||b.unrotated.length!==3||b.unrotated.some(d=>!Number.isFinite(d)||d<=0))return false;
  const e=rotatedBounds(b.unrotated,b);
  return Math.abs(e.dx-b.dx)<1e-6&&Math.abs(e.dy-b.dy)<1e-6&&Math.abs(e.dz-b.dz)<1e-6;
}

// Both the input bearing and the pivot belong to the deck, regardless of
// inventory order. Unrelated multi-selections retain their own group pivot.
export function rotationDeck(items:readonly StudioItem[]){
  const decks=items.filter(i=>i.kind==="pallet");
  return decks.length===1&&items.every(i=>i===decks[0]||i.kind==="box"&&i.palletIds?.includes(decks[0].id))?decks[0]:undefined;
}

function poseOf(b:Angles):Angles{
  return {rollDeg:normalizedYaw(b.rollDeg??0)||undefined,pitchDeg:normalizedYaw(b.pitchDeg??0)||undefined,yawDeg:normalizedYaw(b.yawDeg??0)||undefined};
}
export function rotateStudioBy(items:StudioItem[],degrees:number){
  const ref=rotationDeck(items)??items[0];
  return rotateStudioTo(items,{rollDeg:ref?.rollDeg,pitchDeg:ref?.pitchDeg,yawDeg:(ref?.yawDeg??0)+degrees});
}
// Set an absolute XYZ orientation on the reference. Apply the same rigid
// delta to all other centres and frames. Never add Euler angles componentwise.
export function rotateStudioTo(items:StudioItem[],target:Angles):StudioItem[]{
  if(!items.length||items.some(i=>!validStudioRotation(i)||i.staged!==items[0].staged))throw Error("invalid");
  if(items.some(i=>i.locked))throw Error("locked");
  const deck=rotationDeck(items),ref=deck??items[0],goal=poseOf(target);
  const horizontal=goal.rollDeg===ref.rollDeg&&goal.pitchDeg===ref.pitchDeg;
  if(!horizontal&&items.some(i=>i.kind==="pallet"||i.palletIds?.length&&i.group))throw Error("level");
  const before=poseAxes(ref),after=poseAxes(goal);
  const transform=(p:V3)=>forward(after,inverse(before,p));
  const pivots=deck?[deck]:items;
  let px=0,py=0,pz=0;
  for(const i of pivots){px+=i.x+i.dx/2;py+=i.y+i.dy/2;pz+=i.z+i.dz/2;}
  px/=pivots.length;py/=pivots.length;pz/=pivots.length;
  return items.map(i=>{
    const [x,y,z]=transform([i.x+i.dx/2-px,i.y+i.dy/2-py,i.z+i.dz/2-pz]);
    const angles=i===ref||i.rollDeg===ref.rollDeg&&i.pitchDeg===ref.pitchDeg&&i.yawDeg===ref.yawDeg?goal:
      horizontal?poseOf({rollDeg:i.rollDeg,pitchDeg:i.pitchDeg,yawDeg:(i.yawDeg??0)+(goal.yawDeg??0)-(ref.yawDeg??0)}):
      fromAxes(poseAxes(i).map(transform) as Basis);
    const unrotated:V3=i.unrotated??[i.dx,i.dy,i.dz],size=rotatedBounds(unrotated,angles);
    const next={...i,...size,x:px+x-size.dx/2,y:py+y-size.dy/2,z:horizontal?i.z:pz+z-size.dz/2};
    delete next.yawDeg;delete next.rollDeg;delete next.pitchDeg;delete next.unrotated;
    if(hasPose(angles))Object.assign(next,angles,{unrotated});
    return next;
  });
}

// The audited planner encodes only orthogonal permutations, including the
// signs for asymmetric geometry. Never substitute the wider AABB for cargo.
export function orthogonalStudioItem(item:StudioItem):StudioItem{
  if(!validStudioRotation(item))throw Error("invalid");
  if(hasTilt(item))throw Error("oblique");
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
  if(!hasPose(owner))return {...part,x:owner.x+part.x,y:owner.y+part.y,z:owner.z+part.z};
  const unrotated:V3=[part.dx,part.dy,part.dz];
  const size=rotatedBounds(unrotated,owner);
  const [x,y,z]=studioLocalPointToWorld(owner,[part.x+part.dx/2,part.y+part.dy/2,part.z+part.dz/2]);
  return {...size,x:x-size.dx/2,y:y-size.dy/2,z:z-size.dz/2,...poseOf(owner),unrotated};
}
