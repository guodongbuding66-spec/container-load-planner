"use client";
import {unitDisplayId} from "../lib/packing/unit-display-id";
import {useWorkbenchUnits} from "./workbench-units";
import {reportMeasures} from "../lib/packing/report-units";
import {bottomDeckText} from "../lib/packing/packaging";
import {palletLoadEnvelope} from "../lib/packing/unit-envelope";
import {looseManifest} from "../lib/packing/loose-cargo";
import {CrateActualStackReport} from "./crate-actual-stack-report";
import {DeckSupportPanel} from "./deck-support-panel";
import {palletEnvelopeTop} from "../lib/packing/deck-support";
import type {PalletLayerTemplate} from "../lib/packing/pallet-layer";
import { useMemo, useState } from "react";
import { PalletUnitViewer } from "./pallet-unit-viewer";
import {catalogName, tr, useLanguage } from "./language";
import type { PackingResult, PlacedBox, ProductInput } from "../lib/packing/types";
import { palletCargoCeiling } from "../lib/packing/floor-pallets";
import { CHOICE_REASON_TEXT } from "../lib/packing/packaging-choice";
import { specificationForPallet } from "../lib/packing/pallet-specifications";
import {ExcelDataGrid,type GridColumn} from "./ui/excel-data-grid";
import {RecordPageControls,useRecordPage} from "./record-page";
export function PalletManifest({ result, anchor, products, disabled=false, onAdopt,layerTemplates,onLayerTemplatesChange,initiallyOpen=false,printing=false }: { result: PackingResult;anchor?:string;products?:ProductInput[];disabled?:boolean;initiallyOpen?:boolean;printing?:boolean;layerTemplates?:PalletLayerTemplate[];onLayerTemplatesChange?:(templates:PalletLayerTemplate[])=>void;onAdopt?:(plan:PackingResult)=>void }) {
  useLanguage();
  const u=reportMeasures(useWorkbenchUnits());
  // Display-grid exports follow their headers. Keep numeric cells numeric in Excel.
  const ln=(n:number)=>u.lengthUnit==="mm"?n:Number(u.l(n));
  const wn=(n:number)=>u.weightUnit==="kg"?n:Number(u.w(n));
  const [inspect,setInspect]=useState<string|null>(null);
  const loose=useMemo(()=>looseManifest(result),[result]);
  const only=result.workflow==="pallet-only",loaded=result.pallets?.length??0,prepared=result.palletization?.preparedCount??loaded;
  const rows = useMemo(()=>{
    const cargoByPallet=new Map<string,PlacedBox[]>();
    for(const box of result.placements)for(const id of box.palletIds??[]){
      const list=cargoByPallet.get(id)??[];
      list.push(box);
      cargoByPallet.set(id,list);
    }
    return (result.pallets??[]).map(p=>{
      const config=result.palletization?specificationForPallet(result.palletization,p).config:result.floorPallets;
      const ceiling=config?palletCargoCeiling(result.container,result.clearance,config):0;
      const cargo=cargoByPallet.get(p.id)??[];
      const top=Math.max(p.z+p.dz,...cargo.map(b=>b.z+b.dz));
      const counts=new Map<string,number>();
      for(const b of cargo)counts.set(b.sku,(counts.get(b.sku)??0)+1);
      const contents=[...counts].map(([sku,n])=>`${sku} × ${n}`).join(" · ");
      return {p,cargo,top,ceiling,height:palletEnvelopeTop(p,cargo)-p.z,gross:p.weight+cargo.reduce((n,b)=>n+b.weight,0),
        contents,search:[p.id,p.name,p.specificationId,contents,...new Set(cargo.map(b=>b.setCode))].join(" ")};
    });
  },[result]);
  const [grouped,setGrouped]=useState(true),[expanded,setExpanded]=useState<Set<string>>(()=>new Set());
  type Row=typeof rows[number]&{id:string;count:number;members?:Row[];detail?:boolean;searchMembers?:string[]};
  const original:Row[]=useMemo(()=>rows.map(r=>({...r,id:r.p.id,count:1})),[rows]);
  const groups=useMemo(()=>{const groups=new Map<string,Row[]>();
  for(const r of original){const p=r.p;
    const key=JSON.stringify([p.name,p.presetId,p.specificationId,p.locked??false,p.quarterTurns,p.dx,p.dy,p.dz,p.z,p.weight,p.maxLoad,p.orientation,p.enclosureHeight,p.packaging,p.measuredEnvelope,r.ceiling,r.height,
      r.cargo.map(b=>[b.productId,b.sku,b.x-p.x,b.y-p.y,b.z-p.z,b.dx,b.dy,b.dz,b.weight,b.orientation,b.setCode]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))]);
    const list=groups.get(key)??[];list.push(r);groups.set(key,list);
  }
  return groups;},[original]);
  const gridRows:Row[]=useMemo(()=>grouped?[...groups.values()].flatMap(members=>{if(members.length===1)return members;const id="manifest-"+members[0].id,summary={...members[0],id,count:members.length,members,search:members[0].search,searchMembers:members.map(r=>r.search)};return [summary,...(expanded.has(id)?members.map(r=>({...r,detail:true})):[])];}):original,[grouped,groups,expanded,original]);
  const choiceRecords=useMemo(()=>(result.palletization?.selectionChoices??[]).map(choice=>({choice,search:[choice.palletId,...choice.candidates.flatMap(c=>[c.specificationId,result.palletization?.specifications?.find(s=>s.id===c.specificationId)?.config.name])].join(" ")})),[result]);
  const choicePage=useRecordPage(choiceRecords,8,undefined,result.id);
  const measuredRecords=useMemo(()=>rows.filter(r=>r.p.measuredEnvelope),[rows]);
  const measuredPage=useRecordPage(measuredRecords,15,undefined,result.id,true);
  const columns:GridColumn<Row>[]=[
    {id:"unit",header:tr("托号／规格","Unit / specification"),value:r=>r.members?`${unitDisplayId(r.members[0].p.id)} … ${unitDisplayId(r.members.at(-1)!.p.id)}`:unitDisplayId(r.p.id),render:r=><>{r.members?<button type="button" className="grid-expand" aria-expanded={expanded.has(r.id)} onClick={()=>setExpanded(p=>{const next=new Set(p);if(next.has(r.id))next.delete(r.id);else next.add(r.id);return next;})}>{expanded.has(r.id)?tr("收起","Collapse"):tr("展开","Expand")} · {unitDisplayId(r.members[0].p.id)} … {unitDisplayId(r.members.at(-1)!.p.id)}</button>:<button type="button" className={`pallet-inspect-button ${r.detail?"grid-child-unit":""}`} aria-label={`${tr("查看整托","Inspect unit")} ${unitDisplayId(r.p.id)}`} onClick={()=>setInspect(r.p.id)}>{unitDisplayId(r.p.id)}{r.p.locked&&` · ${tr("已锁定","Locked")}`}</button>}<small>{catalogName(r.p)}</small></>},
    {id:"units",header:tr("托数","Units"),numeric:true,value:r=>r.count},
    {id:"contents",header:tr("托内货物／托","Contents / unit"),value:r=>r.contents},
    {id:"cartons",header:tr("箱数／托","Cartons / unit"),numeric:true,value:r=>r.cargo.length},
    {id:"height",header:u.label(tr("整托外部总高 mm","Complete unit height mm")),numeric:true,numberFormat:"0.####",value:r=>ln(r.height)},
    {id:"gross",header:u.label(tr("总重 kg／托","Gross kg / unit")),numeric:true,numberFormat:"0.#####",value:r=>wn(r.gross)},
    {id:"xyz",header:u.label("X / Y / Z mm"),value:r=>r.members?null:`${u.l(r.p.x)} / ${u.l(r.p.y)} / ${u.l(r.p.z)}`,render:r=>r.members?tr("展开查看各托坐标","Expand for individual coordinates"):`${u.l(r.p.x)} / ${u.l(r.p.y)} / ${u.l(r.p.z)}`},
    {id:"base",header:u.label(tr("底座长 × 宽 × 高 mm","Base L × W × H mm")),value:r=>`${u.lengths([r.p.dx,r.p.dy,r.p.dz]," × ")} · ${tr(...bottomDeckText(r.p.packaging,r.p.dz))}`},
    {id:"tare",header:u.label(tr("自重 kg／托","Tare kg / unit")),numeric:true,numberFormat:"0.#####",value:r=>wn(r.p.weight)},
    {id:"load",header:u.label(tr("额定承重 kg","Payload kg")),numeric:true,numberFormat:"0.#####",value:r=>wn(r.p.maxLoad)},
    {id:"start",header:u.label(tr("货物起始 Z mm","Cargo base Z mm")),numeric:true,numberFormat:"0.####",value:r=>r.cargo.length?ln(Math.min(...r.cargo.map(b=>b.z))):null},
    {id:"top",header:u.label(tr("已装最高 Z mm","Loaded top Z mm")),numeric:true,numberFormat:"0.####",value:r=>r.cargo.length?ln(r.top):null},
    {id:"limit",header:u.label(tr("允许最高 Z mm","Ceiling Z mm")),numeric:true,numberFormat:"0.####",value:r=>r.ceiling?ln(Math.min(result.container.height-result.clearance,r.p.z+r.ceiling)):null},
  ];
  const table=(visibleRows:typeof rows,interactive:boolean)=>visibleRows.length>0?<div className="coordinate-wrap record-table" role="region" aria-label={tr("整托坐标表","Pallet positions table")} tabIndex={interactive?0:undefined}><table className="coordinate-table"><thead><tr><th>{tr("托盘编号")}</th><th>{tr("托内货物", "Pallet contents")}</th><th>{tr("箱数", "Cartons")}</th><th>{tr("整托外部总高", "Complete unit height")} {u.lengthUnit}</th><th>{tr("整托总重", "Gross weight")} {u.weightUnit}</th><th>X / Y / Z ({u.lengthUnit})</th><th>{tr("底座长 × 宽 × 高", "Base L × W × H")} ({u.lengthUnit})</th><th>{tr("自重")}</th><th>{tr("额定承重")}</th><th>{tr("货物起始 Z")} ({u.lengthUnit})</th><th>{tr("已装货物最高 Z")} ({u.lengthUnit})</th><th>{tr("允许最高 Z")} ({u.lengthUnit})</th></tr></thead><tbody>{visibleRows.map(({p,cargo,top,ceiling,height,gross,contents})=><tr key={p.id}><td>{interactive?<button className="pallet-inspect-button" type="button" aria-label={`${tr("查看整托","Inspect unit")} ${p.id}`} onClick={()=>setInspect(p.id)}>{p.id}{p.locked&&` · ${tr("已锁定","Locked")}`}{p.specificationId&&<small>{catalogName(p)}</small>}</button>:<>{p.id} · {catalogName(p)}</>}</td><td>{contents}</td><td>{cargo.length}</td><td>{u.l(height,1)}</td><td>{u.w(gross,1)}</td><td>{u.lengths([p.x,p.y,p.z])}</td><td>{u.lengths([p.dx,p.dy,p.dz]," × ")} · <small>{tr(...bottomDeckText(p.packaging,p.dz))}</small></td><td>{u.w(p.weight)} {u.weightUnit}</td><td>{u.w(p.maxLoad)} {u.weightUnit}</td><td>{cargo.length?u.l(Math.min(...cargo.map(b=>b.z))):tr("未装货")}</td><td>{cargo.length?u.l(top):tr("未装货")}</td><td>{ceiling ? u.l(Math.min(result.container.height-result.clearance,p.z+ceiling)) : "—"}</td></tr>)}</tbody></table></div>:null;
  const looseTable=loose.length>0&&<section aria-label={tr("散箱混装清单","Loose cargo manifest")}><h3>{tr("散箱混装清单","Loose cargo manifest")}</h3><p className="helper-text">{tr("预留箱数分配在生成整托之前；已散装货物的 XYZ 使用柜内基准，不加底座高度。未装数量同时包含未入柜整托和未装散箱。","Reservations are allocated before building units. Loose cargo XYZ uses the vehicle frame without deck height. Unloaded totals include both unloaded units and loose cartons.")}</p><div className="coordinate-wrap"><table className="coordinate-table"><thead><tr><th>SKU</th><th>{tr("预留散装","Reserved loose")}</th><th>{tr("已散装","Loaded loose")}</th><th>{tr("已打托入柜","Loaded on units")}</th><th>{tr("未装","Unloaded")}</th><th>{u.label(tr("散箱重量 kg","Loose weight kg"))}</th></tr></thead><tbody>{loose.map(r=><tr key={r.productId}><td>{r.sku}</td><td>{r.reserved}</td><td>{r.loose}</td><td>{r.palletized}</td><td>{r.unloaded}</td><td>{u.w(r.weightKg,1)}</td></tr>)}</tbody></table></div></section>;
  if (!loaded&&!loose.length) return null;
  return <article id={anchor} className="panel pallet-manifest record-panel">
    <details className="record-disclosure record-screen-only" open={initiallyOpen||undefined}>
    <summary><span>{only ? tr("打托清单与托内货物", "Pallet manifest and contents") : tr(result.palletization ? "整托入柜与货物基准" : "托盘铺设与货物基准", result.palletization ? "Loaded pallets and cargo coordinates" : "Floor pallets and cargo coordinates")}</span>
      <small>{result.palletization&&!only?`${tr("入柜","Loaded")} ${loaded} / ${tr("已打托","Prepared")} ${prepared}`:`${loaded} ${tr("托","pallets")}`}{result.palletization?.manualPreparation&&` · ${tr("人工布置","Manual layout")}`}</small>
    </summary>
    <p className="helper-text">{only?tr("XYZ 为独立托盘的编组坐标。托面以上的位置可在整托编辑器查看。","XYZ gives inspection positions. Open the pallet editor for positions above the deck.") : tr("XYZ 使用柜内基准，货物 Z 已计入底座高度。","XYZ uses vehicle coordinates. Cargo Z includes deck height.")}{result.palletization?.bounded&&tr(" · 达到搜索上限，剩余订单仍保留"," · Search limit reached; unmet quantities are retained")}</p>
    {!only&&result.palletization&&<p className="helper-text">{tr("上层整托也保留底座及自重。","Elevated units retain their bases and tare.")}</p>}
    {onAdopt&&result.palletization&&<p className="helper-text">{tr("点击托号可查看／编辑托内货物。","Select a pallet ID to inspect or edit its contents.")}</p>}
    {result.palletization?.specifications&&<div className="pallet-specification-totals" aria-label={tr("包装规格汇总","Packaging specification totals")}>{result.palletization.specifications.map(s=><span key={s.id}><strong>{catalogName(s.config)}</strong> · {tr("已生成","Prepared")} {result.palletization!.preparedBySpecification?.[s.id]??0} · {tr("当前清单","In manifest")} {(result.pallets??[]).filter(p=>p.specificationId===s.id).length} / {tr("可用","Available")} {s.maxPallets}</span>)}</div>}
    {loaded>0&&<><label className="grid-group-toggle"><input type="checkbox" checked={grouped} onChange={e=>setGrouped(e.target.checked)}/>{tr("合并同类托盘","Group identical pallets")}</label><p className="helper-text">{tr("合并行展示每托数值；坐标需展开逐托查看。复制和 Excel 包含全部原始托盘。","Grouped rows show per-unit values. Expand for individual positions. Copy and Excel include every original pallet.")}</p><ExcelDataGrid rows={gridRows} columns={columns} exportRows={original} searchResetKey={result.id} label={tr("搜索整托","Search pallets")}/></>}
    {result.palletization?.selection==="compact"&&!result.palletization.manualPreparation&&<section data-flat-group="" className="packaging-choice-report"><h4>{tr("包装自动比选依据（生成时记录）","Packaging comparison basis (at generation)")}</h4>{choiceRecords.length>0&&<RecordPageControls page={choicePage} label={tr("搜索包装比选记录","Search packaging choices")} placeholder={tr("托号或规格","Unit ID or specification")}/>}<div className="manifest-comparison">{choiceRecords.length?choicePage.rows.map(({choice})=><section key={choice.palletId}><strong>{choice.palletId} · {tr(CHOICE_REASON_TEXT[choice.reason][0],CHOICE_REASON_TEXT[choice.reason][1])}</strong><div className="upgrade-table-wrap"><table><thead><tr><th>{tr("规格","Specification")}</th><th>{tr("箱数","Cartons")}</th><th>{u.label(tr("完整外形 mm","Complete exterior mm"))}</th><th>{tr("外包络 m³","Envelope m³")}</th><th>{u.label(tr("包装自重 kg","Packaging tare kg"))}</th><th>{tr("选择","Choice")}</th></tr></thead><tbody>{choice.candidates.map(c=><tr key={c.specificationId}><td>{catalogName(result.palletization?.specifications?.find(s=>s.id===c.specificationId)?.config??{presetId:"",name:c.specificationId})}</td><td>{c.cartons}</td><td>{u.lengths(c.exterior," × ")}</td><td>{(c.exterior.reduce((n,v)=>n*v,1)/1e9).toFixed(4)}</td><td>{u.w(c.tareKg)}</td><td>{choice.chosenSpecificationId===c.specificationId?tr("已选","Selected"):"—"}</td></tr>)}</tbody></table></div></section>):<p>{tr("无可用生成记录；重新自动打托可重新比选。","No generation records; rebuild pallets automatically to compare the packaging again.")}</p>}</div></section>}
    {looseTable}
    {result.pallets?.some(p=>p.measuredEnvelope)&&<section aria-label={tr("已采用实测保守包络","Adopted measured conservative envelopes")}><h3>{tr("已采用实测保守包络","Adopted measured conservative envelopes")}</h3><p>{tr("棕色包络表示装载占位，底座和托内可用空间未扩大。整单重新计算使用原标称输入；修改托内货物需重新测量。","Brown envelopes reserve loading space; bases and usable interiors are unchanged. Whole-order recalculation uses nominal inputs; changed contents need new measurements.")}</p><RecordPageControls page={measuredPage} label={tr("搜索实测包络","Search measured envelopes")} placeholder={tr("托号或规格","Unit ID or specification")}/><div className="coordinate-wrap record-table"><table className="coordinate-table"><thead><tr><th>{tr("整托","Unit")}</th><th>XYZ {u.lengthUnit}</th><th>{u.label(tr("装载包络 mm","Loading envelope mm"))}</th><th>{tr("来源及日期","Source and date")}</th></tr></thead><tbody>{measuredPage.rows.map(({p,cargo})=>{const e=palletLoadEnvelope(p,cargo);return <tr key={p.id}><th>{p.id}</th><td>{u.lengths([e.x,e.y,e.z])}</td><td>{u.lengths([e.dx,e.dy,e.dz]," × ")}</td><td>{p.measuredEnvelope!.source} · {p.measuredEnvelope!.date}</td></tr>;})}</tbody></table></div></section>}
    <DeckSupportPanel result={result} products={products} disabled={disabled}/>
    <CrateActualStackReport plan={result}/>
    </details>
    {inspect&&(result.pallets??[]).some(p=>p.id===inspect)&&<PalletUnitViewer layerTemplates={layerTemplates} onLayerTemplatesChange={onLayerTemplatesChange} key={`${result.id}/${inspect}`} result={result} id={inspect} products={products} disabled={disabled} onAdopt={onAdopt?next=>{onAdopt(next);setInspect(null);}:undefined} onClose={()=>setInspect(null)}/>}
    {printing&&<section className="record-print-only">{loaded>0&&<><h2>{tr("整托清单","Pallet manifest")}</h2>{table(rows,false)}</>}{looseTable}</section>}
  </article>;
}
