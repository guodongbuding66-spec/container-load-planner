import {hasPose,hasTilt,angleKey,type SpinAxis} from "./rotation-math";
import {rotationDeck,rotateStudioTo} from "./studio-rotation";
import {rotateStudioBy,validStudioRotation,type RotationBody} from "./studio-rotation";
import {nearestSurface, surfaceClash, studioSurface} from "./studio-surface";
import {nearestBoxContact,type FaceContact} from "./studio-face-snap";
import {cargoShapeOf,cylinderAxisOf,type ShapeFields} from "./cargo-shape";
import type {StudioItem as Item, StudioPoint as Point, StudioView} from "./studio-types";
import type {PlacedBox,ProductInput} from "./types";
import {quarterTurnOrientation} from "./cargo-body";
import {getOrientations} from "./engine";

export const axes=["x","y","z"] as const;
export type Axis=typeof axes[number];
export type SnapKind="vertex"|"edge"|"mid"|"center"|"face"|"grid"|"curve"|"hole";
export type Solid=RotationBody;
export type StudioRules={size:Point;gap:number;guard:boolean;doorInset?:number;obstacles:PlacedBox[];shapes?:ReadonlyMap<string,ShapeFields>};
export type SnapSettings={view:StudioView;mode:"2D"|"2.5D"|"3D";radius:number;grid:number;features:SnapKind[];lock:Axis|"all";base?:"nearest"|"min"|"center"|"max"};
export const origin={x:0,y:0,z:0};
const extent={x:"dx",y:"dy",z:"dz"} as const;
const tol=1e-6;
// Keep rounding finer than the 1e-8 solid intersection tolerance. Rounding
// different corners of a rotated group to micromillimetres faked penetration.
const clean=(n:number)=>Math.round(n*1e9)/1e9;
export const point=(f:(axis:Axis)=>number):Point=>({x:clean(f("x")),y:clean(f("y")),z:clean(f("z"))});
const end=(b:Solid,k:Axis)=>b[k]+b[extent[k]];
export function bounds(items:Solid[]):Solid{
  if(!items.length)return {...origin,dx:0,dy:0,dz:0};
  let x=Infinity,y=Infinity,z=Infinity,ex=-Infinity,ey=-Infinity,ez=-Infinity;
  for(const b of items){
    x=Math.min(x,b.x);y=Math.min(y,b.y);z=Math.min(z,b.z);
    ex=Math.max(ex,end(b,"x"));ey=Math.max(ey,end(b,"y"));ez=Math.max(ez,end(b,"z"));
  }
  return {x,y,z,dx:clean(ex-x),dy:clean(ey-y),dz:clean(ez-z)};
}
export function members(items:Item[],ids:string[]){
  const keys=new Set(ids);
  const groups=new Set(items.filter(i=>keys.has(i.id)&&i.group).map(i=>i.group));
  return items.filter(i=>keys.has(i.id)||!!i.group&&groups.has(i.group));
}
export function clashes(a:Solid,b:Solid,gap:number){
  return a.z<end(b,"z")-tol && b.z<end(a,"z")-tol &&
    a.x<end(b,"x")+gap-tol && b.x<end(a,"x")+gap-tol &&
    a.y<end(b,"y")+gap-tol && b.y<end(a,"y")+gap-tol;
}
export function itemShape(item:Solid,r:StudioRules){
  return "productId" in item && typeof item.productId==="string" ? r.shapes?.get(item.productId) : undefined;
}
function blocked(a:Solid,b:Solid,r:StudioRules){
  const pa=itemShape(a,r),pb=itemShape(b,r);
  if(!pa&&!pb&&!hasPose(a)&&!hasPose(b))return clashes(a,b,r.gap);
  return surfaceClash(a,b,pa,pb,r.gap);
}
export function validPlacement(changed:Item[],others:Item[],r:StudioRules){
  if(!Number.isFinite(r.gap)||r.gap<0||axes.some(k=>!Number.isFinite(r.size[k])||r.size[k]<=0))return false;
  const installed=changed.filter(i=>!i.staged);
  for(let i=0;i<installed.length;i++){
    const b=installed[i];
    const shape=itemShape(b,r);
    if(!validStudioRotation(b)||axes.some(k=>!Number.isFinite(b[k])||b[k]<-tol||end(b,k)>r.size[k]+tol) ||
      r.obstacles.some(o=>hasPose(b)||shape?surfaceClash(o,b,undefined,shape,0):clashes(o,b,0))||
      others.some(o=>!o.staged&&blocked(b,o,r)))return false;
    for(let j=0;j<i;j++)if(blocked(installed[j],b,r))return false;
  }
  return true;
}
export function shift<T extends Solid>(item:T,d:Point):T{return {...item,...point(k=>item[k]+d[k])};}
export function translated(items:Item[],delta:Point,staged:boolean){
  return items.map(i=>({...shift(i,delta),staged}));
}
export function rotateBy(items:Item[],degrees:number,products:ProductInput[]){
  const allowed=new Map(products.map(p=>[p.id,new Set(getOrientations(p,false).map(o=>o.label))]));
  for(const i of items)if(i.kind==="box"){
    const options=allowed.get(i.productId);
    if(!options?.has(i.orientation)||!options.has(quarterTurnOrientation(i).orientation))throw Error("orientation");
  }
  return rotateStudioBy(items,degrees);
}
export function rotationLimit(items:Item[],products:ProductInput[]){
  if(items.some(i=>i.kind==="pallet"))return "level";
  for(const i of items)if(i.kind==="box"){
    const p=products.find(p=>p.id===i.productId);
    if(!p||new Set(getOrientations(p,false).map(o=>o.label)).size!==6)return "upright";
  }
}
export function rotateOnAxis(items:Item[],target:number,products:ProductInput[],axis:SpinAxis,reset=false,size?:Point){
  const ref=rotationDeck(items)??items[0];
  if(!ref)throw Error("invalid");
  const limit=rotationLimit(items,products);
  if(!reset&&axis!=="z"&&limit)throw Error(limit);
  const next=reset&&hasTilt(ref)?rotateStudioTo(items,{}):
    reset||axis==="z"?rotateBy(items,(reset?0:target)-(ref.yawDeg??0),products):
    rotateStudioTo(items,{rollDeg:ref.rollDeg,pitchDeg:ref.pitchDeg,yawDeg:ref.yawDeg,[angleKey[axis]]:target});
  const before=bounds(items),b=bounds(next);
  // Keep the lowest point at the previous level. Only correct overhang
  // at a wall, never relax collisions with other items.
  const delta={x:0,y:0,z:before.z-b.z};
  if(size&&!ref.staged){
    delta.x=Math.max(-b.x,Math.min(0,size.x-b.dx-b.x));
    delta.y=Math.max(-b.y,Math.min(0,size.y-b.dy-b.y));
  }
  return translated(next,delta,ref.staged);
}
export function rotate(items:Item[],products:ProductInput[]){
  if(items.some(i=>hasPose(i)))return rotateBy(items,-90,products);
  const box=bounds(items);
  return items.map(i=>{
    const v={x:clean(box.x+i.y-box.y),y:clean(box.y+box.dx-(i.x-box.x)-i.dx),dx:i.dy,dy:i.dx};
    if(i.kind==="pallet")return {...i,...v,orientation:i.orientation==="LWH"?"WLH" as const:"LWH" as const,quarterTurns:(((i.quarterTurns??(i.orientation==="WLH"?1:0))+1)%4)as 0|1|2|3};
    const turn=quarterTurnOrientation(i);
    const p=products.find(p=>p.id===i.productId);
    if(!p||!getOrientations(p,false).some(o=>o.label===turn.orientation))throw Error("invalid");
    return {...i,...turn,...v};
  });
}
export function restingDelta(items:Item[],others:Item[],r:StudioRules){
  let drop=bounds(items).z;
  const supports:Solid[]=[...others.filter(i=>!i.staged),...r.obstacles];
  for(const i of items)for(const b of supports){
    if(end(b,"z")>i.z+tol)continue;
    const top=end(b,"z");
    if(i.z-top>=drop||i.x>=end(b,"x")+r.gap-tol||end(i,"x")<=b.x-r.gap+tol||
      i.y>=end(b,"y")+r.gap-tol||end(i,"y")<=b.y-r.gap+tol)continue;
    const fixed=itemShape(b,r),shape=itemShape(i,r);
    if(fixed||shape||hasPose(i)||hasPose(b)){
      // Sweep the full occupied height, not just the final pose. Only a vertical
      // cylinder or tube has the same round section throughout this sweep.
      const part=shape?.solidModel?.parts;
      const vertical=shape&&(part?
        part.length===1&&["tube","cylinder"].includes(part[0].kind)&&!part[0].tiltDegrees?.some(Boolean)&&
          part[0].orientation.indexOf(part[0].axis)==="LWH".indexOf(i.orientation[2]):
        cargoShapeOf(shape)==="cylinder"&&i.orientation[2]===cylinderAxisOf(shape));
      const sweep:Solid={...i,z:i.z-drop,dz:i.dz+drop};
      if(hasTilt(i)){delete sweep.rollDeg;delete sweep.pitchDeg;delete sweep.yawDeg;delete sweep.unrotated;}
      else if(i.unrotated)sweep.unrotated=[i.unrotated[0],i.unrotated[1],sweep.dz];
      if(!surfaceClash(sweep,b,vertical&&!hasTilt(i)?shape:undefined,fixed,r.gap))continue;
    }
    drop=Math.min(drop,i.z-top);
  }
  return {...origin,z:-drop};
}
// Pack only the visible staging page. A group keeps its local coordinates.
export function rack(items:Item[],width:number){
  const groups=new Map<string,Item[]>();
  for(const i of items){
    const key=i.group||i.id;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(i);
  }
  const placed:Item[]=[];
  let x=0,y=-Math.max(240,width*.045),row=0;
  const pad=Math.max(40,width*.009);
  for(const set of groups.values()){
    const b=bounds(set);
    if(x>0&&x+b.dx>width){x=0;y-=row+pad;row=0;}
    placed.push(...translated(set,{x:x-b.x,y:y-b.dy-b.y,z:-b.z},true));
    x+=b.dx+pad;row=Math.max(row,b.dy);
  }
  return placed;
}
export function planeNormal(view:StudioView):Axis{return view==="xz"?"y":view==="yz"?"x":"z";}

/** Point-to-point moves project onto the chosen work plane, except in 3D.
 * An explicit axis lock always takes precedence. */
export function landmarkDelta(from:Point,to:Point,settings:SnapSettings){
  const normal=planeNormal(settings.view);
  return point(k=>(settings.lock==="all"?settings.mode==="3D"||k!==normal:settings.lock===k)?to[k]-from[k]:0);
}

export function snapDrag(selected:Item[],others:Item[],requested:Point,hit:Point,r:StudioRules,s:SnapSettings){
  const normal=planeNormal(s.view);
  const plane=axes.filter(k=>k!==normal);
  const enabled=(k:Axis)=>s.lock==="all"?k!==normal||s.mode==="3D":s.lock===k;
  const raw=point(k=>enabled(k)?requested[k]:0);
  const source=bounds(selected);
  const moved=shift(source,raw);
  const wall={...origin,dx:r.size.x,dy:r.size.y,dz:r.size.z};
  const features=new Set(s.features);
  const radius=s.radius;
  const candidates:Solid[]=[wall,...r.obstacles,...others.filter(b=>!b.staged)];
  const workPlane=source[normal];
  const compatible=(p:Point)=>s.mode!=="2D"||Math.abs(p[normal]-workPlane)<tol;
  const plain=(p?:ShapeFields)=>!p||!p.solidModel&&cargoShapeOf(p)==="box";
  const cuboids=features.has("face")?selected.filter(i=>plain(itemShape(i,r))).map(i=>shift(i,raw)):[];
  const turning=cuboids.some(i=>hasPose(i));
  let maxGap=r.gap;
  for(const i of selected)maxGap=Math.max(maxGap,itemShape(i,r)?.protectionGap??0);
  const near=(b:Solid,m=moved,gap=maxGap)=>plane.every(k=>b[k]<=end(m,k)+radius+gap&&end(b,k)>=m[k]-radius-gap);
  const surfaceQuery={mode:s.mode,normal,features:s.features,radius,plane:workPlane};
  const withoutFaces={...surfaceQuery,features:s.features.filter(k=>k!=="face")};
  const anchorItem=selected.find(i=>(hasPose(i)||itemShape(i,r))&&axes.every(k=>hit[k]>=i[k]-tol&&hit[k]<=end(i,k)+tol));
  const selectedPoint=anchorItem&&(!s.base||s.base==="nearest")?
    nearestSurface(anchorItem,itemShape(anchorItem,r),hit,{...surfaceQuery,mode:"3D"}):undefined;
  const anchor=selectedPoint?.target??(anchorItem&&(!s.base||s.base==="nearest")?hit:
    point(k=>s.base==="min"?source[k]:s.base==="center"?(source[k]+end(source,k))/2:s.base==="max"?end(source,k):Math.abs(hit[k]-source[k])<Math.abs(hit[k]-end(source,k))?source[k]:end(source,k)));
  const hand=point(k=>anchor[k]+raw[k]);
  let best:{cost:number;target:Point;kind:SnapKind}|undefined;
  const offer=(p:Point,kind:SnapKind)=>{
    if(!compatible(p))return;
    const cost=Math.hypot(...axes.map(k=>k!==normal||s.mode==="3D"||s.lock===normal?p[k]-hand[k]:0));
    if(cost<=radius+tol&&(!best||cost<best.cost-tol))best={cost,target:p,kind};
  };
  const delta={...raw};
  const scores={x:Infinity,y:Infinity,z:Infinity};
  let kind:SnapKind|undefined;
  let contact:FaceContact|undefined;
  const nudge=(axis:Axis,adjust:number,type:SnapKind)=>{
    if(enabled(axis)&&Math.abs(adjust)<=radius+tol&&Math.abs(adjust)<scores[axis]-tol){
      scores[axis]=Math.abs(adjust);
      delta[axis]=clean(raw[axis]+adjust);kind=type;
    }
  };
  for(const b of candidates){
    const shape=itemShape(b,r);
    const reach=Math.max(maxGap,shape?.protectionGap??0);
    if(!near(b,moved,reach))continue;
    const faces=features.has("face")&&(s.mode!=="2D"||b[normal]-tol<=workPlane&&end(b,normal)+tol>=workPlane);
    const oriented=faces&&b!==wall&&plain(shape)&&cuboids.length>0&&(turning||hasPose(b));
    if(oriented){
      for(const a of cuboids){
        const gap=Math.max(r.gap,itemShape(a,r)?.protectionGap??0,shape?.protectionGap??0);
        if(!near(b,a,gap))continue;
        const q=nearestBoxContact(a,b,gap,radius,enabled,s.mode==="2.5D"&&normal==="z",Math.max(itemShape(a,r)?.protectionGap??0,shape?.protectionGap??0));
        if(q&&(!contact||q.cost<contact.cost-tol))contact=q;
      }
    }
    if((shape||hasPose(b))&&studioSurface(b,shape)){
      // A shaped target has no selectable phantom corners or faces across its holes.
      const q=nearestSurface(b,shape,hand,oriented?withoutFaces:surfaceQuery);
      if(q)offer(q.target,q.kind);
      continue;
    }
    if(faces&&!oriented){
      for(const axis of axes){
        if(!enabled(axis))continue;
        if(b!==wall&&axes.some(k=>k!==axis&&(s.mode==="3D"||k!==normal)&&
          (end(moved,k)<b[k]-radius-r.gap||moved[k]>end(b,k)+radius+r.gap)))continue;
        if(b!==wall){
          const gap=axis==="z"?0:reach;
          nudge(axis,end(b,axis)+gap-moved[axis],"face");
          nudge(axis,b[axis]-gap-end(moved,axis),"face");
        }
        const inset=b===wall&&axis==="y"&&source.dy<=r.size.y-2*(r.doorInset??0)?r.doorInset??0:0;
        nudge(axis,b[axis]+inset-moved[axis],"face");
        nudge(axis,end(b,axis)-inset-end(moved,axis),"face");
      }
    }
    if(features.has("edge")&&s.mode==="2D"&&b[normal]<=workPlane&&end(b,normal)>=workPlane){
      for(const u of [b[plane[0]],end(b,plane[0])])for(const v of [b[plane[1]],end(b,plane[1])])
        offer({...origin,[plane[0]]:u,[plane[1]]:v,[normal]:workPlane},"edge");
    }
    if(features.has("center"))offer(point(k=>(b[k]+end(b,k))/2),"center");
    if(!features.has("vertex")&&!features.has("mid")&&!features.has("edge"))continue;
    for(let i=0;i<8;i++){
      const vertex=point(k=>i&(1<<axes.indexOf(k))?end(b,k):b[k]);
      if(features.has("vertex"))offer(vertex,"vertex");
      for(const k of axes){
        if(i&(1<<axes.indexOf(k)))continue;
        if(features.has("mid"))offer({...vertex,[k]:b[k]+b[extent[k]]/2},"mid");
        if(features.has("edge"))offer({...vertex,[k]:Math.min(end(b,k),Math.max(b[k],hand[k]))},"edge");
      }
    }
  }
  // An oblique correction is one inseparable vector. Snapping either
  // component independently to a vertex or grid would lose the clearance.
  if(contact&&(!best||contact.cost<best.cost-tol||maxGap>0&&best.kind!=="hole"&&best.kind!=="curve")){
    const correction=contact.adjust,witness=contact.point;
    const delta=point(k=>raw[k]+correction[k]);
    return {delta,kind:"face" as const,anchor:point(k=>witness[k]-delta[k]),target:witness};
  }
  if(best){
    const winner=best;
    for(const k of axes)if(enabled(k)&&((winner.kind==="curve"||winner.kind==="hole")||!(r.gap||k==="y"&&r.doorInset)||scores[k]===Infinity||k==="z"))
      delta[k]=clean(winner.target[k]-anchor[k]);
    kind=winner.kind;
  }
  if(features.has("grid")&&s.grid>0&&!best)for(const k of axes){
    if(k===normal&&s.lock!==normal||scores[k]!==Infinity)continue;
    nudge(k,Math.round(hand[k]/s.grid)*s.grid-hand[k],"grid");
  }
  return {delta,kind,anchor:kind?anchor:undefined,target:kind?point(k=>anchor[k]+delta[k]):undefined};
}

export function makeArray(items:Item[],selected:Item[],counts:Point,spacing:Point,r:StudioRules,makeId:()=>string){
  const count=counts.x*counts.y*counts.z;
  if(!selected.length||axes.some(k=>!Number.isSafeInteger(counts[k])||counts[k]<1||!Number.isFinite(spacing[k])||spacing[k]<0)||
    count<2||count*selected.length>Math.min(4000,items.length)||selected.some(i=>i.staged||i.kind==="pallet"||i.palletIds?.length||i.locked))throw Error("short");
  const available=new Map<string,Extract<Item,{kind:"box"}>[]>();
  for(const i of items)if(i.kind==="box"&&i.staged&&!i.locked&&!i.group&&!i.palletIds?.length){
    if(!available.has(i.productId))available.set(i.productId,[]);
    available.get(i.productId)!.push(i);
  }
  const b=bounds(selected),copies:Item[]=[];
  for(let z=0;z<counts.z;z++)for(let y=0;y<counts.y;y++)for(let x=0;x<counts.x;x++){
    if(!(x||y||z))continue;
    const offset=point(k=>({x,y,z})[k]*(b[extent[k]]+spacing[k]));
    const group=selected.length>1?makeId():undefined;
    for(const i of selected){
      if(i.kind!=="box")throw Error("short");
      const next=available.get(i.productId)?.pop();
      if(!next)throw Error("short");
      const item=shift(i,offset);
      copies.push({...next,group,staged:false,x:item.x,y:item.y,z:item.z,dx:i.dx,dy:i.dy,dz:i.dz,orientation:i.orientation,orientationSigns:i.orientationSigns,rollDeg:i.rollDeg,pitchDeg:i.pitchDeg,yawDeg:i.yawDeg,unrotated:i.unrotated});
    }
  }
  if(r.guard&&!validPlacement(copies,items,r))throw Error("invalid");
  return copies;
}
