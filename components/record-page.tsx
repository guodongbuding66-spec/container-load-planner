"use client";

import {useMemo,useState} from "react";
import {ChevronLeft,ChevronRight,Search} from "lucide-react";
import {tr,useLanguage} from "./language";
import {indexRecordSearch,searchRecordIndex,recordPageWindow,parsePageJump,type SearchRecord} from "../lib/packing/record-pagination";

export function useRecordPage<T extends SearchRecord>(records:T[],size=12,control?:{page:number;onPageChange:(page:number)=>void},resetKey?:string,allowPageSize=false) {
  const [queryState,setQuery]=useState({key:resetKey,value:""});

  const query=queryState.key===resetKey?queryState.value:"";
  const [localPage,setLocalPage]=useState(0);
  const [selectedSize,setSelectedSize]=useState<number|null>(null);
  if(queryState.key!==resetKey){setQuery({key:resetKey,value:""});if(!control)setLocalPage(0);}
  const page=control?.page??localPage,setPage=control?.onPageChange??setLocalPage;
  const index=useMemo(()=>indexRecordSearch(records),[records]);
  const matches=useMemo(()=>query.trim()?searchRecordIndex(index,query):records,[query,index,records]);
  const adjustable=allowPageSize&&!control;
  const window=recordPageWindow(matches.length,page,adjustable?(selectedSize??size):size);
  return {query,changeQuery:(value:string)=>{setQuery({key:resetKey,value});setPage(0);},...window,setPage,
    sizeOptions:adjustable?[...new Set([size,15,30,60,100])].sort((a,b)=>a-b):null,
    changeSize:(value:number)=>{if(adjustable&&Number.isSafeInteger(value)&&value>0&&value<=100){setSelectedSize(value);setPage(0);}},
    count:matches.length,total:records.length,matches,rows:matches.slice(window.start,window.end)};
}

function PageJump({current,count,disabled,onJump}:{current:number;count:number;disabled:boolean;onJump:(page:number)=>void}){
  const [draft,setDraft]=useState(String(current+1));
  const target=parsePageJump(draft,count);
  const commit=()=>{if(!disabled&&target!==null)onJump(target);};
  return <div className="record-page-jump"><input type="text" inputMode="numeric" aria-label={tr("跳转页码","Page number to jump to")} aria-invalid={target===null} disabled={disabled} value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();e.stopPropagation();commit();}}}/><button type="button" className="button small" disabled={disabled||target===null} onClick={commit}>{tr("跳转","Go")}</button></div>;
}

export function RecordPageControls({page,label,placeholder,disabled=false,isolateNumberOrder=false}:{page:ReturnType<typeof useRecordPage>;label:string;placeholder:string;disabled?:boolean;isolateNumberOrder?:boolean}) {
  useLanguage();
  const numberRange = `${page.start+1}–${page.end} / ${page.count.toLocaleString()}`;
  const pageRange = `${page.page+1} / ${page.pageCount}`;
  return <div className="record-page-controls">
    <label className="record-search"><Search size={15} aria-hidden="true"/><input type="search" disabled={disabled} aria-label={label} placeholder={placeholder} value={page.query} onChange={e=>page.changeQuery(e.target.value)}/></label>
    <span role="status">{page.count?<>{isolateNumberOrder ? <bdi dir="ltr">{numberRange}</bdi> : numberRange} {tr("条","records")}</> : tr("没有匹配记录","No matching records")}{page.count!==page.total&&` · ${tr("总计","Total")} ${page.total.toLocaleString()}`}</span>
    {page.sizeOptions&&<label className="record-page-size">{tr("每页","Per page")}<select aria-label={tr("每页记录数","Records per page")} value={page.size} disabled={disabled} onChange={e=>page.changeSize(Number(e.target.value))}>{page.sizeOptions.map(size=><option key={size} value={size}>{size}</option>)}</select></label>}
    {page.pageCount>1&&<div className="record-pagination" role="group" aria-label={tr("清单分页","List pagination")}>
      <button type="button" className="button small" aria-label={tr("上一页","Previous page")} disabled={disabled||page.page===0} onClick={()=>page.setPage(page.page-1)}><ChevronLeft size={15}/></button>
      <span>{isolateNumberOrder ? <bdi dir="ltr">{pageRange}</bdi> : pageRange}</span>
      <button type="button" className="button small" aria-label={tr("下一页","Next page")} disabled={disabled||page.page+1===page.pageCount} onClick={()=>page.setPage(page.page+1)}><ChevronRight size={15}/></button>
      {page.pageCount>3&&<PageJump key={`${page.page}:${page.pageCount}`} current={page.page} count={page.pageCount} disabled={disabled} onJump={page.setPage}/>}
    </div>}
  </div>;
}
