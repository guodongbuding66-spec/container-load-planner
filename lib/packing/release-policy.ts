import { MIXED_GAP_SCOPE, needsPartialCartonScreen, TRANSPORT_GAP_REVIEW_REVISION } from "./transport-gaps";
import type { PackingResult, ProductInput } from "./types";
import type { PlanReview, ReviewCheck, ReviewState } from "./plan-review";
import type { AuditCheck, AuditState, ResultAudit } from "./result-audit";

export type ReleaseTier = "blocked" | "draft-only" | "validated-with-remainder" | "formal-ready";
export type DraftStamp = "FORMAL_VALIDATED" | "DRAFT_REVIEW_FAILED" | "DRAFT_UNVERIFIED";

export interface ReleasePolicyEvaluation {
  tier: ReleaseTier;
  /** Draft / Quote / Backup export (PL draft with status stamp, JSON, CSV) */
  canExportDraft: boolean;
  /** Formal issue of an executable loading plan. */
  canFormalRelease: boolean;
  /** Whether layout itself is geometrically valid and loaded */
  layoutValid: boolean;
  /** Deterministic fingerprint bound to the evaluated plan snapshot (CF-218). */
  planFingerprint: string | null;
  /** Failed checks from planReview */
  failedReviewChecks: ReviewCheck[];
  /** Unverified checks from planReview */
  unverifiedReviewChecks: ReviewCheck[];
  /** Human-readable reason why formal release is blocked (if any) */
  formalBlockReasonZh?: string;
  formalBlockReasonEn?: string;
  /** Stamp label to embed into exports */
  draftStamp: DraftStamp;
}

export interface ReleaseExportStamp {
  draftStamp: DraftStamp;
  planFingerprint?: string | null;
  reasonZh?: string;
  reasonEn?: string;
}

const VALID_AUDIT_STATES = new Set<AuditState>(["pass", "fail", "unverified"]);
const VALID_REVIEW_STATES = new Set<ReviewState>(["pass", "fail", "unverified", "not-applicable"]);
const VALID_REVIEW_IDS = new Set<ReviewCheck["id"]>(["data", "geometry", "bearing", "path", "securing"]);
const REQUIRED_AUDIT_CHECK_IDS = ["records", "dimensions", "quantities", "weight", "volume", "capacity"] as const;
const REQUIRED_REVIEW_CHECK_IDS: readonly ReviewCheck["id"][] = ["data", "geometry", "bearing", "path", "securing"];

function fnv1aHexPair(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch ^ ((i & 0xff) + 1);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

/**
 * Deterministic plan revision fingerprint (CF-218 / CF-219).
 * Any change to container dimensions/exclusions, placements, pallets, metrics,
 * strategy, workflow, or product inputs changes this fingerprint and revokes
 * prior release sign-offs or stale evidence.
 */
export function computePlanFingerprint(
  plan: PackingResult | null | undefined,
  products?: readonly ProductInput[],
): string | null {
  if (!plan) return null;
  const payload = {
    transportGapReviewRevision: TRANSPORT_GAP_REVIEW_REVISION,
    id: plan.id,
    strategy: plan.strategy,
    workflow: plan.workflow ?? "direct",
    clearance: plan.clearance,
    container: {
      id: plan.container.id,
      category: plan.container.category ?? "",
      length: plan.container.length,
      width: plan.container.width,
      height: plan.container.height,
      doorWidth: plan.container.doorWidth,
      doorHeight: plan.container.doorHeight,
      maxWeight: plan.container.maxWeight,
      baseHeight: plan.container.baseHeight ?? 0,
      loadingAccess: plan.container.loadingAccess ?? "rear",
      rearDoorIdentification: plan.container.loadingAccess ?? (plan.container.category==="container"?"container-default":"unclassified"),
      rearDoorClearanceMm: plan.container.rearDoorClearanceMm ?? 0,
      exclusions: plan.container.exclusions ?? [],
      engineering: plan.container.engineering ?? null,
    },
    loadingRules: plan.loadingRules ?? null,
    palletization: plan.palletization ?? null,
    delivery: plan.delivery ?? null,
    dimensionScenario: plan.dimensionScenario ?? null,
    metrics: {
      loadedCount: plan.metrics.loadedCount,
      requestedCount: plan.metrics.requestedCount,
      grossWeight: plan.metrics.grossWeight,
      loadedVolume: plan.metrics.loadedVolume,
    },
    placements: plan.placements.map((b) => [
      b.id,
      b.productId,
      b.x,
      b.y,
      b.z,
      b.dx,
      b.dy,
      b.dz,
      b.orientation,
      b.weight,
      b.palletIds ?? [],
      b.locked ?? false,
      b.setCode ?? "",
      b.setNumber ?? 0,
    ]),
    pallets: (plan.pallets ?? []).map((p) => [
      p.id,
      p.x,
      p.y,
      p.z,
      p.dx,
      p.dy,
      p.dz,
      p.weight,
      p.maxLoad,
      p.orientation,
      p.packaging ?? null,
      // Preserve the old fingerprint for unmeasured plans, but bind measured loads
      // to their actual envelope, offsets, measurement source and date.
      ...(p.measuredEnvelope ? [p.measuredEnvelope] : []),
    ]),
    ...(products
      ? {
          products: products.map((p) => [
            p.id,
            p.sku,
            p.length,
            p.width,
            p.height,
            p.weight,
            p.quantity,
            p.setCode ?? "",
            p.stackable ?? true,
            p.maxStackLayers ?? null,
            p.maxTopLoadKg ?? null,
            p.rotationPolicy ?? "any",
            p.allowedOrientations ?? null,
          ]),
        }
      : {}),
  };
  return `cfp-${fnv1aHexPair(JSON.stringify(payload))}`;
}

export function formatReleaseStampLabel(stamp: DraftStamp, language: "zh" | "en" = "zh"): string {
  if (language === "en") {
    switch (stamp) {
      case "FORMAL_VALIDATED":
        return "FORMAL VALIDATED — Ready for Field Execution";
      case "DRAFT_REVIEW_FAILED":
        return "DRAFT — ENGINEERING REVIEW FAILED (Not for Formal Release)";
      case "DRAFT_UNVERIFIED":
        return "DRAFT — UNVERIFIED REVIEW / AUDIT (Not for Formal Release)";
    }
  }
  switch (stamp) {
    case "FORMAL_VALIDATED":
      return "正式签发件 · 工程复核与审计已通过";
    case "DRAFT_REVIEW_FAILED":
      return "草稿件（工程复核存在失败项，禁止作为现场正式执行依据）";
    case "DRAFT_UNVERIFIED":
      return "草稿件（工程复核或审计尚未完成核验，禁止正式签发）";
  }
}

interface AuditIntegrityCheck {
  ok: boolean;
  isFailure: boolean;
  reasonZh?: string;
  reasonEn?: string;
}

function validateAuditEvidence(audit: ResultAudit | null, currentFingerprint: string | null): AuditIntegrityCheck {
  if (!audit || typeof audit !== "object") {
    return {
      ok: false,
      isFailure: false,
      reasonZh: "缺少独立结果审计记录，禁止正式签发（仅允许带草稿标记导出）。",
      reasonEn: "Result audit data is missing. Fail-closed: draft export only; formal release is blocked.",
    };
  }
  if (!Array.isArray(audit.checks) || audit.checks.length === 0) {
    return {
      ok: false,
      isFailure: false,
      reasonZh: "独立结果审计检查项为空，禁止正式签发（仅允许带草稿标记导出）。",
      reasonEn: "Result audit checks are empty. Fail-closed: draft export only; formal release is blocked.",
    };
  }
  if (audit.completeCoordinates !== true) {
    return {
      ok: false,
      isFailure: false,
      reasonZh: "方案缺少完整坐标记录（completeCoordinates !== true），禁止正式签发。",
      reasonEn: "Incomplete coordinate audit (completeCoordinates !== true); formal release is blocked.",
    };
  }
  if (currentFingerprint) {
    if (typeof audit.planFingerprint !== "string" || !audit.planFingerprint.trim()) {
      return {
        ok: false,
        isFailure: false,
        reasonZh: "独立结果审计缺少当前方案指纹绑定，禁止正式签发。",
        reasonEn: "Result audit is missing planFingerprint binding; formal release is blocked.",
      };
    }
    if (audit.planFingerprint !== currentFingerprint) {
      return {
        ok: false,
        isFailure: false,
        reasonZh: "独立结果审计绑定的是旧版本或其他方案指纹，禁止跨方案复用。",
        reasonEn: "Result audit is bound to a different or stale plan fingerprint; cross-plan reuse is blocked.",
      };
    }
  }

  const seenIds = new Set<string>();
  let passed = 0;
  let failed = 0;
  let unverified = 0;
  for (const check of audit.checks as AuditCheck[]) {
    if (!check || typeof check !== "object" || typeof check.id !== "string" || !check.id.trim()) {
      return {
        ok: false,
        isFailure: true,
        reasonZh: "审计明细包含无效检查标识，已阻断正式签发。",
        reasonEn: "Result audit contains an invalid check identifier; formal release is blocked.",
      };
    }
    if (seenIds.has(check.id)) {
      return {
        ok: false,
        isFailure: true,
        reasonZh: `审计明细存在重复检查项（${check.id}），已阻断正式签发。`,
        reasonEn: `Result audit contains duplicate check ID (${check.id}); formal release is blocked.`,
      };
    }
    seenIds.add(check.id);
    if (!VALID_AUDIT_STATES.has(check.state)) {
      return {
        ok: false,
        isFailure: true,
        reasonZh: `审计检查项 ${check.id} 状态未知（${String(check.state)}），已阻断正式签发。`,
        reasonEn: `Result audit check ${check.id} has unknown state (${String(check.state)}); formal release is blocked.`,
      };
    }
    if (check.state === "pass") passed += 1;
    else if (check.state === "fail") failed += 1;
    else if (check.state === "unverified") unverified += 1;
  }

  const expectedHasErrors = failed > 0;
  const countMismatch =
    (typeof audit.failed === "number" && audit.failed !== failed) ||
    (typeof audit.passed === "number" && audit.passed !== passed) ||
    (typeof audit.unverified === "number" && audit.unverified !== unverified) ||
    audit.hasErrors !== expectedHasErrors;

  if (countMismatch || failed > 0 || (typeof audit.failed === "number" && audit.failed > 0) || audit.hasErrors) {
    return {
      ok: false,
      isFailure: true,
      reasonZh: countMismatch
        ? "审计摘要计数与逐项检查明细矛盾，已阻断正式签发。"
        : `独立结果审计存在 ${Math.max(1, failed)} 项失败，已阻断正式签发。`,
      reasonEn: countMismatch
        ? "Result audit summary counts disagree with itemized checks; formal release is blocked."
        : `Result audit has ${Math.max(1, failed)} failed check(s); formal release is blocked.`,
    };
  }

  if (unverified > 0 || passed === 0) {
    return {
      ok: false,
      isFailure: false,
      reasonZh: "独立结果审计存在未核验项或无有效通过项，仅允许带草稿标记导出。",
      reasonEn: "Result audit has unverified checks or zero passed checks; draft export only.",
    };
  }

  const missingRequired = REQUIRED_AUDIT_CHECK_IDS.filter((id) => !seenIds.has(id));
  if (missingRequired.length > 0) {
    return {
      ok: false,
      isFailure: false,
      reasonZh: `独立结果审计缺少必需检查项（${missingRequired.slice(0, 3).join(" / ")}），禁止正式签发。`,
      reasonEn: `Result audit is missing required check(s) (${missingRequired.slice(0, 3).join(" / ")}); formal release is blocked.`,
    };
  }

  return { ok: true, isFailure: false };
}

interface ReviewIntegrityCheck {
  ok: boolean;
  isFailure: boolean;
  reasonZh?: string;
  reasonEn?: string;
}

function validateReviewEvidence(review: PlanReview | null, currentFingerprint: string | null, plan: PackingResult | null): ReviewIntegrityCheck {
  if (!review || typeof review !== "object" || !Array.isArray(review.checks) || review.checks.length === 0) {
    return {
      ok: false,
      isFailure: false,
      reasonZh: "缺少工程复核检查项，禁止正式签发（仅允许带草稿标记导出）。",
      reasonEn: "Engineering review checks are missing. Fail-closed: draft export only; formal release is blocked.",
    };
  }

  const seenIds = new Set<string>();
  let passed = 0;
  let failed = 0;
  let unverified = 0;
  for (const check of review.checks) {
    if (!check || typeof check !== "object" || !VALID_REVIEW_IDS.has(check.id)) {
      return {
        ok: false,
        isFailure: true,
        reasonZh: `工程复核包含未知检查项（${String(check?.id)}），已阻断正式签发。`,
        reasonEn: `Engineering review contains unknown check ID (${String(check?.id)}); formal release is blocked.`,
      };
    }
    if (seenIds.has(check.id)) {
      return {
        ok: false,
        isFailure: true,
        reasonZh: `工程复核存在重复检查项（${check.id}），已阻断正式签发。`,
        reasonEn: `Engineering review contains duplicate check ID (${check.id}); formal release is blocked.`,
      };
    }
    seenIds.add(check.id);
    if (!VALID_REVIEW_STATES.has(check.state)) {
      return {
        ok: false,
        isFailure: true,
        reasonZh: `工程复核项 ${check.id} 状态未知（${String(check.state)}），已阻断正式签发。`,
        reasonEn: `Engineering review check ${check.id} has unknown state (${String(check.state)}); formal release is blocked.`,
      };
    }
    if (typeof check.model !== "string" || !check.model.trim()) {
      return {
        ok: false,
        isFailure: false,
        reasonZh: `工程复核项 ${check.id} 缺少来源模型声明，禁止正式签发。`,
        reasonEn: `Engineering review check ${check.id} is missing its model/source declaration; formal release is blocked.`,
      };
    }
    if (check.state === "pass") passed += 1;
    else if (check.state === "fail") failed += 1;
    else if (check.state === "unverified") unverified += 1;
  }

  const expectedState: ReviewState =
    failed > 0 ? "fail" : unverified > 0 ? "unverified" : passed > 0 ? "pass" : "not-applicable";

  const countMismatch =
    (typeof review.failed === "number" && review.failed !== failed) ||
    (typeof review.passed === "number" && review.passed !== passed) ||
    (typeof review.unverified === "number" && review.unverified !== unverified) ||
    review.state !== expectedState;

  if (countMismatch || failed > 0 || (typeof review.failed === "number" && review.failed > 0) || review.state === "fail") {
    return {
      ok: false,
      isFailure: true,
      reasonZh: countMismatch
        ? "工程复核摘要计数/状态与逐项明细矛盾，已阻断正式签发。"
        : `工程复核存在 ${Math.max(1, failed)} 项失败，可导出或分享带标记的草案。处理失败项后再正式签发。`,
      reasonEn: countMismatch
        ? "Engineering review summary counts/state disagree with itemized checks; formal release is blocked."
        : `Engineering review has ${Math.max(1, failed)} failed check(s). Export or share a marked draft. Resolve failed checks before formal release.`,
    };
  }

  if (currentFingerprint) {
    if (typeof review.planFingerprint !== "string" || !review.planFingerprint.trim()) {
      return {
        ok: false,
        isFailure: false,
        reasonZh: "工程复核证据缺少方案指纹绑定，禁止正式签发。",
        reasonEn: "Engineering review evidence is missing planFingerprint binding; formal release is blocked.",
      };
    }
    if (review.planFingerprint !== currentFingerprint) {
      return {
        ok: false,
        isFailure: false,
        reasonZh: "工程复核证据绑定的是旧版本或其他方案指纹，方案修改后旧签发资格已自动撤销。",
        reasonEn: "Engineering review evidence is bound to a different or stale plan fingerprint; formal release eligibility revoked.",
      };
    }
  }

  // Old mixed-shape reviews predate exact carton-ray checks. Neither current general
  // confirmations nor historic green evidence are a physical gap survey. This
  // gate changes new release eligibility, not issued plan IDs or QR bindings.
  if(plan && needsPartialCartonScreen(plan)){
    return {ok:false,isFailure:false,reasonZh:MIXED_GAP_SCOPE[0],reasonEn:MIXED_GAP_SCOPE[1]};
  }

  if (unverified > 0) {
    const names = review.checks
      .filter((c) => c.state === "unverified")
      .slice(0, 2)
      .map((c) => c.id)
      .join(" / ");
    return {
      ok: false,
      isFailure: false,
      reasonZh: `工程复核存在 ${unverified} 项未核验（${names}），可导出或分享带标记的草案。完成复核后再正式签发。`,
      reasonEn: `Engineering review has ${unverified} unverified check(s) (${names}). Export or share a marked draft. Complete review before formal release.`,
    };
  }

  if (passed === 0) {
    return {
      ok: false,
      isFailure: false,
      reasonZh: "工程复核全部为不适用（无任何通过项），禁止正式签发。",
      reasonEn: "Engineering review has zero passed checks (all not-applicable); formal release is blocked.",
    };
  }

  const requiresVehicleTask = Boolean(plan && plan.placements.length > 0 && plan.workflow !== "pallet-only");
  if (requiresVehicleTask) {
    const securingCheck = review.checks.find((c) => c.id === "securing");
    if (securingCheck && securingCheck.state === "not-applicable") {
      return {
        ok: false,
        isFailure: false,
        reasonZh: "普通集装箱/车辆入柜任务必须具备有效现场运输固定复核证据，禁止将运输固定标为不适用。",
        reasonEn: "Transport securing cannot be marked not-applicable on an ordinary container/vehicle loading plan.",
      };
    }
    const pathCheck = review.checks.find((c) => c.id === "path");
    if (pathCheck && pathCheck.state === "not-applicable") {
      return {
        ok: false,
        isFailure: false,
        reasonZh: "普通集装箱/车辆入柜任务必须完成装卸路径复核，禁止将装卸路径标为不适用。",
        reasonEn: "Loading/unloading path review cannot be marked not-applicable on an ordinary container/vehicle loading plan.",
      };
    }
  }

  const missingRequired = REQUIRED_REVIEW_CHECK_IDS.filter((id) => !seenIds.has(id));
  if (missingRequired.length > 0) {
    return {
      ok: false,
      isFailure: false,
      reasonZh: `工程复核缺少必需检查项（${missingRequired.slice(0, 3).join(" / ")}），禁止正式签发。`,
      reasonEn: `Engineering review is missing required check(s) (${missingRequired.slice(0, 3).join(" / ")}); formal release is blocked.`,
    };
  }

  return { ok: true, isFailure: false };
}

/**
 * Central release & export stratification policy (CF-215 / CF-217 / CF-218).
 * Strictly FAIL-CLOSED:
 * - Layout invalid / dirty / audit error: blocks both draft export and formal release.
 * - Recomputes and cross-checks audit and review summary counts against itemized checks,
 *   rejects empty/incomplete-coordinate/all-NA/duplicate-ID/unknown-state/stale-fingerprint evidence.
 * - Formal release (`FORMAL_VALIDATED`) is granted ONLY when both `resultAudit` and `planReview`
 *   are complete, consistent, fingerprint-matched, with >= 1 applicable passed checks and 0 failures/unverified.
 */
export function evaluateReleasePolicy(params: {
  result: PackingResult | null;
  resultAudit: ResultAudit | null;
  planReview: PlanReview | null;
  dirty: boolean;
  hasPendingDimensionChanges: boolean;
  importingOrder: boolean;
  expectedPlanFingerprint?: string | null;
}): ReleasePolicyEvaluation {
  const { result, resultAudit, planReview, dirty, hasPendingDimensionChanges, importingOrder, expectedPlanFingerprint } =
    params;

  const currentFingerprint = computePlanFingerprint(result);
  const reviewChecks = Array.isArray(planReview?.checks) ? planReview.checks : [];
  const failedReviewChecks = reviewChecks.filter((c) => c.state === "fail");
  const unverifiedReviewChecks = reviewChecks.filter((c) => c.state === "unverified");

  const auditHasHardError = Boolean(
    resultAudit?.hasErrors ||
      (typeof resultAudit?.failed === "number" && resultAudit.failed > 0) ||
      (Array.isArray(resultAudit?.checks) && resultAudit.checks.some((c) => c?.state === "fail")),
  );

  const layoutValid = Boolean(
    !importingOrder &&
      result &&
      result.validation.valid &&
      result.metrics.loadedCount > 0 &&
      !auditHasHardError &&
      !dirty &&
      !hasPendingDimensionChanges,
  );

  if (!layoutValid || !result) {
    return {
      tier: "blocked",
      canExportDraft: false,
      canFormalRelease: false,
      layoutValid: false,
      planFingerprint: currentFingerprint,
      failedReviewChecks,
      unverifiedReviewChecks,
      formalBlockReasonZh: importingOrder
        ? "订单正在导入，完成后可重新计算。"
        : !result
          ? "先计算装柜方案，即可打印或导出。"
          : dirty || hasPendingDimensionChanges
            ? "输入已修改，重新计算后可导出。"
            : "方案几何校验未通过或存在审计错误，禁止导出与签发。",
      formalBlockReasonEn: importingOrder
        ? "Wait for order import to finish."
        : !result
          ? "Calculate a load plan first."
          : dirty || hasPendingDimensionChanges
            ? "Recalculate after editing to export."
            : "Plan validation or audit failed; export and release are blocked.",
      draftStamp: "DRAFT_REVIEW_FAILED",
    };
  }

  if (expectedPlanFingerprint && currentFingerprint && expectedPlanFingerprint !== currentFingerprint) {
    return {
      tier: "draft-only",
      canExportDraft: true,
      canFormalRelease: false,
      layoutValid: true,
      planFingerprint: currentFingerprint,
      failedReviewChecks,
      unverifiedReviewChecks,
      formalBlockReasonZh: "方案指纹与签发预期不一致，修改后旧签发资格已撤销。",
      formalBlockReasonEn: "Plan fingerprint does not match expected revision; prior formal release revoked.",
      draftStamp: "DRAFT_UNVERIFIED",
    };
  }

  // If both audit and review are completely missing, provide combined message
  if (!resultAudit && (!planReview || reviewChecks.length === 0)) {
    return {
      tier: "draft-only",
      canExportDraft: true,
      canFormalRelease: false,
      layoutValid: true,
      planFingerprint: currentFingerprint,
      failedReviewChecks,
      unverifiedReviewChecks,
      formalBlockReasonZh: "缺少独立结果审计与工程复核记录，默认阻断正式签发（仅允许带草稿标记导出）。",
      formalBlockReasonEn:
        "Both result audit and engineering review are missing. Fail-closed: draft export only; formal release is blocked.",
      draftStamp: "DRAFT_UNVERIFIED",
    };
  }

  const reviewIntegrity = validateReviewEvidence(planReview, currentFingerprint, result);
  const auditIntegrity = validateAuditEvidence(resultAudit, currentFingerprint);

  // Surface review failures first if present
  if (!reviewIntegrity.ok && reviewIntegrity.isFailure) {
    return {
      tier: "draft-only",
      canExportDraft: true,
      canFormalRelease: false,
      layoutValid: true,
      planFingerprint: currentFingerprint,
      failedReviewChecks,
      unverifiedReviewChecks,
      formalBlockReasonZh: reviewIntegrity.reasonZh,
      formalBlockReasonEn: reviewIntegrity.reasonEn,
      draftStamp: "DRAFT_REVIEW_FAILED",
    };
  }

  if (!auditIntegrity.ok) {
    return {
      tier: "draft-only",
      canExportDraft: true,
      canFormalRelease: false,
      layoutValid: true,
      planFingerprint: currentFingerprint,
      failedReviewChecks,
      unverifiedReviewChecks,
      formalBlockReasonZh: auditIntegrity.reasonZh,
      formalBlockReasonEn: auditIntegrity.reasonEn,
      draftStamp: auditIntegrity.isFailure ? "DRAFT_REVIEW_FAILED" : "DRAFT_UNVERIFIED",
    };
  }

  if (!reviewIntegrity.ok) {
    return {
      tier: "draft-only",
      canExportDraft: true,
      canFormalRelease: false,
      layoutValid: true,
      planFingerprint: currentFingerprint,
      failedReviewChecks,
      unverifiedReviewChecks,
      formalBlockReasonZh: reviewIntegrity.reasonZh,
      formalBlockReasonEn: reviewIntegrity.reasonEn,
      draftStamp: "DRAFT_UNVERIFIED",
    };
  }

  const unloaded = Math.max(0, result.metrics.requestedCount - result.metrics.loadedCount);

  if (unloaded > 0) {
    return {
      tier: "validated-with-remainder",
      canExportDraft: true,
      canFormalRelease: true,
      layoutValid: true,
      planFingerprint: currentFingerprint,
      failedReviewChecks,
      unverifiedReviewChecks,
      draftStamp: "FORMAL_VALIDATED",
    };
  }

  return {
    tier: "formal-ready",
    canExportDraft: true,
    canFormalRelease: true,
    layoutValid: true,
    planFingerprint: currentFingerprint,
    failedReviewChecks,
    unverifiedReviewChecks,
    draftStamp: "FORMAL_VALIDATED",
  };
}
