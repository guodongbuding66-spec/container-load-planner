"use client";
import {useEffect,useId,useRef,useState} from "react";
import {Forklift as ForkliftIcon,LockKeyhole,RotateCcw} from "lucide-react";
import {loadReviewCopy} from "../lib/packing/load-review-copy";
import {adoptManifestScene} from "../lib/packing/fleet-scene-adoption";
import type {PackingResult} from "../lib/packing/types";
import {NumericInput} from "./numeric-input";
import {useLanguage} from "./language";
import {ManifestSiteReplay} from "./manifest-site-replay";
import {FieldSizes,ManifestField,type Journal} from "./manifest-site-field";
import {fieldGeometry,retainFieldChecks,type FieldPlan,type SiteMeasure} from "../lib/packing/manifest-site-field";
import {manifestClearances} from "../lib/packing/manifest-clearances";
import {handlingCopy} from "../lib/packing/handling-copy";
import type {ManifestSheet} from "../lib/packing/business-manifest";
import type {ManifestSettings} from "../lib/packing/manifest-fleet";
import type {SiteResult} from "../lib/packing/manifest-site-reflow";
import {truckExamples,turnFields,validTurn} from "../lib/packing/manifest-site-turn";
import {forkFields,hasMachine,type Forklift,type SiteOptions} from "../lib/packing/manifest-site";
import type {ForkBatchResult} from "../lib/packing/manifest-site-batch";
import {siteCopy,batchCopy} from "../lib/packing/manifest-site-copy";
import {manifestCopy} from "../lib/packing/manifest-copy";
import {jointCopy} from "../lib/packing/joint-load-copy";
import {fromKilograms,fromMillimeters,isLengthUnit,toKilograms,toMillimeters,type WeightUnit} from "../lib/packing/units";
import css from "./manifest-site.module.css";

type Props={
  readOnly?:boolean;
  editingScene?:boolean;
  renderReview?:(machine:SiteOptions|undefined,demo:boolean,locked:boolean,apply:(candidate:PackingResult)=>boolean,configure?:()=>void)=>React.ReactNode;
  sheet:ManifestSheet;
  plan:FieldPlan;
  selected:number;
  settings:ManifestSettings;
  lengthUnit:string;
  weightUnit:WeightUnit;
  showLength:(value:number)=>string;
  showWeight:(value:number)=>string;
  onChange:(plan:FieldPlan)=>void;
  onLocked?:(locked:boolean)=>void;
};
type MachineState={catalog?:keyof typeof truckExamples;data:Partial<Forklift>;demo:boolean;all:boolean;reset:number};
type Margins={spacing:number;padding:number;reserve:number};
type BatchProps={
  blocked:boolean;
  margins:Record<number,Margins>;
  applyFleet:(p:FieldPlan)=>void;
  undoFleet?:(()=>void);
};
function siteWorker(){
  return process.env.NEXT_PUBLIC_MANIFEST_SITE_WORKER
    ?new Worker(process.env.NEXT_PUBLIC_MANIFEST_SITE_WORKER,{type:"module"})
    :new Worker(new URL("../lib/packing/manifest-site.worker.ts",import.meta.url),{type:"module"});
}
type History={before:FieldPlan;after:FieldPlan;selected:number};
const sample:Forklift={truckWidth:1000,truckLength:2000,mast:2040,forkLength:1000,forkSpan:700,
  rise:70,maxLift:1900,payload:600,turnRadius:2500,apron:5100};

function undoAllowed(history:History|undefined,current:FieldPlan,selected:number,n:number){
  if (!history||history.selected!==selected||history.after!==current)return false;
  const previous=history.before.siteMeasured?.[selected]??[];
  const applied=history.after.siteMeasured?.[selected]??[];
  const changed=(id:string)=>JSON.stringify(previous.find(m=>m.id===id))!==JSON.stringify(applied.find(m=>m.id===id));
  const older=history.before.result.loads[selected].plan.placements;
  return current.result.loads[selected].plan.placements.slice(0,n).every((b,i)=>
    !changed(b.id) && b.id===older[i]?.id && b.x===older[i].x && b.y===older[i].y && b.z===older[i].z);
}

export function ManifestSite(props:Props){
  const {sheet,plan,selected,onChange,onLocked}=props;
  const lang=useLanguage(),s=siteCopy(lang),t=manifestCopy(lang),h=handlingCopy(lang);
  const id=useId();
  const [mode,setMode]=useState<"machine"|"reflow"|"field">();
  const [journals,setJournals]=useState<Record<number,Journal>>({});
  const journal=journals[selected]??{rows:{}};
  const shifted=Object.values(journal.rows).some(r=>r.shift==="aside");
  const onJournal=(value:Journal)=>setJournals(prev=>({...prev,[selected]:value}));
  const [locks,setLocks]=useState<Record<number,number>>({});
  const [margins,setMargins]=useState<Record<number,Margins>>({});
  const [history,setHistory]=useState<History>();
  const [fleetHistory,setFleetHistory]=useState<Omit<History,"selected">>();
  const blocked=Object.values(locks).some(n=>n>0)||Object.values(journals).some(j=>Object.keys(j.rows).length>0);
  const applyFleet=(after:FieldPlan)=>{
    setHistory(undefined);setFleetHistory({before:plan,after});onChange(after);
  };
  const undoFleet=fleetHistory?.after===plan&&!blocked?
    ()=>{setFleetHistory(undefined);onChange(fleetHistory.before);}:undefined;
  const [rig,setRig]=useState<MachineState>({data:{},all:!sheet.rows.some(r=>r.pallets),demo:false,reset:0});
  const palletIds=sheet.rows.filter(r=>r.pallets||r.product.cargoType==="pallet").map(r=>r.product.id);
  const machine=hasMachine(rig.data)?{palletIds,all:rig.all,forklift:rig.data}:undefined;
  const locked=locks[selected]??0;
  const changeLock=(count:number)=>{
    const next={...locks,[selected]:count};
    setLocks(next);
    onLocked?.(Object.values(next).some(n=>n>0));
  };
  const commit=(after:FieldPlan)=>{
    if(Object.keys(journal.rows).length){
      onJournal({...journal,rows:retainFieldChecks(plan,after,selected,journal.rows)});
    }
    onChange(after);
  };
  const apply=(after:FieldPlan)=>{setFleetHistory(undefined);setHistory({before:plan,after,selected});commit(after);};
  const undo=history&&undoAllowed(history,plan,selected,locked)?
    ()=>{setHistory(undefined);commit(history.before);}:undefined;
  const measures=plan.siteMeasured?.[selected]??[];
  const actual=measures.length?manifestClearances(fieldGeometry(plan.result.loads[selected].plan,measures)):undefined;
  const gear=useId(),review=useRef<HTMLDivElement>(null);
  function configure(){
    setMode("machine");
    requestAnimationFrame(()=>document.getElementById(gear)?.scrollIntoView({block:"start"}));
  }
  const editLocked=!!props.readOnly||blocked||!!measures.length;
  const accept=(candidate:PackingResult)=>{
    if(editLocked)return false;
    const constraints=margins[selected];
    if(constraints){
      const margin=candidate.container.length-2*candidate.clearance-Math.max(...candidate.placements.map(b=>b.x+b.dx));
      const gap=manifestClearances(candidate).spacing;
      if(constraints.padding||margin+1e-6<constraints.reserve||(gap!==null&&gap+1e-6<constraints.spacing))return false;
    }
    const next=adoptManifestScene(sheet,plan,props.settings,selected,candidate);
    if(!next)return false;
    setFleetHistory(undefined);setHistory(undefined);commit(next);
    return true;
  };
  return <>
    <div ref={review} style={{minWidth:0}}>{props.renderReview?.(machine,rig.demo,editLocked,accept,props.readOnly||props.editingScene?undefined:configure)}</div>
    <fieldset disabled={props.readOnly||props.editingScene} id={gear} style={{minWidth:0,margin:0,padding:0,border:0}}>
    <section className={css.site} data-testid="manifest-site" aria-label={s.site}>
    <div className={css.bar}>
      <strong>{s.site} · {t.number} {selected+1}</strong>
      {Object.entries(locks).filter(([,n])=>n>0).map(([i,n])=>
        <span key={i} className={css.lock}>#{Number(i)+1} · {s.locked} {n}</span>)}
      {actual&&<span className={css.lock}>{s.measure} · {measures.length}
        {actual.spacing!==null&&<> · {h.spacing} {props.showLength(actual.spacing)} {props.lengthUnit}</>}
        {" · "}{h.headroom} {props.showLength(actual.headroom)} {props.lengthUnit}
      </span>}
      {(["reflow","machine","field"] as const).map(key=>
        <button type="button" className="button" key={key} data-testid={"site-"+key} aria-expanded={mode===key}
          aria-controls={mode===key?id:undefined} onClick={()=>setMode(mode===key?undefined:key)}>
          {key==="reflow"?<LockKeyhole size={15}/>:key==="machine"?<ForkliftIcon size={16}/>:null}{s[key]}
        </button>)}
    </div>
    {mode&&props.renderReview&&<button type="button" className="button small" data-testid="site-return-review" onClick={()=>review.current?.scrollIntoView({block:"start"})}>{loadReviewCopy(lang).open}</button>}
    {actual&&<p className={css.hint}>{s.measureNote}</p>}
    {Object.keys(journal.rows).length>0&&mode==="reflow"&&<p className={css.hint}>{s.recheck}</p>}
    {mode&&<div id={id} key={selected} className={css.panel}>
      {mode==="field"?<ManifestField {...props} {...{journal,onJournal}}/>:mode==="reflow"?
        <Reflow {...props} {...{locked,changeLock,apply,undo,machine,shifted}}
          inputs={margins[selected]} onInputs={values=>setMargins(prev=>({...prev,[selected]:values}))}
          incomplete={!machine&&Object.values(rig.data).some(n=>n!==undefined)} demo={rig.demo}/>:
        <Equipment {...props} {...{rig,setRig,machine,blocked,margins,applyFleet,undoFleet}}/>}
    </div>}
  </section></fieldset></>;
}

function Equipment({lengthUnit,weightUnit,rig,setRig,machine,plan,selected,showLength,showWeight,...rest}:
  Props & BatchProps & {rig:MachineState;setRig:(next:MachineState)=>void;machine?:SiteOptions}){
  const lang=useLanguage(),s=siteCopy(lang);
  const unit=isLengthUnit(lengthUnit)?lengthUnit:"mm";
  const copy=loadReviewCopy(lang);
  const {spec:catalog,reference:catalogReference,url:catalogUrl,name} = truckExamples[rig.catalog??"linde"];
  const mark=(k:keyof Forklift)=>rig.catalog&&rig.data[k]!==undefined&&
    (!(k in catalog)||rig.data[k]!==catalog[k as keyof typeof catalog])?" *":"";
  return <>
    <div className={css.bar}>
      <label><input type="checkbox" checked={rig.all} onChange={e=>setRig({...rig,all:e.target.checked})}/>{s.all}</label>
      <button type="button" className="button" data-testid="site-sample" aria-pressed={rig.demo&&!rig.catalog}
        onClick={()=>setRig({...rig,reset:rig.reset+1,demo:true,catalog:undefined,data:sample})}>{s.demo}</button>
      {(["linde","still"] as const).map(key=>
        <button type="button" key={key} className="button" data-testid={key==="linde"?"site-catalog":"site-catalog-still"}
          aria-pressed={rig.catalog===key}
          onClick={()=>setRig({...rig,reset:rig.reset+1,demo:true,catalog:key,data:truckExamples[key].trial})}>
          <bdi>{truckExamples[key].name}</bdi> · {s.demo}
        </button>)}
      <button type="button" className="button" data-testid="site-clear" onClick={()=>setRig({...rig,reset:rig.reset+1,demo:false,catalog:undefined,data:{}})}>{s.clear}</button>
      {rig.demo&&<strong className={css.lock}>{s.demo} · {s.missing}</strong>}
    </div>
    {rig.catalog&&<div className={css.bar} data-testid="site-catalog-note">
      <a href={catalogUrl} target="_blank" rel="noreferrer">{s.catalog} · <bdi>{name}</bdi></a>
      <bdi dir="ltr">Q {showWeight(catalogReference.kg)} {weightUnit} @ {showLength(catalog.centerLimit)} {unit}
        {" · "}Wa {showLength(catalogReference.wa)} {unit}</bdi>
      <span className={css.warning}>{s.assumptions}</span>
    </div>}
    <div className={css.fields}>
      {forkFields.map(k=>{
        const kg=k==="payload",v=rig.data[k],label=s[k]+" ("+(kg?weightUnit:unit)+")"+mark(k);
        const convert=(n:number)=>kg?fromKilograms(n,weightUnit):fromMillimeters(n,unit);
        const edit=(n?:number)=>setRig({...rig,data:{...rig.data,[k]:n}});
        return <label key={k} data-field={k}><span>{label}</span>
          <NumericInput ariaLabel={label} value={convert(v??0)} precision="full"
            min={convert(.001)} max={convert(1e6)} numberLocale={lang} resetToken={rig.reset}
            empty={v===undefined} placeholder="—" onEmpty={()=>edit()} showError
            onValidityChange={ok=>{if(!ok)edit();}}
            onValueChange={n=>edit(kg?toKilograms(n,weightUnit):toMillimeters(n,unit))}/>
        </label>;
      })}
      {(["sideShift","minForkLength","centerLimit",...turnFields] as const).map(k=>{
        const v=rig.data[k],label=(k==="sideShift"?copy.shift:k==="minForkLength"?copy.minFork:s[k])+" ("+unit+")"+mark(k);
        const convert=(n:number)=>fromMillimeters(n,unit);
        const edit=(n?:number)=>setRig({...rig,data:{...rig.data,[k]:n}});
        return <label key={k} data-field={k}><span>{label}</span>
          <NumericInput ariaLabel={label} value={convert(v??0)} precision="full"
            min={k==="sideShift"?0:convert(.001)} max={convert(1e6)} numberLocale={lang} resetToken={rig.reset}
            empty={v===undefined||!Number.isFinite(v)} placeholder="—" onEmpty={()=>edit()} showError
            onValidityChange={ok=>{if(!ok)edit(NaN);}}
            onValueChange={n=>edit(toMillimeters(n,unit))}/>
        </label>;
      })}
    </div>
    {(rig.data.minForkLength??0)>(rig.data.forkLength??Infinity)&&<strong role="alert" className={css.lock}>{copy.minFork} ≤ {s.forkLength}</strong>}
    <div className={css.bar}>
      <strong className={validTurn(rig.data)?undefined:css.warning}>{s.loadedTurn}</strong>
      <span className={css.hint}>{s.turnNote}</span>
      {(rig.data.axleOffset??0)>(rig.data.truckLength??Infinity)&&<span role="alert" className={css.warning}>{s.axleOffset} ≤ {s.truckLength}</span>}
    </div>
    <p className={css.hint}>{s.loadNote} {copy.shiftNote} {copy.forkNote}</p>
    {machine&&<BatchTrial key={JSON.stringify(machine)} {...rest} {...{plan,machine,lengthUnit,showLength}}/>}
    {machine?<ManifestSiteReplay plan={fieldGeometry(plan.result.loads[selected].plan,plan.siteMeasured?.[selected]??[])} unload={plan.unload[selected]}
      {...{machine,lengthUnit,weightUnit,showLength,showWeight}}/>:<p role="status">{s.missing}</p>}
    <p className={css.hint}>{s.model}</p>
  </>;
}

function BatchTrial({sheet,plan,settings,machine,blocked,margins,applyFleet,undoFleet,lengthUnit,showLength}:
  Pick<Props,"sheet"|"plan"|"settings"|"lengthUnit"|"showLength">&BatchProps&{machine:SiteOptions}){
  const lang=useLanguage(),s=siteCopy(lang),t=manifestCopy(lang),copy=batchCopy(lang);
  const [trial,setTrial]=useState<ForkBatchResult|"busy"|"applied"|"failed">();
  const active=useRef<Worker|null>(null);
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  function stop(){
    active.current?.terminate();active.current=null;clearTimeout(timer.current);
  }
  useEffect(()=>()=>stop(),[]);
  function start(){
    stop();setTrial("busy");
    try{
      const worker=siteWorker();
      active.current=worker;
      const done=(r:ForkBatchResult|"failed")=>{
        if(active.current!==worker)return;
        stop();setTrial(r);
      };
      const fail=()=>done("failed");
      timer.current=setTimeout(fail,60000);
      worker.onerror=fail;
      worker.onmessageerror=fail;
      worker.onmessage=({data}:MessageEvent<ForkBatchResult>)=>done(data);
      worker.postMessage({sheet,settings,plan,machine,margins});
    }catch{stop();setTrial("failed");}
  }
  const proposal=typeof trial==="object"&&trial.status==="ok"?trial:undefined;
  const issues=proposal?([...new Set([...Object.keys(proposal.before.counts),...Object.keys(proposal.after.counts)])] as
    (keyof typeof proposal.before.counts)[]):[];
  return <div className={css.batch}>
    <div className={css.bar}>
      {trial==="busy"?<button type="button" className="button" data-testid="site-batch-cancel"
        onClick={()=>{stop();setTrial(undefined);}}>{t.cancel}</button>:
        <button type="button" className="button primary" data-testid="site-batch" disabled={blocked} onClick={start}>{copy.trial}</button>}
      {undoFleet&&<button type="button" className="button" data-testid="site-batch-undo" disabled={trial==="busy"}
        onClick={()=>{undoFleet();setTrial(undefined);}}><RotateCcw size={15}/>{copy.undo}</button>}
      <span className={blocked?css.warning:css.hint}>{copy.scope}</span>
    </div>
    {trial==="busy"?<span role="status">{jointCopy(lang).status}…</span>:
      trial==="applied"?<span role="status">{copy.applied}</span>:
      trial==="failed"?<span role="alert">{s.failed}</span>:
      trial&&trial.status!=="ok"?<span role="alert">{s[trial.status]}</span>:null}
    {proposal&&<div className={css.panel} data-testid="site-batch-trial">
      <strong>{copy.issues} · <bdi dir="ltr">{proposal.before.flagged} → {proposal.after.flagged} / {proposal.before.units}</bdi></strong>
      <div className={css.fields}>
        {issues.map(k=><span key={k} data-issue={k}>{s[k]} <bdi dir="ltr" className={proposal.after.counts[k]?css.warning:undefined}>
          {proposal.before.counts[k]??0} → {proposal.after.counts[k]??0}
        </bdi></span>)}
        <span>{copy.depth} <bdi dir="ltr">{showLength(proposal.before.depth)} → {showLength(proposal.after.depth)} {lengthUnit}</bdi></span>
      </div>
      <div className={css.bar}>
        {proposal.changed?<><strong>{s.moved} {proposal.moved}</strong>
          <button type="button" className="button primary" data-testid="site-batch-apply" disabled={blocked}
            onClick={()=>{applyFleet(proposal.plan);setTrial("applied");}}>{copy.apply}</button></>:s.same}
        <span className={css.hint}>{s.model}</span>
      </div>
    </div>}
  </div>;
}

function Reflow({sheet,plan,settings,selected,lengthUnit,showLength,locked,changeLock,apply,undo,machine,incomplete,demo,inputs,onInputs,shifted}:
  Props & {locked:number;changeLock:(n:number)=>void;apply:(p:FieldPlan)=>void;undo?:(()=>void);
    machine?:SiteOptions;incomplete:boolean;demo:boolean;shifted:boolean;inputs?:Margins;onInputs:(m:Margins)=>void}){
  const lang=useLanguage(),s=siteCopy(lang),t=manifestCopy(lang),j=jointCopy(lang);
  const current=plan.result.loads[selected].plan,boxes=current.placements;
  const unit=isLengthUnit(lengthUnit)?lengthUnit:"mm";
  const minGap=settings.cargoGap??0;
  const values=inputs??{spacing:Math.max(minGap,plan.automatic?.gap??0),padding:0,reserve:0};
  const [measure,setMeasure]=useState<SiteMeasure>();
  const [valid,setValid]=useState<Record<string,boolean>>({});
  const [result,setResult]=useState<SiteResult|"busy"|"applied">();
  const active=useRef<Worker|null>(null);
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const busy=result==="busy";
  const invalid=incomplete||shifted||Object.values(valid).includes(false);
  function stop(){
    active.current?.terminate();active.current=null;clearTimeout(timer.current);
  }
  useEffect(()=>()=>stop(),[]);
  function run(){
    stop();setResult("busy");
    try{
      const worker=siteWorker();
      active.current=worker;
      const done=(value:SiteResult)=>{
        if(active.current!==worker)return;
        stop();setResult(value);
      };
      const fail=()=>done({status:"failed"});
      timer.current=setTimeout(fail,60000);
      worker.onerror=fail;
      worker.onmessageerror=fail;
      worker.onmessage=({data}:MessageEvent<SiteResult>)=>done(data);
      worker.postMessage({sheet,plan,settings,request:{selected,locked,...values,machine,measure}});
    } catch {
      stop();setResult({status:"failed"});
    }
  }
  const check=(key:string,ok:boolean)=>{
    setValid(v=>({...v,[key]:ok}));setResult(undefined);
  };
  return <>
    <p className={css.hint}>{s.scope}</p>
    <div className={css.fields}>
      <label data-field="locked"><span>{s.freeze} · <bdi dir="ltr">{locked} / {boxes.length}</bdi></span>
        <NumericInput ariaLabel={s.freeze} disabled={busy} value={locked} min={0} max={boxes.length} integer
          numberLocale={lang} showError onValidityChange={ok=>check("locked",ok)} onValueChange={n=>{
            if(measure&&boxes.slice(0,n).some(b=>b.id===measure.id)){
              setMeasure(undefined);setValid(v=>({...v,dx:true,dy:true,dz:true}));
            }
            changeLock(n);
          }}/>
      </label>
      {(["spacing","padding","reserve"] as const).map(k=>{
        const label=s[k]+" ("+unit+")";
        return <label key={k} data-field={k}><span>{label}</span>
          <NumericInput ariaLabel={label} disabled={busy} value={fromMillimeters(values[k],unit)} numberLocale={lang}
            min={fromMillimeters(k==="spacing"?minGap:0,unit)} max={fromMillimeters(current.container.length,unit)}
            showError precision="full" onValidityChange={ok=>check(k,ok)}
            onValueChange={n=>onInputs({...values,[k]:toMillimeters(n,unit)})}/>
        </label>;
      })}
    </div>
    <FieldSizes {...{plan,selected,lengthUnit,locked,busy,check}} value={measure}
      onChange={m=>{setMeasure(m);setResult(undefined);}}/>
    <div className={css.bar}>
      {busy?<button type="button" className="button" onClick={()=>{stop();setResult(undefined);}}>{t.cancel}</button>:
        <button type="button" className="button primary" data-testid="site-run" disabled={invalid} onClick={run}>{s.solve}</button>}
      {undo&&<button type="button" className="button" data-testid="site-undo" disabled={busy||shifted}
        onClick={()=>{undo();setMeasure(undefined);setValid(v=>({...v,dx:true,dy:true,dz:true}));setResult(undefined);}}><RotateCcw size={15}/>{s.undo}</button>}
      {locked>0&&<span>{t.load} {locked} · <bdi>{boxes[locked-1]?.sku}</bdi></span>}
      {machine&&<span className={css.lock}>{s.machine}{demo?" · "+s.demo:""}</span>}
      {shifted&&<span role="alert">{s.restoreFirst}</span>}
      {incomplete&&<span role="alert">{s.missing}</span>}
    </div>
    {result==="busy"?<p role="status">{j.status}…</p>:result==="applied"?<p role="status">{s.applied}</p>:
      result?.status==="ok"?
        <div className={css.bar} data-testid="site-trial">
          <strong>{s.moved} {result.moved}</strong>
          <span>{s.free} <bdi dir="ltr">{showLength(result.before)} → {showLength(result.after)} {unit}</bdi></span>
          {machine&&<span>{s.flags} <bdi dir="ltr">{result.beforeIssues} → {result.afterIssues}</bdi></span>}
          <span>{t.balance} <bdi dir="ltr">{plan.review.balanceWarnings} → {result.plan.review.balanceWarnings}</bdi></span>
          <button type="button" className="button primary" data-testid="site-apply"
            onClick={()=>{apply(result.plan);setMeasure(undefined);setResult("applied");}}>{s.apply}</button>
        </div>:
        result?<p data-testid="site-feedback" role={result.status==="same"?"status":"alert"}>{s[result.status]}</p>:null}
  </>;
}
