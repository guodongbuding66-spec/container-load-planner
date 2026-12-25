import type { ManifestPlan } from "./manifest-fleet";
import type { ManifestSheet } from "./business-manifest";
import { fieldSteps } from "./manifest-site-field";

export type Move = {
  cabinet: number; load: number; unload: number; stop: number; destination: string;
  row: number; sku: string; part: string; cartons: number; pallet: boolean;
  geometry: number[];
};
export type Route = { load: Move[]; unload: Move[]; cartons: number; type: string };
export type Dispatch = { routes: Route[]; missing: number; ready: boolean };

/** Count allocated units independently of the access review, which can skip large loads. */
export function unassignedHandlingUnits(plan:ManifestPlan){
  let total=0;
  for(const {plan:load} of plan.result.loads){
    for(const unit of load.placements)if(!load.delivery?.[unit.productId]?.stop)total++;
  }
  return total;
}

/** One identity per physical handling unit. The order is the access audit's
 * permutation, not a sort by SKU or stop that might remove supports first. */
export function buildDispatch(sheet: ManifestSheet, plan: ManifestPlan): Dispatch {
  const byId = new Map(sheet.rows.map(r=>[r.product.id,r]));
  const counts = new Map<string,number>();
  let missing=0;
  let ready=plan.result.complete && !!plan.result.loads.length && !plan.review.pathIssues &&
    !plan.review.pathUnverified && !plan.review.unassigned && !plan.result.remaining.some(r=>r.quantity!==0);
  const routes=plan.result.loads.map(({plan:p},index)=>{
    let last=0,cartons=0;
    if(!p.validation.valid || !p.placements.length) ready=false;
    const unload=fieldSteps(p,plan.unload[index]).map(({box:b,load,unload,stop}):Move=>{
      const r=byId.get(b.productId);
      if(!r)throw Error("row");
      const n=r.cartons/r.product.quantity;
      if(!Number.isInteger(n)||n<=0||!Number.isInteger(stop)||stop<1||stop>999||stop<last)ready=false;
      if(!stop)missing+=n;
      last=stop;
      counts.set(b.productId,(counts.get(b.productId)??0)+1);
      cartons+=n;
      return {cabinet:index+1,load,unload,stop,destination:r.product.orderLine?.destination??"",
        row:r.row,sku:b.sku,part:r.part,cartons:n,pallet:!!r.pallets,geometry:[b.x,b.y,b.z,b.dx,b.dy,b.dz,b.weight]};
    });
    return {type:p.container.id,unload,load:[...unload].sort((a,b)=>a.load-b.load),cartons};
  });
  if(sheet.rows.some(r=>counts.get(r.product.id)!==r.product.quantity)||
     routes.reduce((n,r)=>n+r.cartons,0)!==sheet.totals.cartons)ready=false;
  return {routes,missing,ready};
}

export function routeStops(route:Route){
  const stops=new Map<number,{cartons:number;first:number;last:number;names:Set<string>}>();
  for(const move of route.unload){
    const entry=stops.get(move.stop)??{cartons:0,first:move.unload,last:move.unload,names:new Set<string>()};
    entry.last=move.unload;
    entry.cartons+=move.cartons;
    if(move.destination)entry.names.add(move.destination);
    stops.set(move.stop,entry);
  }
  return [...stops.entries()];
}

export type ScanLog={version:1;trip:string;key:string;id:string;times:string[][]};
export function newLog(dispatch:Dispatch,trip:string,key:string,id:string):ScanLog {
  if(!dispatch.ready||!trip.trim()||trip.length>80||!key||typeof id!=="string"||!/^[A-F0-9]{16}$/.test(id))throw Error("dispatch");
  return {version:1,trip:trip.trim(),key,id,times:dispatch.routes.map(()=>[])};
}
export function readLog(raw:string,dispatch:Dispatch,trip:string,key:string){
  const log:ScanLog=JSON.parse(raw);
  const empty=newLog(dispatch,trip,key,log.id);
  if(log.version!==1||log.trip!==empty.trip||log.key!==key||!Array.isArray(log.times)||
    log.times.length!==dispatch.routes.length||log.times.some((a,i)=>!Array.isArray(a)||
      a.length>dispatch.routes[i].load.length*2||a.some(t=>typeof t!=="string"||new Date(t).toISOString()!==t)))throw Error("log");
  return {...empty,times:log.times};
}

/** The same label bundle can travel to separate container crews. Merge only
 * matching prefixes. Never invent an event or replace a longer local log. */
export function mergeLogs(local:ScanLog,incoming:ScanLog):ScanLog{
  if(local.trip!==incoming.trip||local.key!==incoming.key||local.id!==incoming.id||local.times.length!==incoming.times.length)throw Error("mismatch");
  const times=local.times.map((list,i)=>{
    const other=incoming.times[i];
    if(list.slice(0,other.length).some((at,n)=>at!==other[n]))throw Error("conflicting scans");
    return list.length>=other.length?list:other;
  });
  return {...local,times};
}
export function moveCode(id:string,m:Move){return "CF-"+id+"-"+m.cabinet+"-"+m.load;}
export function nextMove(route:Route,count:number){
  const phase=count<route.load.length?"load":"unload";
  const move=phase==="load"?route.load[count]:route.unload[count-route.load.length];
  return {phase,move} as const;
}
export function scanMove(dispatch:Dispatch,log:ScanLog,i:number,text:string,at:string){
  const route=dispatch.routes[i],count=log.times[i].length;
  const {phase,move}=nextMove(route,count);
  const code=text.trim().toUpperCase();
  if(!dispatch.ready||!move||code!==moveCode(log.id,move)){
    const prior=route.load.find(m=>moveCode(log.id,m)===code);
    const duplicate=prior&&(phase==="load"?prior.load<=count:prior.unload<=count-route.load.length);
    return {error:duplicate?"duplicate":"mismatch"} as const;
  }
  const times=log.times.map((row,j)=>i===j?[...row,at]:row);
  return {log:{...log,times},phase,move} as const;
}
export function undoMove(log:ScanLog,i:number){
  return {...log,times:log.times.map((row,j)=>i===j?row.slice(0,-1):row)};
}
export function checkedCartons(route:Route,times:string[]){
  const loaded=route.load.slice(0,times.length).reduce((n,r)=>n+r.cartons,0);
  const unloaded=route.unload.slice(0,Math.max(0,times.length-route.load.length)).reduce((n,r)=>n+r.cartons,0);
  return {loaded,unloaded};
}
