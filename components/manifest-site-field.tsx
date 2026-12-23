"use client";
import {useEffect,useState,useRef} from "react";
import {Camera,Download} from "lucide-react";
import {NumericInput} from "./numeric-input";
import {useLanguage} from "./language";
import {toCsvCell} from "../lib/packing/csv";
import {siteCopy} from "../lib/packing/manifest-site-copy";
import {manifestCopy} from "../lib/packing/manifest-copy";
import {jointCopy} from "../lib/packing/joint-load-copy";
import {fieldStacks,fieldGeometry,fieldSteps,type FieldPlan,type FieldRecord,type SiteMeasure} from "../lib/packing/manifest-site-field";
import type {SitePhase} from "../lib/packing/manifest-site";
import {fromKilograms,toKilograms,fromMillimeters,toMillimeters,isLengthUnit,type WeightUnit} from "../lib/packing/units";
import css from "./manifest-site.module.css";

type Entry=FieldRecord&{photos?:Partial<Record<SitePhase,File>>};
export type Journal={rows:Record<string,Entry>;limit?:number};
type Props={
  plan:FieldPlan;selected:number;lengthUnit:string;weightUnit:WeightUnit;showLength:(value:number)=>string;
  showWeight:(value:number)=>string;
};

export function FieldSizes({plan,selected,lengthUnit,locked,busy,value,onChange,check}:Pick<Props,"plan"|"selected"|"lengthUnit">&{
  locked:number;busy:boolean;value?:SiteMeasure;onChange:(size?:SiteMeasure)=>void;check:(key:string,ok:boolean)=>void;
}){
  const lang=useLanguage(),s=siteCopy(lang);
  const unit=isLengthUnit(lengthUnit)?lengthUnit:"mm";
  const current=plan.result.loads[selected].plan;
  const pending=fieldStacks(current).filter(c=>current.placements.indexOf(c.base)>=locked);
  if(!pending.length)return null;
  const index=(id:string)=>1+current.placements.findIndex(b=>b.id===id);
  const fields=["dx","dy","dz"] as const;
  function select(id:string){
    const chosen=pending.find(c=>c.base.id===id);
    const saved=plan.siteMeasured?.[selected]?.find(m=>m.id===id);
    for(const k of fields)check(k,true);
    onChange(chosen?saved??{id,dx:chosen.base.dx,dy:chosen.base.dy,dz:chosen.height}:undefined);
  }
  return <>
    <div className={css.fields}>
      <label><span>{s.measure}</span>
        <select data-testid="site-measure" value={value?.id??""} disabled={busy} onChange={e=>select(e.target.value)}>
          <option value="">—</option>
          {pending.map(({base})=><option key={base.id} value={base.id}>{index(base.id)} · {base.sku}</option>)}
        </select>
      </label>
      {value&&fields.map((k,i)=>{
        const label=s.measure+" "+"XYZ"[i]+" ("+unit+")";
        return <label data-field={k} key={value.id+k}><span>{"XYZ"[i]} ({unit})</span>
          <NumericInput value={fromMillimeters(value[k],unit)} min={fromMillimeters(.01,unit)}
            max={fromMillimeters(1e6,unit)} disabled={busy} ariaLabel={label} showError numberLocale={lang} precision="full"
            onValidityChange={ok=>check(k,ok)} onValueChange={n=>onChange({...value,[k]:toMillimeters(n,unit)})}/>
        </label>;
      })}
    </div>
    {value&&<p className={css.hint}>{s.measureNote}</p>}
  </>;
}

function Photo({file,onChange}:{file?:File;onChange:(file?:File)=>void}){
  const s=siteCopy(useLanguage());
  const [invalid,setInvalid]=useState(false);
  const preview=useRef<HTMLImageElement>(null);
  useEffect(()=>{
    if(!file||!preview.current)return;
    const next=URL.createObjectURL(file);
    preview.current.src=next;
    return ()=>URL.revokeObjectURL(next);
  },[file]);
  return <>
    <div className={css.bar}>
      <label className={css.photo}>
        <Camera size={16}/> {s.photo}
        <input type="file" data-testid="site-photo" accept="image/png,image/jpeg,image/webp"
          onChange={e=>{
            const image=e.currentTarget.files?.[0];
            e.currentTarget.value="";
            if(!image)return;
            const valid=image.size>0&&image.size<=1e7&&["image/png","image/jpeg","image/webp"].includes(image.type);
            setInvalid(!valid);
            if(valid)onChange(image);
          }}/>
      </label>
      {file&&<button type="button" className="button" data-testid="site-remove"
        onClick={()=>{setInvalid(false);onChange();}}>{s.remove}</button>}
      {invalid&&<span role="alert">{s.invalidPhoto}</span>}
    </div>
    {file&&(
      // A local object URL is intentionally never sent to an image service.
      // eslint-disable-next-line @next/next/no-img-element
      <img className={css.preview} alt={s.photo} ref={preview} onError={()=>{setInvalid(true);onChange();}}/>
    )}
  </>;
}

export function ManifestField({plan,selected,weightUnit,lengthUnit,showLength,showWeight,journal,onJournal}:Props&{
  journal:Journal;onJournal:(next:Journal)=>void;
}){
  const lang=useLanguage(),s=siteCopy(lang),t=manifestCopy(lang),j=jointCopy(lang);
  const current=plan.result.loads[selected].plan;
  const measured=plan.siteMeasured?.[selected]??[];
  const stacks=fieldStacks(current);
  const envelope=fieldStacks(fieldGeometry(current,measured));
  const levels=new Map(stacks.flatMap((c,i)=>c.units.map(b=>[b.id,i] as const)));
  const steps=fieldSteps(current,plan.unload[selected]);
  const [phase,setPhase]=useState<SitePhase>("unload");
  const [pick,setPick]=useState("");
  const [valid,setValid]=useState(true);
  const order=phase==="unload"?steps:[...steps].sort((a,b)=>a.load-b.load);
  const row=order.find(r=>r.box.id===pick)??order[0];
  const {box,stop}=row;
  const idx=order.indexOf(row);
  const group=order.filter(r=>phase==="load"||r.stop===stop);
  const level=levels.get(box.id)!;
  const stack=stacks[level];
  const shape=envelope[level];
  const peak=stacks.reduce((a,b)=>a.massPerArea>b.massPerArea?a:b);
  const {rows,limit}=journal;
  const over=limit?stacks.filter(c=>c.massPerArea>limit):[];
  const entry=rows[box.id]??{};
  const aside=order.filter(b=>rows[b.box.id]?.shift==="aside");
  const stopName=(n:number)=>n?t.stop+" "+n:t.missing;
  const dimension=(v:SiteMeasure)=>[v.dx,v.dy,v.dz].map(showLength).join(" × ")+" "+lengthUnit;
  const density=weightUnit+"/m²";
  function update(next:Partial<Entry>){
    onJournal({...journal,rows:{...rows,[box.id]:{...entry,...next}}});
  }
  const download=()=>{
    const lines:(string|number)[][]=[
      [s.field,t.number,selected+1,s.limit+" (kg/m²)",limit??"",s.peak+" (kg/m²)",peak.massPerArea],
      [s.floorNote,s.shiftNote,s.measureNote],
      [t.number,t.stop,t.load,t.unload,"SKU",t.gross+" (kg)",...["X","Y","Z"].map(k=>k+" (mm)"),
        ...[s.measure,s.envelope].flatMap(v=>["X","Y","Z"].map(k=>v+" "+k+" (mm)")),
        s.floor+" (kg/m²)",s.over,t.load+" · "+s.confirmed,t.unload+" · "+s.confirmed,s.aside,s.back]
    ];
    for(const {box:b,load,unload,stop} of steps){
      const n=levels.get(b.id)!,e=envelope[n],r=rows[b.id];
      const m=measured.find(item=>item.id===stacks[n].base.id);
      lines.push([selected+1,stop||"",load,unload,b.sku,b.weight,b.x,b.y,b.z,
        m?.dx??"",m?.dy??"",m?.dz??"",e.base.dx,e.base.dy,e.height,
        stacks[n].massPerArea,limit?Number(stacks[n].massPerArea>limit):"",
        Number(!!r?.load),Number(!!r?.unload),Number(!!r?.shift),Number(r?.shift==="back")]);
    }
    const blob=new Blob(["\uFEFF",lines.map(line=>line.map(toCsvCell).join(",")).join("\r\n")],
      {type:"text/csv;charset=utf-8"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download="CargoFit-"+s.field+"-"+(selected+1)+".csv";a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  return <>
    <div className={css.bar} data-testid="site-stops">
      {(["load","unload"] as const).map(key=>
        <button type="button" key={key} className="button" data-testid={"field-"+key} aria-pressed={phase===key}
          onClick={()=>{setPhase(key);setPick("");}}>{key==="load"?j.loadStep:j.unloadStep}</button>)}
      {phase==="unload"&&<select aria-label={t.stop} data-testid="site-stop" value={stop}
        onChange={e=>setPick(order.find(r=>r.stop===Number(e.target.value))!.box.id)}>
        {[...new Set(order.map(r=>r.stop))].map(n=>
          <option key={n} value={n}>{stopName(n)} · {order.filter(r=>r.stop===n).length}</option>)}
      </select>}
      <select aria-label={t[phase]} data-testid="site-unit" value={box.id} onChange={e=>setPick(e.target.value)}>
        {group.map(r=><option key={r.box.id} value={r.box.id}>{rows[r.box.id]?.[phase]?"✓ ":""}{r[phase]} · {r.box.sku}</option>)}
      </select>
      <button type="button" className="button" disabled={!idx} onClick={()=>setPick(order[idx-1].box.id)}>{j.previous}</button>
      <button type="button" className="button" data-testid="field-next" disabled={idx===order.length-1}
        onClick={()=>setPick(order[idx+1].box.id)}>{j.next}</button>
      <button type="button" className="button" data-testid="field-export" disabled={!valid} onClick={download}>
        <Download size={16}/>{s.exportField}
      </button>
    </div>
    <div className={css.bar}>
      <strong>{box.sku} · {stopName(stop)}</strong>
      <span>{t.load} {row.load} · {t.unload} {row.unload}</span>
      <bdi dir="ltr">{[box.x,box.y,box.z].map(showLength).join(" / ")} {lengthUnit}</bdi>
      <span>{s.envelope} <bdi dir="ltr">{dimension({...shape.base,dz:shape.height})}</bdi></span>
      <label><input type="checkbox" data-testid="field-check" checked={!!entry[phase]}
        onChange={e=>update({[phase]:e.target.checked})}/>{s.confirmed} <bdi dir="ltr">{group.filter(r=>rows[r.box.id]?.[phase]).length} / {group.length}</bdi></label>
      <button type="button" className="button" data-testid="field-shift" aria-pressed={entry.shift==="aside"}
        onClick={()=>update({shift:entry.shift==="aside"?"back":"aside"})}>{entry.shift==="aside"?s.back:s.aside}</button>
    </div>
    {aside.length>0&&<div className={css.bar} role="alert"><b>{s.restoreFirst}</b>
      {aside.map(b=><button type="button" key={b.box.id} className="button" onClick={()=>setPick(b.box.id)}>#{b[phase]} · {b.box.sku}</button>)}
    </div>}
    <p className={css.hint}>{s.shiftNote}</p>
    <div className={css.bar}>
      <strong>{s.floor} <bdi dir="ltr">{showWeight(stack.massPerArea)} {density}</bdi></strong>
      <button type="button" className="button" data-testid="field-peak" onClick={()=>setPick(peak.base.id)}>
        {s.peak} <bdi dir="ltr">{showWeight(peak.massPerArea)} {density}</bdi> · <bdi>{peak.base.sku}</bdi>
      </button>
      <label>{s.limit} ({density})
        <NumericInput min={fromKilograms(.001,weightUnit)} value={fromKilograms(limit??0,weightUnit)}
          precision="full" ariaLabel={s.limit} numberLocale={lang} empty={!limit} showError onValidityChange={setValid}
          onEmpty={()=>onJournal({...journal,limit:undefined})} onValueChange={n=>onJournal({...journal,limit:toKilograms(n,weightUnit)})}/>
      </label>
      {valid&&over.length>0&&<span className={css.warning} role="alert" data-testid="field-over">{s.over} <bdi dir="ltr">{over.length} / {stacks.length}</bdi></span>}
    </div>
    <p className={css.hint}>{s.floorNote}</p>
    <Photo key={box.id+"/"+phase} file={entry.photos?.[phase]}
      onChange={file=>update({photos:{...entry.photos,[phase]:file}})}/>
    <p className={css.hint}>{s.privacy}</p>
  </>;
}
