"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import type {ManifestRow} from "../lib/packing/business-manifest";
import type {ManifestSettings} from "../lib/packing/manifest-fleet";
import type {PlacedBox} from "../lib/packing/types";
import {manifestCopy} from "../lib/packing/manifest-copy";
import {jointCopy} from "../lib/packing/joint-load-copy";
import type {FleetActions} from "./fleet-workbench";
import {LoadReview,FleetWorkbench} from "./load-review";
import {loadReviewCopy} from "../lib/packing/load-review-copy";
import {siteCopy} from "../lib/packing/manifest-site-copy";
import {fieldGeometry,type FieldPlan} from "../lib/packing/manifest-site-field";
import {forkRequirements,type SiteOptions} from "../lib/packing/manifest-site";
import type {ReviewSolid} from "../lib/packing/review-projection";
import css from "./load-review.module.css";
import {useLanguage} from "./language";

export function supportStep(boxes:PlacedBox[],box:PlacedBox){
  if(box.z===0)return 0;
  return 1+boxes.findIndex(b=>b.x===box.x&&b.y===box.y&&b.z+b.dz===box.z&&
    b.dx===box.dx&&b.dy===box.dy&&b.productId===box.productId);
}

type Props=FleetActions&{
  plan:FieldPlan;configure?:()=>void;machine?:SiteOptions;demo?:boolean;selected:number;settings:ManifestSettings;byId:Map<string,ManifestRow>;
  lengthUnit:string;weightUnit:string;showLength:(n:number)=>string;showWeight:(n:number)=>string;
};
export function ManifestSequence({plan,selected,settings,byId,lengthUnit,weightUnit,showLength,showWeight,machine,demo,configure,...actions}:Props){
  const lang=useLanguage(),t=manifestCopy(lang),j=jointCopy(lang),r=loadReviewCopy(lang),site=siteCopy(lang);
  const current=plan.result.loads[selected].plan;
  const measures=plan.siteMeasured?.[selected];
  const geometry=useMemo(()=>fieldGeometry(current,measures??[]),[current,measures]);
  const boxes=geometry.placements;
  const [direction,setDirection]=useState<"load"|"unload">("load");
  const [step,setStep]=useState(0);
  const [filter,setFilter]=useState(false);
  const table=useRef<HTMLDivElement>(null);
  const unload=plan.unload[selected];
  const requirements=useMemo(()=>machine?forkRequirements(geometry,unload,machine):[],[geometry,unload,machine]);
  const alerts=new Map(requirements.map(a=>[a.id,a]));
  const unloadOrder=new Map(unload.map((id,i)=>[id,i+1]));
  const order=(i:number)=>direction==="load"?i+1:unloadOrder.get(boxes[i].id)!;
  const active=step>0?boxes.findIndex((_,i)=>order(i)===step):-1;
  const rank=boxes.map((_,i)=>i).sort((a,b)=>order(a)-order(b));
  const warnings=rank.filter(i=>alerts.get(boxes[i].id)?.issues.length);
  const side=warnings.filter(i=>alerts.get(boxes[i].id)?.issues.includes("wall"));
  const risks=new Set(side);
  const only=filter&&side.length>0;
  const visible:ReviewSolid[]=rank.filter(i=>step>=0&&(!step||(direction==="load"?order(i)<=step:order(i)>=step))).map(i=>{
    const b=boxes[i];
    return {...b,unit:i,kind:byId.get(b.productId)?.pallets?"pallet":"unit"};
  });
  function move(mode:"load"|"unload",n:number){
    setDirection(mode);setStep(n);
    if(n&&!side.some(i=>(mode==="load"?i+1:unloadOrder.get(boxes[i].id))===n))setFilter(false);
  }
  function next(list:number[]){
    const target=list.find(i=>order(i)>step)??list[0];
    if(target!==undefined)move(direction,order(target));
  }
  useEffect(()=>{
    const host=table.current, row=host?.querySelector<HTMLElement>("tr[aria-current=step]");
    if(!host||!row)return;
    const dy=row.getBoundingClientRect().top-host.getBoundingClientRect().top;
    if(dy<42||dy+row.offsetHeight>host.clientHeight)host.scrollTop+=dy-host.clientHeight/2;
  },[active,direction,only]);
  const support=(i:number)=>{const n=supportStep(current.placements,current.placements[i]);return n?t.load+" "+n:j.floor;};
  const coord=(i:number)=>[boxes[i].x,boxes[i].y,boxes[i].z].map(showLength).join(" / ");
  const group=plan.counts[selected];
  const b=boxes[active],req=b?alerts.get(b.id):undefined;
  const len=(n:number)=>showLength(n)+" "+lengthUnit;
  const mass=(n:number)=>showWeight(n)+" "+weightUnit;
  const palletIds=useMemo(()=>new Set(boxes.filter(v=>byId.get(v.productId)?.pallets||byId.get(v.productId)?.product.cargoType==="pallet").map(v=>v.id)),[boxes,byId]);
  return <section style={{minWidth:0}} aria-label={r.title} data-testid="manifest-review">
    <FleetWorkbench {...actions} plan={geometry} ids={boxes.map(v=>v.id)} unloadIds={unload}
      {...{direction,step,move,palletIds}} cartons={id=>{const row=byId.get(id)!;return row.cartons/row.product.quantity;}}
      notice={<>{b&&<span>{t.row} {byId.get(b.productId)!.row} · X/Y/Z {coord(active)} {lengthUnit}</span>}</>}
      fallback={<LoadReview plan={geometry} solids={visible} active={active} risks={risks} stepLabels={boxes.map((_,i)=>order(i))}
      choose={i=>move(direction,order(i))}/>}
      alerts={<>
    {configure&&<button type="button" className="button small" data-testid="review-configure" onClick={configure}>{site.machine}</button>}
    {machine?<div className={css.flags} data-testid="review-alerts">
      <strong>{demo?site.demo:site.machine}</strong>
      {machine.forklift.axleOffset===undefined&&<span className={css.flag}>{site.loadedTurn} · —</span>}
      <bdi>{site.flags} {warnings.length} / {requirements.length}</bdi>
      <bdi className={side.length?css.flag:undefined}>{r.risk} {side.length}</bdi>
      {side.length>0&&<button type="button" className="button small" data-testid="review-next-risk" onClick={()=>next(side)}>{r.nextRisk}</button>}
      {!!warnings.length&&<button type="button" className="button small" data-testid="review-next-alert" onClick={()=>next(warnings)}>{r.prevIssue}</button>}
      {side.length>0&&<label><input type="checkbox" data-testid="review-only-risk" checked={only} onChange={e=>{setFilter(e.target.checked);if(e.target.checked&&!risks.has(active))next(side);}}/>{r.onlyRisk}</label>}
    </div>:<span className={css.hint}>{r.noRig}</span>}
    </>}>
    <div className={css.hint}>{j.origin} · {j.stacked} {boxes.filter(v=>v.z>0).length}
      {measures?.length?<strong>{site.measure} · {measures.length}</strong>:null}</div>
    <div className={css.active+" manifest-active"} aria-live="polite">{b?<><div className={css.info}>
      <strong>{direction==="load"?t.load:t.unload} {step} / {boxes.length}</strong>
      <bdi>{b.sku} {byId.get(b.productId)!.part}</bdi>
      <span>{t.row} {byId.get(b.productId)!.row}</span>
      <span>{t.stop} {(settings.stops[byId.get(b.productId)!.row]??byId.get(b.productId)!.product.orderLine?.stop)||"—"}</span>
      <bdi dir="ltr">X/Y/Z {coord(active)} {lengthUnit}</bdi>
      <bdi dir="ltr">{[b.dx,b.dy,b.dz].map(showLength).join(" × ")} {lengthUnit}</bdi>
      <bdi>{mass(b.weight)}</bdi><span>{j.support} {support(active)}</span>
    </div>
    {req&&<div data-testid="review-requirements">
      <dl className={css.values}>{([
        [r.sideGap,len(req.side),req.side<0],[r.truckMax,len(req.truckLimit),false],
        [r.reach,len(req.depth),req.issues.includes("short")],[r.reachMax,len(req.reachLimit),req.reachLimit<req.depth],
        [r.usedFork,len(req.forkLength),req.forkLength>req.reachLimit],[r.loadMin,mass(req.weight),req.issues.includes("capacity")],
        [site.centerEstimate,len(req.depth/2),req.issues.includes("center")],
        [r.offset,len(direction==="load"?req.loadShift:req.unloadShift),false]
      ] as const).map(([label,value,warn])=><div key={label}><dt>{label}</dt><dd><bdi className={warn?css.flag:undefined}>{value}</bdi></dd></div>)}</dl>
      {req.issues.length>0&&<strong className={css.flag}>{req.issues.map(k=>site[k]).join(" · ")}</strong>}
      <p className={css.hint}>{r.limits}</p>
    </div>}</>:<>{r.full} · {t.load} 1–{boxes.length} · {r.select}</>}</div>
    <div className="manifest-table" ref={table} data-testid="review-rows"><table><thead><tr>
      {[t.load,t.unload,t.stop,t.row,"SKU",t.cartons,t.gross+" ("+weightUnit+")",...(machine?[r.sideGap+" ("+lengthUnit+")",r.match]:[]),j.support,"X / Y / Z ("+lengthUnit+")"].map(x=><th key={x}>{x}</th>)}
    </tr></thead><tbody>{(only?side:rank).map(i=>{
      const item=boxes[i],row=byId.get(item.productId)!,a=alerts.get(item.id);
      return <tr key={item.id} aria-current={active===i?"step":undefined}>
        <td><button type="button" aria-label={t.load+" "+(i+1)} onClick={()=>move("load",i+1)}>{i+1}</button></td>
        <td><button type="button" aria-label={t.unload+" "+unloadOrder.get(item.id)} onClick={()=>move("unload",unloadOrder.get(item.id)!)}>{unloadOrder.get(item.id)}</button></td>
        <td>{(settings.stops[row.row]??row.product.orderLine?.stop)||"—"}</td><td>{row.row}</td><td><bdi>{item.sku} {row.part}</bdi></td><td>{row.cartons/row.product.quantity}</td>
        <td>{showWeight(item.weight)}</td>
        {machine&&<><td><bdi className={risks.has(i)?css.flag:undefined}>{a?showLength(a.side):"—"}</bdi></td><td>{a?.issues.map(k=>site[k]).join(" · ")||"—"}</td></>}
        <td>{support(i)}</td><td dir="ltr">{coord(i)}</td></tr>;
    })}</tbody></table></div>
    {group.length>0&&<div className={css.info}>{j.sets} {group.reduce((sum,x)=>sum+x.sets,0)} {group.map(k=><bdi className="manifest-kit" key={k.key}>{k.name} × {k.sets}</bdi>)}</div>}
    </FleetWorkbench>
  </section>;
}
