import {trySavedPallet} from "./fleet-gap-units";
import {parseWorkspaceBackup,restoreWorkspacePlans,serializeWorkspaceBackup} from "./workspace-file";
import {auditPackingResult} from "./result-audit";

export type SavedTrialInput = {backup:string;id:string;limit?:number};

export function simulateSavedUnits({backup,id,limit}:SavedTrialInput) {
  const inputs=parseWorkspaceBackup(backup);
  const source=restoreWorkspacePlans(backup,inputs);
  if (!source || !source.palletBuild || source.workflow!=="palletized")
    throw Error("原方案缺少托盘坐标 / Missing saved pallet positions");
  const result=trySavedPallet({
    mode:source.mode,workflow:source.workflow,strategy:source.strategy,container:source.container,
    clearance:source.clearance,palletBuild:source.palletBuild,products:inputs.products,
    practicalTargetUtilization:inputs.practicalTargetPercent/100,loadingRules:inputs.loadingRules
  },source,id,limit);
  const {added,plan,products,stock,payload,turned,max}=result;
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
  const stop=limit!==undefined && added>=limit?"limit":
    added>=stock?"stock":added>=payload?"payload":added>=max?"capacity":"search";
  return {added,cartons,remaining,total:plan.pallets?.length??0,stock,payload,copy,turned,stop};
}
export type SavedTrial = ReturnType<typeof simulateSavedUnits>;
