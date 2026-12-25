"use client";
import {useMemo,useState} from "react";
import type {ManifestSheet} from "../lib/packing/business-manifest";
import type {ManifestPlan,ManifestSettings} from "../lib/packing/manifest-fleet";
import type {LengthUnit} from "../lib/packing/units";
import {operationsCopy} from "../lib/packing/operations-copy";
import {jointCopy} from "../lib/packing/joint-load-copy";
import {manifestCopy} from "../lib/packing/manifest-copy";
import {buildDispatch,routeStops,type ScanLog} from "../lib/packing/manifest-dispatch";
import {useLanguage} from "./language";
import {NumericInput} from "./numeric-input";
import {buildKitGroups} from "../lib/packing/manifest-kits";
import {BasisComparison,RowSizes,productLabel} from "./manifest-bases";
import {Scanner,type Download} from "./manifest-scanner";
import {Feedback} from "./manifest-feedback";
import css from "./manifest-operations.module.css";

type Props={
  source:ManifestSheet;sheet:ManifestSheet;expansion:number;settings:ManifestSettings;plan?:ManifestPlan;
  locked:boolean;ready:boolean;confirmed:boolean;selected:number;onSelect:(i:number)=>void;
  download:Download;unit:LengthUnit;revision:number;apply:(s:ManifestSheet,stops?:Record<number,number>)=>void;
  editing:boolean;onEditing:(v:boolean)=>void;log?:ScanLog;onLog:(s?:ScanLog)=>void;
};
function StopEditor({source,settings,apply,disabled,onEditing}:{source:ManifestSheet;settings:ManifestSettings;apply:Props["apply"];disabled:boolean;onEditing:Props["onEditing"]}){
  const lang=useLanguage(),c=operationsCopy(lang),t=manifestCopy(lang);
  const [index,setIndex]=useState(0);
  const [next,setNext]=useState<number>();
  const [valid,setValid]=useState(true);
  const [reset,setReset]=useState(0);
  const edited=next!==undefined||!valid;
  const groups=useMemo(()=>settings.keepKits?buildKitGroups(source).groups:[],[settings.keepKits,source]);
  const rows=source.rows.filter(r=>!groups.some(g=>g.rows.slice(1).includes(r.row)));
  const entry=rows[index]??rows[0],group=groups.find(g=>g.rows.includes(entry.row));
  const affected=group?.rows??[entry.row];
  const current=(r:typeof entry)=>settings.stops[r.row]??r.product.orderLine?.stop??0;
  const stop=next??current(entry);
  return <div className={css.row} data-testid="stop-editor">
    <label>SKU<select value={index} disabled={disabled||edited} onChange={e=>{setIndex(+e.target.value);setNext(undefined);setValid(true);}}>
      {rows.map((r,i)=><option key={r.row} value={i}>{productLabel(r)} · {current(r)?t.stop+" "+current(r):t.missing} {r.product.orderLine?.destination}</option>)}
    </select></label>
    <label>{t.stop}<NumericInput key={index+"-"+reset} min={1} max={999} integer value={stop} empty={!stop} numberLocale={lang}
      ariaLabel={t.stop+" · SKU"} disabled={disabled} onValueChange={v=>{setNext(v);onEditing(true);}} onValidityChange={ok=>{setValid(ok);if(!ok)onEditing(true);}} showError/></label>
    <button className="button" type="button" disabled={disabled||!valid||!next} onClick={()=>{
      apply(source,{...settings.stops,...Object.fromEntries(affected.map(n=>[n,next!]))});setNext(undefined);
    }}>{c.apply} · {t.row} {affected.join(", ")}</button>
    {edited&&<button type="button" className="button" onClick={()=>{setNext(undefined);setValid(true);setReset(n=>n+1);onEditing(false);}}>{jointCopy(lang).reset}</button>}
  </div>;
}

export function ManifestOperations({source,sheet,settings,plan,expansion,locked,ready,confirmed,selected,onSelect,
  download,unit,revision,apply,log,onLog,editing,onEditing}:Props){
  const lang=useLanguage(),t=manifestCopy(lang),c=operationsCopy(lang);
  const [tab,setTab]=useState<"compare"|"dispatch"|"feedback">("compare");
  const [trip,setTrip]=useState("");
  const dispatch=useMemo(()=>{
    if(!plan)return;
    try{return buildDispatch(sheet,plan);}catch{return null;}
  },[sheet,plan]);
  const missing=source.rows.filter(r=>!(settings.stops[r.row]??r.product.orderLine?.stop));
  const disabled=!ready||locked||!!log;
  const identity=JSON.stringify([source.name,source.rows.map(r=>[r.row,r.product.sku,r.product.name,r.part,r.cartons,r.pallets])]);
  return <section className={css.panel} data-testid="operations">
    <div className={css.row}>
      {(["compare","dispatch","feedback"] as const).map(k=><button type="button" className="button" key={k}
        disabled={editing&&k!==tab} aria-pressed={tab===k} data-testid={"operations-"+k} onClick={()=>setTab(k)}>
        {c[k]} {k==="dispatch"&&missing.length>0?" · "+t.missing+" ("+t.row+") "+missing.length:""}</button>)}
      {log&&<strong>{log.trip} · {c.checked} {log.times.reduce((n,v)=>n+v.length,0)} / {2*source.totals.units}</strong>}
    </div>
    <div hidden={tab!=="compare"}>
      {plan&&!editing&&<BasisComparison key={revision} {...{source,expansion,plan,settings}}/>}
      <RowSizes key={JSON.stringify(source.rows.map(r=>r.product.dimensionAllowance))+":"+expansion} {...{source,expansion,unit,disabled,apply,onEditing}}/>
    </div>
    {tab!=="compare"&&<div className={css.row}>
      <label>{c.trip}<input value={trip} maxLength={80} autoComplete="off" data-testid="trip" disabled={!!log}
        onChange={e=>setTrip(e.target.value)}/></label>
      {tab==="dispatch"&&missing.length>0&&<button type="button" className="button" disabled={disabled||editing} data-testid="assign-stop"
        onClick={()=>apply(source,{...settings.stops,...Object.fromEntries(missing.map(r=>[r.row,1]))})}>{c.assign}</button>}
      {!plan&&<span>{t.run}</span>}
      {dispatch===null&&<span role="alert">{t.failed}</span>}
    </div>}
    {tab==="dispatch"&&!log&&<StopEditor key={JSON.stringify([settings.stops,settings.keepKits])} {...{source,settings,apply,disabled,onEditing}}/>}
    {tab==="dispatch"&&dispatch&&dispatch.routes.length>1&&<div className={css.row} role="group" aria-label={c.perContainer}>
      {dispatch.routes.map((route,i)=><button type="button" className="button small" key={i} aria-pressed={selected===i}
        onClick={()=>onSelect(i)}>#{i+1} · {t.stop} {routeStops(route).map(([s])=>s||"—").join(" → ")} · {t.cartons} {route.cartons}
        {log?" · "+log.times[i].length+"/"+(2*route.load.length):""}</button>)}
    </div>}
    {tab==="dispatch"&&!editing&&dispatch&&<Scanner key={revision+"-"+trip+"-"+selected} {...{dispatch,selected,onSelect,download,trip,log,onLog,identity}}
      canStart={!locked&&ready&&confirmed}/>}
    {tab==="feedback"&&<Feedback key={revision+"-"+trip} {...{source,log,trip,expansion,unit,disabled,apply,download}} dispatch={dispatch??undefined}/>}
  </section>;
}
