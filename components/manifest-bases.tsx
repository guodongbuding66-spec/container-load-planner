"use client";
import {useEffect,useMemo,useState} from "react";
import type {ManifestRow,ManifestSheet} from "../lib/packing/business-manifest";
import {DIMENSION_AXES,emptyDimensionAllowance,type DimensionSize} from "../lib/packing/dimension-allowance";
import {expansionFor} from "../lib/packing/carton-expansion";
import {BASES,manifestEnvelope,manifestSizeKey} from "../lib/packing/manifest-envelope";
import type {ManifestPlan,ManifestSettings} from "../lib/packing/manifest-fleet";
import {openManifestWorker,parkManifestWorker} from "../lib/packing/manifest-client";
import {fromMillimeters,toMillimeters,type LengthUnit} from "../lib/packing/units";
import {operationsCopy} from "../lib/packing/operations-copy";
import {manifestCopy} from "../lib/packing/manifest-copy";
import {jointCopy} from "../lib/packing/joint-load-copy";
import {useLanguage} from "./language";
import {UnitInput} from "./ui/unit-input";
import css from "./manifest-operations.module.css";

export function Triple({title,value,unit,onChange,onValid,disabled=false}:{title:string;value:DimensionSize;unit:LengthUnit|"%";
  onChange:(v:DimensionSize)=>void;onValid:(id:string,valid:boolean)=>void;disabled?:boolean}){
  const lang=useLanguage();
  return <div className={css.triple}>{DIMENSION_AXES.map((a,i)=><label key={a}>
    <span>{"LWH"[i]}</span><UnitInput ariaLabel={title+" "+"LWH"[i]} unit={unit}
      disabled={disabled} numberLocale={lang} min={unit==="%"?0:fromMillimeters(0.001,unit)}
      max={unit==="%"?100:fromMillimeters(100000,unit)} precision="full" showError
      value={unit==="%"?value[a]:fromMillimeters(value[a],unit)}
      onValidityChange={ok=>onValid(title+a,ok)}
      onValueChange={n=>onChange({...value,[a]:unit==="%"?n:toMillimeters(n,unit)})}/>
  </label>)}</div>;
}
export function productLabel(row:ManifestRow){
  return "#"+row.row+" · "+row.product.sku+" "+row.part+" · "+row.product.name;
}

export function RowSizes({source,expansion,unit,disabled,apply,onEditing}:{source:ManifestSheet;expansion:number;unit:LengthUnit;
  disabled:boolean;onEditing:(v:boolean)=>void;apply:(s:ManifestSheet)=>void}){
  const lang=useLanguage(),c=operationsCopy(lang),t=manifestCopy(lang);
  const [index,setIndex]=useState(()=>Math.max(0,source.rows.findIndex(r=>!r.pallets)));
  const [draft,setDraft]=useState(source);
  const [reset,setReset]=useState(0);
  const [invalid,setInvalid]=useState<Record<string,boolean>>({});
  const bad=Object.values(invalid).some(Boolean);
  const row=draft.rows[index],p=row.product,rates=p.dimensionAllowance?.axisPercent,actual=p.dimensionAllowance?.measured;
  const valid=(key:string,ok:boolean)=>{if(!ok)onEditing(true);setInvalid(old=>({...old,[key]:!ok}));};
  function change(data:{measured?:DimensionSize;axisPercent?:DimensionSize}){
    onEditing(true);
    const dimensionAllowance={...(p.dimensionAllowance??emptyDimensionAllowance()),...data};
    setDraft({...draft,rows:draft.rows.map((r,i)=>i===index?{...r,product:{...p,dimensionAllowance}}:r)});
  }
  const conservative=manifestEnvelope(draft,expansion).rows[index].product;
  const size=(d:DimensionSize)=>DIMENSION_AXES.map(a=>fromMillimeters(d[a],unit).toLocaleString(lang,{maximumFractionDigits:6})).join(" × ")+" "+unit;
  return <fieldset disabled={disabled} className={css.editor} data-testid="manifest-axes">
    <div className={css.row}>
      <label>SKU<select value={index} disabled={bad} onChange={e=>setIndex(+e.target.value)}>
        {draft.rows.map((r,i)=><option value={i} key={r.row}>{productLabel(r)} {r.product.dimensionAllowance?.measured?"✓":""} {r.product.dimensionAllowance?.axisPercent?"%":""}</option>)}
      </select></label>
      <span>{row.pallets?t.pallets:t.loose} · {c.nominal} <bdi dir="ltr">{size(p)}</bdi></span>
      <strong>{c.conservative} <bdi dir="ltr">{bad?"—":size(conservative)}</bdi></strong>
    </div>
    <div className={css.form} key={row.row+"-"+reset}>
      {!row.pallets&&<div><label><input type="checkbox" checked={!!rates} disabled={bad}
        onChange={e=>change({axisPercent:e.target.checked?expansionFor(p,expansion):undefined})}/>{c.axes} (%)</label>
        {rates&&<Triple title={c.axes} value={rates} unit="%" onChange={axisPercent=>change({axisPercent})} onValid={valid}/>}</div>}
      <div><label><input type="checkbox" checked={!!actual} disabled={bad}
        onChange={e=>change({measured:e.target.checked?{length:p.length,width:p.width,height:p.height}:undefined})}/>{c.measured} ({unit})</label>
        {actual&&<Triple title={c.measured} value={actual} unit={unit} onChange={measured=>change({measured})} onValid={valid}/>}</div>
    </div>
    <div className={css.row}>
      <button className="button primary" type="button" disabled={bad||draft===source} onClick={()=>apply(draft)}>{c.apply}</button>
      {(bad||draft!==source)&&<button className="button" type="button" onClick={()=>{setDraft(source);setInvalid({});setReset(n=>n+1);onEditing(false);}}>{jointCopy(lang).reset}</button>}
      <span>{c.formula}</span>
    </div>
  </fieldset>;
}

function metrics(sheet:ManifestSheet,plan:ManifestPlan){
  const byId=new Map(sheet.rows.map(r=>[r.product.id,r.cartons/r.product.quantity]));
  const missing=plan.result.remaining.reduce((n,r)=>n+r.quantity*byId.get(r.id)!,0);
  return {loads:plan.result.loads.length,missing,tail:plan.tailFill,balance:plan.review.balanceWarnings};
}
type Metrics=ReturnType<typeof metrics>;
/** A single secondary worker processes only distinct geometries. A change
 * to the allocation, inputs or rules invalidates all secondary results. */
export function BasisComparison({source,expansion,settings,plan}:{source:ManifestSheet;expansion:number;settings:ManifestSettings;plan:ManifestPlan}){
  const lang=useLanguage(),c=operationsCopy(lang),t=manifestCopy(lang),j=jointCopy(lang);
  const variants=useMemo(()=>BASES.map(kind=>{
    const sheet=manifestEnvelope(source,expansion,kind);
    return {kind,sheet,id:manifestSizeKey(sheet)};
  }),[source,expansion]);
  const main=variants[2];
  const [extra,setExtra]=useState<Record<string,Metrics|null>>({});
  useEffect(()=>{
    const queue=[...new Map(variants.filter(v=>v.id!==main.id).map(v=>[v.id,v])).values()];
    let active:Worker|undefined,timeout:ReturnType<typeof setTimeout>|undefined,cancelled=false;
    const controller=new AbortController();
    async function next(){
      const item=queue.shift();
      if(!item||cancelled)return;
      let finished=false;
      function done(value:Metrics|null){
        if(cancelled||finished)return;
        finished=true;clearTimeout(timeout);
        if(active){if(value)parkManifestWorker(active);else active.terminate();}
        active=undefined;
        setExtra(old=>({...old,[item!.id]:value}));
        next();
      }
      try{
        active=await openManifestWorker(controller.signal);
        if(cancelled){active.terminate();return;}
        active.onerror=active.onmessageerror=()=>done(null);
        active.onmessage=({data})=>{
          if(data.failed)done(null);
          else if(data.plan)done(metrics(item!.sheet,data.plan));
        };
        timeout=setTimeout(()=>done(null),120000);
        active.postMessage({sheet:item.sheet,settings});
      }catch{done(null);}
    }
    next();
    return ()=>{cancelled=true;controller.abort();clearTimeout(timeout);active?.terminate();};
  },[variants,main,settings]);
  const measured=source.rows.filter(r=>r.product.dimensionAllowance?.measured).length;
  return <div data-testid="basis-comparison">
    <div className={css.cards}>{variants.map(({id,kind,sheet})=>{
      const m=id===main.id?metrics(sheet,plan):extra[id];
      return <div key={kind} data-basis={kind}>
        <span>{c[kind]} {kind==="measured"&&<bdi>{measured}/{source.rows.length} · {t.row}</bdi>}</span>
        <strong>{m?c.containers+" "+m.loads+" · "+t.unallocated+" "+m.missing:m===null?t.failed:t.reading}</strong>
        <span>{sheet.totals.volume.toLocaleString(lang,{maximumFractionDigits:4})} m³ {m&&<> · {j.tailFill} {m.tail.toLocaleString(lang,{style:"percent",maximumFractionDigits:1})} · {t.balance} {m.balance}</>}</span>
      </div>;
    })}</div>
  </div>;
}
