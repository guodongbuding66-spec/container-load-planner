"use client";
import {useState} from "react";
import type {ManifestSheet} from "../lib/packing/business-manifest";
import {DIMENSION_AXES,emptyDimensionAllowance,type DimensionSize} from "../lib/packing/dimension-allowance";
import {type ActualOrder,feedbackOrder,orderKey,readFeedback,recommendation,FEEDBACK_KEY} from "../lib/packing/manifest-feedback";
import {checkedCartons,type Dispatch,type ScanLog} from "../lib/packing/manifest-dispatch";
import type {LengthUnit} from "../lib/packing/units";
import {operationsCopy} from "../lib/packing/operations-copy";
import {manifestCopy} from "../lib/packing/manifest-copy";
import {useLanguage} from "./language";
import {NumericInput} from "./numeric-input";
import {Triple,productLabel} from "./manifest-bases";
import {downloadTable,type Download} from "./manifest-scanner";
import css from "./manifest-operations.module.css";

function historySnapshot(){
  try{return readFeedback(localStorage.getItem(FEEDBACK_KEY));}catch{return null;}
}
export function Feedback({source,dispatch,log,trip,unit,expansion,disabled,apply,download}:{
  source:ManifestSheet;dispatch?:Dispatch;log?:ScanLog;trip:string;unit:LengthUnit;expansion:number;disabled:boolean;
  apply:(value:ManifestSheet)=>void;download:Download;
}){
  const lang=useLanguage(),c=operationsCopy(lang),t=manifestCopy(lang);
  const [history,setHistory]=useState(historySnapshot);
  const [notice,setNotice]=useState<{key:"limit"|"invalid"|"conflict"}|{key:"saved";trip:string}>();
  const message=!notice?"":notice.key==="saved"?c.local+" · "+notice.trip:
    notice.key==="limit"?c.history+" · 200 / 200 · "+c.remove:
    notice.key==="conflict"?c.conflict:c.conflict+" · "+c.invalid;
  const [values,setValues]=useState<Record<number,number>>({});
  const [observations,setObservations]=useState<Record<number,DimensionSize>>({});
  const [invalid,setInvalid]=useState<Record<string,boolean>>({});
  const [index,setIndex]=useState(0),[confirmed,setConfirmed]=useState(false);
  if(!history)return <p role="alert">{c.conflict}</p>;
  const planned=dispatch?.routes.map(r=>r.cartons)??[];
  const actual=dispatch?.routes.map((r,i)=>log?checkedCartons(r,log.times[i]).loaded:values[i])??[];
  const duplicate=history.some(h=>h.trip===orderKey(trip));
  const bad=Object.values(invalid).some(Boolean);
  const complete=planned.reduce((n,q)=>n+q,0)===source.totals.cartons;
  const matched=actual.every((n,i)=>n===planned[i]);
  const locked=!complete||!planned.length||!actual.every(Number.isSafeInteger)||!!log&&!matched||bad||!orderKey(trip)||!confirmed||duplicate;
  const rows=source.rows.filter(r=>!r.pallets);
  const selected=rows[index],sample=selected&&observations[selected.row];
  const suggested=rows.map(r=>({r,...recommendation(history,r,trip,expansion)}));
  const valid=(id:string,ok:boolean)=>setInvalid(old=>({...old,[id]:!ok}));
  const dirty=()=>{setConfirmed(false);setNotice(undefined);};
  function write(next:ActualOrder[]){
    if(JSON.stringify(historySnapshot())!==JSON.stringify(history))throw Error("stale");
    if(next.length)localStorage.setItem(FEEDBACK_KEY,JSON.stringify(next));
    else localStorage.removeItem(FEEDBACK_KEY);
    setHistory(next);dirty();
  }
  function save(){
    if(locked||!history)return;
    try{
      const record=feedbackOrder(source,trip,planned,actual,new Date().toISOString(),!!log,observations);
      if(history.length>=200){setNotice({key:"limit"});return;}
      write([record,...history]);
      setNotice({key:"saved",trip:record.trip});
    }catch{setNotice({key:"invalid"});}
  }
  function exportHistory(){
    if(!history)return;
    const header=[c.trip,"UTC",t.number,c.planned,c.actual,c.difference,"QR","SKU",c.partCode,c.nominal+" L/W/H (mm)",c.measured+" L/W/H (mm)",c.expansion+" L/W/H (%)"];
    downloadTable(download,c.history,[header,...history.flatMap(o=>[
      ...o.actual.map((n,i)=>[o.trip,o.at,i+1,o.planned[i],n,n-o.planned[i],Number(o.verified),"","","","",""]),
      ...o.samples.map(s=>{
        const [sku,part,,l,w,h]=JSON.parse(s.key);
        return [o.trip,o.at,"","","","",Number(o.verified),sku,part,[l,w,h].join(" × "),DIMENSION_AXES.map(a=>s.actual[a]).join(" × "),DIMENSION_AXES.map(a=>s.percent[a]).join(" / ")];
      })])]);
  }
  return <div className={css.stack} data-testid="feedback">
    <strong>{c.suggest} · {c.rule}</strong>
    {suggested.some(s=>s.count>0)&&<div className={css.scroll}><table><thead><tr>
      <th>SKU</th><th>{c.history}</th><th>{c.suggest} L / W / H (%)</th>
    </tr></thead><tbody>{suggested.filter(s=>s.count>0).map(s=><tr key={s.r.row}>
      <td>{productLabel(s.r)}</td><td>{s.count}</td><td>{s.count<3?"—":DIMENSION_AXES.map(a=>s.rates[a]).join(" / ")}</td>
    </tr>)}</tbody></table></div>}
    {suggested.some(s=>s.changed)&&<button type="button" className="button primary" data-testid="apply-calibration" disabled={disabled||!!log||!orderKey(trip)}
      onClick={()=>apply({...source,rows:source.rows.map(row=>{
        const update=suggested.find(s=>s.r===row&&s.changed);
        if(!update)return row;
        return {...row,product:{...row.product,dimensionAllowance:{...(row.product.dimensionAllowance??emptyDimensionAllowance()),axisPercent:update.rates}}};
      })})}>{c.suggest} · {c.apply}</button>}
    {planned.length>0&&<>
      {!complete&&<strong>{c.incomplete} · {t.unallocated} {source.totals.cartons-planned.reduce((n,q)=>n+q,0)}</strong>}
      <div className={css.form}>{planned.map((count,i)=><label key={i}>{t.number} {i+1} · {c.planned} {count} · {c.actual}
        <NumericInput integer min={0} max={1000000} value={actual[i]??0} disabled={!!log} empty={actual[i]===undefined}
          numberLocale={lang} showError ariaLabel={c.actual+" "+(i+1)}
          onValueChange={v=>{dirty();setValues({...values,[i]:v});}} onValidityChange={ok=>valid("#"+i,ok)}/>
        {actual[i]!==undefined&&<span>{c.difference} {actual[i]-count}</span>}
      </label>)}</div>
      {!!selected&&<div className={css.stack}>
        <div className={css.row}><label>{c.measured} · {t.loose} ({unit}) <select disabled={bad} value={index} onChange={e=>setIndex(+e.target.value)}>
          {rows.map((r,i)=><option value={i} key={r.row}>{productLabel(r)} {observations[r.row]?"✓":""}</option>)}
        </select></label>
        <label><input type="checkbox" checked={!!sample} disabled={bad} onChange={e=>{
          const p=selected.product,next={...observations};
          if(e.target.checked)next[selected.row]={length:p.length,width:p.width,height:p.height};
          else delete next[selected.row];
          setObservations(next);dirty();
        }}/>{c.measured} · {selected.product.sku}</label>
        {rows.some(r=>r.product.dimensionAllowance?.measured)&&<button className="button" type="button" disabled={bad}
          onClick={()=>{
            const next={...observations};
            for(const r of rows)if(r.product.dimensionAllowance?.measured&&!next[r.row])next[r.row]=r.product.dimensionAllowance.measured;
            setObservations(next);dirty();
          }}>{c.useMeasured}</button>}
        </div>
        {sample&&<Triple key={selected.row} title={c.measured} value={sample} unit={unit} onValid={valid}
          onChange={v=>{dirty();setObservations({...observations,[selected.row]:v});}}/>}
      </div>}
      <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>{c.confirmActual} · {c.measured} {Object.keys(observations).length}/{rows.length} · {c.storage}</label>
      <div className={css.row}>
        <button type="button" className="button primary" data-testid="save-feedback" disabled={locked} onClick={save}>{c.save}</button>
        <output>{message||(duplicate?c.exists:log&&!matched?c.incomplete:"")}</output>
      </div>
    </>}
    <div className={css.row}><strong>{c.history} · {history.length}/200</strong>
      <button type="button" className="button" disabled={!history.length} onClick={exportHistory}>{c.history} · CSV</button>
    </div>
    {!!history.length&&<div className={css.scroll}><table><thead><tr>
      <th>{c.trip}</th><th>UTC</th><th>{c.actual}</th><th>{c.difference}</th><th>{c.measured}</th><th>QR</th><th>{c.remove}</th>
    </tr></thead><tbody>{history.map(o=><tr key={o.trip}><td>{o.trip}</td><td>{o.at.slice(0,10)}</td>
      <td>{o.actual.join(" / ")}</td><td>{o.actual.map((n,i)=>n-o.planned[i]).join(" / ")}</td>
      <td>{o.samples.length}</td><td>{o.verified?"✓":"—"}</td>
      <td><button type="button" className="button small" onClick={()=>{
        if(window.confirm(c.remove+" · "+o.trip+"?"))try{write(history.filter(x=>x!==o));}catch{setNotice({key:"conflict"});}
      }}>{c.remove}</button></td></tr>)}</tbody></table></div>}
  </div>;
}
