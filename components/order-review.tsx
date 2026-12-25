"use client";
import {useMemo,useState} from "react";
import {accessReviewLimit,auditAccess} from "../lib/packing/access";
import {siteExclusionBoxes} from "../lib/packing/site-exclusions";
import {loadReviewCopy} from "../lib/packing/load-review-copy";
import {manifestCopy} from "../lib/packing/manifest-copy";
import {reportMeasures} from "../lib/packing/report-units";
import type {ReviewSolid} from "../lib/packing/review-projection";
import type {PackingResult} from "../lib/packing/types";
import {useWorkbenchUnits} from "./workbench-units";
import {tr,useLanguage} from "./language";
import type {FleetActions} from "./fleet-workbench";
import {LoadReview,FleetWorkbench} from "./load-review";
import css from "./load-review.module.css";

export function orderScene(plan:PackingResult){
  // Only prepared units move together. Floor supports stay in place.
  const groups=new Map<string,typeof plan.placements>();
  for(const b of plan.placements){
    const id=(plan.palletization&&b.palletIds?.[0])||b.id;
    const group=groups.get(id);
    if(group)group.push(b);
    else groups.set(id,[b]);
  }
  const solids:ReviewSolid[]=siteExclusionBoxes(plan.container,plan.clearance).map(v=>({...v,unit:-1,kind:"fixed",color:"#6a737d"}));
  const decks=new Map(plan.pallets?.map(p=>[p.id,p]));
  const units=Array.from(groups,([id,boxes],unit)=>{
    const deck=plan.palletization?decks.get(id):undefined;
    const names=new Set<string>();
    let mass=deck?.weight??0;
    for(const b of boxes){
      names.add(b.sku);
      mass+=b.weight;
      solids.push({...b,unit,kind:plan.cargoDetails?.[b.productId]?.cargoType==="pallet"?"pallet":"unit"});
    }
    if(deck){
      solids.push({...deck,kind:"deck",unit,color:"#bb905d"});
      decks.delete(id);
    }
    return {id,base:deck??boxes[0],title:Array.from(names).join(" / "),count:boxes.length,mass};
  });
  for(const p of decks.values())solids.push({...p,kind:"deck",unit:-1,color:"#bb905d"});
  const audit=plan.placements.length<=accessReviewLimit(plan)?auditAccess(plan):undefined;
  const ranks=new Map(audit?.order.map((b,i)=>[b.id,i+1]));
  // Only offer a single-stop preview if no real stop would be discarded.
  const singleStop=!!audit?.valid&&!audit.complete&&plan.placements.every(b=>!plan.delivery?.[b.productId]?.stop);
  const unload=!!audit?.valid&&(audit.complete||singleStop)&&ranks.size===units.length&&units.every(v=>ranks.has(v.id));
  return {solids,units,ranks,unload,audit,singleStop};
}

export function OrderReview({plan,...actions}:{plan:PackingResult}&FleetActions){
  const lang=useLanguage(),r=loadReviewCopy(lang),t=manifestCopy(lang);
  const u=reportMeasures(useWorkbenchUnits());
  const {units,solids,ranks,unload,audit,singleStop}=useMemo(()=>orderScene(plan),[plan]);
  const [{direction,step},set]=useState<{direction:"load"|"unload";step:number}>({direction:"load",step:0});
  const move=(direction:"load"|"unload",step:number)=>set({direction,step});
  const loading=direction==="load";
  const labels=units.map((v,i)=>loading?i+1:ranks.get(v.id)!);
  const visible=step<0?solids.filter(v=>v.unit<0):step?solids.filter(b=>b.unit<0||(loading?labels[b.unit]<=step:labels[b.unit]>=step)):solids;
  const active=step?labels.indexOf(step):-1;
  const picked=units[active];
  const unloadIds=unload?audit?.order.map(v=>v.id):undefined;
  return <div style={{minWidth:0}} data-testid="order-review">
    <FleetWorkbench {...actions} plan={plan} ids={units.map(v=>v.id)} {...{unloadIds,step,direction,move}}
      fallback={
    <LoadReview plan={plan} solids={visible} active={active} choose={i=>move(direction,labels[i])} stepLabels={labels}/>}
      alerts={<>
    {singleStop&&unload&&<div role="status" className={css.hint} data-testid="order-trial">{r.oneStop}</div>}
    {!unload&&<div role="status" className={css.hint}>{t.unload} · {!audit?
      tr("部分柜超过路径检查预算；该柜路径和站次计数未核验。","Some containers exceed the access-review budget; their path and stop counts remain unverified."):
      !audit.complete?tr("缺少卸货站次","Unassigned unload stops"):tr("直线路径待复核","Straight-path review")}</div>}
    </>}>
    <div className={css.active}>
      <label>{r.select} <select data-testid="order-step-select" value={Math.max(0,step)} onChange={e=>move(direction,Number(e.target.value))} style={{maxWidth:"100%"}}>
        <option value={0}>{r.full}</option>
        {units.map((v,i)=>({v,n:labels[i]})).sort((a,b)=>a.n-b.n).map(({v,n})=><option key={n} value={n}>{n} · {v.title} × {v.count}</option>)}
      </select></label>
      {picked?<div className={css.info} aria-live="polite">
        <strong>{loading?t.load:t.unload} {step} / {units.length}</strong><bdi>{picked.title}</bdi>
        <span>{t.cartons} {picked.count}</span><span>{t.gross} {u.w(picked.mass)} {u.weightUnit}</span>
        <bdi dir="ltr">X/Y/Z {u.lengths([picked.base.x,picked.base.y,picked.base.z])} {u.lengthUnit}</bdi>
      </div>:<span> {t.cartons} {plan.metrics.loadedCount} · {t.gross} {u.w(plan.metrics.grossWeight)} {u.weightUnit}</span>}
    </div>
    </FleetWorkbench>
  </div>;
}
