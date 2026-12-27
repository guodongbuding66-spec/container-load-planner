"use client";
import { deferredPanel } from "./deferred-panel";
import {useEffect,useMemo,useRef,useState,type ReactNode} from "react";
import {AlertTriangle,CheckCircle2,ChevronLeft,ChevronRight,Pause,Play} from "lucide-react";
import {tr,useLanguage} from "./language";
import {usePlanEditor} from "./use-plan-editor";
import {usePlanReview,useWorkbenchReleasePolicy} from "./use-plan-review";
import {WorkbenchTabs} from "./workbench-tabs";
import {ResultOverview,ViewportEngineeringReview} from "./result-overview";
import {PlanReviewPanel} from "./result-audit-panel";
import {SceneErrorBoundary} from "./scene-error-boundary";
import {PlanViews} from "./plan-views";
import {RemainingCapacity} from "./remaining-capacity";
import {useWorkbenchUnits} from "./workbench-units";
import {reportMeasures} from "../lib/packing/report-units";
import {viewportGeometryText} from "../lib/packing/ui-viewport-review";
import {auditPackingResult} from "../lib/packing/result-audit";
import {loadReviewCopy} from "../lib/packing/load-review-copy";
import {manifestCopy} from "../lib/packing/manifest-copy";
import {quantityUnit} from "../lib/packing/calculation-notice";
import {jointCopy} from "../lib/packing/joint-load-copy";
import {humanExportFilename} from "../lib/packing/export-locales";
import type {CameraView,CameraProjection} from "../lib/packing/camera-fit";
import type {PackingResult,ProductInput,PlacedBox} from "../lib/packing/types";
import css from "./fleet-workbench.module.css";

const ContainerScene=deferredPanel(()=>import("./container-scene").then(m=>m.ContainerScene),{
  sceneBoundary:true,
  loading:()=> <div className="scene-loading" role="status">{tr("计算中")}…</div>
});
type Direction="load"|"unload";
type Pane="view"|"review"|"optimize"|"exports";
export type FleetActions={
  products:ProductInput[];
  // Use the complete order before container splitting, never infer from customer text.
  demoOrder?:boolean;
  locked:boolean;
  lockedReason?:string;
  onApply:(value:PackingResult)=>boolean;
  onDraft:(value:boolean)=>void;
  optimize:()=>void;
  exportFleet:()=>void;
  canExport:boolean;
  metrics?:ReactNode;
  index:number;
};
type Props=FleetActions&{
  plan:PackingResult;
  palletIds?:ReadonlySet<string>;
  cartons?:(productId:string)=>number;
  // Each entry is one handling step. A prepared pallet can contain many cartons.
  ids:string[];
  unloadIds?:string[];
  direction:Direction;
  step:number;
  move:(mode:Direction,n:number)=>void;
  fallback:ReactNode;
  alerts?:ReactNode;
  notice?:ReactNode;
  children:ReactNode;
};
export function FleetWorkbench({plan,palletIds,cartons,products,demoOrder=false,ids,unloadIds,direction,step,move,
  onApply,onDraft,locked,lockedReason,metrics,optimize,exportFleet,canExport,index,fallback,alerts,notice,children}:Props){
  const lang=useLanguage(),r=loadReviewCopy(lang),t=manifestCopy(lang),j=jointCopy(lang);
  const measures=reportMeasures(useWorkbenchUnits());
  const [pane,setPane]=useState<Pane>("view");
  const [view,setView]=useState<CameraView>("perspective");
  const [projection,setProjection]=useState<CameraProjection>("perspective");
  const [revision,setRevision]=useState(0);
  const [playing,setPlaying]=useState(false),[speed,setSpeed]=useState(1);
  const [visible,setVisible]=useState(()=>new Set(plan.placements.map(b=>b.productId)));
  const [failed,setFailed]=useState(false);
  const locate=useRef<((id:string,step?:boolean)=>void)|null>(null);
  const host=useRef<HTMLDivElement>(null);
  const jump=useRef<HTMLDivElement>(null);
  const loading=step===0||direction==="load",unitIds=loading?ids:unloadIds??ids;
  const idOf=(b:PlacedBox)=>plan.palletization?b.palletIds?.[0]??b.id:b.id;
  const sequence=useMemo(()=>{
    if(loading||!unloadIds)return plan;
    const rank=new Map(unloadIds.map((v,i)=>[v,i]));
    // The scene clips a prefix. Reverse the actual unload order, preserving the
    // internal carton order of each handling unit. Do not rewrite the source.
    const id=(b:PlacedBox)=>(plan.palletization&&b.palletIds?.[0])||b.id;
    const placements=plan.placements.slice().sort((a,b)=>rank.get(id(b))!-rank.get(id(a))!);
    return {...plan,placements};
  },[plan,loading,unloadIds]);
  const count=ids.length,current=step===0?count:Math.max(0,step);
  const onBoard=step===0?count:step<0?0:loading?step:count-step+1;
  const ranks=new Set(loading?unitIds.slice(0,onBoard):unitIds.slice(count-onBoard));
  const visibleCount=step===0?sequence.placements.length:sequence.placements.filter(b=>ranks.has(idOf(b))).length;
  const selectedId=step>0?unitIds[step-1]:undefined;
  const editor=usePlanEditor(plan,products,locked||!plan.validation.valid||!loading,value=>{
    if(!onApply(value)){setFailed(true);return;}
    setFailed(false);setPlaying(false);onDraft(false);move("load",0);
  });
  const editing=editor.changed;
  useEffect(()=>{onDraft(editing);return()=>onDraft(false);},[editing,onDraft]);
  const draft=editing&&editor.plan?editor.plan:plan;
  const audit=useMemo(()=>auditPackingResult(draft,products),[draft,products]);
  const {report,pending,failed:reviewError}=usePlanReview(draft,products,audit,undefined);
  const policy=useWorkbenchReleasePolicy(draft,audit,report,false,editing,false);
  const shown=editing?draft:sequence;
  const shownCount=editing?draft.placements.length:visibleCount;
  const preview=shown.placements.slice(0,shownCount);
  const units=new Map<string,{sku:string;color:string;count:number}>();
  for(const box of draft.placements){
    const item=units.get(box.productId)??{sku:box.sku,color:box.color,count:0};
    item.count+=cartons?.(box.productId)??1;units.set(box.productId,item);
  }
  const loaded=Array.from(units.values()).reduce((sum,item)=>sum+item.count,0);
  const inView=preview.reduce((sum,b)=>sum+(cartons?.(b.productId)??1),0);
  const change=(mode:Direction,n:number)=>{
    setPlaying(false);
    if(editor.enabled&&mode==="unload"){
      if(editing)return;
      editor.discard();
    }
    move(mode,n);
  };
  const fromCount=(n:number)=>{
    if(n>=plan.placements.length){change("load",0);return;}
    const m=new Set(sequence.placements.slice(0,n).map(idOf)).size;
    change(loading?"load":"unload",!m?-1:loading?m:count-m+1);
  };
  useEffect(()=>{
    if(!playing||editor.enabled||pane!=="view")return;
    const timer=setTimeout(()=>{
      if(step>=count)setPlaying(false);
      else move(direction,Math.max(1,step+1));
    },600/speed);
    return()=>clearTimeout(timer);
  },[direction,editor.enabled,playing,step,speed,pane,count,move]);
  useEffect(()=>{
    if(editor.enabled||pane!=="view")return;
    let timer:ReturnType<typeof setTimeout>;
    function mark(){
      if(locate.current)locate.current(selectedId??"",true);
      else if(selectedId)timer=setTimeout(mark,150);
    }
    mark();
    return()=>clearTimeout(timer);
  },[selectedId,editor.enabled,pane]);
  const select=(id:string)=>{
    setPane("view");setRevision(v=>v+1);
    setVisible(new Set(plan.placements.map(b=>b.productId)));
    change("load",0);
    requestAnimationFrame(()=>{locate.current?.(id);host.current?.scrollIntoView({block:"start"});});
  };
  const review=()=>{setPane("review");setPlaying(false);host.current?.scrollIntoView({block:"start"});};
  const toggle=(id:string)=>setVisible(s=>{
    const next=new Set(s);
    if(next.has(id))next.delete(id);else next.add(id);
    return next;
  });
  const summary={plan:draft,review:report,pending:pending||editing,auditError:!!audit?.hasErrors||reviewError,onReview:review};
  const [downloading,setDownloading]=useState(false);
  async function download(){
    if(!policy.canExportDraft||!canExport||editing||pending||reviewError)return;
    setDownloading(true);
    try{
      const {buildReadablePlacementCsv}=await import("../lib/packing/readable-placement-csv");
      const stamp=policy.draftStamp==="FORMAL_VALIDATED"?"DRAFT_UNVERIFIED":policy.draftStamp;
      const url=URL.createObjectURL(new Blob(["\uFEFF",buildReadablePlacementCsv(plan,lang,stamp,demoOrder)],{type:"text/csv;charset=utf-8"}));
      const a=document.createElement("a");a.href=url;
      a.download=humanExportFilename(lang,"coordinates",(index+1)+"-"+plan.container.id,stamp);
      a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
    }finally{setDownloading(false);}
  }
  return <div ref={host} className={css.root} data-testid="fleet-workbench" data-on-board={onBoard} data-units={count} data-cartons={inView}>
    <div className="result-task-nav">
      <WorkbenchTabs<Pane> label={tr("装柜结果","Loading results")} value={pane} onChange={next=>{
        setPlaying(false);
        setPane(next);
      }} items={[
        ["view",tr("装柜预览","Load preview")],["review",tr("装载明细与复核","Breakdown & review")],
        ["optimize",tr("优化试算","Optimization")],["exports",tr("清单与导出","Manifests & exports")]
      ]}/>
      <div className="result-task-count"><strong>{r.current} {index+1} · {plan.container.id.toUpperCase()} · {t.cartons} {loaded}</strong></div>
    </div>
    {editing&&<div className={css.actions} role="status">
      <strong>{r.draft}</strong>
      <button className="button primary" type="button" data-testid="scene-adopt" disabled={editor.disabled||!draft.validation.valid} onClick={editor.apply}>{r.apply}</button>
      <button className="button" type="button" onClick={()=>{editor.discard();setFailed(false);}}>{tr("取消")}</button>
      {failed&&<span role="alert">{r.rejected}</span>}
    </div>}
    {locked&&<div className={css.note}>{lockedReason??r.locked}</div>}
    <div className="workbench-pane result-view-pane" data-has-result="true" hidden={pane!=="view"}>
      <section className="viewer-column">
        <div className="viewer-head">
          <h3>{tr("装载视图","Loading views")}</h3>
          <div className="viewer-status-group">
            <span className="scene-layer-summary">{tr("实际箱层","Carton layers")} {draft.placements.reduce((m,b)=>Math.max(m,b.layer),0)}</span>
            <div className="validation-chip">{draft.validation.valid?<CheckCircle2 size={16}/>:<AlertTriangle size={16}/>}
              <span>{viewportGeometryText(lang,{editing,working:false,plan:{loadedCount:draft.metrics.loadedCount,valid:draft.validation.valid}})}</span>
            </div>
            <ViewportEngineeringReview {...summary}/>
          </div>
        </div>
        <PlanViews result={shown} visibleProducts={visible} visibleCount={shownCount} viewRevision={revision}
          primaryCountLabel={t.cartons+" "+inView} secondaryCountLabel={t.units+" "+onBoard}
          activeView={projection==="orthographic"?view:"free"} onViewSelect={v=>{
            setView(v);setProjection("orthographic");setRevision(n=>n+1);
          }}
          scene={<SceneErrorBoundary resetKey={plan.id} fallback={fallback} retryWithFallback>
            <ContainerScene active={pane==="view"} result={sequence} editor={loading?editor:undefined}
              products={products} handlingPalletIds={palletIds} locateRef={locate}
              visibleProducts={visible} visibleCount={shownCount} onVisibleCountChange={fromCount}
              cameraView={view} projectionMode={projection} onCameraViewChange={setView} onProjectionModeChange={setProjection}/>
          </SceneErrorBoundary>}/>
        <div className={"manifest-play "+css.mode}>
          {(["load","unload"]as const).map(mode=><button type="button" key={mode}
            className="button small" data-direction={mode} aria-pressed={step!==0&&direction===mode}
            disabled={editing||!count||(mode==="unload"&&!unloadIds)} onClick={()=>change(mode,1)}>
            {mode==="load"?j.loadStep:j.unloadStep}
          </button>)}
          <span>{r.reference}</span>
          {palletIds?.size?<span>{r.palletOutline}</span>:null}
        </div>
        <div className="packing-timeline">
          <button type="button" className="timeline-play" disabled={!count||editing||editor.enabled}
            aria-label={playing?tr("暂停码垛动画"):tr("播放码垛动画")} onClick={()=>{
              if(!playing&&(step<=0||step>=count))move(loading?"load":"unload",1);
              setPlaying(!playing);
            }}>{playing?<Pause size={15}/>:<Play size={15}/>}</button>
          <div className="timeline-count"><strong>{step===0?r.full:loading?t.load:t.unload} <bdi>{current} / {count}</bdi></strong>
            <span>{t.cartons} {inView} / {loaded}</span>
          </div>
          <input type="range" aria-label={j.check} min={loading?0:1} max={Math.max(count,1)}
            value={step===0?(loading?count:1):current} disabled={editing||!count} onChange={e=>change(loading?"load":"unload",Number(e.target.value)||-1)}/>
          <div className="timeline-step-controls">
            <button type="button" aria-label={tr("上一步")} disabled={editing||current<=(loading?0:1)||(!step&&!loading)}
              onClick={()=>change(loading?"load":"unload",current-1||-1)}><ChevronLeft size={14}/></button>
            <select aria-label={tr("播放速度")} value={speed} onChange={e=>setSpeed(Number(e.target.value))}>
              {[1,2,4].map(n=><option key={n} value={n}>{n}×</option>)}
            </select>
            <button type="button" aria-label={tr("下一步")} disabled={editing||(current>=count&&(loading||step!==0))}
              onClick={()=>change(direction,!step?1:current+1)}><ChevronRight size={14}/></button>
          </div>
          <button type="button" className="timeline-all" onClick={()=>change("load",0)}>{tr("显示全部")}</button>
        </div>
        <div className="timeline-current" aria-live="polite">{selectedId?<><span>{loading?t.load:t.unload} {current}</span>
          <strong>{plan.placements.find(b=>idOf(b)===selectedId)?.sku}</strong></>:<strong>{t.cartons} {inView}</strong>}
          {notice}
        </div>
        <div className="legend-row">{Array.from(units,([id,u])=><button type="button" key={id}
          className={visible.has(id)?"":"muted"} aria-pressed={visible.has(id)} onClick={()=>toggle(id)}>
          <i style={{background:u.color}}/><span>{u.sku}</span><b>{u.count} {quantityUnit(u.count,"carton",lang)}</b></button>)}</div>
        <RemainingCapacity result={draft} fullPlan pending={editing}/>
      </section>
      <div className="result-side-overview">
        <ResultOverview {...summary} onSummary={review} cartonInfo={{count:loaded,detail:<>{t.units} {ids.length} · {t.gross} {measures.w(draft.metrics.grossWeight)} {measures.weightUnit}</>}}/>
        {!editing&&metrics}
        <div className={css.quick}>{alerts}
          <button type="button" className="button small" onClick={()=>jump.current?.scrollIntoView({block:"start"})}>{r.steps}</button>
          <button type="button" className="button small" onClick={optimize} disabled={editing}>{tr("优化试算","Optimization")}</button>
        </div>
      </div>
    </div>
    {pane==="review"&&<section className="result-review-details" data-testid="fleet-review-content">
      <ResultOverview {...summary} cartonInfo={{count:loaded,detail:<>{t.units} {ids.length}</>}} onSummary={()=>jump.current?.scrollIntoView()} onReview={()=>jump.current?.scrollIntoView()}/>
      {report&&<PlanReviewPanel report={report} plan={draft} onLocate={!editor.enabled?select:undefined}/>}
    </section>}
    {pane==="optimize"&&<section className={css.steps} data-testid="fleet-optimization">
      <div className={css.actions}>
        <strong>{r.current} {index+1} · {t.cartons} {loaded}</strong>
        <button type="button" className="button primary" onClick={optimize} disabled={editing}>{tr("计算设置","Calculation settings")}</button>
        <button type="button" className="button" onClick={review}>{tr("装载明细与复核","Breakdown & review")}</button>
      </div>
      <RemainingCapacity result={draft} fullPlan pending={editing}/>
      {!editing&&metrics}
      {alerts}
    </section>}
    {pane==="exports"&&<section className={css.actions} data-testid="fleet-exports">
      <strong>{t.number} {index+1} · {plan.container.id.toUpperCase()} · {t.cartons} {loaded}</strong>
      <button type="button" className="button primary" disabled={editing} onClick={exportFleet}>{t.download} · {t.fleet}</button>
      <button type="button" className="button" data-testid="fleet-coordinates" onClick={download}
        disabled={!policy.canExportDraft||!canExport||editing||pending||reviewError||downloading}>{t.download} · X/Y/Z · CSV</button>
    </section>}
    <div ref={jump} className={css.steps} onClickCapture={e=>{
      if((e.target as HTMLElement).closest(".manifest-table button")){setPane("view");setPlaying(false);host.current?.scrollIntoView();}
    }} onChangeCapture={e=>{if((e.target as Element).matches("select")){setPane("view");setPlaying(false);host.current?.scrollIntoView();}}}>
      {pane!=="view"&&<button type="button" className="button primary" onClick={()=>{setPane("view");host.current?.scrollIntoView();}}>{tr("装柜预览","Load preview")}</button>}
      {!editing&&children}
    </div>
  </div>;
}
