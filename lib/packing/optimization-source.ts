import { auditPackingResult } from "./result-audit";
import type { PackingRequest, PackingResult, ProductInput } from "./types";

/** Preserve the calculated workflow and every persisted physical constraint. */
export function optimizationRequestFromPlan(plan: PackingResult, products: readonly ProductInput[]): PackingRequest {
  if (plan.placements.some(b => b.locked) || plan.pallets?.some(p => p.locked)) {
    throw new Error("请先解锁箱位后再运行重新排布优化。 Unlock fixed positions before repacking.");
  }
  return {
    mode: plan.mode, workflow: plan.workflow, strategy: plan.strategy,
    container: plan.container, products: [...products], clearance: plan.clearance,
    palletBuild: plan.palletBuild, floorPallets: plan.floorPallets,
    loadingRules: plan.loadingRules, delivery: plan.delivery, accessConfig: plan.accessConfig,
    practicalTargetUtilization: plan.practicalTargetUtilization, singleCartonLimit: plan.singleCartonLimit,
  };
}

/** Called again at adoption, including manual-editor and analytics entry points. */
export function assertPlanAdoption(plan: PackingResult, products: readonly ProductInput[], activeWorkflow: PackingResult["workflow"]): void {
  if ((activeWorkflow === "palletized" || activeWorkflow === "pallet-only") && plan.workflow !== activeWorkflow) {
    throw new Error("方案装载方式与当前打托流程不一致，请重新计算。 Packing workflow differs; recalculate before applying.");
  }
  if (!plan.validation.valid || auditPackingResult(plan, products).hasErrors) {
    throw new Error("方案未通过独立复核，无法采用。 Plan failed independent review and cannot be applied.");
  }
}
