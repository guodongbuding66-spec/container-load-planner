import {deliveryPlanSignature} from "./delivery-identity";
import {reviewPlan} from "./plan-review";
import {computePlanFingerprint, evaluateReleasePolicy} from "./release-policy";
import {auditPackingResult} from "./result-audit";
import type {PackingResult, ProductInput} from "./types";
import {parseWorkspaceBackup, restoreWorkspacePlans, serializeWorkspaceBackup, type WorkspaceInputs} from "./workspace-file";

/** A coordinate change invalidates any operator approval from the original revision. */
export function measuredRepackPolicy(candidate:PackingResult, products:ProductInput[]) {
  const resultAudit = auditPackingResult(candidate, products);
  const planReview = reviewPlan(candidate, products, resultAudit);
  return evaluateReleasePolicy({
    result:candidate, resultAudit, planReview,
    expectedPlanFingerprint:computePlanFingerprint(candidate),
    dirty:false, hasPendingDimensionChanges:false, importingOrder:false,
  });
}

export function canIssueMeasuredRepack(candidate:PackingResult, products:ProductInput[]): boolean {
  if (!candidate.pallets?.length || candidate.pallets.some(p => !p.measuredEnvelope)) return false;
  return measuredRepackPolicy(candidate,products).canFormalRelease;
}

/** A separate review file. Never export an issued ID, alternate plans or the original approval. */
export function measuredRepackDraft(
  inputs:WorkspaceInputs, engineVersion:string, candidate:PackingResult,
  labels?:Parameters<typeof serializeWorkspaceBackup>[4],
):string {
  const draft={...candidate, deliveryIdentity:undefined, strategyPlans:undefined, strategyComparison:undefined};
  const data=serializeWorkspaceBackup(inputs,engineVersion,draft,{},labels);
  const restored=restoreWorkspacePlans(data,parseWorkspaceBackup(data));
  if (!restored || restored.deliveryIdentity || !restored.pallets?.length ||
      restored.pallets.some(p=>!p.measuredEnvelope) ||
      deliveryPlanSignature(restored)!==deliveryPlanSignature(draft)) {
    throw Error("重排草稿校验失败。原方案已保留。 / Draft verification failed. The original plan is unchanged.");
  }
  return data;
}
