"use client";
import {useEffect,useRef,useState} from "react";
import {tr,useLanguage} from "./language";
import type {PackingResult} from "../lib/packing/types";
import type {SavedTrial} from "../lib/packing/saved-unit-trial";

export function SavedPalletTrial({plan,backup,download}:{
  plan:PackingResult;backup:string;download:(data:string)=>void;
}) {
  useLanguage();
  const [id,setId]=useState("");
  const [quantity,setQuantity]=useState("");
  const [pending,setPending]=useState(false);
  const [outcome,setOutcome]=useState<{source:string;result?:SavedTrial;error?:string}>();
  const task=useRef<Worker|null>(null);
  useEffect(()=>()=>{task.current?.terminate();task.current=null;},[]);
  const counts=new Map<string,number>();
  for (const box of plan.placements) {
    const owner=box.palletIds?.[0];
    if (owner) counts.set(owner,(counts.get(owner)??0)+1);
  }
  const options=(plan.pallets??[]).filter(p=>!p.measuredEnvelope);
  const selected=options.find(p=>p.id===id)??options[0];
  const result=outcome?.source===backup?outcome.result:undefined;
  const error=outcome?.source===backup?outcome.error:undefined;
  const invalid=quantity!=="" && (!/^\d+$/.test(quantity)||Number(quantity)>200);
  const run=()=>{
    if (!selected || pending || invalid) return;
    setOutcome(undefined);
    const fail=()=>setOutcome({source:backup,error:tr("试算未完成，原单未改动。","Trial interrupted. Original unchanged.")});
    try {
      const worker=new Worker(new URL("../lib/packing/saved-unit-trial.worker.ts",import.meta.url),{type:"module"});
      task.current=worker;
      setPending(true);
      const finish=()=>{worker.terminate();task.current=null;setPending(false);};
      worker.onmessage=({data})=>{finish();setOutcome({source:backup,result:data.result,error:data.error});};
      worker.onerror=()=>{finish();fail();};
      worker.postMessage({backup,id:selected.id,limit:quantity===""?undefined:Number(quantity)});
    } catch { task.current?.terminate();task.current=null;setPending(false);fail(); }
  };
  const incomplete=plan.summaries.some(s=>s.unloaded>0);
  return <section className="saved-pallet-trial" data-testid="saved-pallet-trial" aria-labelledby="saved-pallet-title">
    <h3 id="saved-pallet-title">{tr("保留原位补托","Add pallets without moving cargo")}</h3>
    <p>{tr("保留全部原箱和托位。按样板的实际箱数、朝向和托内布局试放在地板上，数量留空自动试算。","Keep all positions. Repeat the template’s actual contents and orientation on the floor. Leave the limit blank for automatic fill.")}</p>
    {incomplete ? <p>{tr("原单未装齐，补托已暂停。","Fill the existing order before adding pallets.")}</p>
    : !selected ? <p>{tr("单托实测记录不能套用于新托。","Measurements bound to individual units cannot be copied.")}</p>
    : <>
      <div className="saved-pallet-controls">
        <label>{tr("样板托","Pallet template")}
          <select disabled={pending} value={selected.id} onChange={e=>{setId(e.target.value);setOutcome(undefined);}}>
            {options.map(p=><option key={p.id} value={p.id}>
              {p.id} · {p.name} · {counts.get(p.id)??0} {tr("箱","cartons")}{p.locked?tr(" · 已锁定"," · Locked"):""}
            </option>)}
          </select>
        </label>
        <label>{tr("最多新增托数","Additional pallet limit")}
          <input type="text" inputMode="numeric" disabled={pending} value={quantity} aria-invalid={invalid}
            placeholder={tr("留空自动计算","Blank for auto-fill")}
            onChange={e=>{setQuantity(e.target.value);setOutcome(undefined);}}/>
        </label>
        <button type="button" className="button" disabled={pending||invalid} onClick={run}>
          {pending?tr("试算中…","Calculating…"):tr("试算补托","Try adding pallets")}
        </button>
      </div>
      {invalid&&<p role="alert">{tr("请输入 0 到 200 的整数，或留空。","Enter a whole number from 0 to 200 or leave blank.")}</p>}
      {error&&<p role="alert">{error}</p>}
      {result&&<div role="status">
        <strong>{tr("新增托数","Pallets added")} {result.added} · {tr("新增箱数","Cartons added")} {result.cartons} · {tr("合计托数","Total pallets")} {result.total} · {tr("剩余载重","Remaining payload")} {Number(result.remaining.toFixed(2))} kg</strong>
        <p>{result.stock<=0?tr("备托上限或样板规格库存已用尽。","No remaining stock or preparation allowance."):
          result.payload<=0?tr("剩余载重不足一托。","Insufficient payload for another unit."):
          tr("按当前约束和直线装入路径试算，未证明全局最大量。副本需另行复核。","Trial based on current constraints and straight insertion. Maximum capacity is unproven. Review the copy separately.")}</p>
        {result.copy&&<button className="button" type="button" onClick={()=>download(result.copy!)}>
          {tr("下载补托工作区副本","Download trial workspace")}
        </button>}
      </div>}
    </>}
  </section>;
}
