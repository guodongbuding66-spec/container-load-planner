"use client";
import {useWorkbenchUnits} from "./workbench-units";
import {reportMeasures} from "../lib/packing/report-units";
import {RatingLibrary} from "./rating-library";
import {bearingLoads,bearingLimit} from "../lib/packing/bearing";
import {applyRatingDraft,parseRatingBatch,ratingColumns,validRating,type BearingDraft} from "../lib/packing/bearing-entry";
import {FleetPackagingPrices,FleetInventoryReport,FleetFiles} from "./fleet-packaging";
import {FleetTailPreview} from "./fleet-tail-preview";
import {FleetOptimization} from "./fleet-optimization";
import {FleetFieldPanel} from "./fleet-field-panel";
import {fleetTailHandoff} from "../lib/packing/fleet-tail-handoff";
import {fleetCanonical} from "../lib/packing/fleet-validation";
import type {FleetSnapshot} from "../lib/packing/fleet-tail";
import {parseFleetPricing,type FleetPricing} from "../lib/packing/fleet-costs";
import {tr, tt, useLanguage, trText} from "./language";
import {transportSpaceName} from "./transport-space-name";
import { ToolSummary } from "./workflow-tools";

import { useEffect, useMemo, useRef, useState } from "react";
import { ARCHIVE_KEY, addArchive, parseArchive, type ArchiveEntry } from "../lib/packing/archive";
import { forkWorkspaceBackup, parseWorkspaceBackup } from "../lib/packing/workspace-file";
import { explainUnloaded, diagnoseUnloadedPosition } from "../lib/packing/engine";
import { reviewFleet,fleetEconomics, type FleetComparison, type FleetOption, type FleetResult } from "../lib/packing/fleet";
import type { ContainerSpec, PackingRequest, PackingResult, ProductInput } from "../lib/packing/types";
import { TRANSPORT_PRESETS } from "../lib/packing/transport-library";
import {adoptOrderScene,fleetSceneProducts} from "../lib/packing/fleet-scene-adoption";
import {loadReviewCopy} from "../lib/packing/load-review-copy";
import {OrderReview} from "./order-review";
import {ContainerPicker} from "./load-review";
import { PlanViewer } from "./plan-viewer";
import { NumericInput } from "./numeric-input";

import { OptimizationPanel } from "./optimization-panel";
import { usePlanEditor, type PlanEditor } from "./use-plan-editor";
import { SceneEditPanel } from "./scene-edit-panel";
import { fieldBlocks, fieldPlanFingerprint } from "../lib/packing/execution";
function download(name:string, content:string, type="application/json") {
  const url=URL.createObjectURL(new Blob([content],{type}));
  const a=document.createElement("a"); a.href=url; a.download=name; a.hidden=true; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
}
const errorMessage=(e:unknown)=>e instanceof Error?e.message:tr("操作未完成，请重试。");

export function ArchiveLibrary({backup,disabled,onRestore,onProducts}:{backup:string;disabled:boolean;onRestore:(backup:string)=>void;onProducts:(products:ProductInput[])=>void}) {
  useLanguage();
  const [entries,setEntries]=useState<ArchiveEntry[]>([]);
  const [name,setName]=useState("");
  const [message,setMessage]=useState("");
  const refresh=()=>{try { const list=parseArchive(localStorage.getItem(ARCHIVE_KEY)??"[]");setEntries(list);return list; }catch(e){setMessage(errorMessage(e));return null;}};
  const save=(kind:ArchiveEntry["kind"])=>{
    try { const current=refresh();if(!current)return;const next=addArchive(current,name,kind,backup);localStorage.setItem(ARCHIVE_KEY,JSON.stringify(next));setEntries(next);setMessage(tr("新版本已保存，旧版本仍保留。请定期导出工作区备份。")); }catch(e){setMessage(tt`保存失败，旧版本未覆盖：${errorMessage(e)}`);}
  };
  return <details className="upgrade-panel" onToggle={e=>{if(e.currentTarget.open)refresh();}}><ToolSummary kind="archive" title={tr("方案归档与产品版本库")} description={tr("保存、复制和恢复整套方案，让下一次报价从这里开始。")}/><div className="upgrade-body">
    <p>{tr("同名保存会新建版本。方案保留输入和已完成箱位，恢复时按当前规则重新校验；产品版本只替换箱规列表。数据保存在本浏览器，跨站点请使用备份文件。")}</p>
    <div className="upgrade-actions"><input aria-label={tr("归档名称")} maxLength={100} value={name} onChange={e=>setName(e.target.value)} placeholder={tr("客户／订单／产品系列名称")}/><button className="button primary" disabled={disabled||!name.trim()} onClick={()=>save("project")}>{tr("保存方案版本")}</button><button className="button" disabled={disabled||!name.trim()} onClick={()=>save("products")}>{tr("保存产品版本")}</button></div>
    <p role="status">{trText(message)}</p>
    {!entries.length?<p>{tr("尚无归档。")}</p>:<div className="upgrade-table-wrap"><table><thead><tr><th>{tr("名称")}</th><th>{tr("类型／版本")}</th><th>{tr("时间")}</th><th>{tr("操作")}</th></tr></thead><tbody>{entries.map(entry=><tr key={entry.id}><td>{entry.name}</td><td>{entry.kind==="project"?tr("方案"):tr("产品")} v{entry.version}</td><td>{new Date(entry.date).toLocaleString()}</td><td><button className="button small" disabled={disabled} onClick={()=>{try{const parsed=parseWorkspaceBackup(entry.backup);if(entry.kind==="project")onRestore(entry.backup);else if(window.confirm(tr("用此产品版本替换当前箱规？柜型和目标保持当前设置。")))onProducts(parsed.products);}catch(e){setMessage(errorMessage(e));}}}>{tr("恢复此版本")}</button> <button className="button small" onClick={()=>download(tt`工作区_${entry.kind}_v${entry.version}.json`,entry.backup)}>{tr("导出备份")}</button> <button className="button small" disabled={disabled||!name.trim()} onClick={()=>{try{const current=refresh();if(!current)return;const next=addArchive(current,name,"project",forkWorkspaceBackup(entry.backup));localStorage.setItem(ARCHIVE_KEY,JSON.stringify(next));setEntries(next);setMessage(tr("已复制为指定名称的新方案。"));}catch(e){setMessage(errorMessage(e));}}}>{tr("复制为上方名称")}</button> <button className="button small" onClick={()=>{if(!window.confirm(tr("删除这个本机版本？请先导出需要保留的数据。")))return;try{const current=refresh();if(!current)return;const next=current.filter(x=>x.id!==entry.id);localStorage.setItem(ARCHIVE_KEY,JSON.stringify(next));setEntries(next);}catch(e){setMessage(errorMessage(e));}}}>{tr("删除")}</button></td></tr>)}</tbody></table></div>}
  </div></details>;
}

export function BearingRules({products,disabled,onChange,plan}:{plan?:PackingResult;products:ProductInput[];disabled:boolean;onChange:(products:ProductInput[])=>void}) {
  useLanguage();
  const [draft,setDraft]=useState<BearingDraft>({});
  const [text,setText]=useState("");
  const [count,setCount]=useState(0);
  const change=(id:string,key:string,value:string)=>{
    setCount(0);
    setDraft(d=>({...d,[id]:{...d[id],[key]:value}}));
  };
  const batch=useMemo(()=>parseRatingBatch(text,products),[text,products]);
  const invalid=Object.values(draft).some(d=>ratingColumns.some(k=>!validRating(d[k]??"")));
  const staticLoads=useMemo(()=>{
    if(!plan)return;
    const loads=bearingLoads(plan.placements,products);
    const groups=new Map<string,{box:PackingResult["placements"][number];kg:number;num:number}[]>();
    plan.placements.forEach((box,i)=>{
      const kg=loads.get(box.id)??0;
      if(!kg)return;
      const group=groups.get(box.productId)??[];
      group.push({box,kg,num:i+1});groups.set(box.productId,group);
    });
    return groups;
  },[plan,products]);
  const staged=invalid?products:applyRatingDraft(products,draft);
  const stage=()=>{
    if(!batch.ok)return;
    setDraft(old=>{
      const fields=Object.entries(batch.values).map(([id,row])=>[id,{...old[id],...row}]);
      return {...old,...Object.fromEntries(fields)};
    });
    setText("");setCount(batch.count);
  };
  const errors={
    columns:tr("每行请粘贴 2 列或 5 列，用制表符分隔。","Paste 2 or 5 tab-separated columns per row."),
    sku:tr("SKU 为空、查无此项或对应多个货物，请核对。","SKU missing, unknown or matched to multiple lines."),
    duplicate:tr("表格内 SKU 重复，请合并后重试。","Duplicate SKU. Combine its entries first."),
    empty:tr("至少填写一项承重。","Enter at least one rating."),
    number:tr("请输入非负十进制数，小数点用英文句点。","Use non-negative decimal numbers with a decimal point.")
  };
  const labels={total:tr("累计上压"),height:tr("平放（高朝上）"),width:tr("侧放（宽朝上）"),length:tr("立放（长朝上）")};
  return <details className="upgrade-panel" data-testid="bearing-editor">
    <ToolSummary kind="bearing" title={tr("包装承重规则")} description={tr("按箱型设置上压重量、摆放朝向和叠放要求。")}/>
    <div className="upgrade-body">
      <p>{tr("累计上压重量包含所有上层箱。留空为承重未核验；0 禁止上压。朝向以哪条原始尺寸成为竖直方向确定，累计和朝向限制取较小值。白名单留空不限制，填写 SKU 后只允许这些箱型直接叠放。")}</p>
      <div className="rating-paste" id="rating-entry">
        <label>{tr("从 Excel 批量粘贴额定上压（kg）","Paste top load ratings from Excel (kg)")}
          <textarea rows={3} disabled={disabled} value={text} aria-invalid={!!text.trim()&&!batch.ok}
            aria-describedby="rating-columns" placeholder={tr("在此粘贴表格数据","Paste rows here")}
            onChange={e=>{setText(e.target.value);setCount(0);}}/>
        </label>
        <p id="rating-columns">{tr("列顺序为 SKU、累计上压、平放、侧放、立放。","Column order is SKU, total, upright, side, end.")}</p>
        <p>{tr("不含表头，复制前两列或全部五列。粘贴中的空格子保留原值。需要清除时，在下方单独删掉该数值。","Copy the first two columns or all five without headers. Blank cells keep current values. Clear a rating in its individual field below.")}</p>
        <button type="button" className="button small" disabled={disabled||!batch.ok} onClick={stage}>
          {tr("填入下方待核对","Fill fields for review")}{batch.ok?" · "+batch.count:""}
        </button>
        {text.trim()&&!batch.ok&&<p role="alert">{tr("第 "+batch.row+" 行","Row "+batch.row)} · {errors[batch.issue]}</p>}
        {count>0&&<p role="status">{tr("已填入 "+count+" 行，核对后请应用。","Filled "+count+" rows. Review and apply below.")}</p>}
      </div>
      <RatingLibrary products={products} draft={draft} disabled={disabled||invalid||!!text.trim()} stage={next=>{setDraft(next);setCount(0);}}/>
      {staticLoads?.size?<p>{tr("下列估算沿用当前箱位。额定值修改后先对照，重算时箱位和上压可能变化。","Estimates use the current positions. Compare edits here. Recalculation may change loads and positions.")}</p>:null}
      <div className="upgrade-rule-grid">{products.map((p,i)=>{
        const loads=staticLoads?.get(p.id);
        const peak=loads?.reduce((a,b)=>a.kg>b.kg?a:b);
        const peaks=peak?loads!.filter(r=>Math.abs(r.kg-peak.kg)<1e-5).map(r=>"#"+r.num):[];
        let missing=0,over=0;
        if(!invalid)for(const {box,kg} of loads??[]){
          const limit=bearingLimit(box,staged[i]);
          if(limit===undefined)missing++;
          else if(kg>limit+.00001)over++;
        }
        return <fieldset key={p.id} disabled={disabled}>
        <legend>{p.sku}</legend>
        {peak&&<div className="rating-estimate">
          {tr("估算峰值","Estimated peak")} <b>{Number(peak.kg.toFixed(2))} kg</b> · {peaks.join(" / ")}
          {!invalid&&<div>{tr("缺额定值","Missing ratings")} {missing} · <b className={over?"rating-over":""}>{tr("超限","Over limit")} {over}</b></div>}
        </div>}
        {ratingColumns.map(key=>{
          const original=key==="total"?p.maxTopLoadKg:p.topLoadByVerticalAxis?.[key];
          const cell=draft[p.id]?.[key];
          return <label key={key}>{labels[key]} kg
            <input aria-label={p.sku+" "+labels[key]+" kg"} inputMode="decimal" value={cell??String(original??"")}
              aria-invalid={cell!==undefined&&!validRating(cell)} placeholder={tr("未核验")} onChange={e=>change(p.id,key,e.target.value)}/>
          </label>;
        })}
        <label>{tr("允许上方 SKU（逗号分隔）")}<input value={draft[p.id]?.allowed??p.allowedAboveSkus?.join(",")??""} onChange={e=>change(p.id,"allowed",e.target.value)}/></label>
      </fieldset>;})}</div>
      {invalid&&<p role="alert">{errors.number}</p>}
      <button type="button" className="button" disabled={disabled||!!text.trim()||invalid||!Object.keys(draft).length}
        onClick={()=>{onChange(applyRatingDraft(products,draft));setDraft({});setCount(0);}}>
        {tr("应用承重规则并重算")}
      </button>
    </div>
  </details>;
}


export function UnloadedReasons({result,products,onFocus}:{result:PackingResult;products:ProductInput[];onFocus?:(id:string)=>void}) {
  useLanguage();
  const [focused,setFocused]=useState<string|null>(null);
  const diagnosis=useMemo(()=>focused?diagnoseUnloadedPosition(result,products,focused):null,[result,products,focused]);
  const items=useMemo(()=>explainUnloaded(result,products),[result,products]);
  return <details id="unloaded-reasons" className="upgrade-panel"><ToolSummary kind="diagnosis" title={result.mode==="single"&&result.metrics.loadedCount===0?tr("零装载原因","Zero-load diagnosis"):tt`未装入原因 · ${items.reduce((n,p)=>n+p.unloaded,0)} 箱`} description={tr("查看余货受到的限制，定位对应货物与空间。")}/><div className="upgrade-body">{focused?<figure><p>{trText(diagnosis?.detail??"")}</p><figcaption>{tr("当前 SKU 高亮；其他箱体灰显，空白仅代表俯视投影未占用，不代表完整可装空间。")}</figcaption><svg role="img" aria-label={tr("未装入货物位置与已占空间")} viewBox={`0 0 ${result.container.length} ${result.container.width}`} style={{width:"100%",maxHeight:220}}><rect width={result.container.length} height={result.container.width} fill="#f0f6f7"/>{[...result.placements].sort((a,b)=>Number(a.productId===focused)-Number(b.productId===focused)).map(b=><rect key={b.id} x={b.x} y={b.y} width={b.dx} height={b.dy} fill={b.productId===focused?b.color:"#b9cbd0"} stroke="white" strokeWidth={4}><title>{`${b.sku} · Z ${b.z} mm`}</title></rect>)}{diagnosis?.candidate?<rect x={diagnosis.candidate.x} y={diagnosis.candidate.y} width={diagnosis.candidate.dx} height={diagnosis.candidate.dy} fill="none" stroke="#c04527" strokeWidth={12} strokeDasharray="30 15"><title>{`${tr("仅候选区域，尚未验证可装；Z ")}${diagnosis.candidate.z} mm`}</title></rect>:null}</svg><small>{tr("红色虚线仅表示诊断候选投影，尚未加入方案。")}</small></figure>:null}{!items.length?<p>{tr("本方案的需求已全部装入。")}</p>:items.map(p=><article key={p.productId}><strong>{p.sku}{result.mode==="single"&&p.loaded===0?tr(" · 当前容量为 0 件"," · Current capacity is zero"): <>{tr(" · 未装 ")}{p.unloaded}{tr(" 箱")}</>}</strong> <button className="button small" onClick={()=>{setFocused(p.productId);onFocus?.(p.productId);}}>{tr("定位货物与空间")}</button><ul>{p.reasons.map(reason=><li key={trText(reason)}>{trText(reason)}</li>)}</ul></article>)}</div></details>;
}

export function ManualPlan({result,products,onAdopt,disabled,editor:shared}:{result:PackingResult;products:ProductInput[];onAdopt:(result:PackingResult)=>void;disabled:boolean;editor?:PlanEditor}) {
  useLanguage();const own=usePlanEditor(result,products,disabled,onAdopt),editor=shared??own;
  const [open,setOpen]=useState(false),drag=useRef<{x:number;y:number;id:string}|null>(null);
  const draft=(editor.enabled||editor.changed)&&editor.plan?editor.plan:result;
  return <details className="upgrade-panel" onToggle={e=>setOpen(e.currentTarget.open)}><ToolSummary kind="manual" title={tr("手动调整箱位与锁定")} description={tr("与主三维共用多选、整组移动、吸附、撤销和校验。","Shared with the main 3D editor: multi-selection, group movement, snapping, undo and validation.")}/>{open&&<div className="upgrade-body"><SceneEditPanel editor={editor}/>
    <svg className="manual-map" viewBox={`0 0 ${draft.container.length-draft.clearance*2} ${draft.container.width-draft.clearance*2}`} role="img" aria-label={tr("可拖动箱位俯视图")} onPointerUp={e=>{const start=drag.current;drag.current=null;if(!start)return;const svg=e.currentTarget,matrix=svg.getScreenCTM();if(!matrix)return;const point=svg.createSVGPoint();point.x=start.x;point.y=start.y;const a=point.matrixTransform(matrix.inverse());point.x=e.clientX;point.y=e.clientY;const b=point.matrixTransform(matrix.inverse());editor.move({x:b.x-a.x,y:b.y-a.y,z:0});}} onPointerCancel={()=>{drag.current=null;}}><rect width={draft.container.length-draft.clearance*2} height={draft.container.width-draft.clearance*2} fill="#eff7f8"/>{[...draft.placements].sort((a,b)=>a.z-b.z).map(b=><rect key={b.id} x={b.x} y={b.y} width={b.dx} height={b.dy} fill={b.color} fillOpacity={.75} stroke={editor.selected.some(s=>s.id===b.id)?"#102f39":"white"} strokeWidth={editor.selected.some(s=>s.id===b.id)?18:4} onPointerDown={e=>{editor.select(b.id,e.shiftKey);if(editor.enabled&&!editor.disabled){drag.current={x:e.clientX,y:e.clientY,id:b.id};e.currentTarget.setPointerCapture(e.pointerId);}}}><title>{b.sku}</title></rect>)}</svg>
    {!draft.palletization?<OptimizationPanel key={draft.id} plan={draft} products={products} disabled={disabled} onAdopt={onAdopt}/>:<p>{tr("预打托方案请在整托工具中重新生成；散箱优化不会拆开完整托盘。","Regenerate prebuilt loads in the pallet tool; loose-carton optimization does not split complete pallets.")}</p>}
  </div>}</details>;
}

export function FieldGuide({result,products}:{result:PackingResult;products?:ProductInput[]}) {
  const language=useLanguage();
  const [exporting,setExporting]=useState(false);
  const [step,setStep]=useState(0);
  const [open,setOpen]=useState(false);
  const [message,setMessage]=useState("");
  const units=useWorkbenchUnits(),u=reportMeasures(units);
  const box=result.placements[step];
  const fingerprint=fieldPlanFingerprint(result);
  const key=`cargo-fit-field-${result.container.id}-${result.placements.reduce((hash,b)=>{const s=`${b.id}:${b.x}:${b.y}:${b.z}`;for(let i=0;i<s.length;i++)hash=Math.imul(hash^s.charCodeAt(i),16777619);return hash;},2166136261)}`;
  const setProgress=(value:number)=>{setStep(value);try{localStorage.setItem(key,JSON.stringify({fingerprint,step:value}));setMessage(tr("指导书阅读位置已保存。","Guide reading position saved."));}catch{setMessage(tr("阅读位置未能保存，请保持此页面开启。","Reading position could not be saved; keep this page open."));}};
  const exportGuide=async()=>{
    if(exporting)return;
    setExporting(true);
    try{
      const {offlineFieldHtml}=await import("../lib/packing/field-report");
      download(tr("装柜离线作业.html"),offlineFieldHtml(result,products,units,language),"text/html;charset=utf-8");
      setMessage("");
    }catch{
      setMessage(tr("导出失败，请重试","Export Failed; Please Retry"));
    }finally{
      setExporting(false);
    }
  };
  const [blockMode,setBlockMode]=useState(false);
  const [fullscreen,setFullscreen]=useState(false);
  const block=fieldBlocks(result).find(g=>g.indices.includes(step));
  return <details className="upgrade-panel" onToggle={e=>{setOpen(e.currentTarget.open);if(e.currentTarget.open){try{const saved=JSON.parse(localStorage.getItem(key)??"null");if(saved?.fingerprint===fingerprint&&Number.isInteger(saved.step)&&saved.step>=0&&saved.step<=result.placements.length)setStep(saved.step);}catch{setMessage(tr("本机阅读位置不可用。","Local reading position is unavailable."));}}}}><ToolSummary kind="field" title={tr("仓库作业模式与离线指导书")} description={tr("按箱或区块查看指导书；实装登记使用独立事件面板。","Read the guide by carton or block; use the separate event panel for actual loading.")}/><div className={fullscreen?"upgrade-body field-fullscreen":"upgrade-body"}>{open?<>{result.palletization&&<p>{tr("先在柜外完成每托货物，再按完整托盘装入柜内。逐箱进度用于核对托内清单，不能拆成逐箱入柜执行。","Build every pallet load outside the container, then load complete pallets. Carton progress checks pallet contents; it is not a loose-carton loading sequence.")}</p>}<p>{result.strategy==="practical"?tr("执行前确认方案复核状态与现场装载条件。", "Confirm plan review status and site conditions before loading."):tr("当前为高密度参考方案，侧翻和局部承托须由现场确认。")}</p><div className="field-step"><button className="button" onClick={()=>setFullscreen(!fullscreen)}>{fullscreen?tr("退出仓库全屏"):tr("进入手机仓库全屏")}</button><label><input type="checkbox" checked={blockMode} onChange={e=>setBlockMode(e.target.checked)}/>{tr("按区块查看","View by block")}</label><strong>{tr("已查看 ","Viewed ")}{step} / {result.placements.length}{tr(" 箱")}</strong>{box?<><h3>{tr("下一箱：")}{box.sku}</h3><p>{box.setCode?tt`${box.setCode} · 第 ${box.setNumber} 套`:tr("散箱")}{tr(" · 第 ")}{box.layer}{tr(" 层")}</p><p>{tr("第 ")}{block?.zone}{tr(" 区 · 本区块待装 ")}{block?.indices.filter(i=>i>=step).length}{tr(" 箱 · 此 SKU 剩余 ")}{result.placements.slice(step).filter(b=>b.sku===box.sku).length}{tr(" 箱")}</p><p>{tr("位置 ")}{u.lengths([box.x,box.y,box.z])} {u.lengthUnit}</p><p>{tr("摆放 ")}{u.lengths([box.dx,box.dy,box.dz]," × ")} {u.lengthUnit} · {u.w(box.weight)} {u.weightUnit}</p></>:<h3>{tr("本柜指导书已查看完毕","Guide reading complete")}</h3>}</div><div className="upgrade-actions"><button className="button" disabled={step===0} onClick={()=>setProgress(Math.max(0,step-1))}>{tr("返回上一箱")}</button><button className="button primary" disabled={!box} onClick={()=>setProgress(blockMode&&block?block.indices.at(-1)!+1:step+1)}>{blockMode?tr("查看下一区块","View next block"):tr("查看下一箱","View next carton")}</button><button className="button" aria-busy={exporting} disabled={exporting} onClick={exportGuide}>{tr("下载离线指导书")}</button></div><p role="status">{trText(message)}</p></>:null}</div></details>;
}

function fleetLabel(label:string){if(label==="混合柜型")return tr("混合柜型","Mixed vehicles");if(label.startsWith("全部 "))return `${tr("全部","All")} ${tr(label.slice(3))}`;return label.split(" + ").map(name=>tr(name)).join(" + ");}
export function FleetPlanner({request,disabled,customContainers=[],initialFleet,onInitialConsumed,onApplyTail,canApplyTail=true,demoOrder=false}:{request:PackingRequest;disabled:boolean;demoOrder?:boolean;customContainers?:ContainerSpec[];initialFleet?:FleetSnapshot|null;onInitialConsumed?:(value:FleetSnapshot)=>void;onApplyTail?:(value:FleetSnapshot)=>boolean;canApplyTail?:boolean}) {
  useLanguage();
  const [initial]=useState(()=>fleetTailHandoff(initialFleet,request));
  const [open,setOpen]=useState(!!initial);
  const [runSettings,setRunSettings]=useState<{options:FleetOption[];objective:"count"|"cost";limit:number;topUp:number;compare:boolean;pricing?:FleetPricing}|null>(()=>initial?{options:initial.options,objective:initial.objective,limit:initial.limit,pricing:initial.pricing,topUp:0,compare:false}:null);
  const [viewer,setViewer]=useState(false);
  const reviewRef=useRef<HTMLDivElement>(null);
  const controlsRef=useRef<HTMLDivElement>(null),fileRef=useRef<HTMLDivElement>(null);
  const [sceneDirty,setSceneDirty]=useState(false);
  const [editVersion,setEditVersion]=useState(0);
  const reviewLabel=loadReviewCopy(useLanguage());
  const [pricing,setPricing]=useState<FleetPricing>(()=>initial?.pricing??{currency:"CNY",packaging:{}});
  const [options,setOptions]=useState<FleetOption[]>(()=>initial?.options??[...new Map([...TRANSPORT_PRESETS.filter(c=>(c.category??"container")===(request.container.category??"container")),...customContainers.filter(c=>(c.category??"container")===(request.container.category??"container")),request.container].map(c=>[c.id,c])).values()].map(container=>({container,cost:0,available:10})));
  const [enabled,setEnabled]=useState(()=>options.map(o=>!!initial||o.container.id===request.container.id || ((request.container.category??"container")==="container" && ["20gp","40gp","40hq"].includes(o.container.id))));
  const [limit,setLimit]=useState(initial?.limit??10);
  const [comparisons,setComparisons]=useState<FleetComparison[]>([]);
  const [topUp,setTopUp]=useState(0);
  const [proposal,setProposal]=useState<{result:FleetResult;additions:{sku:string;quantity:number}[]}|null>(null);
  const [objective,setObjective]=useState<"count"|"cost">(initial?.objective??"count");
  const [state,setState]=useState<FleetResult|null>(initial?.result??null);
  const [running,setRunning]=useState(false);
  const committedFleet=!!state?.loads.some(l=>l.frozen!==undefined||l.plan.deliveryIdentity||l.plan.placements.some(b=>b.locked)||l.plan.pallets?.some(p=>p.locked||p.measuredEnvelope));
  const [message,setMessage]=useState(initial?tr("已采用整单尾数；多柜方案已保留，主柜按新配额重新计算。请保存多柜备份。","Fleet tails applied; the reviewed fleet is retained and the main container recalculates with the new quota. Save a fleet backup."):"");
  const [selected,setSelected]=useState(0);
  const [validity,setValidity]=useState<Record<string,boolean>>({});
  const worker=useRef<Worker|null>(null);
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const stop=()=>{worker.current?.terminate();worker.current=null;if(timer.current)clearTimeout(timer.current);timer.current=null;setRunning(false);};
  useEffect(()=>()=>{worker.current?.terminate();if(timer.current)clearTimeout(timer.current);},[]);
  useEffect(()=>{if(initialFleet)onInitialConsumed?.(initialFleet);},[initialFleet,onInitialConsumed]);
  const calculate=(compare=false)=>{if(committedFleet){setMessage(tr("已装柜已保留，请使用下方自动整单优化处理未封存柜。","Committed containers are retained. Use automatic optimization below for open containers."));return;}stop();setComparisons([]);setProposal(null);setRunSettings({options:options.filter((_,i)=>enabled[i]).map(o=>({...o})),objective,limit,topUp,compare,pricing:structuredClone(pricing)});setState(null);setSelected(0);setMessage(tr("正在逐柜分配，每完成一柜即可查看。费用按同一币种输入。"));try{
    const w=new Worker(new URL("../lib/packing/fleet.worker.ts",import.meta.url),{type:"module"});worker.current=w;setRunning(true);
    w.onmessage=e=>{if(worker.current!==w)return;if(e.data.type==="comparisons"||e.data.type==="comparison-result"){setComparisons(e.data.comparisons);setState(e.data.comparisons[0]?.result??null);setSelected(0);if(e.data.type==="comparison-result"){setState(e.data.comparisons[0]?.result??null);setProposal(e.data.proposal);stop();setMessage(e.data.proposalError?tt`柜型组合已完成，加货建议未生成：${e.data.proposalError}`:tr("柜型组合比较完成；增加数量仅为建议，不会修改原订单。"));}return;}if(e.data.type==="error"){stop();setMessage(e.data.message);return;}setState(e.data.result);if(e.data.type==="result"){stop();setMessage(e.data.result.reason);}};
    w.onerror=()=>{if(worker.current!==w)return;stop();setMessage(tr("计算线程异常，已完成的柜仍可查看和导出。"));};
    timer.current=setTimeout(()=>{stop();setMessage(tr("已达到 120 秒时限，保留已完成柜。可减少候选柜型或分批计算。"));},120000);
    w.postMessage({request,options:options.filter((_,i)=>enabled[i]),limit,objective,compare,topUp,pricing});
  }catch(e){stop();setMessage(errorMessage(e));}};
  let invalidPricing=false;try{parseFleetPricing(pricing,request);}catch{invalidPricing=true;}
  const invalidOptions=invalidPricing||Object.entries(validity).some(([k,v])=>k.startsWith("pricing:")&&!v)||Object.entries(pricing.packaging).some(([id,n])=>n!==null&&validity[`price:${id}`]===false)||validity.limit===false||enabled.some((use,i)=>use&&(validity[`cost${i}`]===false||validity[`count${i}`]===false));
  const showFleet=(value:FleetSnapshot,note:string)=>{
    stop();setState(value.result);setComparisons([]);setProposal(null);setSelected(0);
    setOptions(value.options);setEnabled(value.options.map(()=>true));setLimit(value.limit);setObjective(value.objective);
    setPricing(value.pricing??{currency:"CNY",packaging:{}});
    setRunSettings({options:value.options,objective:value.objective,limit:value.limit,topUp:0,compare:false,pricing:value.pricing});
    setMessage(note);
  };
  const applyFleet=(next:FleetSnapshot)=>{
    if(!canApplyTail||disabled||running)return false;
    if(fleetCanonical(next.request)!==fleetCanonical(request))return onApplyTail?.(next)??false;
    showFleet(next,tr("已采用整单优化，多柜方案已更新。请保存多柜备份。","Fleet optimization applied. Save the updated fleet backup."));
    return true;
  };
  const selectedPlan=state?.loads[selected]?.plan;
  const backupValue=useMemo(()=>state&&runSettings?{request,options:runSettings.options,limit:runSettings.limit,objective:runSettings.objective,pricing:runSettings.pricing,result:state}:null,[request,runSettings,state]);
  const selectLoad=(i:number)=>{
    if(i===selected)return;
    if(sceneDirty&&!window.confirm(reviewLabel.discard))return;
    setSceneDirty(false);setSelected(i);
  };
  const activeProducts=useMemo(()=>state?.loads[selected]?fleetSceneProducts(request.products,state,selected):[],[state,request,selected]);
  const liveSettings={options:options.filter((_,i)=>enabled[i]),limit,objective,pricing};
  const tailEnabled=!sceneDirty&&!disabled&&!running&&!invalidOptions&&!!runSettings&&fleetCanonical(liveSettings)===fleetCanonical({options:runSettings.options,limit:runSettings.limit,objective:runSettings.objective,pricing:runSettings.pricing});
  return <><details className="upgrade-panel fleet-workspace" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>{viewer && state && state.loads.length>0 && <PlanViewer initialIndex={selected} onSelectPlan={selectLoad} plans={state.loads.map(l=>l.plan)} onClose={()=>setViewer(false)}/>}<ToolSummary kind="fleet" title={tr("整单多柜分配与费用比较")} description={tr("设置可用柜型和运费，比较整单分配与尾柜方案。")}/><div className="upgrade-body"><p>{tr("比较完整分配与尾柜方案，优先保留必装、高优先级货量及完整套装。预打托规格库存、总托数和指定散装数量跨柜共用；只有选中方案才扣减。费用含已配置运费、包装及附加报价，有限启发式不保证全局最少柜数或费用；修改设置在下次计算生效。","Compare complete schedules and tails, preserving required and high-priority cargo and whole kits. Packaging stock, the total unit limit and loose reservations are shared across containers and debited only after selection. Costs include configured freight, packaging and additional quotes. This bounded heuristic does not guarantee global minimum containers or cost; changes apply on the next run.")}</p><FleetPackagingPrices request={request} value={pricing} onChange={setPricing} onCurrencyChange={currency=>{setPricing({...pricing,currency,packaging:{},exchangeRates:undefined});setOptions(a=>a.map(o=>({...o,cost:0})));setValidity(a=>Object.fromEntries(Object.entries(a).filter(([k])=>!k.startsWith("pricing:fx:"))));setMessage(tr("本位币已修改，请重新录入运费、包装单价和外币汇率。","Base currency changed; re-enter freight, packaging prices and foreign rates."));}} onValidity={(key,valid)=>setValidity(a=>({...a,[key]:valid}))} disabled={running}/>
    {committedFleet&&<p role="status">{tr("已装柜已保留；全单重新分配已停用，请使用下方自动优化保留前缀处理余货。","Committed containers are retained. Whole-order regeneration is disabled; use prefix-preserving automatic optimization below.")}</p>}
    {invalidPricing&&<p role="status">{tr("费用资料未完整有效：请检查名称、币种、来源和汇率日期。","Incomplete or invalid pricing: check names, currencies, sources and rate dates.")}</p>}
    <div ref={controlsRef}/><section className="fleet-container-section" aria-label={tr("可用柜型与运费","Available containers and freight")}><h3>{tr("可用柜型与运费","Available containers and freight")}</h3><div className="upgrade-rule-grid fleet-container-options">{options.map((o,i)=><div key={o.container.id}><label><input disabled={running} type="checkbox" checked={enabled[i]} onChange={e=>setEnabled(a=>a.map((v,j)=>i===j?e.target.checked:v))}/>{transportSpaceName(o.container)}</label><label>{tr("每柜费用")}<NumericInput ariaLabel={tt`${transportSpaceName(o.container)} 每柜费用`} value={o.cost} onValueChange={cost=>setOptions(a=>a.map((v,j)=>i===j?{...v,cost}:v))} onValidityChange={valid=>setValidity(a=>({...a,[`cost${i}`]:valid}))}/></label><label>{tr("可用柜数")}<NumericInput ariaLabel={tt`${transportSpaceName(o.container)} 可用柜数`} integer min={1} max={50} value={o.available} onValueChange={available=>setOptions(a=>a.map((v,j)=>i===j?{...v,available}:v))} onValidityChange={valid=>setValidity(a=>({...a,[`count${i}`]:valid}))}/></label></div>)}</div></section>
    <div className="upgrade-actions"><label>{tr("最多分配柜数")}<NumericInput ariaLabel={tr("最多分配柜数")} integer min={1} max={50} value={limit} onValueChange={setLimit} onValidityChange={valid=>setValidity(a=>({...a,limit:valid}))}/></label><label>{tr("优化目标")}<select aria-label={tr("多柜优化目标")} value={objective} onChange={e=>setObjective(e.target.value as "count"|"cost")}><option value="count">{tr("柜数优先")}</option><option value="cost">{tr("费用优先")}</option></select></label><button className="button primary" disabled={sceneDirty||disabled||running||committedFleet||!enabled.some(Boolean)||invalidOptions} data-testid="order-calculate" onClick={()=>calculate()}>{tr("分配整张订单")}</button><button className="button" disabled={!running} onClick={()=>{stop();setMessage(tr("已停止，保留已完成柜；剩余订单尚未全部处理。"));}}>{tr("停止并保留已完成柜")}</button></div><div className="upgrade-actions"><label>{tr("允许增加数量 %")}<NumericInput ariaLabel={tr("订单允许增加比例")} min={0} max={20} value={topUp} onValueChange={setTopUp} onValidityChange={valid=>setValidity(a=>({...a,topUp:valid}))}/></label><button className="button" disabled={sceneDirty||disabled||running||committedFleet||!enabled.some(Boolean)||invalidOptions||validity.topUp===false} onClick={()=>calculate(true)}>{tr("比较柜型组合与尾柜")}</button></div><p role="status">{trText(message)}</p>
    {comparisons.length?<div className="upgrade-table-wrap"><table><thead><tr><th>{tr("组合")}</th><th>{tr("柜数")}</th><th>{tr("完整套／散箱单位")}</th><th>{tr("余货箱")}</th><th>{tr("总费／每单位")}</th><th>{tr("装卸／配重复核","Access / balance review")}</th><th>{tr("约束因素","Constraints")}</th><th>{tr("查看")}</th></tr></thead><tbody>{comparisons.map((c,i)=><tr key={i}><td>{fleetLabel(c.label)}</td><td>{c.result.loads.length}</td><td>{c.allocatedSets}</td><td>{c.result.remaining.reduce((n,p)=>n+p.quantity,0)}</td><td>{c.costPerSet===null?tr("费用未填写"):`${c.result.costs!.total!.toFixed(2)} / ${c.costPerSet.toFixed(2)}`}</td><td>{c.review.pathIssues} / {c.review.balanceWarnings}<small> · {c.review.unassigned} {tr("站次未填","unassigned stops")}</small></td><td>{c.review.constraints.map(k=>({payload:tr("载重","Payload"),space:tr("空间","Space"),door:tr("门洞","Door"),sequence:tr("装卸顺序","Sequence"),support:tr("承托","Support"),"stock / dimensions / orientation / kit / support":tr("柜型库存／尺寸／朝向／整套／承托限制","Stock / size / orientation / kit / support"),"access-budget":tr("路径超出检查预算，未核验","Access budget exceeded; unverified"),"unassigned stops":tr("缺少站次","Unassigned stops")} as Record<string,string>)[k]??k).join(" · ")||"—"}</td><td><button className="button small" disabled={running} onClick={()=>{setState(c.result);setSelected(0);}}>{tr("查看组合 ")}{i+1}</button></td></tr>)}</tbody></table></div>:null}
    {proposal?<p>{tr("不增加柜数和总费用的加货建议：")}{proposal.additions.filter(a=>a.quantity>0).map(a=>tt`${a.sku} +${a.quantity} 箱`).join("；")}。<button className="button" onClick={()=>download(tr("加货建议.json"),JSON.stringify(proposal,null,2))}>{tr("导出建议与校验箱位")}</button></p>:comparisons.length&&!running&&runSettings?.topUp?<p>{tr("未找到在允许范围内、不增加费用且保留原订单全部数量的加货方案。")}</p>:null}
  </div></details>
    {selectedPlan&&state&&(open||sceneDirty)&&<div hidden={!open} ref={reviewRef} style={{minWidth:0,scrollMarginTop:12}}>
      <ContainerPicker testId="order-container" selected={selected} change={selectLoad}
        labels={state.loads.map(({plan:p},i)=>[i+1,transportSpaceName(p.container),p.metrics.loadedCount,(100*p.metrics.volumeUtilization).toFixed(1)+"%"].join(" · "))}/>
      <OrderReview key={selected+"-"+selectedPlan.id+"-"+editVersion} plan={selectedPlan}
        products={activeProducts} demoOrder={demoOrder} index={selected} onDraft={setSceneDirty}
        locked={disabled||running||committedFleet||!backupValue} canExport={!running&&!disabled&&!sceneDirty}
        exportFleet={()=>fileRef.current?.scrollIntoView({block:"center"})}
        optimize={()=>controlsRef.current?.scrollIntoView({block:"start"})}
        onApply={candidate=>{
          if(!backupValue||disabled||running||committedFleet)return false;
          const next=adoptOrderScene(backupValue,selected,candidate);
          if(!next)return false;
          setState(next.result);setProposal(null);setComparisons([]);setEditVersion(v=>v+1);
          return true;
        }}/>
      <button type="button" data-testid="order-detail-view" disabled={sceneDirty} className="button" onClick={()=>setViewer(true)}>{tr("多柜三维查看器")}</button>
    </div>}
    <div hidden={!open} className="upgrade-body">
    {state?<><p>{tr("直线路径待复核","Straight-path review")}: {reviewFleet(state).pathIssues} · {tr("配重提示","Balance notices")}: {reviewFleet(state).balanceWarnings} · {tr("缺少卸货站次","Unassigned unload stops")}: {reviewFleet(state).unassigned}</p><p className="feature-note">{tr("路径列仅检查货物门洞和保守直线通道；站次缺失时不评定卸货便利性，未知费用不作最低费用结论。具体叉车操作由现场安排。","Path columns check cargo door clearance and conservative straight corridors. Missing stops leave unload convenience ungraded; unknown costs cannot establish minimum cost. Forklift operations remain a field decision.")}</p><p><strong>{state.loads.length}{tr(" 柜 · ")}{!state.costs?.complete?tr("费用未完整填写"):tt`费用合计 ${state.costs.total!.toFixed(2)}`}{tr(" · 剩余 ")}{state.remaining.reduce((n,p)=>n+p.quantity,0)}{tr(" 箱")}</strong></p><p>{tr("运费按货物体积分摊，包装费仅分摊到托内货物，附加费用按全单货物体积分摊：","Freight is shared by cargo volume; packaging is charged only to its contents; additional costs use order cargo volume: ")}{fleetEconomics(state).map(a=>tt`${a.code} ${a.sets} 单位，${a.costPerSet===null?tr("费用未完整填写"):tt`${a.costPerSet.toFixed(2)} /单位`}`).join("；")}</p>{reviewFleet(state).pathUnverified>0&&<p>{tr("部分柜超过路径检查预算；该柜路径和站次计数未核验。","Some containers exceed the access-review budget; their path and stop counts remain unverified.")}</p>}<FleetInventoryReport result={state}/><div className="upgrade-table-wrap"><table><thead><tr><th>{tr("柜号")}</th><th>{tr("柜型")}</th><th>{tr("箱数")}</th><th>{tr("利用率")}</th><th>{tr("费用")}</th><th>{tr("方案")}</th></tr></thead><tbody>{state.loads.map((l,i)=><tr key={i}><td>{i+1}</td><td>{transportSpaceName(l.plan.container)}</td><td>{l.plan.metrics.loadedCount}</td><td>{(l.plan.metrics.volumeUtilization*100).toFixed(1)}%</td><td>{l.cost===0?tr("未填写"):l.cost.toFixed(2)}</td><td><button className="button small primary" data-testid={"order-show-"+i} aria-pressed={selected===i} onClick={()=>{selectLoad(i);reviewRef.current?.scrollIntoView({block:"start"});}}>{tr("查看第 ")}{i+1}{tr(" 柜")}</button></td></tr>)}</tbody></table></div>{state.remaining.some(p=>p.quantity>0)?<p>{tr("未分配：")}{state.remaining.filter(p=>p.quantity>0).map(p=>tt`${p.sku} ${p.quantity} 箱`).join("；")}</p>:null}</>:null}
    {backupValue&&request.workflow==="palletized"?<><FleetOptimization value={backupValue} sourceKey={JSON.stringify([liveSettings,validity])} enabled={tailEnabled} canApply={canApplyTail} onApply={onApplyTail?applyFleet:undefined}/><section data-flat-group="" className="fleet-manual-tail"><h4>{tr("手动单组与 2–4 组尾数比较","Manual single-group and 2–4-group tail comparison")}</h4><FleetTailPreview value={backupValue} sourceKey={JSON.stringify([liveSettings,validity])} enabled={tailEnabled&&!committedFleet} canApply={canApplyTail} onApply={onApplyTail?applyFleet:undefined}/></section></>:null}
    <div ref={fileRef}/><FleetFiles value={backupValue} request={request} disabled={disabled||running||sceneDirty} onError={setMessage} onRestore={v=>showFleet(v,tr("多柜备份已重新校验并恢复；没有修改主订单输入。","Fleet backup revalidated and restored; main order inputs are unchanged."))}/>
  </div>
    <FleetFieldPanel value={backupValue} request={request} disabled={disabled||running||sceneDirty} onApply={showFleet}/>
    {selectedPlan&&open?<section aria-label={tr("多柜选中方案")}><h3>{tr("第 ")}{selected+1}{tr(" 柜 · ")}{transportSpaceName(selectedPlan.container)}</h3><FieldGuide key={selectedPlan.id} result={selectedPlan}/></section>:null}
  </>;
}
