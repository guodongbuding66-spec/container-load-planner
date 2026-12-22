import { reviewPalletSpacing } from "./pallet-spacing";
import {inspectDeckSupports} from "./deck-support";
import {inspectAccessorySupports,hasAccessorySupports} from "./accessory-support";
import {accessoryInstallationPlan} from "./container-accessories";
import {inspectLongSupport,SUPPORT_ISSUES} from "./long-support";
import { accessReviewLimit, auditAccess, type PathIssue } from "./access";
import { bearingErrors, bearingLoads, bearingStatus } from "./bearing";
import { auditPackingResult, type ResultAudit } from "./result-audit";
import { computePlanFingerprint } from "./release-policy";
import type { PackingResult, ProductInput } from "./types";
import { MIXED_GAP_SCOPE, hasBlockingInternalCargoGap, hasBlockingWallVoid, screenedRearRecess, transportWallScreenDepths, TRANSPORT_WALL_VOID_REVIEW_MM, reviewTransportGaps, TRANSPORT_GAP_REVIEW_MM, type TransportGapReport } from "./transport-gaps";

export type ReviewState = "pass" | "fail" | "unverified" | "not-applicable";
export type ReviewCheck = {
  id: "data" | "geometry" | "bearing" | "path" | "securing";
  state: ReviewState;
  scope: [string, string];
  model: string;
  items: string[];
  pathIssues?: PathIssue[];
  cartonUnloadOrder?: string[];
};
export const REVIEW_TITLES: Record<ReviewCheck["id"], [string, string]> = {
  data: ["数据一致性", "Data consistency"], geometry: ["几何与放置约束", "Geometry and placement rules"],
  bearing: ["承重资料与静态上压", "Bearing data and static top load"], path: ["装卸路径", "Loading and unloading access"],
  securing: ["运输固定", "Transport securing"],
};
export const REVIEW_STATES: Record<ReviewState, [string, string]> = {
  pass: ["通过", "Passed"], fail: ["不通过", "Failed"], unverified: ["未核验", "Unverified"],
  "not-applicable": ["不适用", "Not applicable"],
};
export type PlanReview = {
  transportGaps?: TransportGapReport;
  palletSpacing?: ReturnType<typeof reviewPalletSpacing>;
  checks: ReviewCheck[];
  state: ReviewState;
  passed: number;
  failed: number;
  unverified: number;
  /** Bound plan fingerprint so stale/cross-plan reviews are detected (CF-218). */
  planFingerprint?: string | null;
};

export type SecuringMethod =
  | "lashing-straps"
  | "blocking-chocking"
  | "dunnage-airbags"
  | "anti-slip-mats"
  | "shoring-bars"
  | "twist-locks";

export const SECURING_METHODS: readonly { id: SecuringMethod; zh: string; en: string }[] = [
  { id: "lashing-straps", zh: "绑扎带 / 钢带", en: "Lashing straps / steel bands" },
  { id: "blocking-chocking", zh: "挡木 / 楔块", en: "Blocking & chocking timber" },
  { id: "dunnage-airbags", zh: "充气袋 / 填充气囊", en: "Dunnage airbags" },
  { id: "anti-slip-mats", zh: "防滑垫", en: "Anti-slip friction mats" },
  { id: "shoring-bars", zh: "支撑杆 / 顶杆", en: "Shoring / lock bars" },
  { id: "twist-locks", zh: "扭锁 / 角件固定", en: "Twist-locks / corner lashings" },
] as const;

const VALID_SECURING_METHODS = new Set<string>(SECURING_METHODS.map((m) => m.id));

/**
 * Auditable on-site transport securing review & sign-off record (CF-219).
 * Bound to an exact `planFingerprint` so any plan edit automatically revokes it.
 */
export type SignoffAuthorityLevel = "local-self-declaration" | "enterprise-authorized";

export interface SecuringConfirmation {
  planFingerprint: string;
  reviewerName: string;
  reviewerRole: string;
  methods: SecuringMethod[];
  ratedCapacityKg: number;
  standardRef: string;
  onSiteVerified: boolean;
  verifiedAt: string;
  /** Distinguishes local browser self-declaration from server-authenticated enterprise release (CF-229). */
  authorityLevel?: SignoffAuthorityLevel;
  /** Dynamic braking / acceleration lashing calculation is not verified by static rating entry alone. */
  dynamicSecuringVerified?: boolean;
  note?: string;
}

/**
 * Explicit on-site unloading sequence confirmation when a plan has no physical
 * path obstructions and only lacks multi-stop unload assignments (CF-219).
 */
export interface PathConfirmation {
  planFingerprint: string;
  reviewerName: string;
  singleStopDirectUnload: boolean;
  verifiedAt: string;
  note?: string;
}

export interface PlanReviewEvidence {
  securing?: SecuringConfirmation | null;
  path?: PathConfirmation | null;
}

export function validateSecuringConfirmation(
  confirmation: SecuringConfirmation | null | undefined,
  expectedFingerprint: string | null,
): { valid: boolean; reasonZh?: string; reasonEn?: string } {
  if (!confirmation || typeof confirmation !== "object") {
    return { valid: false, reasonZh: "未提交现场固定复核记录。", reasonEn: "No on-site securing confirmation provided." };
  }
  if (!expectedFingerprint || confirmation.planFingerprint !== expectedFingerprint) {
    return {
      valid: false,
      reasonZh: "固定复核记录与当前方案指纹不一致（方案已修改），需重新确认。",
      reasonEn: "Securing confirmation fingerprint does not match the current plan revision.",
    };
  }
  if (typeof confirmation.reviewerName !== "string" || confirmation.reviewerName.trim().length < 2) {
    return { valid: false, reasonZh: "请填写复核签核人姓名。", reasonEn: "Reviewer name is required." };
  }
  if (typeof confirmation.reviewerRole !== "string" || confirmation.reviewerRole.trim().length < 2) {
    return { valid: false, reasonZh: "请填写复核人岗位/权限。", reasonEn: "Reviewer role/authority is required." };
  }
  if (
    !Array.isArray(confirmation.methods) ||
    confirmation.methods.length === 0 ||
    confirmation.methods.some((m) => !VALID_SECURING_METHODS.has(m))
  ) {
    return { valid: false, reasonZh: "请至少选择一种有效的固定方式（绑扎/挡木/气袋等）。", reasonEn: "Select at least one valid securing method." };
  }
  if (!Number.isFinite(confirmation.ratedCapacityKg) || confirmation.ratedCapacityKg <= 0) {
    return { valid: false, reasonZh: "请填写大于 0 的固定件额定承载力（kg）。", reasonEn: "Rated securing capacity (kg) must be > 0." };
  }
  if (typeof confirmation.standardRef !== "string" || confirmation.standardRef.trim().length < 2) {
    return { valid: false, reasonZh: "请填写依据标准或作业规范（如 CTU Code / 企业装柜规范）。", reasonEn: "Reference standard or site SOP is required." };
  }
  if (confirmation.onSiteVerified !== true) {
    return {
      valid: false,
      reasonZh: "必须勾选确认：软件仅校验几何与静态载荷，现场固定施工与动态制动由签核人负责。",
      reasonEn: "On-site verification acknowledgment is required.",
    };
  }
  if (typeof confirmation.verifiedAt !== "string" || Number.isNaN(Date.parse(confirmation.verifiedAt))) {
    return { valid: false, reasonZh: "复核时间格式无效。", reasonEn: "Invalid verification timestamp." };
  }
  return { valid: true };
}

export function validatePathConfirmation(
  confirmation: PathConfirmation | null | undefined,
  expectedFingerprint: string | null,
): boolean {
  if (!confirmation || typeof confirmation !== "object") return false;
  if (!expectedFingerprint || confirmation.planFingerprint !== expectedFingerprint) return false;
  if (typeof confirmation.reviewerName !== "string" || confirmation.reviewerName.trim().length < 2) return false;
  if (confirmation.singleStopDirectUnload !== true) return false;
  if (typeof confirmation.verifiedAt !== "string" || Number.isNaN(Date.parse(confirmation.verifiedAt))) return false;
  return true;
}

/** Adapt existing validators on the complete snapshot; never infer field readiness from a valid geometry flag. */
export function reviewPlan(
  plan: PackingResult,
  products?: readonly ProductInput[],
  audit: ResultAudit = auditPackingResult(plan, products),
  evidence?: PlanReviewEvidence,
): PlanReview {
  const fingerprint = computePlanFingerprint(plan);
  const checks: ReviewCheck[] = [], empty = !plan.placements.length;
  const add = (check: ReviewCheck) => checks.push(check);
  const missingRequired = plan.mode==="mixed" && plan.workflow==="direct" && products?.length &&
    !products.some(p=>p.autoQuantity) ? plan.summaries.filter(row=>row.unloaded>0 &&
      products.some(p=>p.id===row.productId && p.mustLoad)) : [];
  const data = audit.checks.filter(c => c.id !== "strength");
  add({ id: "data", state: missingRequired.length || data.some(c => c.state === "fail") ? "fail" : data.some(c => c.state === "unverified") ? "unverified" : "pass",
    scope: ["完整箱位、清单、尺寸、数量、体积与包装自重；查看筛选不改变结论。", "Complete placements, manifest, dimensions, counts, volume and packaging tare; view filters do not change this review."],
    model: "auditPackingResult", items: [...data.filter(c => c.state !== "pass").flatMap(c => c.items.length ? c.items : [c.id]), ...missingRequired.map(row=>`mustLoadShortage:${row.sku}:${row.unloaded}`)] });
  add({ id: "geometry", state: !plan.validation.valid ? "fail" : empty || !audit.completeCoordinates ? "unverified" : "pass",
    scope: ["沿用方案的边界、碰撞、承托与载重校验；不代表实际尺寸或实机画面已验收。", "Uses the plan's bounds, collision, support and payload validation; actual dimensions and device rendering still need acceptance."],
    model: "plan.validation", items: plan.validation.errors });
  const strength = audit.checks.find(c => c.id === "strength");
  const errors = products ? bearingErrors(plan.placements, [...products]) : [];
  const loads = products ? bearingLoads(plan.placements, [...products]) : undefined;
  const unknown = products ? bearingStatus(plan.placements, [...products],loads).unknownIds : [];
  add({ id: "bearing", state: empty ? "not-applicable" : errors.length || strength?.state === "fail" ? "fail" : !products || unknown.length || strength?.state !== "pass" ? "unverified" : "pass",
    scope: ["按输入额定值检查静态垂直上压；木箱框架、柜底局部压力和运输动态载荷尚未核验。", "Checks static vertical top load against entered ratings; crate frames, local floor pressure and dynamic transport loads remain unverified."],
    model: "bearingErrors + bearingStatus + strength", items: [...errors, ...unknown, ...(strength?.state !== "pass" ? strength?.items ?? [] : []), ...(plan.pallets ?? []).filter(p => p.packaging && p.packaging.enclosure !== "none").map(p => p.id)] });
  if (empty || plan.workflow === "pallet-only") {
    add({ id: "path", state: "not-applicable", scope: ["当前方案没有入柜装卸任务。", "This plan has no vehicle loading or unloading task."], model: "no-vehicle-task", items: [] });
  } else if (!audit.completeCoordinates) {
    add({ id: "path", state: "unverified", scope: ["缺少完整箱位，无法核验全部装卸路径。", "Incomplete coordinates prevent a complete access review."], model: "incomplete-coordinates", items: [] });
  } else if ((plan.palletization ? (plan.pallets?.length ?? 0)+plan.placements.filter(b=>!b.palletIds?.length).length : plan.placements.length) > accessReviewLimit(plan)) {
    add({ id: "path", state: "unverified", scope: [`装载单元超过自动路径复核上限（${accessReviewLimit(plan)} 件），尚未核验完整装卸任务。`, `Load exceeds the automatic path review limit (${accessReviewLimit(plan)} units). Handling remains unverified.`], model: "review-budget", items: [] });
  } else {
    const access = auditAccess(plan);
    const blocked = access.issues.filter(i => !["unassigned", "search"].includes(i.reason));
    const onlyUnassigned = blocked.length === 0 && !access.issues.some(i => i.reason === "search") && access.issues.length > 0 && access.issues.every(i => i.reason === "unassigned");
    const pathConfirmed = onlyUnassigned && validatePathConfirmation(evidence?.path, fingerprint);
    const directSummary = access.model==="straight-rear"&&accessReviewLimit(plan)===650;
    const loadProblems=access.issues.filter(i=>i.phase==="load").length;
    const unloadProblems=blocked.filter(i=>i.phase==="unload").length;
    const missing=access.issues.filter(i=>i.reason==="unassigned").length;
    const pathState: ReviewState = blocked.length ? "fail" : pathConfirmed ? "pass" : !access.complete || access.issues.some(i => i.reason === "search") ? "unverified" : "pass";
    add({ id: "path", state: pathState,
      scope: pathConfirmed
        ? ["直线后门几何通道无阻挡；单站整柜卸货顺序已由现场复核人确认并绑定当前方案指纹。", "Straight rear-door geometric path is clear; single-stop unloading order confirmed by site reviewer for this plan fingerprint."]
        : directSummary ? [
          `已逐箱检查 ${plan.placements.length} 箱的直线过门、前方遮挡和承托顺序。装入冲突 ${loadProblems} 处，卸出冲突 ${unloadProblems} 处，${missing} 箱未填站次。未模拟人员和设备，具体装卸操作由现场安排。`,
          `Checked straight door passage, blockers and support order for ${plan.placements.length} cartons. Load conflicts ${loadProblems}, unload conflicts ${unloadProblems}, unassigned cartons ${missing}. People and equipment are excluded.`]
        : access.model === "bounded-maneuver"
          ? ["有限搜索的货物包络通道；未找到路径不等于绝对不可装。具体装卸操作由现场安排。", "Bounded cargo-envelope access search; no route found does not prove impossibility. On-site teams arrange the actual loading operations."]
          : access.model === "open-access"
            ? ["检查开放装载面及卸货支撑顺序；具体装卸操作由现场安排。", "Checks open loading access and unloading support order; on-site teams arrange actual loading operations."]
            : ["检查货物最终位置直线通过后门及卸货支撑顺序；具体装卸操作由现场安排。", "Checks straight rear-door cargo travel at the final position and unloading support order; on-site teams arrange actual loading operations."],
      model: pathConfirmed ? `${access.model} + site-unload-confirmation` : access.model,
      ...(directSummary?{cartonUnloadOrder:access.order.map(b=>b.id)}:{}),
      pathIssues: pathConfirmed ? [] : access.issues,
      items: pathConfirmed
        ? [`confirmed-by:${evidence!.path!.reviewerName.trim()}`, `verifiedAt:${evidence!.path!.verifiedAt}`]
        : access.issues.map(i => `${i.phase}/${i.id}: ${i.reason}${i.obstacles.length ? " (" + i.obstacles.join(", ") + ")" : ""}`) });
  }
  const securingValidation = validateSecuringConfirmation(evidence?.securing, fingerprint);
  const transportGaps = audit.completeCoordinates ? reviewTransportGaps(plan,loads?{loads,unknown:unknown.length}:undefined) : undefined;
  if (empty || plan.workflow === "pallet-only") {
    add({ id: "securing", state: "not-applicable", scope: ["当前方案无车辆运输固定任务。", "No vehicle transport securing task applies."], model: "not-applicable", items: [] });
  } else if(transportGaps?.incompleteReason==="mixed-geometry"){
    add({id:"securing",state:"unverified",model:"mixed-geometry-gap-review",items:[],scope:MIXED_GAP_SCOPE});
  } else if (transportGaps?.incompleteReason) {
    add({id:"securing",state:"unverified",model:"incomplete-transport-gap-scan",items:[transportGaps.incompleteReason],scope:[
      "空隙扫描未完成，不能排除危险空隙。当前仅限草稿；需完成复核后重新评估。",
      "The gap scan did not finish and cannot rule out large voids. This is draft-only until review is complete.",
    ]});
  } else if (hasBlockingInternalCargoGap(transportGaps)) {
    const largest = transportGaps!.largestInternalMm;
    add({id:"securing",state:"fail",model:"blocking-internal-cargo-gap",items:[`largestInternalMm:${largest}`,`maxCumulativeMm:${transportGaps!.maxCumulativeMm}`,`screenMm:${TRANSPORT_GAP_REVIEW_MM}`],scope:[
      "货组之间的单个空隙或同一水平路径的累计空隙达到系统拦截值。当前布置只可作为草稿；须重新排布并按新方案复核，不得用原有签核放行。",
      "A single gap between cargo groups or the total gaps along one horizontal path reach the product's blocking limit. This layout is draft-only. Repack and review the new layout; prior sign-off cannot clear this condition.",
    ]});
  } else if (hasBlockingWallVoid(transportGaps)) {
    const g=transportGaps!;
    const depths=transportWallScreenDepths(g);
    add({id:"securing",state:"fail",model:"blocking-wall-void",items:[`broadSideMm:${g.broadSideMm}`,`broadEndMm:${g.broadEndMm}`,`floorSideMm:${g.floorSideMm}`,`floorEndMm:${g.floorEndMm}`,`openPatchSideMm:${g.openPatchSideMm}`,`openPatchEndMm:${g.openPatchEndMm}`,`screenedSideMm:${depths.sideMm}`,`screenedEndMm:${depths.endMm}`,...(g.endBoundaries?[`rearScreenMethod:${screenedRearRecess(g.endBoundaries).method}`]:[]),`screenMm:${TRANSPORT_WALL_VOID_REVIEW_MM}`],scope:[
      "侧壁、固定柜头或伸入同高程货区的门端凹空达到拦截值。当前仅限草稿。整段门尾余量不能掩盖货区空隙，也不能替代实际固定或承重核验。",
      "A side wall, fixed head, or door-facing recess inside the cargo zone at the same height reaches the blocking limit. Draft only. A clear rear suffix cannot mask cargo-zone voids or substitute for restraint and bearing checks.",
    ]});
  } else if (securingValidation.valid && evidence?.securing) {
    const sc = evidence.securing;
    const authority: SignoffAuthorityLevel = sc.authorityLevel === "enterprise-authorized" ? "enterprise-authorized" : "local-self-declaration";
    const dynamicVerified = sc.dynamicSecuringVerified === true;
    const authorityLabelZh = authority === "enterprise-authorized" ? "企业服务端授权" : "本地现场自声明（非服务端身份认证）";
    const authorityLabelEn = authority === "enterprise-authorized" ? "Enterprise server-authorized" : "Local self-declaration (not server-authenticated)";
    const dynZh = dynamicVerified ? "动态制动已核验" : "动态制动/加速度固定力未核验（额定值 > 0 不等同于动态安全）";
    const dynEn = dynamicVerified ? "Dynamic braking verified" : "Dynamic braking/acceleration loads unverified (rated capacity > 0 does not prove dynamic safety)";
    add({
      id: "securing",
      state: "pass",
      scope: [
        `[${authorityLabelZh}] 已登记现场运输固定复核（签核人：${sc.reviewerName.trim()} / ${sc.reviewerRole.trim()}，额定值 ${sc.ratedCapacityKg} kg，依据 ${sc.standardRef.trim()}，绑定方案指纹 ${fingerprint}）。${dynZh}。`,
        `[${authorityLabelEn}] On-site transport securing review recorded (${sc.reviewerName.trim()} / ${sc.reviewerRole.trim()}, rated ${sc.ratedCapacityKg} kg, ref ${sc.standardRef.trim()}, bound to ${fingerprint}). ${dynEn}.`,
      ],
      model: `on-site-securing-signoff:${authority}`,
      items: [
        `authority:${authority}`,
        `dynamicSecuringVerified:${dynamicVerified ? "true" : "false"}`,
        `reviewer:${sc.reviewerName.trim()} (${sc.reviewerRole.trim()})`,
        `methods:${sc.methods.join("+")}`,
        `ratedCapacityKg:${sc.ratedCapacityKg}`,
        `standard:${sc.standardRef.trim()}`,
        `verifiedAt:${sc.verifiedAt}`,
      ],
    });
  } else {
    const largest = Math.round(transportGaps?.largestInternalMm ?? 0);
    const rear=Math.round(transportGaps?.endBoundaries?.clearRearMm??0);
    add({ id: "securing", state: "unverified", scope: largest
      ? [`发现最大箱间空隙 ${largest} mm。需复核填隙或固定方案及实际约束能力。`, `A gap of up to ${largest} mm was found between cartons. Verify gap filling or restraint and its effective capacity.`]
      : rear>0
        ? [`最靠门箱位至门平面的整段余量 ${rear} mm 单列。仍需现场确认挡木、绑扎或其他固定方式和实际约束能力。`,`The clear suffix from the rearmost carton to the door is ${rear} mm. On-site blocking, lashing or other restraints and their capacity still require verification.`]
        : ["需现场确认绑扎、挡木或其他固定方式及其能力。", "Confirm lashing, blocking or other restraints and their capacity on site."],
      model: transportGaps ? "box-face-gap-screen" : "not-modeled", items: [] });
  }
  if(plan.pallets?.some(p=>p.packaging&&p.packaging.enclosure!=="none")){
    const check=checks.find(c=>c.id==="bearing")!;
    check.scope=["箱体静态上压与木箱实际四角传力列均按当前录入额定值核对，资料缺失仍未核验；材料、连接件、柜底局部压力与运输动态载荷未核验。","Carton top loads and actual four-path crate columns use current entered ratings. Missing evidence stays unverified. Material, joints, local floor pressure and transport dynamics are unverified."];
  }
  if(plan.dimensionScenario?.proxyProductIds.length){
    const bearing=checks.find(c=>c.id==="bearing")!;
    if(bearing.state!=="fail")bearing.state="unverified";
    bearing.items=[...bearing.items,...plan.dimensionScenario.proxyProductIds];
    bearing.scope=["公差包络仅用于保守占位；真实接触面、防滚和承托未核验。","Tolerance proxies only reserve conservative space; actual contact faces, anti-roll and support remain unverified."];
  }
  if(plan.container.exclusions?.length){
    const geometry=checks.find(c=>c.id==="geometry")!;geometry.scope=hasAccessorySupports(plan.container)?[geometry.scope[0]+" 仅明确声明的落地实心支承件提供顶面接触，其余区域不承托。",geometry.scope[1]+" Only explicitly declared solid floor supports provide top-surface contact; other regions provide no support."]:[geometry.scope[0]+" 柜内障碍及禁占区参与同一校验，不提供承托。",geometry.scope[1]+" Site exclusions participate in the same validation and provide no support."];
    if(plan.container.loadingAccess==="open"&&plan.workflow!=="pallet-only"){
      const path=checks.find(c=>c.id==="path")!;if(path.state!=="fail")path.state="unverified";path.scope=["开放装载面的区域绕行尚未核验；具体装卸操作由现场安排。","Routing around site regions during open loading remains unverified; on-site teams arrange actual loading operations."];
    }
  }
  if(plan.container.exclusions?.some(z=>z.accessory)){
    const securing=checks.find(c=>c.id==="securing")!;
    if (securing.state !== "pass") {
      securing.scope=["已记录附件包络、计划重量与安装依赖；所有预留始终参与几何和路径检查。固定强度、安装可达、拆除动作和现场施工未核验。","Accessory envelopes, planned mass and installation dependencies are recorded. All reservations always constrain geometry and access. Securing strength, installation reach, removal and field work remain unverified."];
    }
    try{
      const accessoryRows = accessoryInstallationPlan(plan).map(row=>[row.region.id,...row.missingProductIds].join(" / "));
      if (securing.state === "pass") securing.items = [...securing.items, ...accessoryRows];
      else securing.items = accessoryRows;
    }catch{securing.state="fail";securing.scope=["附件安装依赖无效，请重新计算。","Accessory installation dependencies are invalid; recalculate."];securing.items=[];}
  }
  const supports=[...inspectAccessorySupports(plan,products),...inspectDeckSupports(plan,products)];
  if(supports.length){
    const bearing=checks.find(c=>c.id==="bearing")!;
    if(supports.some(r=>r.state==="fail"))bearing.state="fail";
    else if(supports.some(r=>r.state==="unverified")&&bearing.state!=="fail")bearing.state="unverified";
    bearing.model+=" + inspectAccessorySupports";
    bearing.scope=[bearing.scope[0]+" 落地及托内实心支承件按接触面积累计上方载荷；缺额定值或来源版本保持未核验。",bearing.scope[1]+" Floor and deck supports accumulate upper load by contact area; missing ratings or source/revision remain unverified."];
    bearing.items.push(...supports.filter(r=>r.state!=="pass").map(r=>`${r.id}: ${r.state}; ${(r.loadKg?.toFixed(2)??"—")} / ${r.limitKg??"unknown"} kg`));
  }
  const longSupport=inspectLongSupport(plan,products);
  if(longSupport.length){
    const bearing=checks.find(c=>c.id==="bearing")!;
    if(longSupport.some(r=>r.state==="fail"))bearing.state="fail";
    else if(bearing.state!=="fail")bearing.state="unverified";
    bearing.scope=[bearing.scope[0]+" 长条箱支承带、悬跨与悬挑使用同一几何校验；资料完整且适用时，求解和箱位采用拒绝明确不合格的位置。材料强度未核验。",bearing.scope[1]+" Long-carton bands, spans and overhangs share the same geometric check. Complete applicable evidence rejects known failures in packing and placement acceptance. Material strength is unverified."];
    bearing.model+=" + inspectLongSupport";
    bearing.items.push(...longSupport.filter(r=>r.state!=="pass").map(r=>`${r.id}: ${r.issues.map(i=>SUPPORT_ISSUES[i][1]).join("; ")}`));
  }
  const palletSpacing = audit.completeCoordinates ? reviewPalletSpacing(plan) : undefined;
  if (palletSpacing) {
    const check = checks.find(c => c.id === "securing")!;
    const {gaps, offsets, count, stacked} = palletSpacing;
    const largest = Math.round(gaps.largestInternalMm);
    const zh = gaps.complete ? `整托包络间最大空隙 ${largest} mm` : "整托空隙扫描未完成";
    const en = gaps.complete ? `Largest gap between pallet envelopes ${largest} mm` : "Incomplete pallet gap scan";
    const inset = offsets.length === count ? Math.round(offsets[0].insetMm) : undefined;
    const zhOffset = inset === undefined ? "货物重心资料不全" : `按箱体均匀分布估算，托上货物重心投影至托面边缘最近 ${inset} mm`;
    const enOffset = inset === undefined ? "Incomplete cargo mass data" : `Minimum projected cargo centre inset ${inset} mm assuming uniform cartons`;
    check.scope = [
      `${check.scope[0]} ${zh}，叠放 ${stacked} 托。${zhOffset}。包络相邻不保证接触，仍需复核实际支承与运输稳定性。`,
      `${check.scope[1]} ${en}, ${stacked} upper units. ${enOffset}. Adjacent envelopes do not prove contact. Check actual support and stability.`,
    ];
  }
  const passed = checks.filter(c => c.state === "pass").length, failed = checks.filter(c => c.state === "fail").length, unverified = checks.filter(c => c.state === "unverified").length;
  return { checks, state: failed ? "fail" : unverified ? "unverified" : "pass", passed, failed, unverified, planFingerprint: fingerprint, transportGaps, palletSpacing };
}
