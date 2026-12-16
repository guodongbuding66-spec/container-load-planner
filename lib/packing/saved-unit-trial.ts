import {gapUnitInsertionValid,trySavedPallet} from "./fleet-gap-units";
import {parseWorkspaceBackup,restoreWorkspacePlans,serializeWorkspaceBackup} from "./workspace-file";
import {auditPackingResult} from "./result-audit";

import type {PackingRequest,PackingResult} from "./types";
import {MAX_VISIBLE_PLACEMENTS} from "./engine";

export type SavedTrialInput = {backup:string;id:string;secondId?:string;thirdId?:string;limit?:number};

// A non-spatial bound independent of the placement search and the user limit.
// Templates of a common specification consume the same stock. Repeating its
// lightest template gives an optimistic bound even when geometry forces a mix.
function bounds(source:PackingResult,units:ReturnType<typeof trySavedPallet>[]){
  const groups=new Map<string,{stock:number;weight:number}>();
  for(const u of units){
    const previous=groups.get(u.specId);
    if(!previous||previous.weight>u.unitWeight)groups.set(u.specId,{stock:Math.max(0,u.stock),weight:u.unitWeight});
  }
  const sorted=[...groups.values()].sort((a,b)=>a.weight-b.weight);
  const available=Math.max(0,source.palletBuild!.maxPallets-(source.pallets?.length??0));
  const stockBound=Math.min(available,sorted.reduce((s,g)=>s+g.stock,0));
  const budget=source.container.maxWeight-source.metrics.grossWeight;
  let mass=0,upper=0;
  for(const g of sorted){
    const n=Math.max(0,Math.min(g.stock,stockBound-upper,Math.floor((budget-mass+0.0001)/g.weight)));
    upper+=n;
    mass+=n*g.weight;
    if(n<g.stock||upper>=stockBound)break;
  }
  return {upper,stockBound};
}

function single(request:PackingRequest,source:PackingResult,id:string,limit?:number) {
  const r=trySavedPallet(request,source,id,limit);
  const {added,stock,payload,max}=r;
  const stop=limit!==undefined && added>=limit?"limit":
    added>=stock?"stock":added>=payload?"payload":added>=max?"capacity":"search";
  return {...r,stop,counts:[added],...bounds(source,[r])};
}

// A shared limit covers all selected templates. Each pass uses the actual remaining
// stock and payload, and the previous placements become fixed obstacles.
function combine(request:PackingRequest,source:PackingResult,ids:string[],limit?:number) {
  if(new Set(ids).size!==ids.length)throw Error("请选择不同的样板托 / Choose distinct pallets");
  const cap=limit??200;
  const first=ids.map(id=>single(request,source,id,limit));
  type Trial=typeof first[number];
  let best:Trial|undefined;
  function better(r:Trial,base:Trial){
    return r.added>base.added || (r.added===base.added &&
      (r.plan.placements.length>base.plan.placements.length ||
      (r.plan.placements.length===base.plan.placements.length && r.turned<base.turned)));
  }
  const consider=(r:Trial)=>{if(!best||better(r,best))best=r;};
  function extend(r:Trial,i:number) {
    if(r.added>=cap)return r;
    const more=single({...request,products:r.products},r.plan,ids[i],cap-r.added);
    const counts=[...r.counts];
    counts[i]+=more.added;
    return {...more,counts,added:r.added+more.added,turned:r.turned+more.turned};
  }
  // Stop only when neither pallet count, carton count nor turns can improve.
  const ceiling=Math.min(cap,request.palletBuild!.maxPallets-(source.pallets?.length??0),
    first.reduce((sum,r)=>sum+r.max,0),Math.max(...first.map(r=>r.payload)));
  const mostCartons=Math.max(...ids.map(id=>source.placements.filter(b=>b.palletIds?.includes(id)).length));
  const saturated=()=>best && best.added===ceiling && best.turned===0 &&
    best.plan.placements.length-source.placements.length===ceiling*mostCartons;
  const seed=(r:Trial,i:number)=>({...r,counts:ids.map((_,j)=>i===j?r.added:0)});
  first.forEach((r,i)=>consider(seed(r,i)));
  // Keep each pair as a baseline. For three templates, also try the unused
  // one after the best pair, preserving physical insertion order throughout.
  for(let i=0;i<ids.length&&!saturated();i++)for(let j=i+1;j<ids.length&&!saturated();j++){
    let pairBest=seed(first[i],i);
    const record=(r:Trial)=>{
      consider(r);
      if(better(r,pairBest))pairBest=r;
    };
    record(seed(first[j],j));
    for(const [a,b] of [[i,j],[j,i]]){
      if(saturated())break;
      const start=seed(first[a],a);
      if(!start.added)continue;
      const both=extend(start,b);
      record(both);
      if(ids.length===3&&!saturated())consider(extend(both,3-i-j));
      if(start.added>1 && first[b].added){
        const n=start.added;
        const splits=n<=6?Array.from({length:n-1},(_,k)=>k+1):
          [1,Math.floor(n/4),Math.floor(n/2),Math.floor(3*n/4),n-1];
        for(const k of new Set(splits)){
          if(saturated())break;
          const prefix=seed(single(request,source,ids[a],k),a);
          record(extend(extend(prefix,b),a));
        }
      }
    }
    if(ids.length===3&&!saturated())consider(extend(pairBest,3-i-j));
  }
  const result=best!;
  const {plan,products,added}=result;
  if(!gapUnitInsertionValid(source,plan,products))
    throw Error("混合补托路径未通过复核 / Mixed insertion check failed");
  const residual=ids.map(id=>trySavedPallet({...request,products},plan,id,0));
  const available=residual.filter(t=>t.stock>0);
  const stop=added===limit?"limit":!available.length?"stock":available.every(t=>t.payload<=0)?"payload":
    (plan.pallets?.length??0)>=200||plan.placements.length>=MAX_VISIBLE_PLACEMENTS?"capacity":"search";
  // Do not report a single template's stock or payload count for a mixed load.
  return {...result,stock:undefined,payload:undefined,stop,...bounds(source,first)};
}

export function simulateSavedUnits({backup,id,secondId,thirdId,limit}:SavedTrialInput) {
  const inputs=parseWorkspaceBackup(backup);
  const source=restoreWorkspacePlans(backup,inputs);
  if (!source || !source.palletBuild || source.workflow!=="palletized")
    throw Error("原方案缺少托盘坐标 / Missing saved pallet positions");
  const request:PackingRequest={
    mode:source.mode,workflow:source.workflow,strategy:source.strategy,container:source.container,
    clearance:source.clearance,palletBuild:source.palletBuild,products:inputs.products,
    practicalTargetUtilization:inputs.practicalTargetPercent/100,loadingRules:inputs.loadingRules
  };
  if(thirdId!==undefined&&secondId===undefined)throw Error("请先选择第二样板 / Select a second template first");
  const result=secondId===undefined?single(request,source,id,limit):
    combine(request,source,thirdId===undefined?[id,secondId]:[id,secondId,thirdId],limit);
  const {added,plan,products,stock,payload,turned,stop,counts,upper,stockBound}=result;
  const cartons=plan.placements.length-source.placements.length;
  const remaining=plan.container.maxWeight-plan.metrics.grossWeight;
  let copy:string|undefined;
  if (added) {
    // Coordinates are authoritative in this independent draft. Never carry
    // over a preparation recipe sized to the old order, or its other strategy.
    copy=serializeWorkspaceBackup({...inputs,products,strategy:plan.strategy,
      preparedPalletLayout:undefined,palletBuild:plan.palletBuild},plan.engineVersion,plan);
    const recovered=restoreWorkspacePlans(copy,parseWorkspaceBackup(copy));
    if (!recovered || auditPackingResult(recovered,products).hasErrors)
      throw Error("副本回读未通过复核 / Draft failed its import checks");
  }
  return {added,cartons,remaining,upper,stockBound,total:plan.pallets?.length??0,stock,payload,copy,turned,stop,counts};
}
export type SavedTrial = ReturnType<typeof simulateSavedUnits>;
