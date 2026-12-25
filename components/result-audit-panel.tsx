"use client";
import { reviewItemText } from "../lib/packing/review-item-copy";
import { useWorkbenchUnits } from "./workbench-units";
import { localizedPdfReviewScope } from "../lib/packing/pdf-review-locales";
import { CartonSequence } from "./carton-sequence";
import { useState } from "react";
import type { ResultAudit, AuditCheckId } from "../lib/packing/result-audit";
import {
  REVIEW_STATES,
  REVIEW_TITLES,
  SECURING_METHODS,
  validateSecuringConfirmation,
  type PathConfirmation,
  type PlanReview,
  type PlanReviewEvidence,
  type SecuringConfirmation,
  type SecuringMethod,
} from "../lib/packing/plan-review";
import type { PathIssue } from "../lib/packing/access";
import type { PackingResult } from "../lib/packing/types";
import { SITE_EXCLUSION_PREFIX } from "../lib/packing/site-exclusions";
import {catalogName, getAppLanguage, tr, trText, useLanguage } from "./language";

const TITLES:Record<AuditCheckId,[string,string]>={
  records:["追踪标识","Tracking identifiers"],products:["产品与模型来源","Product and model provenance"],dimensions:["尺寸与坐标边界","Dimensions and position bounds"],quantities:["数量与订单","Counts and order"],weight:["货物与包装重量","Cargo and packaging mass"],volume:["体积与包装预留","Volume and packaging reservation"],capacity:["利用率统计基准","Utilization denominators"],packaging:["包装结构与整托归属","Packaging and unit membership"],kits:["套装完整性","Kit completeness"],strength:["承重资料完整性","Bearing-data completeness"],engineering:["地板载荷与配重","Floor load and balance"]
};
const ACCESS_REASONS: Record<PathIssue["reason"],[string,string]> = {
  door:["最终箱位无法沿直线通过门洞","Cannot pass the door in a straight line at this position"],
  blocked:["通道有占挡","Travel path is blocked"],
  support:["仍承托上层货物","Cargo above still needs this support"],
  unassigned:["未填写卸货站次","Unload stop is missing"],
  "mixed-stop":["同一托货物分属多个卸货站","The pallet contains cargo for multiple unload stops"],
  search:["有限搜索未验证可行路径","The bounded search did not verify a route"],
};

export function PlanReviewPanel({report,plan,onLocate}:{report:PlanReview;plan?:PackingResult;onLocate?:(id:string)=>void}){
  useLanguage();
  const language=getAppLanguage();
  const units=useWorkbenchUnits();
  const path=report.checks.find(c=>c.id==="path");
  const displayChecks=report.checks.map(c=>{
    if(!c.cartonUnloadOrder||!c.pathIssues)return c;
    const conflicts=c.pathIssues.filter(i=>i.reason!=="unassigned");
    return {...c,pathIssues:conflicts,items:c.items.filter(i=>!i.endsWith(": unassigned"))};
  });
  const refs=new Map<string,{label:string;locatable:boolean}>();
  plan?.placements.forEach((box,index)=>{
    const name=`#${index+1}`;
    refs.set(box.id,{label:`${box.sku} · ${tr("箱","Carton")} ${name}`,locatable:true});
    refs.set(box.productId,{label:box.sku,locatable:false});
  });
  plan?.pallets?.forEach((pallet,index)=>refs.set(pallet.id,{label:`${tr("整托","Pallet")} ${index+1} · ${catalogName(pallet)}`,locatable:true}));
  plan?.container.exclusions?.forEach(row=>{
    const ref={label:row.name,locatable:false};
    refs.set(row.id,ref);refs.set(SITE_EXCLUSION_PREFIX+row.id,ref);
  });
  const showRef=(id:string)=>{
    const ref=refs.get(id) ?? (id.startsWith(SITE_EXCLUSION_PREFIX) ? refs.get(id.split("#")[0]) : undefined);
    if(ref?.locatable&&onLocate)return <button type="button" className="review-locate-button" onClick={()=>onLocate(id)} aria-label={`${tr("定位","Locate")} ${ref.label}`}>{ref.label}</button>;
    return ref?.label??trText(id);
  };
  return <details className={`result-audit ${report.failed?"has-errors":""}`} open={report.failed>0||undefined}>
    <summary><strong>{tr("方案复核", "Plan review")}</strong><span>{report.passed} {tr("项通过", "passed")} · {report.unverified} {tr("项未核验", "unverified")}{report.failed>0&&` · ${report.failed} ${tr("项不通过", "failed")}`}</span></summary>
    <p>{tr("按完整方案复核。通过仅适用于下列模型范围；未核验项仍需补充资料或现场确认。", "Reviews the complete plan. A pass applies only to the stated model scope; unverified checks need data or on-site confirmation.")}</p>
    <ul>{displayChecks.map(c=><li key={c.id} data-review-check={c.id} data-review-state={c.state}><div><strong>{tr(...REVIEW_TITLES[c.id])}</strong><span className={`audit-state ${c.state}`}>{tr(...REVIEW_STATES[c.state])}</span></div><p>{(language==="zh"||language==="en"?undefined:localizedPdfReviewScope(c.scope,language)) ?? tr(...c.scope)}</p>
      {c.pathIssues?.length ? <ol className="review-issue-list">{c.pathIssues.slice(0,8).map((issue,i)=><li key={`${issue.id}/${issue.phase}/${issue.reason}/${i}`}>
        {showRef(issue.id)} · {issue.phase==="load"?tr("装货","Loading"):tr("卸货","Unloading")} · {issue.phase==="load"&&issue.reason==="support"?tr("下方承托箱尚未装入","Supporting cartons are not in place yet"):tr(...ACCESS_REASONS[issue.reason])}
        {issue.obstacles.length>0&&<small>{tr("关联单元","Related units")} {issue.obstacles.slice(0,4).map((id,index)=><span key={id}>{index>0&&" · "}{showRef(id)}</span>)}{issue.obstacles.length>4&&` +${issue.obstacles.length-4}`}</small>}
      </li>)}</ol>:c.items.length>0&&<small>{c.items.slice(0,8).map((item,i)=><span key={i}>{i>0&&" · "}{reviewItemText(item,c.id,language,units) ?? (c.id==="data" && Object.hasOwn(TITLES,item) && !refs.has(item) ? tr(...TITLES[item as AuditCheckId]) : showRef(item))}</span>)}</small>}
      {c.items.length>8&&<small className="review-overflow-note">{tr("仅显示前 8 项","First 8 shown")} · {c.items.length} {tr("条","records")}</small>}
    </li>)}</ul>
    {plan&&path?.cartonUnloadOrder&&<CartonSequence key={report.planFingerprint} check={path} plan={plan} onLocate={onLocate}/>}
  </details>;
}

/**
 * Pre-release transport securing & site-unload review sign-off panel (CF-219).
 * Never disabled merely because formal release is not yet granted; bound to
 * the exact `planFingerprint` so any plan edit automatically revokes sign-off.
 */
export function SecuringReviewSignoffPanel({
  planFingerprint,
  report,
  evidence,
  onSave,
  onRevoke,
}: {
  planFingerprint: string | null;
  report: PlanReview;
  evidence?: PlanReviewEvidence;
  onSave: (next: PlanReviewEvidence) => void;
  onRevoke: () => void;
}) {
  useLanguage();
  const securingCheck = report.checks.find((c) => c.id === "securing");
  const pathCheck = report.checks.find((c) => c.id === "path");
  const needsPathConfirmation =
    pathCheck?.state === "unverified" &&
    Array.isArray(pathCheck.pathIssues) &&
    pathCheck.pathIssues.length > 0 &&
    pathCheck.pathIssues.every((i) => i.reason === "unassigned");

  const [reviewerName, setReviewerName] = useState(evidence?.securing?.reviewerName ?? "");
  const [reviewerRole, setReviewerRole] = useState(evidence?.securing?.reviewerRole ?? "");
  const [methods, setMethods] = useState<SecuringMethod[]>(evidence?.securing?.methods ?? []);
  const [ratedCapacityKg, setRatedCapacityKg] = useState(String(evidence?.securing?.ratedCapacityKg ?? ""));
  const [standardRef, setStandardRef] = useState(evidence?.securing?.standardRef ?? "");
  const [onSiteVerified, setOnSiteVerified] = useState(Boolean(evidence?.securing?.onSiteVerified));
  const [confirmSingleStop, setConfirmSingleStop] = useState(Boolean(evidence?.path?.singleStopDirectUnload));
  const [note, setNote] = useState(evidence?.securing?.note ?? "");
  const [error, setError] = useState("");

  if (!planFingerprint || securingCheck?.state === "not-applicable") return null;

  const isSignedForCurrent =
    Boolean(evidence?.securing) &&
    validateSecuringConfirmation(evidence?.securing, planFingerprint).valid;

  const toggleMethod = (id: SecuringMethod) => {
    setMethods((prev) => (prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    const securing: SecuringConfirmation = {
      planFingerprint,
      reviewerName: reviewerName.trim(),
      reviewerRole: reviewerRole.trim(),
      methods,
      ratedCapacityKg: Number(ratedCapacityKg),
      standardRef: standardRef.trim(),
      onSiteVerified,
      verifiedAt: now,
      authorityLevel: "local-self-declaration",
      dynamicSecuringVerified: false,
      note: note.trim() || undefined,
    };
    const check = validateSecuringConfirmation(securing, planFingerprint);
    if (!check.valid) {
      setError(tr(check.reasonZh ?? "复核信息不完整", check.reasonEn ?? "Incomplete review fields"));
      return;
    }
    const path: PathConfirmation | undefined =
      confirmSingleStop
        ? {
            planFingerprint,
            reviewerName: reviewerName.trim(),
            singleStopDirectUnload: true,
            verifiedAt: now,
            note: note.trim() || undefined,
          }
        : evidence?.path && evidence.path.planFingerprint === planFingerprint
          ? evidence.path
          : undefined;
    setError("");
    onSave({ securing, path });
  };

  return (
    <details
      className="result-audit securing-review"
      data-testid="securing-review-signoff" data-authority-level="local-self-declaration"
      open={!isSignedForCurrent || undefined}
    >
      <summary>
        <strong>{tr("运输固定与正式签发前置复核（CF-219）", "Pre-Release Securing & Site Review Sign-Off")}</strong>
        <span className="audit-state unverified">
          {isSignedForCurrent ? tr("现场记录已登记 · 动态固定未核验", "Site Record Saved · Dynamic Securing Unverified") : tr("待现场复核签核", "Awaiting Site Sign-Off")}
        </span>
      </summary>
      <p style={{ fontSize: 12, opacity: 0.9 }}>
        {tr(
          "方案指纹 {0}。请按现场实际情况填写固定方式、额定值和复核人。系统只计算几何和静态上压。签发与扫码还需通过其他复核。修改方案后旧记录失效。", "Plan fingerprint {0}. Record actual restraints, ratings and reviewer. Only geometry and static loads are modeled. Release and Crew Share require additional checks. Editing the plan invalidates this record.", [planFingerprint],
        )}
      </p>
      <form onSubmit={handleSubmit} onChange={()=>setError("")} className="securing-form">
        <div className="securing-fields">
          <label className="securing-field">
            <span>{tr("复核签核人姓名 *", "Reviewer Name *")}</span>
            <input
              aria-required="true"
              data-testid="securing-reviewer-name"
              value={reviewerName}
              onChange={(e) => setReviewerName(e.target.value)}
              placeholder={tr("请输入签核人姓名", "Enter reviewer name")}
            />
          </label>
          <label className="securing-field">
            <span>{tr("岗位 / 授权角色 *", "Role / Authority *")}</span>
            <input
              aria-required="true"
              data-testid="securing-reviewer-role"
              value={reviewerRole}
              onChange={(e) => setReviewerRole(e.target.value)}
              placeholder={tr("填写实际岗位或授权角色", "Enter actual role or authority")}
            />
          </label>
          <label className="securing-field">
            <span>{tr("固定件额定承载力 (kg) *", "Rated Securing Capacity (kg) *")}</span>
            <input
              aria-required="true"
              data-testid="securing-rated-capacity"
              type="number"
              min={1}
              step="any"
              value={ratedCapacityKg}
              onChange={(e) => setRatedCapacityKg(e.target.value)}
              placeholder={tr("按现场固定件铭牌或文件填写", "Enter the documented site rating")}
            />
          </label>
          <label className="securing-field">
            <span>{tr("依据标准 / 作业规范 *", "Reference Standard / SOP *")}</span>
            <input
              aria-required="true"
              data-testid="securing-standard-ref"
              value={standardRef}
              onChange={(e) => setStandardRef(e.target.value)}
              placeholder={tr("填写现场采用的标准或作业规范", "Enter the standard or SOP actually used")}
            />
          </label>
        </div>

        <fieldset className="securing-methods">
          <legend style={{ fontSize: 12, fontWeight: 600 }}>{tr("已确认的现场固定方式（至少选 1 项）*", "Confirmed Securing Methods (select ≥ 1) *")}</legend>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {SECURING_METHODS.map((m) => (
              <label key={m.id} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                <input
                  type="checkbox"
                  data-testid={`securing-method-${m.id}`}
                  checked={methods.includes(m.id)}
                  onChange={() => toggleMethod(m.id)}
                />
                <span>{tr(m.zh, m.en)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {needsPathConfirmation && (
          <label style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 12 }}>
            <input
              type="checkbox"
              data-testid="securing-confirm-single-stop"
              checked={confirmSingleStop}
              onChange={(e) => setConfirmSingleStop(e.target.checked)}
            />
            <span>
              {tr(
                "确认本单为单站整柜卸货（直线后门通道无物理占挡，卸货顺序由现场统一安排）。",
                "Confirm single-stop container unloading (straight rear-door path has no physical obstruction; site team manages unloading order).",
              )}
            </span>
          </label>
        )}

        <label style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 12 }}>
          <input
            type="checkbox"
            data-testid="securing-onsite-verified"
            checked={onSiteVerified}
            onChange={(e) => setOnSiteVerified(e.target.checked)}
          />
          <span>
            {tr(
              "我已核对上述固定方案与额定值，并确认：软件仅核验几何与静态载荷，现场固定施工、材料强度与运输动态制动工况由签核人及现场团队负责。",
              "I confirm the securing plan & ratings above, acknowledging that software verifies geometry & static loads only and on-site installation & dynamic transport forces remain our responsibility.",
            )}
          </span>
        </label>

        <label className="securing-field">
          <span>{tr("现场补充备注（可选）", "Site Note (optional)")}</span>
          <textarea data-testid="securing-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr("填写现场实测信息或文件编号","Enter actual measurements or document references")} />
        </label>

        {error && (
          <p role="alert" style={{ color: "#b91c1c", fontSize: 12, margin: 0 }}>
            {error}
          </p>
        )}

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="button primary small" data-testid="securing-signoff-submit" onClick={handleSubmit}>
            {isSignedForCurrent ? tr("更新现场复核签核", "Update Site Sign-Off") : tr("登记现场复核记录", "Record Site Review")}
          </button>
          {isSignedForCurrent && (
            <button type="button" className="button ghost small" data-testid="securing-signoff-revoke" onClick={onRevoke}>
              {tr("撤销当前签核", "Revoke Sign-Off")}
            </button>
          )}
        </div>
      </form>
    </details>
  );
}

export function ResultAuditPanel({report}:{report:ResultAudit}){
  useLanguage();
  return <details className={`result-audit ${report.hasErrors?"has-errors":""}`} open={report.hasErrors||undefined}>
    <summary><strong>{tr("方案数据一致性","Plan data consistency")}</strong><span>{report.passed} {tr("项一致","passed")} · {report.unverified} {tr("项待复核","need review")}{report.failed>0&&` · ${report.failed} ${tr("项不一致","failed")}`}</span></summary>
    <p>{tr("按完整方案核对，播放、隐藏和剖切不改变结论。此报告核对数据一致性，不替代碰撞校验、实机画面验收或材料强度试验。","Checks use the complete plan; playback, hiding and sectioning do not change them. This report checks data consistency and does not replace collision validation, real-device visual testing or material-strength tests.")}</p>
    <ul>{report.checks.map(c=><li key={c.id} data-audit-check={c.id} data-audit-state={c.state}><div><strong>{tr(...TITLES[c.id])}</strong><span className={`audit-state ${c.state}`}>{c.state==="pass"?tr("一致","Passed"):c.state==="fail"?tr("不一致","Failed"):tr("待复核","Needs review")}</span></div><p>{tr(...c.message)}</p>{c.items.length>0&&<small>{c.items.join(" · ")}</small>}</li>)}</ul>
    {report.hasErrors&&<p role="alert">{tr("数据存在不一致，已暂停本页的方案导出。请重新计算，或修正原始资料后再生成方案。","Inconsistent data was found. Plan exports on this page are paused. Recalculate or correct the source data before generating a new plan.")}</p>}
  </details>;
}
