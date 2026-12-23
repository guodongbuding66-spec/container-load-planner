"use client";
import {useMemo,useState} from 'react';
import {displayExample} from '../lib/packing/display-examples';
import {tr,useLanguage} from './language';
import {RecordPageControls,useRecordPage} from './record-page';
import {skuSummaryRecords,skuCompletion,utilizationBar} from '../lib/packing/result-overview';
import type {PackingResult,ProductSummary} from '../lib/packing/types';
const number=(v:number)=>v.toLocaleString('en-US');
export function SkuResultSummary({plan,printing=false}:{plan:PackingResult;printing?:boolean}){
 const language=useLanguage();
 const [shortOnly,setShortOnly]=useState(false);
 const all=useMemo(()=>skuSummaryRecords(plan.summaries),[plan.summaries]);
 const records=useMemo(()=>shortOnly?all.filter(r=>r.item.unloaded>0):all,[all,shortOnly]);
 const page=useRecordPage(records,12,undefined,`${plan.id}:${shortOnly}`,true);
 const row=(item:ProductSummary)=>{
  const ratio=skuCompletion(item),bar=ratio===null?null:utilizationBar(ratio);
  return <div className="summary-item" key={item.productId}>
   <i aria-hidden="true" style={{background:item.color}}/><div className="summary-name"><strong>{item.sku}</strong><span>{displayExample(item.productId,item.sku,item.name,language)}</span></div>
   <div className="sku-result-progress"><div className="progress" aria-hidden="true"><span style={{width:`${bar??0}%`,background:item.color}}/></div><small>{ratio===null?'—':`${(ratio*100).toFixed(1)}%`}</small></div>
   <div className="summary-count"><bdi dir="ltr"><strong>{number(item.loaded)}</strong><span> / {number(item.requested)}</span></bdi></div>
   <div className={`unloaded ${item.unloaded>0?'has-unloaded':''}`}>{item.unloaded>0?`${tr('未装','Unloaded')} ${number(item.unloaded)}`:item.requested===0?tr('无需求','No demand'):tr('已装完','Complete')}</div>
  </div>;
 };
 return <article className="panel summary-panel sku-result-summary"><div className="panel-head"><div><h3>{tr('SKU 装载明细','SKU load breakdown')}</h3><span>{tr('已装、未装和装载完成率','Loaded, unloaded and completion')} · {number(all.length)} SKU</span></div></div>
  {plan.mode==="single"&&<p className="helper-text">{tr("单品容量搜索的需求数为计算参考，不代表实际订单缺货。","Single-product capacity demand is a search reference, not actual order shortage.")}</p>}
  <div className="record-screen-only"><label className="sku-shortfall-filter"><input type="checkbox" checked={shortOnly} onChange={e=>setShortOnly(e.target.checked)}/>{tr('仅显示未装货物','Unloaded cargo only')}</label>
   <RecordPageControls page={page} isolateNumberOrder label={tr('搜索 SKU 明细','Search SKU breakdown')} placeholder={tr('SKU、名称或订单行 ID','SKU, name or order-line ID')}/>
   <div className="summary-list">{page.rows.map(r=>row(r.item))}</div>
  </div>
  {printing&&<div className="record-print-only summary-list">{all.map(r=>row(r.item))}</div>}
 </article>;
}
