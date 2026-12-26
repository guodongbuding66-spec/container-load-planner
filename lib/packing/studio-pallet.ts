import {hasTilt,type SpinAxis} from "./rotation-math";
import {editPalletContents,palletCartonPose,palletContentsSourceKey,palletLocalBox,palletWorldBox} from "./pallet-edit";
import {packagingInterior} from "./packaging";
import {specificationForPallet} from "./pallet-specifications";
import {payloadExceeds} from "./payload-capacity";
import {axes,bounds,origin,rotate,rotateBy,rotateOnAxis,translated,validPlacement,type StudioRules} from "./studio-geometry";
import {studioLocalPointToWorld,studioWorldPointToLocal,validStudioRotation} from "./studio-rotation";
import {replaceItems,shelve} from "./studio-actions";
import type {StudioItem} from "./studio-types";
import type {PackingResult,PlacedBox,PlacedPallet,ProductInput} from "./types";

export type Deck=Extract<StudioItem,{kind:"pallet"}>;
export type Carton=Extract<StudioItem,{kind:"box"}>;
export function deckSpace(p:PlacedPallet,plan: PackingResult|undefined,headroom:number){
  const config=plan?.palletization&&specificationForPallet(plan.palletization,p).config;
  const inset=config?packagingInterior(config).inset:0;
  const cross=p.orientation==="WLH";
  const [dx,dy]=p.unrotated??[p.dx,p.dy];
  const size={x:(cross?dy:dx)-2*inset,y:(cross?dx:dy)-2*inset,z:Math.min(config?.maxCargoHeight||Infinity,headroom)};
  return {size,inset};
}
export function localCartons(p:PlacedPallet,boxes:PlacedBox[],inset:number):Carton[]{
  return boxes.map(box=>{
    const local=palletLocalBox(box,p);
    if(!validStudioRotation(local))throw Error("invalid");
    return {...local,x:local.x-inset,y:local.y-inset,kind:"box",group:undefined,staged:false};
  });
}
function toWorld(p:PlacedPallet,local:PlacedBox,inset:number){
  return palletWorldBox({...local,x:local.x+inset,y:local.y+inset},p);
}
// Reassign only the pose. Never import a carton identity, SKU, weight or lock from a draft.
export function arrangePallet(plan:PackingResult,products:ProductInput[],id:string,local:PlacedBox[],inset:number){
  const p=plan.pallets?.find(d=>d.id===id);
  if(!p)throw Error("pallet");
  const src=new Map(plan.placements.filter(b=>b.palletIds?.includes(id)).map(b=>[b.id,b]));
  const positions=local.map(box=>{
    const b=src.get(box.id);
    if(!b)throw Error("stock");
    if(!validStudioRotation(box))throw Error("invalid");
    const pose=palletCartonPose(toWorld(p,box,inset));
    if(axes.every(k=>Math.abs(pose[k]-b[k])<1e-7)
      &&pose.orientation===b.orientation&&JSON.stringify(pose.orientationSigns)===JSON.stringify(b.orientationSigns)
      &&pose.rollDeg===b.rollDeg&&pose.pitchDeg===b.pitchDeg&&pose.yawDeg===b.yawDeg&&JSON.stringify(pose.unrotated)===JSON.stringify(b.unrotated)
      &&pose.dx===b.dx&&pose.dy===b.dy&&pose.dz===b.dz)return b;
    return {...b,...pose};
  });
  return editPalletContents(plan,products,id,{type:"arrange",positions,sourceKey:palletContentsSourceKey(plan,products,id)});
}

export function uprightDeck(item:Deck){
  if(!validStudioRotation(item))throw Error("invalid");
  return item;
}
export function deckRows(items:StudioItem[],deck:Deck){
  const boxes=items.filter((v):v is Carton=>v.kind==="box"&&v.palletIds?.[0]===deck.id);
  if(!boxes.every(validStudioRotation))throw Error("invalid");
  return boxes;
}
export function spareCartons(items:StudioItem[]){
  return items.filter((b):b is Carton=>b.kind==="box"&&b.staged&&!b.locked&&!b.group&&!b.palletIds?.length&&validStudioRotation(b));
}
export function applyDeck(items:StudioItem[],deck:Deck,local:Carton[],inset:number,rules:StudioRules,fixed:boolean){
  if(deck.locked||deck.measuredEnvelope||!local.length&&!deck.staged)throw Error("pallet");
  const old=deckRows(items,deck);
  const allowed=new Map([...old,...(fixed?[]:spareCartons(items))].map(b=>[b.id,b]));
  const ids=new Set(local.map(b=>b.id));
  if(ids.size!==local.length||fixed&&(old.length!==ids.size||old.some(b=>!ids.has(b.id))))throw Error("stock");
  const changed:StudioItem[]=[deck];
  // Staging disables container collision checks, never checks within a built pallet.
  const {size}=deckSpace(deck,undefined,rules.size.z-deck.z-deck.dz);
  if(!validStudioRotation(deck)||!Number.isFinite(inset)||inset<0||
      !validPlacement(local,[],{...rules,size:{...size,x:size.x-2*inset,y:size.y-2*inset},obstacles:[]}))throw Error("invalid");
  for(const box of local){
    const orig=allowed.get(box.id);
    if(!orig||orig.locked||box.staged||orig.productId!==box.productId)throw Error("locked");
    changed.push({...orig,...palletCartonPose(toWorld(deck,box,inset)),palletIds:[deck.id],group:deck.group,staged:deck.staged});
  }
  if(payloadExceeds(changed.slice(1).map(b=>b.weight),deck.maxLoad))throw Error("capacity");
  for(const b of old)if(!ids.has(b.id))changed.push({...b,group:undefined,palletIds:undefined,staged:true});
  const moved=new Set(changed.map(b=>b.id));
  if(!validPlacement(changed,items.filter(i=>!moved.has(i.id)),rules))throw Error("invalid");
  return shelve(replaceItems(items,changed),rules.size.x);
}

// Rotate in the deck's local frame. If a corner would leave the deck, slide the
// entire rigid selection back by the smallest amount. Never snap through cargo.
export function turnCartons(rows:Carton[],degrees:number,products:ProductInput[],rules:StudioRules,axis?:SpinAxis,reset=false){
  const next=axis?rotateOnAxis(rows,degrees,products,axis,reset):rotateBy(rows,degrees,products),b=bounds(next);
  if(b.dx>rules.size.x+1e-6||b.dy>rules.size.y+1e-6)throw Error("invalid");
  const x=Math.max(-b.x,Math.min(0,rules.size.x-b.dx-b.x));
  const y=Math.max(-b.y,Math.min(0,rules.size.y-b.dy-b.y));
  return (x||y?translated(next,{x,y,z:0},false):next) as Carton[];
}

// A rotated support's AABB has empty corners. Test the candidate footprint
// in the support frame before offering this slot, even for a staged pallet.
function insideFootprint(b:Carton,support:Carton){
  const [dx,dy]=b.unrotated??[b.dx,b.dy];
  const [w,h]=support.unrotated??[support.dx,support.dy];
  for(const x of [0,dx])for(const y of [0,dy]){
    const [u,v]=studioWorldPointToLocal(support,studioLocalPointToWorld(b,[x,y,0]));
    if(u < -1e-6||v < -1e-6||u>w+1e-6||v>h+1e-6)return false;
  }
  return true;
}

// Try open floor slots before stacking. A candidate on top must fit its supporter.
// Full support, kit, orientation and load checks still run on the complete plan.
export function putCartons(rows:Carton[],add:Carton[],products:ProductInput[],rules:StudioRules,maxLoad:number){
  if(!add.length||new Set([...rows,...add].map(b=>b.id)).size!==rows.length+add.length)throw Error("stock");
  if(payloadExceeds([...rows,...add].map(b=>b.weight),maxLoad))throw Error("capacity");
  const result=[...rows];
  const byId=new Map(products.map(p=>[p.id,p]));
  for(const item of add){
    const options=[item];
    try{options.push(rotate([item],products)[0] as Carton);}catch{/* Orientation restricted by the order. */}
    const slots:{x:number;y:number;z:number;dx:number;dy:number;support?:Carton}[]=[{...origin,dx:rules.size.x,dy:rules.size.y}];
    for(const q of result){
      const x=q.x+q.dx+rules.gap,y=q.y+q.dy+rules.gap;
      if(q.z===0)slots.push({x,y:q.y,z:q.z,dx:rules.size.x-x,dy:rules.size.y-q.y},
        {x:q.x,y,z:q.z,dx:rules.size.x-q.x,dy:rules.size.y-y});
      if(!hasTilt(q)&&!hasTilt(item)&&byId.get(q.productId)?.stackable)slots.push({x:q.x,y:q.y,z:q.z+q.dz,dx:q.dx,dy:q.dy,support:q});
    }
    let placed:Carton|undefined;
    for(const slot of slots.sort((a,b)=>a.z-b.z||a.y-b.y||a.x-b.x)){
      for(const b of options){
        if(b.dx>slot.dx+1e-6||b.dy>slot.dy+1e-6)continue;
        const candidate={...b,x:slot.x,y:slot.y,z:slot.z,staged:false,group:undefined};
        if(slot.support?.yawDeg){
          candidate.x+=(slot.dx-b.dx)/2;
          candidate.y+=(slot.dy-b.dy)/2;
          if(!insideFootprint(candidate,slot.support))continue;
        }
        if(validPlacement([candidate],result,rules)){placed=candidate;break;}
      }
      if(placed)break;
    }
    if(!placed)throw Error("pallet");
    result.push(placed);
  }
  return result;
}
export function alignCartons(rows:Carton[],axis:"x"|"y",side:number,r:StudioRules){
  const b=bounds(rows);
  return translated(rows,{...origin,[axis]:(r.size[axis]-(axis==="x"?b.dx:b.dy))*side-b[axis]},false) as Carton[];
}
