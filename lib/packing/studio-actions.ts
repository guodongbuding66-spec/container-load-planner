import {activePalletBase} from "./pallet-base-library";
import {withCatalogPallet} from "./packaging-presets";
import {DEFAULT_PALLET_BUILD} from "./loading-workflow";
import {parsePackaging} from "./packaging";
import type { StudioItem as Item, StudioPoint as Point } from "./studio-types";
import { bounds,point,translated,validPlacement,rack,origin,type StudioRules } from "./studio-geometry";

export const pageSize=12;
export function batches(items:Item[]){
  const groups=new Map<string,Item[]>();
  for(const item of items){
    if(!item.staged)continue;
    const key=item.group||item.id;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(item);
  }
  return [...groups.values()];
}
export function shelve(items:Item[],width:number){
  const lots=batches(items);
  const output=items.filter(i=>!i.staged);
  for(let i=0;i<lots.length;i+=pageSize)output.push(...rack(lots.slice(i,i+pageSize).flat(),width));
  return output;
}
export function replaceItems(items:Item[],changed:Item[],remove:string[]=[]){
  const patch=new Map(changed.map(i=>[i.id,i]));
  const removed=new Set(remove);
  const next:Item[]=[];
  for(const i of items){
    if(!removed.has(i.id))next.push(patch.get(i.id)??i);
    patch.delete(i.id);
  }
  return next.concat([...patch.values()]);
}
export function placeInside(selected:Item[],others:Item[],r:StudioRules){
  const b=bounds(selected);
  const fixed=[...others.filter(i=>!i.staged),...r.obstacles];
  const start=r.doorInset??0;
  const positions:Point[]=[{...origin,y:start}];
  for(const i of fixed){
    positions.push({x:i.x+i.dx+r.gap,y:i.y,z:0},{x:i.x,y:i.y+i.dy+r.gap,z:0},
      {x:i.x+i.dx+r.gap,y:start,z:0},{x:0,y:i.y+i.dy+r.gap,z:0},
      {x:i.x,y:i.y,z:i.z+i.dz});
  }
  const tried=new Set<string>();
  for(const p of positions.sort((a,b)=>a.z-b.z||a.x-b.x||a.y-b.y)){
    if(p.y<start||p.x+b.dx>r.size.x+1e-6||p.y+b.dy>r.size.y-start+1e-6||p.z+b.dz>r.size.z+1e-6)continue;
    const key=[p.x,p.y,p.z].join(",");
    if(tried.has(key))continue;
    tried.add(key);
    const moved=translated(selected,point(k=>p[k]-b[k]),false);
    if(validPlacement(moved,others,r))return moved;
    if(tried.size>1500)break;
  }
  throw Error("invalid");
}
export type DeckSpec={length:number;width:number;height:number;tare:number;limit:number;profile?:string};
export function referenceBase(profile:string|undefined,length:number,width:number,height:number){
  if(!profile)return undefined;
  const model=activePalletBase(profile,length,width,height);
  if(!model)throw Error("pallet");
  return parsePackaging(withCatalogPallet(DEFAULT_PALLET_BUILD.config,model).packaging);
}
export function emptyDeck(spec:DeckSpec,id:string,num:number):Extract<Item,{kind:"pallet"}>{
  if(![spec.length,spec.width,spec.height,spec.limit].every(n=>Number.isFinite(n)&&n>0)||
    !Number.isFinite(spec.tare)||spec.tare<0||num>200)throw Error("pallet");
  return {kind:"pallet",id,group:"pallet:"+id,presetId:"studio",name:"P-"+num,dx:spec.length,dy:spec.width,dz:spec.height,
    ...origin,packaging:referenceBase(spec.profile,spec.length,spec.width,spec.height),weight:spec.tare,maxLoad:spec.limit,orientation:"LWH",staged:true};
}
export function addDeck(selected:Item[],spec:DeckSpec,id:string,num:number){
  const b=bounds(selected);
  if(!selected.length||selected.some(i=>i.kind!=="box"||i.palletIds?.length||i.staged!==selected[0].staged||i.locked)
      ||!spec.limit||!spec.height
      ||b.dx>spec.length+1e-6||b.dy>spec.width+1e-6||selected.reduce((a,i)=>a+i.weight,0)>spec.limit+1e-6)
    throw Error("pallet");
  const deck=emptyDeck(spec,id,num),group=deck.group;
  deck.x=Math.max(0,b.x-(spec.length-b.dx)/2);
  deck.y=selected[0].staged?b.y-(spec.width-b.dy)/2:Math.max(0,b.y-(spec.width-b.dy)/2);
  deck.staged=selected[0].staged;
  const moved=translated(selected,{x:deck.x-b.x+(spec.length-b.dx)/2,y:deck.y-b.y+(spec.width-b.dy)/2,z:spec.height-b.z},deck.staged);
  return [deck,...moved.map(i=>({...i,group,palletIds:[id]}))];
}
export function removeDeck(selected:Item[]){
  const deck=selected.find(i=>i.kind==="pallet");
  if(!deck||deck.kind!=="pallet"||deck.presetId!=="studio"||!deck.id.startsWith("studio-pallet-")||
    selected.some(i=>i.locked||i.kind==="pallet"&&i!==deck||i.kind==="box"&&!i.palletIds?.includes(deck.id)))throw Error("pallet");
  return {id:deck.id,changed:selected.filter(i=>i.kind==="box").map(i=>({...i,z:i.z-deck.dz,group:undefined,palletIds:undefined}))};
}
