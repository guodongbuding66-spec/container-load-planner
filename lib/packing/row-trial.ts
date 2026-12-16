import {auditAccess} from "./access";
import {auditPackingResult} from "./result-audit";
import {compareRows,shift,scan,improvesGapReport} from "./row-shifts";
import type {PackingResult} from "./types";
import {parseWorkspaceBackup,restoreWorkspacePlans,serializeWorkspaceBackup} from "./workspace-file";

export function supportsRowTrial(p:PackingResult) {
  return p.workflow==="direct" && !p.pallets?.length && !p.floorPallets && !p.palletization &&
    !p.deliveryIdentity && !p.accessConfig?.maneuver && !p.handlingTasks?.length &&
    !p.container.exclusions?.length && !p.container.engineering && !p.dimensionScenario &&
    p.container.loadingAccess!=="open" && p.validation.valid && p.placements.length<=650 &&
    p.placements.length>1 && p.placements.every(b=>{
      const d=p.cargoDetails?.[b.productId];
      return !b.nestedDepth&&!b.supportOnly&&!b.palletIds?.length&&!d?.longSupport&&!d?.solidModel&&
        !d?.protectionGap&&(!d?.cargoType||d.cargoType==="carton")&&(!d?.cargoShape||d.cargoShape==="box");
    });
}

const routeOK=(plan:PackingResult)=>auditAccess(plan).issues.every(i=>i.reason==="unassigned");

export function rowTrial(backup:string){
  const inputs=parseWorkspaceBackup(backup);
  const plan=restoreWorkspacePlans(backup,inputs);
  if(!plan||!supportsRowTrial(plan)||!routeOK(plan))throw Error("Unsupported plan or unresolved access conflict");
  const {attempts,candidates,boxes,before,original,doorMargin}=compareRows(plan);
  if(!before.complete)throw Error("Partial gap scan");
  for(const {s,balance} of candidates.slice(0,5)){
    const placements=shift(boxes,s);
    const copy=serializeWorkspaceBackup({...inputs,strategy:plan.strategy},plan.engineVersion,{...plan,placements}, {});
    try{
      const restored=restoreWorkspacePlans(copy,parseWorkspaceBackup(copy));
      if(!restored||!restored.validation.valid||!routeOK(restored)||auditPackingResult(restored,inputs.products).hasErrors)continue;
      const map=new Map(restored.placements.map(b=>[b.id,b]));
      if(map.size!==boxes.length||placements.some(b=>{
        const r=map.get(b.id);
        return !r||r.x!==b.x||r.y!==b.y||r.z!==b.z||r.orientation!==b.orientation||!!r.locked!==!!b.locked;
      }))continue;
      const after=scan(restored,restored.placements);
      if(!improvesGapReport(before,after))continue;
      return {attempts,change:{...s,copy,before,after,balance,original,originalMargin:doorMargin(boxes),margin:doorMargin(placements),
        moved:placements.filter((b,i)=>b!==boxes[i]).length}};
    }catch{ /* The original stays intact if a draft fails reimport. */ }
  }
  return {attempts,change:undefined};
}
