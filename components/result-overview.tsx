"use client";
import {Layers3,PackageOpen,ShieldCheck,Weight,ChevronRight} from 'lucide-react';
import {useDisplayMeasures} from "./workbench-units";
import {tr,useLanguage} from './language';
import {StatusBadge} from './ui/status-badge';
import {volumeBasisLabels} from "../lib/packing/ui-volume-basis";
import {viewportReviewLabels} from "../lib/packing/ui-viewport-review";
import {grossInteriorVolumeRatio,resultOverview,utilizationBar} from '../lib/packing/result-overview';
import type {PackingResult} from '../lib/packing/types';
import type {PlanReview} from '../lib/packing/plan-review';
import type {ReactNode} from 'react';
const n=(v:number,digits=0)=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:digits}):'—';
const pct=(v:number)=>utilizationBar(v)===null?'—':`${(v*100).toFixed(1)}%`;
// Keep measurement glyphs and neutral separators together in RTL text.
const ltr=(value:ReactNode)=><bdi dir="ltr">{value}</bdi>;
function Metric({icon,label,value,detail,ratio,tone='teal'}:{icon:ReactNode;label:string;value:ReactNode;detail:ReactNode;ratio?:number;tone?:string}){
 const bar=ratio===undefined?null:utilizationBar(ratio);
 return <article className={`metric-card tone-${tone}`}><div className="metric-icon" aria-hidden="true">{icon}</div><div className="overview-metric-copy"><span>{label}</span><strong>{value}</strong><small>{detail}</small>{bar!==null&&<div className="overview-utilization" data-overlimit={ratio!==undefined&&ratio>1} aria-hidden="true"><i style={{width:`${bar}%`}}/></div>}</div></article>;
}
type ReviewStatusProps = {plan:PackingResult;review:PlanReview|null;pending:boolean;auditError:boolean;onReview:()=>void};

function reviewPresentation(state:ReturnType<typeof resultOverview>['state']){
 const states={pending:[tr('尺寸待提交','Pending dimensions'),'warning'],fail:[tr('复核存在失败项','Review has failures'),'danger'],unknown:[tr('复核尚未生成','Review unavailable'),'warning'],empty:[tr('未装入货物','No cargo loaded'),'warning'],unverified:[tr('仍需复核','Review required'),'warning'],'not-applicable':[tr('无适用检查','No applicable checks'),'neutral'],pass:[tr('适用模型检查通过','Applicable model checks passed'),'success']} as const;
 return states[state];
}

/** Align the glanceable state above the viewport with the detailed engineering review. */
export function ViewportEngineeringReview({plan,review,pending,auditError,onReview}:ReviewStatusProps){
 const language=useLanguage();
 const [stateLabel,tone]=reviewPresentation(resultOverview(plan,review,pending,auditError).state);
 const [,engineeringLabel]=viewportReviewLabels(language);
 return <button type="button" className="viewport-engineering-review" data-testid="viewport-engineering-review" onClick={onReview}
   aria-label={`${tr("查看复核","View review")}: ${engineeringLabel} · ${stateLabel}`}
   title={tr('不替代现场安全验收','Not a field safety approval')}>
  <StatusBadge tone={tone==="success"?"neutral":tone}>{engineeringLabel} · {stateLabel}<ChevronRight size={12} aria-hidden="true"/></StatusBadge>
 </button>;
}
export function ResultOverview({plan,review,pending,auditError,onReview,onSummary,searching,cartonInfo}:ReviewStatusProps & {cartonInfo?:{count:number;detail:ReactNode};searching?:boolean;onSummary:()=>void}){
 const language=useLanguage();
 const {weight,weightUnit}=useDisplayMeasures();
 const info=resultOverview(plan,review,pending,auditError),m=plan.metrics;
 const [stateLabel,tone]=reviewPresentation(info.state);
 const grossInterior=grossInteriorVolumeRatio(plan);
 const [netLabel,grossLabel]=volumeBasisLabels[language];
 const approximation=info.volumeApproximate?'≈ ':'';
 const unit=info.unit==='set'?tr('套','sets'):tr('箱','cartons');
 const countLabel=info.quantityKind==='order'?tr('已装箱数','Loaded cartons'):info.quantityKind==='target'?tr('当前计划装载量','Current planned load'):tr('搜索所得装载量','Capacity found');
 const detail=info.quantityKind==='order'?<>{tr('订单需求','Order demand')} {ltr(n(m.requestedCount))} {tr('箱','cartons')}</>:info.unit==='set'?<>{ltr(n(m.loadedCount))} {tr('箱','cartons')} · {tr('完整套装','Complete kits')}</>:tr('当前坐标方案 · 非最优性证明','Current coordinates · not proof of optimality');
 return <section className="result-overview-shell" aria-label={tr('装载结果摘要','Load result summary')}>
  <div className="metrics-grid result-overview">
   <Metric icon={<PackageOpen size={20}/>} label={cartonInfo?tr('已装箱数','Loaded cartons'):countLabel} value={<>{ltr(n(cartonInfo?.count??info.quantity))} {cartonInfo?tr('箱','cartons'):unit}</>} detail={cartonInfo?.detail??detail}/>
   <Metric icon={<Layers3 size={20}/>} label={grossInterior===null?(info.volumeApproximate?tr('体积利用率（估算）','Volume utilization (estimated)'):tr('体积利用率','Volume utilization')):netLabel} value={ltr(`${approximation}${pct(m.volumeUtilization)}`)} detail={<>{ltr(`${approximation}${n(m.loadedVolume/1e9,2)} CBM`)}{grossInterior!==null&&<span className="metric-volume-basis"> · {grossLabel} {ltr(`${approximation}${pct(grossInterior)}`)}</span>}</>} ratio={m.volumeUtilization} tone="blue"/>
   <Metric icon={<Weight size={20}/>} label={tr('已装毛重','Loaded gross weight')} value={ltr(`${weight(m.grossWeight)} ${weightUnit}`)} detail={<>{tr('载重利用','Payload utilization')} {ltr(pct(m.weightUtilization))}</>} ratio={m.weightUtilization} tone="amber"/>
   <Metric icon={<ShieldCheck size={20}/>} label={tr('方案复核','Plan review')} value={review?<bdi dir="ltr">{n(review.passed)} / {n(review.checks.length-info.notApplicable)}</bdi>:'—'} detail={tr('通过 / 适用模型检查','Passed / applicable model checks')} tone={tone==='danger'?'red':tone==='success'?'teal':'amber'}/>
  </div>
  <div className="overview-review-strip">
   <StatusBadge tone={tone}>{stateLabel}</StatusBadge>
   {review&&<span className="overview-review-counts">{review.failed} {tr('失败','failed')} · {review.unverified} {tr('未核验','unverified')} · {info.notApplicable} {tr('不适用','N/A')}</span>}
   <span className="overview-scope">{tr('不替代现场安全验收','Not a field safety approval')}</span>
   <button type="button" className="button small" onClick={onReview}>{tr('查看复核','View review')}<ChevronRight size={14}/></button>
  </div>
  {searching ? <p role="status" className="overview-shortfall">{tr("正在继续搜索，当前为中间方案。","Search in progress. This is a provisional layout.")}</p> : !cartonInfo&&info.unmet!==null&&info.unmet>0&&<div className="overview-shortfall"><strong>{tr('订单尚有未装货物','Order has unloaded cargo')} · {ltr(n(info.unmet))} {tr('箱','cartons')}</strong><button type="button" className="button small" onClick={onSummary}>{tr('查看 SKU 明细','View SKU breakdown')}<ChevronRight size={14}/></button></div>}
 </section>;
}
