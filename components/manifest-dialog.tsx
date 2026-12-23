"use client";
import {useCallback,useEffect,useRef,useState,useMemo} from "react";
import type {ManifestSheet} from "../lib/packing/business-manifest";
import {handlingCopy} from "../lib/packing/handling-copy";
import {manifestClearances} from "../lib/packing/manifest-clearances";
import type {ManifestPlan,ManifestSettings,StackMode} from "../lib/packing/manifest-fleet";
import {buildKitGroups} from "../lib/packing/manifest-kits";
import {jointCopy} from "../lib/packing/joint-load-copy";
import {ManifestSequence,supportStep} from "./manifest-sequence";
import {fromKilograms,toKilograms,type WeightUnit} from "../lib/packing/units";
import {toCsvCell} from "../lib/packing/csv";
import {manifestCopy} from "../lib/packing/manifest-copy";
import {FeatureDialog} from "./feature-dialog";
import {NumericInput} from "./numeric-input";
import {useLanguage} from "./language";

type Props={
  file:File;clearance:number;onClose:()=>void;
  download:(filename:string,content:BlobPart,type:string)=>void;
  lengthUnit:string;weightUnit:WeightUnit;showLength:(v:number)=>string;showWeight:(v:number)=>string;
};
type Response={sheets?:ManifestSheet[];plan?:ManifestPlan;progress?:number;failed?:boolean};

export function ManifestDialog({file,clearance,onClose,download,lengthUnit,weightUnit,showLength,showWeight}:Props){
  const lang=useLanguage(),t=manifestCopy(lang),j=jointCopy(lang),h=handlingCopy(lang);
  const [sheets,setSheets]=useState<ManifestSheet[]>([]);
  const [index,setIndex]=useState(0);
  const [settings,setSettings]=useState<ManifestSettings>({containerId:"40hq",limit:15,clearance,stops:{},keepKits:true});
  const [valid,setValid]=useState<Record<string,boolean>>({});
  const [plan,setPlan]=useState<ManifestPlan>();
  const [selected,setSelected]=useState(0);
  const [progress,setProgress]=useState<number|null>(null);
  const [failed,setFailed]=useState(false);
  const [confirmed,setConfirmed]=useState(false);
  const action=useRef<Worker|null>(null);
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const report=useRef<HTMLElement|null>(null);
  const busy=progress!==null;
  const sheet=sheets[index];
  const totals=sheet?.totals;
  const current=plan?.result.loads[selected]?.plan;
  const format=(v:number)=>v.toLocaleString(lang,{maximumFractionDigits:6});
  function stop(){
    action.current?.terminate();action.current=null;clearTimeout(timer.current);
  }
  const start=useCallback((input:{file:File}|{sheet:ManifestSheet;settings:ManifestSettings})=>{
    stop();
    setPlan(undefined);setSelected(0);setFailed(false);setProgress(0);
    try{
      const worker=new Worker(new URL("../lib/packing/manifest.worker.ts",import.meta.url),{type:"module"});
      action.current=worker;
      const fail=()=>{if(action.current===worker){stop();setFailed(true);setProgress(null);}};
      worker.onerror=fail;worker.onmessageerror=fail;
      timer.current=setTimeout(fail,120000);
      worker.onmessage=({data}:MessageEvent<Response>)=>{
        if(action.current!==worker)return;
        if(data.failed){fail();return;}
        if(data.progress!==undefined){setProgress(data.progress);return;}
        stop();setProgress(null);
        if(data.sheets)setSheets(data.sheets);
        if(data.plan){
          setPlan(data.plan);
          requestAnimationFrame(()=>report.current?.scrollIntoView({block:"start"}));
        }
      };
      worker.postMessage(input);
    }catch{stop();setProgress(null);setFailed(true);}
  },[]);
  useEffect(()=>{
    const id=window.setTimeout(()=>start({file}),0);
    return ()=>{clearTimeout(id);stop();};
  },[file,start]);
  function update(next:Partial<ManifestSettings>){
    setSettings(s=>({...s,...next}));setPlan(undefined);setFailed(false);setConfirmed(false);
  }
  const kits=useMemo(()=>sheet&&!sheet.error?buildKitGroups(sheet):null,[sheet]);
  const stopFor=(row:number)=>settings.stops[row]??sheet.rows.find(r=>r.row===row)?.product.orderLine?.stop??0;
  const conflicts=settings.keepKits&&kits?[...kits.conflicts,...kits.groups.flatMap(g=>
    new Set(g.rows.map(stopFor)).size>1?g.rows:[])]:[];
  const [reset,setReset]=useState(0);
  const automatic=(row:number)=>!!settings.stackMode&&!settings.stacking?.[row]&&
    (settings.stackMode!=="loose"||!sheet.rows.find(r=>r.row===row)?.pallets);
  const rule=(row:number)=>settings.stacking?.[row]??{layers:automatic(row)?(settings.stackMode==="height"?99:2):1,topKg:0};
  const modeLabel=settings.stackMode?h[settings.stackMode]:h.custom;
  const space=useMemo(()=>current?manifestClearances(current):undefined,[current]);
  const editRule=(row:number,patch:Partial<ReturnType<typeof rule>>)=>
    update({stacking:{...settings.stacking,[row]:{...rule(row),...patch}}});
  const kitName=(row:number)=>settings.keepKits?kits?.groups.find(g=>g.rows.includes(row))?.name??"":"";
  const policy=settings.keepKits?j.kitRule:t.split;
  const mix=new Map<string,number>();
  for(const {plan:load} of plan?.result.loads??[])mix.set(load.container.id,(mix.get(load.container.id)??0)+1);
  const ready=!conflicts.length&&!!sheet&&!sheet.error&&!busy&&confirmed&&Object.values(valid).every(Boolean);
  const byId=new Map(sheet?.rows.map(r=>[r.product.id,r]));
  const contained=(id:string)=>{const row=byId.get(id)!;return row.cartons/row.product.quantity;};
  const pending=plan?.result.remaining.filter(p=>p.quantity>0)??[];
  const missing=pending.reduce((sum,p)=>sum+contained(p.id)*p.quantity,0);

  const csvNumber=(value:number)=>Number(value.toPrecision(15));
  function exportDraft(){
    if(!plan||!ready)return;
    const lines:(string|number)[][]=[
      [t.draft,sheet.name,t.cartons,totals.cartons,t.unallocated,missing,t.balance,plan.review.balanceWarnings,t.missing,plan.review.unassigned],
      [t.review,j.origin],[j.confirm,j.bound,plan.lowerBound,"m²",plan.floorArea/1e6,t.gap+" (mm)",clearance],[policy,settings.stackMode?h.warning:j.stackNote,j.stacked,plan.stacked,j.tailFill,csvNumber(plan.tailFill),j.sets,plan.counts.flat().reduce((n,g)=>n+g.sets,0),h.label,modeLabel],
      [t.number,t.type,t.load,t.unload,t.stop,t.row,"SKU",t.units,t.pallets,t.cartons,t.gross+" (kg)","X (mm)","Y (mm)","Z (mm)","ΔX (mm)","ΔY (mm)","ΔZ (mm)",j.support+" ("+t.load+")",j.kits,t.part,j.layers,j.rating+" (kg)",t.balance]
    ];
    plan.result.loads.forEach(({plan:load},i)=>load.placements.forEach((b,n)=>{
      const r=byId.get(b.productId)!;
      lines.push([i+1,load.container.id.toUpperCase(),n+1,plan.unload[i].indexOf(b.id)+1,stopFor(r.row)||"",r.row,b.sku,1,r.pallets?1:0,contained(b.productId),csvNumber(b.weight),b.x,b.y,b.z,b.dx,b.dy,b.dz,
        supportStep(load.placements,b)||j.floor,kitName(r.row),r.part,rule(r.row).layers,automatic(r.row)?"":rule(r.row).topKg,load.metrics.centerOfGravity.balanced?0:1]);
    }));
    for(const p of pending){
      const r=byId.get(p.id)!;
      lines.push([t.unallocated,"","","",stopFor(r.row)||"",r.row,p.sku,p.quantity,r.pallets?p.quantity:0,p.quantity*contained(p.id),csvNumber(p.weight*p.quantity),
        "","","","","","","",kitName(r.row),r.part,rule(r.row).layers,automatic(r.row)?"":rule(r.row).topKg,""]);
    }
    download("CargoFit-"+t.draft+".csv","\uFEFF"+lines.map(line=>line.map(toCsvCell).join(",")).join("\r\n"),"text/csv;charset=utf-8");
  }

  return <FeatureDialog wide title={t.title} subtitle={file.name} onClose={onClose} footer={<>
    {plan&&<button type="button" className="button" disabled={!ready} onClick={exportDraft}>{t.download} · CSV</button>}
    {busy?<button type="button" className="button" onClick={()=>{stop();setProgress(null);setFailed(true);}}>{t.cancel}</button>:
      <button type="button" className="button primary" disabled={!ready} onClick={()=>start({sheet,settings})}>{t.run}</button>}
  </>}>
    <div className="manifest-body">
      {busy&&<p role="status">{sheet?t.run+" · "+progress+"%":t.reading+"…"}</p>}
      {failed&&<p role="alert">{sheet?t.failed:t.invalid}</p>}
      {!!sheets.length&&<div className="manifest-controls">
        <label>{t.sheet}<select disabled={busy} value={index} onChange={e=>{setIndex(Number(e.target.value));update({stops:{},stacking:{},stackMode:undefined});setValid(v=>({limit:v.limit??true}));}}>
          {sheets.map((s,i)=><option key={s.name} value={i}>{s.name}{s.error?" ⚠ "+s.error:""}</option>)}
        </select></label>
        <label>{t.type}<select disabled={busy} value={settings.containerId} onChange={e=>update({containerId:e.target.value})}>
          {["20gp","40gp","40hq"].map(id=><option key={id} value={id}>{id.toUpperCase()}</option>)}
        </select></label>
        <label>{t.limit}<NumericInput value={settings.limit} integer min={1} max={50} disabled={busy} ariaLabel={t.limit} onValueChange={limit=>update({limit})} onValidityChange={ok=>setValid(v=>({...v,limit:ok}))}/></label>
        <span>{t.gap} · {showLength(clearance)} {lengthUnit}</span>
      </div>}
      {sheet?.error&&<p role="alert">{sheet.name} · {sheet.error} · {t.invalid}</p>}
      {sheet&&!sheet.error&&<>
        <dl className="manifest-stats">{[
          [t.cartons,format(totals.cartons)],[t.pallets,format(totals.pallets)],[t.loose,format(totals.loose)],[t.units,format(totals.units)],
          [t.gross,showWeight(totals.gross)+" "+weightUnit],[t.net,showWeight(totals.net)+" "+weightUnit],
          [t.tare,showWeight(totals.tare)+" "+weightUnit],["m³",format(totals.volume)]
        ].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        {sheet.rows.some(r=>r.uncertainPart)&&<p className="manifest-note">{t.part} · {sheet.rows.filter(r=>r.uncertainPart).map(r=>t.row+" "+r.row+" ("+r.part+")").join(", ")}</p>}
        <div className="manifest-options">
          <label><input type="checkbox" data-testid="keep-kits" disabled={busy} checked={!!settings.keepKits} onChange={e=>update({keepKits:e.target.checked})}/>{j.kits}</label>
          {settings.containerId!=="20gp"&&<label><input type="checkbox" data-testid="small-tail" disabled={busy} checked={!!settings.allowSmallTail} onChange={e=>update({allowSmallTail:e.target.checked})}/>{j.tail}</label>}
        </div>
        {settings.allowSmallTail&&settings.containerId!=="20gp"&&<p>{j.tailNote}</p>}
        {settings.keepKits&&kits&&<div className="manifest-groups">
          <strong>{j.kits} {kits.groups.length} · {j.sets} {kits.groups.reduce((n,g)=>n+g.sets,0)}</strong>
          <p>{j.kitRule}</p>
          {kits.groups.map(g=><bdi className="manifest-kit" key={g.key}>{g.name} × {g.sets} · {t.row} {g.rows.join(", ")}</bdi>)}
          {kits.ungrouped.length>0&&<p>{t.row} {kits.ungrouped.join(", ")} · {t.split}</p>}
          {!!conflicts.length&&<p role="alert">{j.conflict} · {t.row} {conflicts.join(", ")}</p>}
        </div>}
        <div className="manifest-options"><strong>{j.rules}</strong>
          <button type="button" className="button" disabled={busy} onClick={()=>{
            setReset(n=>n+1);update({stacking:{},stackMode:undefined});
            setValid(v=>Object.fromEntries(Object.entries(v).filter(([k])=>!k.startsWith("stack"))));
          }}>{j.reset}</button></div>
        <div className="manifest-controls">
          <label>{h.label}
            <select data-testid="stack-mode" disabled={busy} value={settings.stackMode??""}
              onChange={e=>{setReset(n=>n+1);update({stackMode:(e.target.value||undefined) as StackMode|undefined});}}>
              <option value="">{h.custom}</option>
              <option value="loose">{h.loose}</option>
              <option value="double">{h.double}</option>
              <option value="height">{h.height}</option>
            </select>
          </label>
        </div>
        {settings.stackMode?<p className="manifest-note">{h.warning}</p>:<p>{j.stackNote}</p>}
        <div className="manifest-table" key={sheet.name}><table><thead><tr>
          {[t.row,"SKU",t.pallets,t.cartons,t.size+" ("+lengthUnit+")",t.gross+" ("+weightUnit+")",t.stop,j.layers,j.rating+" ("+weightUnit+")"].map(x=><th key={x}>{x}</th>)}
        </tr></thead><tbody>{sheet.rows.map(r=><tr key={r.row}>
          <td>{r.row}</td><td><bdi>{r.product.sku} · {r.product.name} {r.part}</bdi></td><td>{r.pallets||"—"}</td><td>{r.cartons}</td>
          <td dir="ltr">{[r.product.length,r.product.width,r.product.height].map(showLength).join(" × ")}</td><td>{showWeight(r.gross)}</td>
          <td><NumericInput ariaLabel={t.stop+" "+r.row} disabled={busy} min={1} max={999} integer value={stopFor(r.row)}
            empty={!stopFor(r.row)} placeholder="—" onEmpty={()=>update({stops:{...settings.stops,[r.row]:0}})}
            onValueChange={v=>update({stops:{...settings.stops,[r.row]:v}})}
            onValidityChange={ok=>setValid(v=>({...v,[r.row]:ok}))}/></td>
          <td><NumericInput ariaLabel={j.layers+" "+r.row} integer min={1} max={99} resetToken={reset} disabled={busy||automatic(r.row)}
            value={rule(r.row).layers} onValueChange={layers=>editRule(r.row,{layers})}
            onValidityChange={ok=>setValid(v=>({...v,["stackL"+r.row]:ok}))}/></td>
          <td><NumericInput ariaLabel={j.rating+" "+r.row} min={0} resetToken={reset} disabled={busy||automatic(r.row)} empty={automatic(r.row)} placeholder="—" precision="full" numberLocale={lang}
            value={fromKilograms(rule(r.row).topKg,weightUnit)} onValueChange={n=>editRule(r.row,{topKg:toKilograms(n,weightUnit)})}
            onValidityChange={ok=>setValid(v=>({...v,["stackW"+r.row]:ok}))}/></td>
        </tr>)}</tbody></table></div>
        <label className="manifest-confirm"><input disabled={busy} type="checkbox" checked={confirmed} onChange={e=>{setConfirmed(e.target.checked);setPlan(undefined);}}/><span>{j.confirm} · {policy}</span></label>
        <p>{t.review}</p>
      </>}
      {plan&&<section ref={report} className="manifest-results" aria-label={t.draft}>
        <p>{j.bound} {plan.lowerBound} · {format(plan.floorArea/1e6)} m² · {j.stacked} {plan.stacked} · {j.tailFill} {plan.tailFill.toLocaleString(lang,{style:"percent",maximumFractionDigits:2})}</p>
        <h3>{t.draft} · {Array.from(mix,([id,count])=>count+" × "+id.toUpperCase()).join(" + ")||"0"} · {t.cartons} {totals.cartons-missing} / {totals.cartons}</h3>
        <p role="status" className={missing||plan.review.balanceWarnings||plan.review.unassigned?"manifest-note":undefined}>{t.unallocated} {missing} · {t.balance} {plan.review.balanceWarnings} · {t.missing} {plan.review.unassigned}</p>
        {!!pending.length&&<p className="manifest-note">{t.remaining} · {pending.map(p=>"#"+byId.get(p.id)!.row+" "+p.sku+" × "+p.quantity*contained(p.id)).join(" / ")}</p>}
        {!!plan.overArea.length&&<p role="alert">{j.area} · {plan.overArea.map(x=>x.name+" × "+x.sets+" ("+format(x.required/1e6)+" > "+format(x.available/1e6)+" m²)").join(" / ")}</p>}
        {plan.result.complete&&plan.lowerBound===plan.result.loads.length&&<p>{h.minimum} · {plan.lowerBound}</p>}
        {current&&<>
          <label>{t.number} <select value={selected} onChange={e=>setSelected(Number(e.target.value))}>
            {plan.result.loads.map((l,i)=><option value={i} key={i}>{i+1} · {l.plan.container.id.toUpperCase()} · {t.cartons} {l.plan.placements.reduce((sum,b)=>sum+contained(b.productId),0)} · {showWeight(l.plan.metrics.grossWeight)} {weightUnit}</option>)}
          </select></label>
          {space&&<dl className="manifest-stats" data-testid="handling-clearance">
            <div><dt>{h.spacing}</dt><dd>{space.spacing==null?"—":showLength(space.spacing)+" "+lengthUnit}</dd></div>
            <div><dt>{h.headroom}</dt><dd>{showLength(space.headroom)} {lengthUnit}</dd></div>
            <div><dt>{h.tiers}</dt><dd>{space.tiers}</dd></div>
            <div><dt>{h.load}</dt><dd>{showWeight(space.topKg)} {weightUnit}</dd></div>
          </dl>}
          {settings.stackMode&&<p className="manifest-note">{modeLabel} · {h.warning}</p>}
          <ManifestSequence key={selected} {...{selected,plan,settings,byId,lengthUnit,weightUnit,showLength,showWeight}}/>
        </>}
      </section>}
    </div>
  </FeatureDialog>;
}
