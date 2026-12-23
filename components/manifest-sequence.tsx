"use client";
import {useState} from "react";
import type {ManifestRow} from "../lib/packing/business-manifest";
import type {ManifestPlan, ManifestSettings} from "../lib/packing/manifest-fleet";
import type {PlacedBox} from "../lib/packing/types";
import {manifestCopy} from "../lib/packing/manifest-copy";
import {jointCopy} from "../lib/packing/joint-load-copy";
import {useLanguage} from "./language";

export function supportStep(boxes:PlacedBox[],box:PlacedBox){
  if(box.z===0)return 0;
  return 1+boxes.findIndex(b=>b.x===box.x&&b.y===box.y&&b.z+b.dz===box.z&&
    b.dx===box.dx&&b.dy===box.dy&&b.productId===box.productId);
}

type Props={
  plan:ManifestPlan;selected:number;settings:ManifestSettings;byId:Map<string,ManifestRow>;
  lengthUnit:string;weightUnit:string;showLength:(n:number)=>string;showWeight:(n:number)=>string;
};
export function ManifestSequence({plan,selected,settings,byId,lengthUnit,weightUnit,showLength,showWeight}:Props){
  const lang=useLanguage(),t=manifestCopy(lang),j=jointCopy(lang);
  const current=plan.result.loads[selected].plan;
  const boxes=current.placements;
  const [direction,setDirection]=useState<"load"|"unload">("load");
  const [step,setStep]=useState(0);
  const unloadOrder=new Map(plan.unload[selected].map((id,i)=>[id,i+1]));
  const order=(i:number)=>direction==="load"?i+1:unloadOrder.get(boxes[i].id)!;
  const active=step?boxes.findIndex((_,i)=>order(i)===step):-1;
  const visible=new Map<string,number>();
  boxes.forEach((b,i)=>{
    // Include the item being lifted in the view just before unloading.
    if(step&&(direction==="load"?order(i)>step:order(i)<step))return;
    const key=[b.x,b.y,b.dx,b.dy].join("/");
    const prior=visible.get(key);
    if(prior===undefined||b.z>boxes[prior].z)visible.set(key,i);
  });
  const gap=settings.clearance;
  const percent=(n:number)=>n.toLocaleString(lang,{style:"percent",maximumFractionDigits:2});
  const support=(i:number)=>{const n=supportStep(boxes,boxes[i]);return n?t.load+" "+n:j.floor;};
  const coord=(i:number)=>[boxes[i].x,boxes[i].y,boxes[i].z].map(showLength).join(" / ");
  const group=plan.counts[selected];
  const above=boxes.filter(b=>b.z>0).length;
  const footprint=boxes.reduce((n,b)=>n+(b.z===0?b.dx*b.dy:0),0);
  const floorUse=footprint/((current.container.length-2*gap)*(current.container.width-2*gap));
  const b=boxes[active];
  return <>
    <p>{j.stacked} {above} · {j.floorUse} {percent(floorUse)} · {j.volumeUse} {percent(current.metrics.volumeUtilization)} · {t.balance} {current.metrics.centerOfGravity.balanced?0:1}</p>
    {group.length>0&&<p>{j.sets} {group.reduce((sum,x)=>sum+x.sets,0)} · {group.map(k=><bdi className="manifest-kit" key={k.key}>{k.name} × {k.sets}</bdi>)}</p>}
    <div className="manifest-play" role="group" aria-label={j.check}>
      {(["load","unload"] as const).map(mode=><button key={mode} type="button" className="button" data-direction={mode}
        aria-pressed={!!step&&direction===mode} onClick={()=>{setDirection(mode);setStep(1);}}>{mode==="load"?j.loadStep:j.unloadStep}</button>)}
      <button type="button" className="button" aria-pressed={!step} onClick={()=>setStep(0)}>{j.all}</button>
      <button type="button" className="button" disabled={step<2} onClick={()=>setStep(step-1)}>{j.previous}</button>
      <input type="range" aria-label={j.check} min={1} max={boxes.length} value={step||1} onChange={e=>setStep(Number(e.target.value))}/>
      <button type="button" className="button" disabled={step===boxes.length} onClick={()=>setStep(step+1)}>{j.next}</button>
    </div>
    <p className="manifest-active" aria-live="polite">{b?<>{direction==="load"?t.load:t.unload} <b>{step} / {boxes.length}</b> · <bdi>{b.sku}</bdi> · {t.row} {byId.get(b.productId)!.row} · {t.stop} {(settings.stops[byId.get(b.productId)!.row]??byId.get(b.productId)!.product.orderLine?.stop)||"—"} · <bdi dir="ltr">{coord(active)} {lengthUnit}</bdi> · {showWeight(b.weight)} {weightUnit} · {j.support} {support(active)}</>:j.all+" · "+t.load+" 1–"+boxes.length}</p>
    <svg role="img" aria-label={j.check} viewBox={"0 0 "+current.container.length+" "+current.container.width} className="manifest-map" direction="ltr">
      {Array.from(visible.values(),i=>{
        const item=boxes[i],focus=i===active;
        return <g key={item.id} opacity={step&&!focus?.58:1}>
          <title>{t.load} {i+1} · {t.unload} {unloadOrder.get(item.id)} · {item.sku} · {t.row} {byId.get(item.productId)!.row} · {j.support} {support(i)}</title>
          <rect x={item.x+gap} y={item.y+gap} width={item.dx} height={item.dy} fill={item.color} stroke={focus?"#101828":"white"} strokeWidth={focus?28:8}/>
          <text x={item.x+gap+item.dx/2} y={item.y+gap+item.dy/2} dominantBaseline="central" textAnchor="middle" fontSize={Math.min(175,item.dx/2.3,item.dy*.65)} fill="white" stroke="#182e40" strokeWidth={3} paintOrder="stroke">{step?order(i):i+1}</text>
        </g>;
      })}
    </svg>
    <p>{j.origin}</p>
    <div className="manifest-table"><table><thead><tr>{[t.load,t.unload,t.stop,t.row,"SKU",t.cartons,t.gross+" ("+weightUnit+")",j.support,"X / Y / Z ("+lengthUnit+")"].map(x=><th key={x}>{x}</th>)}</tr></thead>
      <tbody>{boxes.map((_,i)=>i).sort((a,b)=>step?order(a)-order(b):a-b).map(i=>{
        const item=boxes[i],r=byId.get(item.productId)!;
        return <tr key={item.id} aria-current={active===i?"step":undefined}>
          <td><button type="button" aria-label={t.load+" "+(i+1)} onClick={()=>{setDirection("load");setStep(i+1);}}>{i+1}</button></td>
          <td><button type="button" aria-label={t.unload+" "+unloadOrder.get(item.id)} onClick={()=>{setDirection("unload");setStep(unloadOrder.get(item.id)!);}}>{unloadOrder.get(item.id)}</button></td>
          <td>{(settings.stops[r.row]??r.product.orderLine?.stop)||"—"}</td><td>{r.row}</td><td><bdi>{item.sku} {r.part}</bdi></td><td>{r.cartons/r.product.quantity}</td>
          <td>{showWeight(item.weight)}</td><td>{support(i)}</td><td dir="ltr">{coord(i)}</td></tr>;
      })}</tbody></table></div>
  </>;
}
