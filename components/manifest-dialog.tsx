"use client";
import {useCallback,useEffect,useRef,useState,useMemo} from "react";
import {manifestEnvelope,footprintMetrics,manifestMm} from "../lib/packing/manifest-envelope";
import {cartonExpansionLabels} from "../lib/packing/carton-expansion-labels";
import {MAX_CARTON_EXPANSION_PERCENT} from "../lib/packing/carton-expansion";
import {DEFAULT_CARGO_GAP,DEFAULT_LIGHT_LIMIT_KG} from "../lib/packing/manifest-defaults";
import {ManifestOperations} from "./manifest-operations";
import {unassignedHandlingUnits,type ScanLog} from "../lib/packing/manifest-dispatch";
import {cartonAxisCopy} from "../lib/packing/carton-axis-copy";
import {operationsCopy} from "../lib/packing/operations-copy";
import {expansionFor} from "../lib/packing/carton-expansion";
import {ContainerPicker} from "./load-review";
import {loadReviewCopy} from "../lib/packing/load-review-copy";
import {fieldGeometry,type FieldPlan} from "../lib/packing/manifest-site-field";
import {ManifestSite} from "./manifest-site";
import {taskCopy} from "../lib/packing/workbench-task-copy";
import {canEstimate,openManifestWorker,manifestConflicts,parkManifestWorker} from "../lib/packing/manifest-client";
import {fromMillimeters,toMillimeters,type LengthUnit} from "../lib/packing/units";
import type {ManifestSheet} from "../lib/packing/business-manifest";
import {handlingCopy} from "../lib/packing/handling-copy";
import {summarizeManifest} from "../lib/packing/manifest-comparison";
import {manifestClearances} from "../lib/packing/manifest-clearances";
import {fleetSceneProducts} from "../lib/packing/fleet-scene-adoption";
import {prepareManifest} from "../lib/packing/manifest-fleet";
import type {ManifestPlan,ManifestSettings,StackMode} from "../lib/packing/manifest-fleet";
import {buildKitGroups} from "../lib/packing/manifest-kits";
import {jointCopy} from "../lib/packing/joint-load-copy";
import {ManifestSequence,supportStep} from "./manifest-sequence";
import {fromKilograms,toKilograms,type WeightUnit} from "../lib/packing/units";
import {toCsvCell} from "../lib/packing/csv";
import {manifestStartupCopy} from "../lib/packing/manifest-startup-copy";
import {manifestCopy} from "../lib/packing/manifest-copy";
import {FeatureDialog} from "./feature-dialog";
import {NumericInput} from "./numeric-input";
import {useLanguage} from "./language";

type Props={
  file:File;parsed?:ManifestSheet[];clearance:number;onClose:()=>void;
  download:(filename:string,content:BlobPart,type:string)=>void;
  lengthUnit:LengthUnit;weightUnit:WeightUnit;showLength:(v:number)=>string;showWeight:(v:number)=>string;
};
type Response={sheets?:ManifestSheet[];plan?:ManifestPlan;draft?:ManifestPlan;progress?:number;failed?:boolean};

function bindWorker(worker:Worker,fail:()=>void,receive:(event:MessageEvent<Response>)=>void){
  worker.onerror=fail;
  worker.onmessageerror=fail;
  worker.onmessage=receive;
}

export function ManifestDialog({file,parsed,clearance,onClose,download,lengthUnit,weightUnit,showLength,showWeight}:Props){
  const lang=useLanguage(),t=manifestCopy(lang),j=jointCopy(lang),h=handlingCopy(lang);
  const msg=taskCopy(lang);
  const [siteLocked,setLocked]=useState(false);
  const [log,setLog]=useState<ScanLog>();
  const [editingInputs,setEditingInputs]=useState(false);
  const locked=siteLocked||!!log;
  const copy=operationsCopy(lang);
  const [revision,setRevision]=useState(0);
  const [sheets,setSheets]=useState<ManifestSheet[]>([]);
  const [index,setIndex]=useState(0);
  const [initial]=useState<ManifestSettings>(()=>({containerId:"40hq",limit:15,clearance,stops:{},keepKits:true,stackMode:"auto"}));
  const [settings,setSettings]=useState(initial);
  const [valid,setValid]=useState<Record<string,boolean>>({});
  const [plan,setPlan]=useState<FieldPlan>();
  const checkpoint=useRef<ManifestPlan|undefined>(undefined);
  const [retained,setRetained]=useState(false);
  const stats=useMemo(()=>plan?summarizeManifest(plan):undefined,[plan]);
  const [previous,setPrevious]=useState<(NonNullable<typeof stats>&{missing:number;mode?:StackMode})>();
  const [selected,setSelected]=useState(0);
  const [sceneDirty,setSceneDirty]=useState(false);
  const selectLoad=(i:number)=>{
    if(i===selected)return;
    if(sceneDirty&&!window.confirm(loadReviewCopy(lang).discard))return;
    setSceneDirty(false);setSelected(i);
  };
  const [progress,setProgress]=useState<number|null>(null);
  const [failed,setFailed]=useState(false);
  const [boot,setBoot]=useState<"starting"|"slow"|"unavailable"|null>(null);
  const [waiting,unavailable,retry]=manifestStartupCopy[lang];
  const [confirmed,setConfirmed]=useState(false);
  const action=useRef<Worker|null>(null);
  const startup=useRef<AbortController|null>(null);
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const report=useRef<HTMLElement|null>(null);
  const limits=useRef<HTMLDivElement>(null);
  const busy=progress!==null;
  const [expansion,setExpansion]=useState(0);
  const source=sheets[index];
  const sheet=useMemo(()=>source?manifestEnvelope(source,expansion):source,[source,expansion]);
  const expansionCopy=cartonExpansionLabels(lang);
  const totals=sheet?.totals;
  const current=plan?.result.loads[selected]?.plan;
  const measured=plan?.siteMeasured?.[selected];
  const inspected=useMemo(()=>current&&measured?.length?fieldGeometry(current,measured):current,[current,measured]);
  const footprint=inspected?footprintMetrics(inspected):undefined;
  const format=(v:number)=>v.toLocaleString(lang,{maximumFractionDigits:6});
  function stop(){
    startup.current?.abort();startup.current=null;
    action.current?.terminate();action.current=null;clearTimeout(timer.current);
  }
  const endSearch=useCallback(()=>{
    stop();setProgress(null);
    setRetained(!!checkpoint.current);setFailed(!checkpoint.current);
  },[]);
  const start=useCallback(async(input:{file:File}|{sheet:ManifestSheet;settings:ManifestSettings;stay?:boolean})=>{
    stop();
    const controller=new AbortController();
    startup.current=controller;
    checkpoint.current=undefined;setRetained(false);setPlan(undefined);setSelected(0);setFailed(false);setProgress(0);setLocked(false);
    setBoot("starting");
    let booted=false;
    try{
      const worker=await openManifestWorker(controller.signal,()=>{
        if(!controller.signal.aborted)setBoot("slow");
      });
      if(controller.signal.aborted){worker.terminate();return;}
      booted=true;setBoot(null);
      action.current=worker;
      const fail=()=>{if(action.current===worker)endSearch();};
      function post(command:typeof input){
        clearTimeout(timer.current);timer.current=setTimeout(fail,120000);
        worker.postMessage(command);
      }
      function done(){
        clearTimeout(timer.current);
        action.current=null;
        parkManifestWorker(worker);
        setProgress(null);
      }
      function receive(rows:ManifestSheet[]){
        const first=Math.max(0,rows.findIndex(s=>!s.error));
        setIndex(first);setSheets(rows);
        if(canEstimate(rows[first],initial)){
          post({sheet:manifestEnvelope(rows[first],0),settings:initial});
        } else done();
      }
      bindWorker(worker,fail,({data})=>{
        if(action.current!==worker)return;
        if(data.failed){fail();return;}
        if(data.draft){
          checkpoint.current=data.draft;setPlan(data.draft);setProgress(3);
          clearTimeout(timer.current);timer.current=setTimeout(fail,30000);
          return;
        }
        if(data.progress!==undefined){setProgress(data.progress);return;}
        clearTimeout(timer.current);
        if(data.sheets){
          try{receive(data.sheets);}catch{fail();}
          return;
        }
        if(!data.plan){fail();return;}
        checkpoint.current=undefined;setSelected(0);setPlan(data.plan);done();setRevision(n=>n+1);
        if("sheet" in input&&!input.stay)requestAnimationFrame(()=>report.current?.scrollIntoView({block:"start"}));
      });
      if("file" in input&&parsed)receive(parsed);
      else post(input);
    }catch{
      if(controller.signal.aborted)return;
      if(!booted)setBoot("unavailable");
      endSearch();
    }
  },[initial,parsed,endSearch]);
  useEffect(()=>{
    const id=window.setTimeout(()=>start({file}),0);
    return ()=>{clearTimeout(id);stop();};
  },[file,start]);
  function update(next:Partial<ManifestSettings>){
    if(locked||busy)return;
    if(stats)setPrevious({...stats,missing,mode:settings.stackMode});
    setRetained(false);checkpoint.current=undefined;
    setSettings(s=>({...s,...next}));setPlan(undefined);setFailed(false);setConfirmed(false);setSelected(0);
  }
  const kits=useMemo(()=>sheet&&!sheet.error?buildKitGroups(sheet):null,[sheet]);
  const stopFor=(row:number)=>settings.stops[row]??sheet.rows.find(r=>r.row===row)?.product.orderLine?.stop??0;
  const conflicts=kits?manifestConflicts(sheet,settings,kits):[];
  const [reset,setReset]=useState(0);
  const auto=settings.stackMode==="auto";
  // Replay the exact conservative policy used to build an interrupted draft.
  const siteSettings=useMemo<ManifestSettings>(()=>retained?{
    ...settings,stackMode:"auto",lightLimitKg:0,allowPalletStack:false,keepKits:settings.keepKits??auto,
  }:settings,[retained,settings,auto]);
  const frozen=busy||locked||editingInputs||sceneDirty;
  const sceneProducts=useMemo(()=>{
    if(!plan||!sheet||sheet.error||busy)return [];
    try{return fleetSceneProducts(prepareManifest(sheet,plan.automatic?{...siteSettings,lightLimitKg:plan.automatic.lightLimitKg}:siteSettings).products,plan.result,selected);}catch{return [];}
  },
    [plan,sheet,busy,siteSettings,selected]);
  const automatic=(row:number)=>!!settings.stackMode&&!settings.stacking?.[row]&&
    (!(settings.stackMode==="loose"||auto||settings.allowPalletStack===false)||!sheet.rows.find(r=>r.row===row)?.pallets);
  const palletBlocked=(row:number)=>(auto||settings.stackMode==="loose"||settings.allowPalletStack===false)&&!!sheet.rows.find(r=>r.row===row)?.pallets;
  const rule=(row:number)=>{
    if(palletBlocked(row))return {layers:1,topKg:0};
    const given=settings.stacking?.[row];
    if(given)return given;
    const layers=auto?plan?.automatic?.layers?.[row]??2:settings.stackMode==="height"?99:2;
    return {layers:automatic(row)?layers:1,topKg:0};
  };
  const modeLabel=(mode?:StackMode)=>mode==="auto"?msg("auto"):mode?h[mode]:h.custom;
  const space=useMemo(()=>inspected?manifestClearances(inspected):undefined,[inspected]);
  const editRule=(row:number,patch:Partial<ReturnType<typeof rule>>)=>
    update({stacking:{...settings.stacking,[row]:{...rule(row),...patch}}});
  const kitName=(row:number)=>settings.keepKits?kits?.groups.find(g=>g.rows.includes(row))?.name??"":"";
  const policy=settings.keepKits?j.kitRule:t.split;
  const mix=new Map<string,number>();
  for(const {plan:load} of plan?.result.loads??[])mix.set(load.container.id,(mix.get(load.container.id)??0)+1);
  const ready=!conflicts.length&&!!sheet&&!sheet.error&&!busy&&Object.values(valid).every(Boolean);
  const mayExport=ready&&confirmed&&!!plan&&!editingInputs&&!sceneDirty;
  const close=()=>{if(sceneDirty&&!window.confirm(loadReviewCopy(lang).discard))return;if(!siteLocked||window.confirm(msg("close")))onClose();};
  function applySource(next:ManifestSheet,stops=settings.stops){
    if(!ready||locked)return;
    const changes={...settings,stops};
    setEditingInputs(false);
    setSheets(old=>old.map((s,i)=>i===index?next:s));
    update({stops});
    if(!manifestConflicts(next,changes).length)start({sheet:manifestEnvelope(next,expansion),settings:changes,stay:true});
  }
  function toggleRule(row:number,enabled:boolean){
    const next={...settings.stacking};
    if(enabled)next[row]={layers:1,topKg:0};
    else delete next[row];
    setValid(v=>({...v,["stackW"+row]:true,["stackL"+row]:true}));
    update({stacking:next});
  }
  const byId=new Map(sheet?.rows.map(r=>[r.product.id,r]));
  const contained=(id:string)=>{const row=byId.get(id)!;return row.cartons/row.product.quantity;};
  const pending=plan?.result.remaining.filter(p=>p.quantity>0)??[];
  const unassigned=useMemo(()=>plan?unassignedHandlingUnits(plan):0,[plan]);
  const missing=pending.reduce((sum,p)=>sum+contained(p.id)*p.quantity,0);

  const showExports=()=>{
    if(mayExport){exportDraft();return;}
    document.querySelector<HTMLInputElement>('dialog[open] .manifest-confirm input')?.focus();
  };
  const showReport=()=>{
    report.current?.focus({preventScroll:true});
    report.current?.scrollIntoView({block:"start"});
  };
  const showRules=()=>{limits.current?.focus({preventScroll:true});limits.current?.scrollIntoView({block:"start"});};
  const csvNumber=(value:number)=>Number(value.toPrecision(15));
  function exportDraft(){
    if(!plan||!mayExport)return;
    const sizes=new Map(source.rows.map(r=>[r.product.id,r.product]));
    function trace(id:string){
      const p=sizes.get(id)!,m=p.dimensionAllowance?.measured,rate=expansionFor(p,expansion);
      return [p.orderLine?.destination??"",p.length,p.width,p.height,m?.length??"",m?.width??"",m?.height??"",
        ...(p.cargoType==="pallet"?["","",""]:[rate.length,rate.width,rate.height])];
    }
    const lines:(string|number)[][]=[
      [t.draft,sheet.name,t.cartons,totals.cartons,t.unallocated,missing,t.balance,plan.review.balanceWarnings,t.missing+" ("+t.units+")",unassigned],
      [t.review,j.origin,...(expansion?[expansionCopy.title+" (%)",expansion,t.loose,sheet.totals.loose,expansionCopy.enteredVolume+" (m³)",csvNumber(source.totals.volume),expansionCopy.plannedVolume+" (m³)",csvNumber(sheet.totals.volume)]:[]),...(retained?[msg("retained")]:[])],[j.confirm,j.bound,plan.lowerBound,"m²",plan.floorArea/1e6,t.gap+" (mm)",settings.clearance,
        msg("head")+" (mm)",settings.minHeadroom??0,msg("pallets"),Number(!auto&&settings.stackMode!=="loose"&&settings.allowPalletStack!==false),h.spacing+" (mm)",manifestMm(plan.automatic?.gap??settings.cargoGap??0),...(plan.automatic?[msg("light")+" (kg)",plan.automatic.lightLimitKg,msg("turns"),plan.automatic.turns,h.load+" (kg)",plan.automatic.topKg]:[])],[policy,settings.stackMode?h.warning:j.stackNote,j.stacked,plan.stacked,j.tailFill,csvNumber(plan.tailFill),j.sets,plan.counts.flat().reduce((n,g)=>n+g.sets,0),h.label,modeLabel(settings.stackMode)],
      [t.number,t.type,t.load,t.unload,t.stop,t.row,"SKU",t.units,t.pallets,t.cartons,t.gross+" (kg)","X (mm)","Y (mm)","Z (mm)","ΔX (mm)","ΔY (mm)","ΔZ (mm)",j.support+" ("+t.load+")",j.kits,copy.partCode,j.layers,j.rating+" (kg)",t.balance,copy.destination,
        ...[copy.nominal,copy.measured,copy.expansion].flatMap(x=>["L","W","H"].map(a=>x+" "+a+" ("+(x===copy.expansion?"%":"mm")+")"))]
    ];
    plan.result.loads.forEach(({plan:load},i)=>load.placements.forEach((b,n)=>{
      const r=byId.get(b.productId)!;
      lines.push([i+1,load.container.id.toUpperCase(),n+1,plan.unload[i].indexOf(b.id)+1,stopFor(r.row)||"",r.row,b.sku,1,r.pallets?1:0,contained(b.productId),csvNumber(b.weight),...[b.x,b.y,b.z,b.dx,b.dy,b.dz].map(manifestMm),
        supportStep(load.placements,b)||j.floor,kitName(r.row),r.part,rule(r.row).layers,automatic(r.row)?"":rule(r.row).topKg,load.metrics.centerOfGravity.balanced?0:1,...trace(b.productId)]);
    }));
    for(const p of pending){
      const r=byId.get(p.id)!;
      lines.push([t.unallocated,"","","",stopFor(r.row)||"",r.row,p.sku,p.quantity,r.pallets?p.quantity:0,p.quantity*contained(p.id),csvNumber(p.weight*p.quantity),
        "","","","","","","",kitName(r.row),r.part,rule(r.row).layers,automatic(r.row)?"":rule(r.row).topKg,"",...trace(p.id)]);
    }
    download("CargoFit-"+t.draft+".csv","\uFEFF"+lines.map(line=>line.map(toCsvCell).join(",")).join("\r\n"),"text/csv;charset=utf-8");
  }

  return <FeatureDialog wide fullscreen={!!plan?.result.loads.length} title={t.title} subtitle={file.name} onClose={close} footer={<>
    {sheet&&!sheet.error&&<label className="manifest-confirm"><input disabled={busy||!!log||editingInputs} type="checkbox" checked={confirmed} onChange={e=>{setConfirmed(e.target.checked);}}/><span>{j.confirm} · {policy}</span></label>}
    {plan&&<button type="button" data-testid="export-fleet" className="button" disabled={!mayExport} onClick={exportDraft}>{t.download} · CSV</button>}
    {busy?<button type="button" className="button" data-testid="stop-fleet" onClick={()=>{stop();setProgress(null);setFailed(false);setRetained(!!checkpoint.current);if(!sheets.length)onClose();}}>{t.cancel}</button>:
      <button type="button" className="button primary" data-testid="calculate-fleet" disabled={!ready||locked||editingInputs||sceneDirty} onClick={()=>start({sheet,settings})}>{t.run}</button>}
  </>}>
    <div className="manifest-body manifest-live">
      {locked&&<p className="manifest-note" role="status">{msg("locked")}</p>}
      {busy&&<div className="manifest-progress" role="status"><progress max={100} value={boot?undefined:Math.max(plan?3:0,progress)}/>{boot==="slow"?waiting:sheet?t.run+" · "+Math.max(plan?3:0,progress)+"%":t.reading+"…"} {plan&&msg("draftReady")}</div>}
      {retained&&plan&&<p className="manifest-note" data-testid="draft-retained" role="status">{msg("retained")}</p>}
      {failed&&<p role="alert">{boot==="unavailable"?unavailable:sheet?t.failed:t.invalid} {!sheet&&<button type="button" data-testid="manifest-retry" className="button" onClick={()=>start({file})}>{retry}</button>}</p>}
      {!!sheets.length&&<div className="manifest-controls manifest-inputs">
        <label>{t.sheet}<select disabled={frozen} value={index} onChange={e=>{setIndex(Number(e.target.value));setExpansion(0);update({stops:{},stacking:{}});setPrevious(undefined);setValid(v=>({limit:v.limit??true,clearance:v.clearance??true,light:v.light??true,gap:v.gap??true,head:v.head??true}));setReset(n=>n+1);}}>
          {sheets.map((s,i)=><option key={s.name} value={i}>{s.name}{s.error?" ⚠ "+s.error:""}</option>)}
        </select></label>
        <label>{t.type}<select disabled={frozen} value={settings.containerId} onChange={e=>update({containerId:e.target.value})}>
          {["20gp","40gp","40hq"].map(id=><option key={id} value={id}>{id.toUpperCase()}</option>)}
        </select></label>
        <label>{t.limit}<NumericInput value={settings.limit} integer min={1} max={50} disabled={frozen} ariaLabel={t.limit} onValueChange={limit=>update({limit})} onValidityChange={ok=>setValid(v=>({...v,limit:ok}))}/></label>
        <label data-testid="manifest-clearance">{t.gap} ({lengthUnit})
          <NumericInput value={fromMillimeters(settings.clearance,lengthUnit)} numberLocale={lang} precision="full"
            disabled={frozen} min={0} max={fromMillimeters(500,lengthUnit)} ariaLabel={t.gap}
            onValueChange={n=>update({clearance:toMillimeters(n,lengthUnit)})}
            onValidityChange={ok=>setValid(v=>({...v,clearance:ok}))} showError/>
        </label>
        {source?.totals.loose>0&&<label className="manifest-expansion" data-testid="manifest-expansion">
          {expansionCopy.title} · {t.loose} (%)
          <NumericInput key={index} precision="full" numberLocale={lang} showError describedBy="manifest-expansion-info"
            disabled={frozen} ariaLabel={expansionCopy.title} min={0} max={MAX_CARTON_EXPANSION_PERCENT}
            value={expansion} onValueChange={n=>{if(n!==expansion){setExpansion(n);update({});}}}
            onValidityChange={ok=>setValid(v=>({...v,expansion:ok}))}/>
        </label>}
      </div>}
      {sheet?.error&&<p role="alert">{sheet.name} · {sheet.error} · {t.invalid}</p>}
      {sheet&&!sheet.error&&<>
        {source.totals.loose>0&&<div id="manifest-expansion-info" className="manifest-sizing" role="status">
          <span>{source.rows.some(r=>r.product.dimensionAllowance?.axisPercent)?cartonAxisCopy[lang][1]:expansionCopy.scope}</span>
          {source!==sheet&&<strong>{expansionCopy.enteredVolume} {format(source.totals.volume)} m³ → {expansionCopy.plannedVolume} {format(totals.volume)} m³</strong>}
        </div>}
        {plan&&<div className="manifest-verdict" data-testid="fleet-summary">
          <div><strong>{Array.from(mix,([id,count])=>count+" × "+id.toUpperCase()).join(" + ")||"0"}</strong>
            <span>{t.cartons} <bdi>{format(totals.cartons-missing)} / {format(totals.cartons)}</bdi> · {j.sets} {format(plan.counts.flat().reduce((n,g)=>n+g.sets,0))}</span></div>
          <div data-missing={missing>0}><strong>{t.unallocated} {format(missing)}</strong><span>{j.stacked} {plan.stacked}</span></div>
          <div className="manifest-jumps">
            <button type="button" className="button primary" data-testid="fleet-preview" onClick={showReport}>{loadReviewCopy(lang).open}</button>
            {plan.result.loads.length>0&&<button type="button" data-testid="fleet-tail" className="button" onClick={()=>{selectLoad(plan.result.loads.length-1);showReport();}}>
              {j.tailFill} {plan.tailFill.toLocaleString(lang,{style:"percent",maximumFractionDigits:2})}
            </button>}
            <button type="button" className="button" onClick={showRules}>{msg("rules")}</button>
          </div>
        </div>}
      {plan&&<section ref={report} tabIndex={-1} className="manifest-results" aria-label={t.draft}>
        {current&&<>
          <ContainerPicker testId="fleet-container" selected={selected} change={selectLoad}
            labels={plan.result.loads.map((l,i)=>[i+1,l.plan.container.id.toUpperCase(),
              t.cartons+" "+l.plan.placements.reduce((sum,b)=>sum+contained(b.productId),0),
              showWeight(l.plan.metrics.grossWeight)+" "+weightUnit].join(" · "))}/>
          {!busy&&<ManifestSite editingScene={sceneDirty} readOnly={!!log||editingInputs} settings={siteSettings}
            renderReview={(machine,demo,locked,onApply,configure)=><ManifestSequence key={selected+"-"+revision}
              products={sceneProducts} index={selected} locked={locked||!sceneProducts.length} onApply={onApply} onDraft={setSceneDirty}
              optimize={showRules} exportFleet={showExports} canExport={mayExport}
              metrics={<div className="fleet-space-stats">
          {footprint&&<dl className="manifest-stats manifest-space" data-testid="manifest-space">
            <div><dt>{msg("floor")}</dt><dd>{format(Math.round(footprint.floor*10000)/100)}%</dd></div>
            <div><dt>{msg("volume")}</dt><dd>{format(Math.round(footprint.volume*10000)/100)}%</dd></div>
            <div><dt>{msg("end")}</dt><dd>{showLength(footprint.end)} {lengthUnit}</dd></div>
          </dl>}
          {space&&<dl className="manifest-stats" data-testid="handling-clearance">
            <div><dt>{h.spacing}</dt><dd>{space.spacing==null?"—":showLength(space.spacing)+" "+lengthUnit}</dd></div>
            <div><dt>{h.headroom}</dt><dd>{showLength(space.headroom)} {lengthUnit}</dd></div>
            <div><dt>{h.tiers}</dt><dd>{space.tiers}</dd></div>
            <div><dt>{h.load}</dt><dd>{showWeight(space.topKg)} {weightUnit}</dd></div>
          </dl>}
              </div>}
              {...{selected,plan,settings,byId,lengthUnit,weightUnit,showLength,showWeight,machine,demo,configure}}/>} {...{selected,plan,sheet,lengthUnit,weightUnit,showLength,showWeight}}
            onLocked={setLocked} onChange={updated=>{if(stats)setPrevious({...stats,missing,mode:settings.stackMode});setPlan(updated);setConfirmed(false);setRevision(n=>n+1);}}/>}
        </>}
        <p>{j.bound} {plan.lowerBound} · {format(plan.floorArea/1e6)} m²</p>
        <p role="status" className={missing||plan.review.balanceWarnings||unassigned?"manifest-note":undefined}>{t.draft} · {t.balance} {plan.review.balanceWarnings} · {t.missing} ({t.units}) {format(unassigned)}</p>
        {!!pending.length&&<p className="manifest-note">{t.remaining} · {pending.map(p=>"#"+byId.get(p.id)!.row+" "+p.sku+" × "+p.quantity*contained(p.id)).join(" / ")}</p>}
        {!!plan.overArea.length&&<p role="alert">{j.area} · {plan.overArea.map(x=>x.name+" × "+x.sets+" ("+format(x.required/1e6)+" > "+format(x.available/1e6)+" m²)").join(" / ")}</p>}
        {plan.result.complete&&plan.lowerBound===plan.result.loads.length&&<p>{h.minimum} · {plan.lowerBound}</p>}
      </section>}
        <ManifestOperations key={index} {...{source,sheet,settings,selected,revision,expansion,download,log,confirmed}}
          plan={!busy&&!retained?plan:undefined} ready={ready&&!sceneDirty} locked={siteLocked||sceneDirty} unit={lengthUnit} onSelect={selectLoad}
          apply={applySource} onLog={setLog} editing={editingInputs} onEditing={setEditingInputs}/>
        {sheet.rows.some(r=>r.uncertainPart)&&<p className="manifest-note">{t.part} · {sheet.rows.filter(r=>r.uncertainPart).map(r=>t.row+" "+r.row+" ("+r.part+")").join(", ")}</p>}
        {stats&&previous&&<div className="manifest-compare" aria-label={msg("compare")}>
          <strong>{msg("compare")}</strong>
          <div className="manifest-table"><table><thead><tr>
            {[h.label,t.type,t.unallocated,msg("moves"),msg("lift"),h.load,h.spacing,h.headroom,j.tailFill].map(title=><th key={title} scope="col">{title}</th>)}
          </tr></thead><tbody>
          {[{...stats,missing,mode:settings.stackMode},previous].map((row,i)=>row&&<tr key={i}>
            <th scope="row">{i?msg("previous"):msg("current")} · {modeLabel(row.mode)}</th>
            <td><bdi>{row.containers}</bdi></td><td>{format(row.missing)}</td><td>{row.contact}</td>
            <td>{showLength(row.lift)} {lengthUnit}</td><td>{showWeight(row.pressure)} {weightUnit}</td>
            {[row.distance,row.head].map((n,j)=><td key={j}>{Number.isFinite(n)?showLength(n)+" "+lengthUnit:"—"}</td>)}
            <td>{format(Math.round(row.tail*10000)/100)}%</td>
          </tr>)}
          </tbody></table></div>
        </div>}
        {auto&&plan&&<p>{msg("draft")}</p>}
        {plan?.automatic&&settings.cargoGap===undefined&&plan.automatic.gap+1e-6<DEFAULT_CARGO_GAP&&
          <p role="alert" className="manifest-note" data-testid="automatic-spacing-change">
            {msg("auto")} · {h.spacing} <strong>{showLength(DEFAULT_CARGO_GAP)} → {showLength(plan.automatic.gap)} {lengthUnit}</strong>
          </p>}
        {plan?.automatic&&<div className="manifest-reasons" data-testid="automatic-handling">
          <span>{msg("light")} <strong>{showWeight(plan.automatic.lightLimitKg)} {weightUnit}</strong></span>
          <span>{h.load} <strong>{showWeight(plan.automatic.topKg)} {weightUnit}</strong></span>
          <span>{h.spacing} <strong>{showLength(plan.automatic.gap)} {lengthUnit}</strong></span>
          {stats&&<>
            <span>{msg("moves")} <strong>{stats.contact}</strong></span>
            <span>{msg("lift")} <strong>{showLength(stats.lift)} {lengthUnit}</strong></span>
          </>}
          <span>{msg("turns")} <strong>{plan.automatic.turns}</strong></span>
        </div>}
        <dl className="manifest-stats manifest-totals">{[
          [t.cartons,format(totals.cartons)],[t.pallets,format(totals.pallets)],[t.loose,format(totals.loose)],[t.units,format(totals.units)],
          [t.gross,showWeight(totals.gross)+" "+weightUnit],[t.net,showWeight(totals.net)+" "+weightUnit],
          [t.tare,showWeight(totals.tare)+" "+weightUnit],["m³",format(totals.volume)]
        ].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <div className="manifest-options">
          <label><input type="checkbox" data-testid="keep-kits" disabled={frozen} checked={!!settings.keepKits} onChange={e=>update({keepKits:e.target.checked})}/>{j.kits}</label>
          {settings.containerId!=="20gp"&&<label><input type="checkbox" data-testid="small-tail" disabled={frozen} checked={!!settings.allowSmallTail} onChange={e=>update({allowSmallTail:e.target.checked})}/>{j.tail}</label>}
        </div>
        <div className="manifest-controls manifest-mode">
          <label>{h.label}
            <select data-testid="stack-mode" disabled={frozen} value={settings.stackMode??""}
              onChange={e=>{setReset(n=>n+1);const mode=(e.target.value||undefined) as StackMode|undefined;
                update({stackMode:mode,...(mode!=="auto"?{lightLimitKg:undefined}:{})});
                setValid(v=>Object.fromEntries(Object.entries(v).filter(([key])=>!key.startsWith("stack")&&key!=="light")));}}>
              <option value="auto">{msg("auto")}</option>
              <option value="">{h.custom}</option>
              <option value="loose">{h.loose}</option>
              <option value="double">{h.double}</option>
              <option value="height">{h.height}</option>
            </select>
          </label>
          <label>{msg("head")} ({lengthUnit})
            <NumericInput ariaLabel={msg("head")} min={0} max={fromMillimeters(1e6,lengthUnit)}
              disabled={frozen} numberLocale={lang} precision="full" value={fromMillimeters(settings.minHeadroom??0,lengthUnit)}
              onValueChange={v=>update({minHeadroom:toMillimeters(v,lengthUnit)})}
              onValidityChange={ok=>setValid(v=>({...v,head:ok}))} showError/>
          </label>
          <label><input data-testid="allow-pallet-stack" type="checkbox" disabled={frozen||auto||settings.stackMode==="loose"}
            checked={!auto&&settings.stackMode!=="loose"&&settings.allowPalletStack!==false}
            onChange={e=>{
              if(!e.target.checked)setValid(v=>{
                const next={...v};
                for(const row of sheet.rows)if(row.pallets){delete next["stackW"+row.row];delete next["stackL"+row.row];}
                return next;
              });
              setReset(n=>n+1);update({allowPalletStack:e.target.checked});
            }}/>{msg("pallets")}</label>
          {auto&&<label>{msg("light")} ({weightUnit})
              <NumericInput ariaLabel={msg("light")} min={0} max={fromKilograms(1e6,weightUnit)}
                disabled={frozen} empty={settings.lightLimitKg===undefined} placeholder={plan?.automatic?showWeight(plan.automatic.lightLimitKg):"—"}
                numberLocale={lang} precision="full" value={fromKilograms(settings.lightLimitKg??0,weightUnit)}
                onValueChange={v=>update({lightLimitKg:toKilograms(v,weightUnit)})} onEmpty={()=>update({lightLimitKg:undefined})}
                onValidityChange={ok=>setValid(v=>({...v,light:ok}))} showError/>
            </label>}
            <label>{h.spacing} ({lengthUnit})
              <NumericInput ariaLabel={h.spacing} min={0} max={fromMillimeters(500,lengthUnit)}
                disabled={frozen} empty={settings.cargoGap===undefined} placeholder={plan?.automatic?showLength(plan.automatic.gap):"—"}
                numberLocale={lang} precision="full" value={fromMillimeters(settings.cargoGap??0,lengthUnit)}
                onValueChange={v=>update({cargoGap:toMillimeters(v,lengthUnit)})} onEmpty={()=>update({cargoGap:undefined})}
                onValidityChange={ok=>setValid(v=>({...v,gap:ok}))} showError/>
            </label>
        </div>
        {auto&&<p className="auto-condition">{msg("blank")} {msg("searchLimit")} · {showWeight(DEFAULT_LIGHT_LIMIT_KG)} {weightUnit}</p>}
        {settings.stackMode?<p className="manifest-note">{h.warning}</p>:<p>{j.stackNote}</p>}
        {settings.allowSmallTail&&settings.containerId!=="20gp"&&<p>{j.tailNote}</p>}

        {settings.keepKits&&kits&&<div className="manifest-groups">
          <strong>{j.kits} {kits.groups.length} · {j.sets} {kits.groups.reduce((n,g)=>n+g.sets,0)}</strong>
          <p>{j.kitRule}</p>
          {kits.groups.map(g=><bdi className="manifest-kit" key={g.key}>{g.name} × {g.sets} · {t.row} {g.rows.join(", ")}</bdi>)}
          {kits.ungrouped.length>0&&<p>{t.row} {kits.ungrouped.join(", ")} · {t.split}</p>}
          {!!conflicts.length&&<p role="alert">{j.conflict} · {t.row} {conflicts.join(", ")}</p>}
        </div>}
        <div tabIndex={-1} ref={limits} className="manifest-options manifest-limits"><strong>{j.rules}</strong>
          <button type="button" className="button" disabled={frozen} onClick={()=>{
            setReset(n=>n+1);update({stacking:{},stackMode:undefined,lightLimitKg:undefined});
            setValid(v=>Object.fromEntries(Object.entries(v).filter(([k])=>!k.startsWith("stack")&&k!=="light")));
          }}>{j.reset}</button></div>
        <div className="manifest-table" key={sheet.name}><table><thead><tr>
          {[t.row,"SKU",t.pallets,t.cartons,t.size+" ("+lengthUnit+")",t.gross+" ("+weightUnit+")",t.stop,...(settings.stackMode?[msg("perRow")]:[]),j.layers,j.rating+" ("+weightUnit+")"].map(x=><th key={x}>{x}</th>)}
        </tr></thead><tbody>{sheet.rows.map((r,i)=><tr key={r.row+"-"+Boolean(settings.stacking?.[r.row]&&settings.stackMode)}>
          <td>{r.row}</td><td><bdi>{r.product.sku} · {r.product.name} {r.part}</bdi></td><td>{r.pallets||"—"}</td><td>{r.cartons}</td>
          <td dir="ltr">{source.rows[i].product!==r.product&&<small>{[source.rows[i].product.length,source.rows[i].product.width,source.rows[i].product.height].map(showLength).join(" × ")} → </small>}{[r.product.length,r.product.width,r.product.height].map(showLength).join(" × ")}</td><td>{showWeight(r.gross)}</td>
          <td><NumericInput ariaLabel={t.stop+" "+r.row} disabled={frozen} min={1} max={999} integer value={stopFor(r.row)}
            empty={!stopFor(r.row)} placeholder="—" onEmpty={()=>update({stops:{...settings.stops,[r.row]:0}})}
            onValueChange={v=>update({stops:{...settings.stops,[r.row]:v}})}
            onValidityChange={ok=>setValid(v=>({...v,[r.row]:ok}))}/></td>
          {settings.stackMode&&<td><input type="checkbox" disabled={frozen||palletBlocked(r.row)}
            aria-label={msg("perRow")+" "+r.row} checked={!palletBlocked(r.row)&&!!settings.stacking?.[r.row]}
            onChange={e=>toggleRule(r.row,e.target.checked)}/></td>}
          <td><NumericInput ariaLabel={j.layers+" "+r.row} integer min={1} max={99} resetToken={reset} disabled={frozen||palletBlocked(r.row)||!!settings.stackMode&&!settings.stacking?.[r.row]}
            value={rule(r.row).layers} onValueChange={layers=>editRule(r.row,{layers})}
            onValidityChange={ok=>setValid(v=>({...v,["stackL"+r.row]:ok}))}/></td>
          <td><NumericInput ariaLabel={j.rating+" "+r.row} min={0} resetToken={reset} disabled={frozen||palletBlocked(r.row)||!!settings.stackMode&&!settings.stacking?.[r.row]} empty={automatic(r.row)} placeholder="—" precision="full" numberLocale={lang}
            value={fromKilograms(rule(r.row).topKg,weightUnit)} onValueChange={n=>editRule(r.row,{topKg:toKilograms(n,weightUnit)})}
            onValidityChange={ok=>setValid(v=>({...v,["stackW"+r.row]:ok}))}/></td>
        </tr>)}</tbody></table></div>

        <p>{t.review}</p>
        {plan&&<button type="button" className="button" onClick={showReport}>{t.draft}</button>}
      </>}
    </div>
  </FeatureDialog>;
}
