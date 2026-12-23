import {fieldGeometry} from "./manifest-site-field";
import {hasMachine,forkReplay,type SiteOptions,type SiteIssue,type SiteRequest} from "./manifest-site";
import {reflowManifest,type ReflowInput} from "./manifest-site-reflow";

export type ForkBatchInput=Omit<ReflowInput,"request">&{
  machine:SiteOptions;
  margins:Record<number,Pick<SiteRequest,"spacing"|"reserve"|"padding">>;
};
function fleetReport(plan:ForkBatchInput["plan"],machine:SiteOptions){
  const counts:Partial<Record<SiteIssue,number>>={};
  let units=0,flagged=0,depth=0;
  for(const [i,{plan:load}] of plan.result.loads.entries()){
    const geometry=fieldGeometry(load,plan.siteMeasured?.[i]??[]);
    depth+=load.container.length-2*load.clearance-Math.max(0,...geometry.placements.map(b=>b.x+b.dx));
    // IDs are local to the container. A load and unload warning for the
    // same unit counts once per issue, even when both legs are blocked.
    const byUnit=new Map<string,Set<SiteIssue>>();
    for(const phase of ["load","unload"] as const){
      for(const row of forkReplay(geometry,plan.unload[i],phase,machine)){
        const flags=byUnit.get(row.box.id)??new Set<SiteIssue>();
        for(const issue of row.issues)flags.add(issue);
        byUnit.set(row.box.id,flags);
      }
    }
    units+=byUnit.size;
    for(const issues of byUnit.values()){
      if(issues.size)flagged++;
      for(const issue of issues)counts[issue]=(counts[issue]??0)+1;
    }
  }
  return {counts,units,flagged,depth};
}

// This trial is available before any execution marks or locked steps.
// Each container retains its contents. The caller applies the transaction
// only after review, so a cancelled or failed worker cannot partly commit.
export function reflowBatch({sheet,plan,settings,machine,margins}:ForkBatchInput){
  if(!hasMachine(machine.forklift))return {status:"invalid"} as const;
  const before=fleetReport(plan,machine);
  let revised=plan;
  let moved=0,changed=0;
  for(const [selected,load] of plan.result.loads.entries()){
    if(!machine.all&&!load.plan.placements.some(b=>machine.palletIds.includes(b.productId)))continue;
    const values=margins[selected];
    const spacing=Math.max(settings.cargoGap??0,plan.automatic?.gap??0,values?.spacing??0);
    const request={selected,locked:0,spacing,padding:values?.padding,reserve:values?.reserve??0,machine};
    const trial=reflowManifest({sheet,plan:revised,settings,request});
    if(trial.status==="same")continue;
    if(trial.status!=="ok")return trial;
    moved+=trial.moved;
    changed++;
    revised=trial.plan;
  }
  const after=fleetReport(revised,machine);
  return {status:"ok",plan:revised,changed,moved,before,after} as const;
}
export type ForkBatchResult=ReturnType<typeof reflowBatch>;
