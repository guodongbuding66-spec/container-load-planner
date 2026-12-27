import { doorLeft } from "./uld-profile";
import {palletLoadEnvelope} from "./unit-envelope";
import {siteExclusionBoxes} from "./site-exclusions";
import {findManeuverRoute,DEFAULT_ACCESS,type ManeuverRoute,type AccessConfig} from "./maneuver";
import type { PackingResult, PlacedBox } from "./types";
import { bodyContactArea } from "./cargo-body";
import { palletAnchors } from "./floor-pallets";
export type Delivery={customer:string;destination:string;stop:number};
export type DeliveryMap=Record<string,Delivery>;
export type PathIssue={id:string;phase:"load"|"unload";reason:"door"|"blocked"|"support"|"unassigned"|"mixed-stop"|"search";obstacles:string[]};
const EPS=.0001;
function corridor(a:PlacedBox,b:PlacedBox){return a.x>=b.x+b.dx-EPS&&a.y<b.y+b.dy-EPS&&b.y<a.y+a.dy-EPS&&a.z<b.z+b.dz-EPS&&b.z<a.z+a.dz-EPS;}
/** Door centered over the usable base. At the final Y/Z, straight motion is the ONLY tested path. */
function throughDoor(b:PlacedBox,plan:PackingResult){const lo=doorLeft(plan.container),hi=lo+plan.container.doorWidth-2*plan.clearance;return b.y>=lo-EPS&&b.y+b.dy<=hi+EPS&&b.z+b.dz<=plan.container.doorHeight-plan.clearance+EPS;}
// Limit the expanded automatic review to ordinary direct carton loads.
// Equipment routes, exclusion regions and non-planar shapes retain their existing budget.
function plainCartons(plan:PackingResult){
  return plan.workflow==="direct"&&!plan.palletization&&!plan.pallets?.length&&!plan.floorPallets&&
    !plan.dimensionScenario&&!plan.container.exclusions?.length&&plan.placements.every(b=>{
      const d=plan.cargoDetails?.[b.productId];
      return !b.supportOnly&&!b.nestedDepth&&!b.palletIds?.length&&!d?.solidModel&&!d?.longSupport&&
        !d?.protectionGap&&(!d?.cargoShape||d.cargoShape==="box")&&(!d?.cargoType||d.cargoType==="carton");
    });
}
export const DIRECT_CARTON_REVIEW_LIMIT=650;
export function accessReviewLimit(plan:PackingResult){
  return !plan.accessConfig?.maneuver&&plainCartons(plan)?DIRECT_CARTON_REVIEW_LIMIT:240;
}

function onTop(a:PlacedBox,b:PlacedBox){
  return Math.abs(b.z+b.dz-a.z)<EPS&&a.x<b.x+b.dx-EPS&&b.x<a.x+a.dx-EPS&&
    a.y<b.y+b.dy-EPS&&b.y<a.y+a.dy-EPS;
}

// Within one stop remove blockers and all cartons above a base before the base.
// Retain the door-first tie break. Never change a stop to conceal a conflict.
function unloadAtStop(group:PlacedBox[],open:boolean){
  const after=group.map(()=>[] as number[]);
  const pending=group.map(()=>0);
  for(const [i,b] of group.entries()){
    for(const [j,a] of group.entries()){
      if(i===j||!(onTop(a,b)||(!open&&corridor(a,b))))continue;
      pending[i]++;
      after[j].push(i);
    }
  }
  const out:PlacedBox[]=[];
  while(out.length<group.length){
    const i=pending.indexOf(0);
    if(i<0)return group; // Preserve actual conflicts for the independent replay.
    out.push(group[i]);
    pending[i]=-1;
    for(const j of after[i])pending[j]--;
  }
  return out;
}
export function auditAccess(plan:PackingResult,delivery:DeliveryMap=plan.delivery??{},config:AccessConfig=plan.accessConfig??DEFAULT_ACCESS){
  const routes:Record<string,ManeuverRoute>={},issues:PathIssue[]=[],open=plan.container.loadingAccess==="open";
  const fixed=siteExclusionBoxes(plan.container,plan.clearance);
  // A prepared unit ID can also be an unrelated order-row ID. Only use
  // product IDs for carton stops and keep the derived pallet stops separate.
  const palletStops=new Map<string,number>();
  let items=plan.placements;
  if(plan.palletization){
    const ranks=new Map<string,number>(),contents=new Map<string,PlacedBox[]>();
    plan.placements.forEach((b,i)=>{
      ranks.set(b.id,i);
      for(const id of b.palletIds??[]){
        if(!ranks.has(id))ranks.set(id,i);
        const cargo=contents.get(id)??[];
        cargo.push(b);
        contents.set(id,cargo);
      }
    });
    const units=plan.pallets??[];
    items=palletAnchors(units).map((p,index)=>{
      const cargo=contents.get(p.id)??[];
      const values=cargo.map(b=>delivery[b.productId]?.stop??0);
      const numbers=new Set(values.filter(stop=>stop>0));
      if(numbers.size>1)issues.push({id:p.id,phase:"unload",reason:"mixed-stop",obstacles:cargo.map(b=>b.id)});
      if(values.length&&values.every(stop=>stop>0))palletStops.set(p.id,Math.min(...numbers));
      return {...p,...palletLoadEnvelope(units[index],cargo),weight:p.weight+cargo.reduce((n,b)=>n+b.weight,0)};
    }).concat(plan.placements.filter(b=>!b.palletIds?.length)).sort((a,b)=>(ranks.get(a.id)??0)-(ranks.get(b.id)??0));
  }
  const assigned=(b:PlacedBox)=>plan.palletization&&b.supportOnly?palletStops.get(b.id):delivery[b.productId]?.stop;
  const seen:PlacedBox[]=[...fixed,...(plan.palletization?[]:palletAnchors(plan.pallets??[]))];
  for(const b of items){if(!open){const obstacles=seen.filter(a=>corridor(a,b)).map(a=>a.id);if(!throughDoor(b,plan))issues.push({id:b.id,phase:"load",reason:"door",obstacles:[]});if(obstacles.length)issues.push({id:b.id,phase:"load",reason:"blocked",obstacles});}seen.push(b);}
  const ordinary=plainCartons(plan);
  // Whole units travel with their cargo. Check the order of their outer
  // envelopes, even when a direct manifest mixes pallet rows and cartons.
  // Do not infer planar contact for loose irregular shapes or pallet decks
  // that were placed separately as floor equipment.
  const rectangular=ordinary||((plan.workflow==="direct"||plan.palletization)&&
    !plan.floorPallets&&!plan.dimensionScenario&&!plan.container.exclusions?.length&&items.every(b=>{
      if(b.supportOnly)return !!plan.palletization;
      const d=plan.cargoDetails?.[b.productId];
      return !b.nestedDepth&&!b.palletIds?.length&&!d?.solidModel&&!d?.longSupport&&
        (!d?.cargoShape||d.cargoShape==="box")&&(!d?.cargoType||d.cargoType==="pallet"||d.cargoType==="carton");
    }));
  if(rectangular){
    // Imported snapshots can put a bridging carton before its final support.
    for(let i=0;i<items.length;i++){
      const b=items[i];
      if(!b.z)continue;
      const late:string[]=[];
      for(let j=i+1;j<items.length;j++)if(onTop(b,items[j]))late.push(items[j].id);
      if(late.length)issues.push({id:b.id,phase:"load",reason:"support",obstacles:late});
    }
  }
  const stop=(b:PlacedBox)=>assigned(b)||Infinity;
  const sorted=[...items].sort((a,b)=>stop(a)-stop(b)||b.x-a.x||b.z-a.z||b.y-a.y);
  const order:PlacedBox[]=[];
  for(let i=0;i<sorted.length;){
    let j=i+1;
    while(j<sorted.length&&stop(sorted[j])===stop(sorted[i]))j++;
    const group=sorted.slice(i,j);
    order.push(...(rectangular&&!config.maneuver&&group.length<=(ordinary?650:240)?unloadAtStop(group,open):group));
    i=j;
  }
  const remaining=new Set(order.map(b=>b.id));
  for(const b of order){
    if(!assigned(b))issues.push({id:b.id,phase:"unload",reason:"unassigned",obstacles:[]});
    const other=items.filter(a=>a.id!==b.id&&remaining.has(a.id));
    if(!open){const obstacles=[...fixed,...other].filter(a=>corridor(a,b)).map(a=>a.id);if(!throughDoor(b,plan))issues.push({id:b.id,phase:"unload",reason:"door",obstacles:[]});if(obstacles.length)issues.push({id:b.id,phase:"unload",reason:"blocked",obstacles});}
    const above=other.filter(a=>bodyContactArea(a,b,a.supportOnly?undefined:plan.cargoDetails?.[a.productId],b.supportOnly?undefined:plan.cargoDetails?.[b.productId])>EPS).map(a=>a.id);if(above.length)issues.push({id:b.id,phase:"unload",reason:"support",obstacles:above});
    remaining.delete(b.id);
  }
  if(config.maneuver&&!open){for(const [phase,sequence] of [["load",items],["unload",order]] as const){let context:PlacedBox[]=[...fixed,...(phase==='load'?(plan.palletization?[]:palletAnchors(plan.pallets??[])):[...items])];for(let i=0;i<sequence.length;i++){const b=sequence[i],others=context.filter(a=>a.id!==b.id),route=i<60?findManeuverRoute(b,others,plan,config):{status:'not-found' as const,steps:[],visited:0,distance:0,turns:0,maxLift:0,maxDrop:0};routes[`${phase}/${b.id}`]=phase==='load'&&route.status==='verified'?{...route,steps:[...route.steps].reverse()}:route;for(let n=issues.length-1;n>=0;n--)if(issues[n].id===b.id&&issues[n].phase===phase&&['door','blocked'].includes(issues[n].reason))issues.splice(n,1);if(route.status!=='verified')issues.push({id:b.id,phase,reason:'search',obstacles:others.filter(a=>corridor(a,b)).map(a=>a.id)});if(phase==='load')context.push(b);else context=context.filter(a=>a.id!==b.id);}}}
  // A missing stop must not displace a physical obstruction from a short display list.
  issues.sort((a,b)=>Number(a.reason==="unassigned")-Number(b.reason==="unassigned"));
  return {routes,issues,order,model:open?"open-access":config.maneuver?"bounded-maneuver":"straight-rear",complete:order.every(b=>!!assigned(b)),valid:issues.every(i=>i.reason==="unassigned")};
}
export function parseDelivery(value:unknown,productIds:Set<string>):DeliveryMap|undefined{
  if(value===undefined)return undefined;
  if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Invalid delivery settings");
  const map:DeliveryMap={};for(const [id,v] of Object.entries(value)){
    if(!productIds.has(id)||!v||typeof v!=="object")throw new Error("Invalid delivery SKU");
    const d=v as Delivery;if(typeof d.customer!=="string"||typeof d.destination!=="string"||d.customer.length>120||d.destination.length>120||!Number.isInteger(d.stop)||d.stop<0||d.stop>999)throw new Error("Invalid unload stop");
    map[id]={customer:d.customer,destination:d.destination,stop:d.stop};
  }return map;
}
