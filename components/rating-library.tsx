"use client";
import {useState} from "react";
import {tr,useLanguage} from "./language";
import {applyRatingDraft,type BearingDraft} from "../lib/packing/bearing-entry";
import {RATING_LIBRARY,captureRatings,readRatings,fillMissing,type RatingRecord} from "../lib/packing/rating-library";
import type {ProductInput} from "../lib/packing/types";

export function RatingLibrary({products,draft,disabled,stage}:{products:ProductInput[];draft:BearingDraft;disabled:boolean;stage:(d:BearingDraft)=>void}){
  useLanguage();
  const [name,setName]=useState("");
  const [list,setList]=useState<RatingRecord[]>([]);
  const [index,select]=useState(-1);
  const [note,tell]=useState("");
  const [confirm,setConfirm]=useState(false);
  const record=list[index];
  const preview=record?fillMissing(products,draft,record):undefined;
  function act(action:"save"|"read"|"remove"){
    setConfirm(false);
    try{
      const records=readRatings(localStorage.getItem(RATING_LIBRARY));
      if(action==="save"){
        const entry=captureRatings(applyRatingDraft(products,draft),name);
        if(!entry.rows.length)return tell(tr("没有可保存的唯一箱规和额定值。","No unique rated carton specifications to save."));
        if(records.length>=50)return tell(tr("已存 50 份，请先删除旧记录。","50 records saved. Remove an old record first."));
        records.unshift(entry);
      }else if(action==="remove"){
        if(!record||JSON.stringify(records[index])!==JSON.stringify(record))return tell(tr("记录已变更，请重新读取。","Records changed. Read again."));
        records.splice(index,1);
      }
      if(action!=="read")localStorage.setItem(RATING_LIBRARY,JSON.stringify(records));
      setList(records);select(action==="save"?0:-1);
      if(action==="save")setName("");
      tell(action==="save"?tr("已保存至本浏览器，未改动订单。","Saved in this browser. Order unchanged."):
        action==="remove"?tr("已删除所选记录。","Selected record removed."):
        records.length?tr("请选择来源和版本。","Select a source and revision."):tr("本浏览器暂无记录。","No records in this browser."));
    }catch{tell(tr("额定值或本机存储不可用，未覆盖原记录。","Invalid ratings or storage unavailable. Existing records kept."));}
  }
  return <div className="rating-library" data-testid="rating-library">
    <strong>{tr("本机包装承重库","Local carton ratings")}</strong>
    <p>{tr("仅保存当前表中的额定值。按 SKU、箱规、重量、外部包装编号和包装版本匹配，跳过重复规格。换批次请复核依据。","Only ratings in the form are saved. Match SKU, dimensions, weight, external packaging IDs and packaging revision. Duplicate specs are skipped. Check the source for each batch.")}</p>
    <div>
      <label>{tr("依据及版本","Source and revision")}<input value={name} maxLength={80} placeholder={tr("包装文件编号及版本","Packaging document and revision")} onChange={e=>setName(e.target.value)}/></label>
      <button type="button" className="button small" disabled={disabled||!name.trim()} onClick={()=>act("save")}>{tr("保存当前额定值","Save current ratings")}</button>
      <button type="button" className="button small" onClick={()=>act("read")}>{tr("读取本机记录","Read local records")}</button>
    </div>
    {list.length>0&&<div>
      <label>{tr("选择来源","Select source")}<select value={index} onChange={e=>{select(Number(e.target.value));setConfirm(false);tell("");}}>
        <option value={-1}>{tr("请选择记录","Choose a record")}</option>
        {list.map((r,i)=><option key={i} value={i}>{r.name} · {new Date(r.date).toLocaleString()} · {r.rows.length} SKU</option>)}
      </select></label>
      {record&&preview&&<>
        <small className="rating-ref">{record.name} · {new Date(record.date).toLocaleString()} · {record.rows.length} SKU</small>
        <button type="button" className="button small" disabled={disabled||!preview.filled} onClick={()=>{
          try{
            const source=readRatings(localStorage.getItem(RATING_LIBRARY))[index];
            if(JSON.stringify(source)!==JSON.stringify(record))throw Error("Changed");
          }catch{tell(tr("无法核对该版本，请重新读取。","Cannot verify this revision. Read again."));return;}
          stage(preview.next);setConfirm(false);tell(tr("已补入空白格，请核对后应用。","Blank fields filled. Review before applying."));}}>{tr("仅补空白格","Fill blanks only")} · {preview.filled}</button>
        <button type="button" className="button small" onClick={()=>confirm?act("remove"):setConfirm(true)}>{confirm?tr("确认删除本机记录","Confirm removal"):tr("删除记录","Remove record")}</button>
        {confirm&&<button type="button" className="button small" onClick={()=>setConfirm(false)}>{tr("取消","Cancel")}</button>}
      </>}
    </div>}
    {note&&<p role="status">{note}</p>}
  </div>;
}
