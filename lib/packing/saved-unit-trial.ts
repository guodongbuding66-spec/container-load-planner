import {gapUnitInsertionValid,trySavedPallet} from "./fleet-gap-units";
import {parseWorkspaceBackup,restoreWorkspacePlans,serializeWorkspaceBackup} from "./workspace-file";
import {auditPackingResult} from "./result-audit";

import type {PackingRequest,PackingResult} from "./types";
import {MAX_VISIBLE_PLACEMENTS} from "./engine";

export type SavedTrialInput = {backup:string;id:string;secondId?:string;limit?:number};

function single(request:PackingRequest,source:PackingResult,id:string,limit?:number) {
  const r=trySavedPallet(request,source,id,limit);
  const {added,stock,payload,max}=r;
  const stop=limit!==undefined && added>=limit?"limit":
    added>=stock?"stock":added>=payload?"payload":added>=max?"capacity":"search";
  return {...r,stop,counts:[added]};
}

// A shared limit covers both templates. Each pass uses the actual remaining
// stock and payload, and the previous placements become fixed obstacles.
function pair(request:PackingRequest,source:PackingResult,ids:[string,string],limit?:number) {
  if(ids[0]===ids[1])throw Error("请选择不同的样板托 / Select two different pallets");
  const cap=limit??200;
  const first=ids.map(id=>single(request,source,id,limit));
  type Trial=typeof first[number];
  let best:Trial|undefined;
  const consider=(r:Trial)=>{
    if(!best || r.added>best.added || (r.added===best.added &&
      (r.plan.placements.length>best.plan.placements.length ||
      (r.plan.placements.length===best.plan.placements.length && r.turned<best.turned)))) best=r;
  };
  function extend(r:Trial,i:number) {
    if(r.added>=cap)return r;
    const more=single({...request,products:r.products},r.plan,ids[i],cap-r.added);
    const counts=[...r.counts];
    counts[i]+=more.added;
    return {...more,counts,added:r.added+more.added,turned:r.turned+more.turned};
  }
  // Stop only when neither pallet count, carton count nor turns can improve.
  const ceiling=Math.min(cap,request.palletBuild!.maxPallets-(source.pallets?.length??0),
    first[0].max+first[1].max,Math.max(first[0].payload,first[1].payload));
  const mostCartons=Math.max(...ids.map(id=>source.placements.filter(b=>b.palletIds?.includes(id)).length));
  const saturated=()=>best && best.added===ceiling && best.turned===0 &&
    best.plan.placements.length-source.placements.length===ceiling*mostCartons;
  const seed=(r:Trial,i:number)=>({...r,counts:i?[0,r.added]:[r.added,0]});
  first.forEach((r,i)=>consider(seed(r,i)));
  for(const i of [0,1]){
    if(saturated())break;
    const start=seed(first[i],i);
    if(!start.added)continue;
    consider(extend(start,1-i));
    if(start.added>1 && first[1-i].added){
      // Filling a second lane too early may block its only exact fit.
      // Try every short prefix, then spread a bounded budget over large loads.
      const n=start.added;
      const splits=n<=6?Array.from({length:n-1},(_,k)=>k+1):
        [1,Math.floor(n/4),Math.floor(n/2),Math.floor(3*n/4),n-1];
      for(const k of new Set(splits)){
        if(saturated())break;
        const prefix=seed(single(request,source,ids[i],k),i);
        consider(extend(extend(prefix,1-i),i));
      }
    }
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
  return {...result,stock:undefined,payload:undefined,stop};
}

export function simulateSavedUnits({backup,id,secondId,limit}:SavedTrialInput) {
  const inputs=parseWorkspaceBackup(backup);
  const source=restoreWorkspacePlans(backup,inputs);
  if (!source || !source.palletBuild || source.workflow!=="palletized")
    throw Error("原方案缺少托盘坐标 / Missing saved pallet positions");
  const request:PackingRequest={
    mode:source.mode,workflow:source.workflow,strategy:source.strategy,container:source.container,
    clearance:source.clearance,palletBuild:source.palletBuild,products:inputs.products,
    practicalTargetUtilization:inputs.practicalTargetPercent/100,loadingRules:inputs.loadingRules
  };
  const result=secondId===undefined?single(request,source,id,limit):pair(request,source,[id,secondId],limit);
  const {added,plan,products,stock,payload,turned,stop,counts}=result;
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
  return {added,cartons,remaining,total:plan.pallets?.length??0,stock,payload,copy,turned,stop,counts};
}
export type SavedTrial = ReturnType<typeof simulateSavedUnits>;
