"use client";
import {useEffect,useRef,useState} from "react";
import {catalogName,tr,useLanguage} from "./language";
import type {PackingResult} from "../lib/packing/types";
import type {SavedTrial} from "../lib/packing/saved-unit-trial";

export function SavedPalletTrial({plan,backup,download}:{
  plan:PackingResult;backup:string;download:(data:string)=>void;
}) {
  useLanguage();
  const [id,setId]=useState("");
  const [secondId,setSecondId]=useState("");
  const [thirdId,setThirdId]=useState("");
  const [quantity,setQuantity]=useState("");
  const [pending,setPending]=useState(false);
  const [outcome,setOutcome]=useState<{source:string;result?:SavedTrial;error?:string}>();
  const task=useRef<Worker|null>(null);
  useEffect(()=>()=>{task.current?.terminate();task.current=null;},[]);
  function cancel(){
    task.current?.terminate();task.current=null;setPending(false);
  }
  const counts=new Map<string,number>();
  const mass=new Map<string,number>();
  for (const box of plan.placements) {
    for(const owner of box.palletIds??[]){
      counts.set(owner,(counts.get(owner)??0)+1);
      mass.set(owner,(mass.get(owner)??0)+box.weight);
    }
  }
  const decks=plan.pallets??[];
  const options=decks.filter(p=>!p.measuredEnvelope);
  const selected=options.find(p=>p.id===id)??options[0];
  const second=options.find(p=>p.id===secondId&&p.id!==selected?.id);
  const third=second&&options.find(p=>p.id===thirdId&&p.id!==selected?.id&&p.id!==second.id);
  const option=(p:typeof options[number])=><option key={p.id} value={p.id}>
    #{decks.indexOf(p)+1} · {p.dx}×{p.dy} mm · {catalogName(p)}
  </option>;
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
      worker.onmessage=({data})=>{if(task.current!==worker)return;finish();setOutcome({source:backup,result:data.result,error:data.error});};
      worker.onerror=worker.onmessageerror=()=>{if(task.current===worker){finish();fail();}};
      worker.postMessage({backup,id:selected.id,secondId:second?.id,thirdId:third?.id,limit:quantity===""?undefined:Number(quantity)});
    } catch { task.current?.terminate();task.current=null;setPending(false);fail(); }
  };
  const incomplete=plan.summaries.some(s=>s.unloaded>0);
  return <section className="saved-pallet-trial" data-testid="saved-pallet-trial" aria-labelledby="saved-pallet-title">
    <h3 id="saved-pallet-title">{tr("保留原位补托","Add pallets without moving cargo")}</h3>
    <p>{tr("原箱和托位不动。留空自动补托，填 0 不追加。仅在托盘设为自动且托内所有箱子允许时，试算将新托整体转向 90°。","Keep existing positions. Leave blank for auto-fill or enter 0 to add none. New pallets may turn 90° only with Auto layout and permission for every carton.")}</p>
    {incomplete ? <p>{tr("原单未装齐，补托已暂停。","Fill the existing order before adding pallets.")}</p>
    : !selected ? <p>{tr("单托实测记录不能套用于新托。","Measurements bound to individual units cannot be copied.")}</p>
    : <>
      <div className="saved-pallet-controls">
        <label>{tr("样板托","Pallet template")}
          <select disabled={pending} value={selected.id} onChange={e=>{setId(e.target.value);setSecondId("");setThirdId("");setOutcome(undefined);}}>
            {options.map(option)}
          </select>
        </label>
        {options.length>1&&<label>{tr("第二样板托（可选）","Second template (optional)")}
          <select disabled={pending} value={second?.id??""} onChange={e=>{setSecondId(e.target.value);setThirdId("");setOutcome(undefined);}}>
            <option value="">{tr("只用第一种","Use first only")}</option>
            {options.filter(p=>p.id!==selected.id).map(option)}
          </select>
        </label>}
        {second&&options.length>2&&<label>{tr("第三样板托（可选）","Third template (optional)")}
          <select disabled={pending} value={third?.id??""} onChange={e=>{setThirdId(e.target.value);setOutcome(undefined);}}>
            <option value="">{tr("只用前两种","Use first two only")}</option>
            {options.filter(p=>p.id!==selected.id&&p.id!==second.id).map(option)}
          </select>
        </label>}
        <label>{second?tr("合计最多新增托数","Combined additional limit"):tr("最多新增托数","Additional pallet limit")}
          <input type="text" inputMode="numeric" disabled={pending} value={quantity} aria-invalid={invalid}
            placeholder={tr("留空自动计算","Blank for auto-fill")}
            onChange={e=>{setQuantity(e.target.value);setOutcome(undefined);}}/>
        </label>
        <button type="button" className="button" disabled={invalid} onClick={pending?cancel:run}>
          {pending?tr("取消补托试算","Cancel pallet trial"):tr("试算补托","Try adding pallets")}
        </button>
      </div>
      <div className="saved-pallet-totals" data-testid="template-gross" aria-live="polite">
        {[selected,second,third].map(p=>p&&<p key={p.id} style={{overflowWrap:"anywhere"}}>
          <b>#{decks.indexOf(p)+1} {catalogName(p)}</b> · {counts.get(p.id)??0} {tr("箱",counts.get(p.id)===1?"carton":"cartons")}
          {" · "}{tr("含托毛重","Gross with pallet")} {Number((p.weight+(mass.get(p.id)??0)).toFixed(3))} kg
          {p.locked&&tr(" · 原托已锁定"," · Original locked")}
        </p>)}
      </div>
      {second&&<p>{tr("比较所选样板单独和组合补装的结果。优先多装托数，同托数时优先多装箱数，允许某种新增为 0。","Compare single and mixed trials. Prefer more pallets, then more cartons. A template may add zero.")}</p>}
      {invalid&&<p role="alert">{tr("请输入 0 到 200 的整数，或留空。","Enter a whole number from 0 to 200 or leave blank.")}</p>}
      {error&&<p role="alert">{error}</p>}
      {result&&<div role="status">
        <strong className="saved-pallet-totals">
          <span>{tr("新增托数","Pallets added")} {result.added}</span>
          <span>{tr("新增箱数","Cartons added")} {result.cartons}</span>
          <span>{tr("合计托数","Total pallets")} {result.total}</span>
          <span>{tr("剩余载重","Remaining payload")} {Number(result.remaining.toFixed(2))} kg</span>
        </strong>
        {second&&<span data-testid="mixed-counts">{tr("按样板新增","Added by template")}　{[selected,second,third].flatMap((p,i)=>p?["#"+(decks.indexOf(p)+1)+" × "+result.counts[i]]:[]).join("　·　")}</span>}
        {result.turned>0&&<span>{tr("其中转向 90° 的新托","New pallets turned 90°")} · {result.turned}</span>}
        <p>{result.stop==="limit" ? tr("已达到填写的新增托数上限。","Entered limit reached.") :
          result.stop==="stock" ? tr("已达到总备托或样板规格的数量上限。","Total or template stock limit reached.") :
          result.stop==="payload" ? tr("剩余载重不足再加一托。","Insufficient payload for another unit.") :
          result.stop==="capacity" ? tr("已达到软件的托数或箱数上限。","Pallet or carton count limit reached in the app.") :
          tr("按现有约束和直线进柜路径，未找到更多底层托位。","No further floor position found with the current constraints and straight entry.")}</p>
        <p data-testid="pallet-bounds">
          {tr("备托可新增","Stock allows")} <b>{result.stockBound}</b>
          {" · "}{tr("计入载重后最多可新增","Stock and payload cap")} <b>{result.upper}</b>
          {" · "}{result.upper===result.added
            ?tr("已达到所选样板的备托与载重上限。","Reached the stock and payload bound for these templates.")
            :result.stop==="limit"?tr("留空可取消本次手填上限。","Clear the field to remove your limit.")
            :tr("未达到该上限，未证明已装满。","Below the bound. Maximum capacity is unproven.")}
        </p>
        <p>{tr("上限未扣除空间和路径限制，以新增托数为准。仅试算底层，装卸和固定仍需复核。","The bound ignores space and access. Use the added count. Floor trials only. Review handling and securing.")}</p>
        {result.copy&&<button className="button" type="button" onClick={()=>download(result.copy!)}>
          {tr("下载补托工作区副本","Download trial workspace")}
        </button>}
      </div>}
    </>}
  </section>;
}
