import type { PackingResult, ProductInput } from "./types";
import type { PlanReview } from "./plan-review";
import { computePlanFingerprint } from "./release-policy";

export function currentPlanReview(plan: PackingResult, review?: PlanReview) {
  return review?.planFingerprint && review.planFingerprint === computePlanFingerprint(plan) ? review : undefined;
}

/** Candidate lists can be a subset of the order or a completely separate catalog. */
export function gapFillBlock(plan: PackingResult, order?: readonly ProductInput[]) {
  const { loadedCount, requestedCount } = plan.metrics;
  const rows = new Map(plan.summaries.map(row => [row.productId, row]));
  const pending = Math.max(
    requestedCount - loadedCount,
    plan.summaries.reduce((n, r) => n + Math.max(0, r.unloaded, r.requested - r.loaded), 0),
    order?.reduce((n, p) => n + Math.max(0, p.quantity - (rows.get(p.id)?.loaded ?? 0)), 0) ?? 0,
  );
  if (pending > 0) return { reason: "pending", pending } as const;

  const counts = new Map<string, number>();
  for (const p of plan.placements) counts.set(p.productId, (counts.get(p.productId) ?? 0) + 1);
  if (!plan.validation.valid || !loadedCount || loadedCount !== requestedCount ||
    loadedCount !== plan.placements.length || rows.size !== plan.summaries.length ||
    plan.summaries.some(r => r.loaded !== r.requested || r.unloaded !== 0 || r.loaded !== (counts.get(r.productId) ?? 0)) ||
    plan.summaries.reduce((sum, r) => sum + r.loaded, 0) !== loadedCount ||
    plan.setSummaries.some(r => !r.requestQuantitiesAligned || r.unloadedSets > 0) ||
    (order && (order.some(p => (rows.get(p.id)?.requested ?? 0) !== p.quantity) ||
      order.reduce((sum, p) => sum + p.quantity, 0) !== requestedCount))) {
    return { reason: "review", pending: 0 } as const;
  }
  return null;
}

export function gapFillUiBlock(plan: PackingResult, order: readonly ProductInput[], disabled: boolean, review?: PlanReview) {
  const block = gapFillBlock(plan, order);
  if (block) return block;
  if (disabled || !review || review.failed || review.state === "fail" || review.checks.some(c => c.state === "fail")) {
    return { reason: "review", pending: 0 } as const;
  }
  return null;
}
