"use client";
import {useEffect,useMemo} from "react";
import {DEFAULT_PACKAGING,baseMeasurements,measuredBaseHeight,applyBaseMeasurements,type BaseMeasurements} from "../lib/packing/packaging";
import {emptyForkInterface,FORK_NUMBERS,type ForkInterface,type ForkCheck} from "../lib/packing/fork-interface";
import type {FloorPalletConfig} from "../lib/packing/types";
import {WorkbenchMeasureInput,useDisplayMeasures} from "./workbench-units";
import {NumericInput} from "./numeric-input";
import {tr,useLanguage} from "./language";
const MEASURES=["deckThickness","bottomThickness","bearerThickness","deckBoardWidth","supportLength","supportWidth","supportHeight","deckGap","runnerGap","blockGap","blockColumns"] as const;
const MEASURE_TEXT:Record<typeof MEASURES[number],[string,string]>={deckThickness:["实测面板厚","Measured deck thickness"],bottomThickness:["实测底板厚","Measured bottom board thickness"],bearerThickness:["实测横担厚","Measured bearer thickness"],deckBoardWidth:["实测单根面板宽","Measured deck board width"],supportLength:["实测支承块长","Measured support length"],supportWidth:["木墩／纵梁宽","Block or runner width"],supportHeight:["木墩／纵梁净高","Block or runner height"],deckGap:["面板净缝","Deck board gap"],runnerGap:["纵梁排净缝","Runner row gap"],blockGap:["纵向木墩净缝","Block column gap"],blockColumns:["纵向木墩列数","Block columns"]};
export function ForkInterfaceSettings({value,onChange,onValidityChange,resetToken=0}:{value:FloorPalletConfig;onChange:(v:FloorPalletConfig)=>void;onValidityChange:(key:string,valid:boolean)=>void;resetToken?:number;invalid?:boolean}){
 useLanguage();const units=useDisplayMeasures(),spec=value.packaging??{...DEFAULT_PACKAGING,opacity:1},p=value.forkInterface??emptyForkInterface(value),m=spec.measurements;
 useEffect(()=>()=>{[...MEASURES,...Array.from({length:12},(_,i)=>`board-${i}`),...FORK_NUMBERS,"staticKg","dynamicKg","rackKg"].forEach(k=>onValidityChange(`pallet-build:fork-${k}`,true));},[onValidityChange]);
 const patch=(next:Partial<ForkInterface>)=>onChange({...value,forkInterface:{...p,...next}});
 const measure=(next:Partial<BaseMeasurements>,dimensions=true)=>onChange(applyBaseMeasurements(value,{...m??baseMeasurements(value.length,value.width,value.height,spec),...(dimensions?{source:"",revision:""}:{}),...next}));
 const isPlanks=spec.base!=="corner-feet"&&spec.topDeck!=="solid";
 const {base,bottomDeck}=spec,individuallyMeasured=!!m?.deckBoardWidths;
 const fields=useMemo(()=>MEASURES.slice(0,6)
  .filter(key=>base!=="corner-feet"||!["bottomThickness","bearerThickness","deckBoardWidth"].includes(key))
  .filter(key=>base!=="stringer"||key!=="bearerThickness"&&(key!=="supportLength"||bottomDeck==="grid"))
  .filter(key=>bottomDeck!=="none"||key!=="bottomThickness")
  .filter(key=>key!=="deckBoardWidth"||isPlanks&&!individuallyMeasured),[base,bottomDeck,isPlanks,individuallyMeasured]);
 const derived=measuredBaseHeight(spec);
 const automaticHeight=m?Math.max(1,value.height-m.deckThickness-(spec.base==="corner-feet"?0:m.bottomThickness)-(spec.base==="block"?m.bearerThickness:0)):0;
 const fmt=(n:number)=>units.dimensions(n);
 const gapField=(key:"deckGap"|"runnerGap"|"blockGap")=><div key={key}>
  <label className="packaging-check"><input type="checkbox" aria-label={tr("指定"+MEASURE_TEXT[key][0],"Set "+MEASURE_TEXT[key][1])} checked={m?.[key]!==undefined} onChange={e=>{onValidityChange(`pallet-build:fork-${key}`,true);measure({[key]:e.target.checked?0:undefined});}}/>{tr(...MEASURE_TEXT[key])}</label>
  {m?.[key]!==undefined&&<WorkbenchMeasureInput unit="mm" canonicalPrecision={3} resetToken={resetToken} ariaLabel={tr(...MEASURE_TEXT[key])} value={m[key]} min={0} max={100000} onValueChange={n=>measure({[key]:n})} onValidityChange={v=>onValidityChange(`pallet-build:fork-${key}`,v)}/>}
 </div>;
 useEffect(()=>{for(const key of MEASURES)if(!fields.includes(key)&&!["supportHeight","deckGap","runnerGap","blockGap","blockColumns"].includes(key))onValidityChange(`pallet-build:fork-${key}`,true);},[fields,onValidityChange]);
 return <details className="fork-interface-settings"><summary>{tr("底座实测与托盘载荷资料","Measured base and pallet load data")}</summary>
 <p className="helper-text">{tr("部件按实测录入。固定总高时，改板厚只会改变木墩余高和进叉净空；采用构件求和时，部件尺寸会直接改变装柜外高。","Use measured dimensions. At fixed overall height, changing board thickness changes support and fork clearance only. With component-summed height, changes affect the loading envelope.")}</p>
 <label className="packaging-check"><input type="checkbox" aria-label={tr("使用实测底座尺寸","Use measured base dimensions")} checked={!!m} disabled={spec.base==="solid"} onChange={e=>{MEASURES.forEach(k=>onValidityChange(`pallet-build:fork-${k}`,true));onChange(applyBaseMeasurements(value,e.target.checked?baseMeasurements(value.length,value.width,value.height,spec):undefined));}}/>{tr("使用实测底座尺寸","Use measured base dimensions")}</label>
 {m?<><div className="pallet-build-grid">{fields.map(k=><label key={k}>{tr(...MEASURE_TEXT[k])}
   <WorkbenchMeasureInput unit="mm" canonicalPrecision={3} resetToken={resetToken} ariaLabel={tr(...MEASURE_TEXT[k])} value={m[k]??0} min={1} max={100000} onValueChange={n=>measure({[k]:n})} onValidityChange={v=>onValidityChange(`pallet-build:fork-${k}`,v)}/></label>)}</div>
 <fieldset><legend>{tr("底座总高与进叉净高","Base height and fork aperture")}</legend>
   <label className="packaging-check"><input type="checkbox" aria-label={tr("由部件求和计算总高","Sum measured members for base height")} checked={m.supportHeight!==undefined} onChange={e=>{onValidityChange("pallet-build:fork-supportHeight",true);measure({supportHeight:e.target.checked?automaticHeight:undefined});}}/>{tr("由部件求和计算总高","Sum measured members for base height")}</label>
   {m.supportHeight!==undefined&&<label>{tr(...MEASURE_TEXT.supportHeight)}<WorkbenchMeasureInput unit="mm" canonicalPrecision={3} resetToken={resetToken} ariaLabel={tr(...MEASURE_TEXT.supportHeight)} value={m.supportHeight} min={1} max={100000} onValueChange={n=>measure({supportHeight:n})} onValidityChange={v=>onValidityChange("pallet-build:fork-supportHeight",v)}/></label>}
   <p className="helper-text" aria-live="polite">{tr("求解使用底座总高","Base height used by solver")}: {fmt(derived??value.height)} · {tr("木墩／纵梁净高","Block or runner height")}: {fmt(m.supportHeight??automaticHeight)}</p>
 </fieldset>
 {(isPlanks||spec.base==="block"||spec.base==="stringer")&&<fieldset><legend>{tr("面板及支承排布","Board and support layout")}</legend><div className="pallet-build-grid">
 {isPlanks&&gapField("deckGap")}{spec.base!=="corner-feet"&&gapField("runnerGap")}{spec.base==="block"&&gapField("blockGap")}
 {spec.base==="block"&&<label>{tr(...MEASURE_TEXT.blockColumns)}<NumericInput integer resetToken={resetToken} ariaLabel={tr(...MEASURE_TEXT.blockColumns)} value={m.blockColumns??3} min={2} max={6} onValueChange={n=>measure({blockColumns:n})} onValidityChange={v=>onValidityChange("pallet-build:fork-blockColumns",v)}/></label>}
 </div>{isPlanks&&<><label className="packaging-check"><input type="checkbox" aria-label={tr("逐根填写面板宽度","Set each board width")} checked={!!m.deckBoardWidths} onChange={e=>{for(let i=0;i<12;i++)onValidityChange(`pallet-build:fork-board-${i}`,true);measure({deckBoardWidths:e.target.checked?Array(spec.deckBoards).fill(m.deckBoardWidth):undefined});}}/>{tr("逐根填写面板宽度","Set each board width")}</label>
 {m.deckBoardWidths&&<div className="pallet-build-grid">{m.deckBoardWidths.map((w,i)=><label key={i}>{tr("面板","Board")} {i+1}<WorkbenchMeasureInput unit="mm" canonicalPrecision={3} resetToken={resetToken} ariaLabel={tr("面板宽度","Board width")+" "+(i+1)} value={w} min={1} max={100000} onValueChange={n=>measure({deckBoardWidths:m.deckBoardWidths!.map((a,j)=>i===j?n:a)})} onValidityChange={v=>onValidityChange(`pallet-build:fork-board-${i}`,v)}/></label>)}</div>}</>}
 <p className="helper-text">{spec.transverseDeck?tr("面板横跨纵梁，板宽和板缝沿托盘长度测量。","Deck boards span the runners, with widths and gaps measured along the pallet length.")+" ":""}{tr("净缝指木件之间的空隙；手动间距的余量平均留在两侧。","Gaps are clear spaces between members. Any remaining span is split equally at both edges.")}</p>
 </fieldset>}
 <div className="pallet-build-grid"><label>{tr("底座实测来源","Base measurement source")}<input aria-label={tr("底座实测来源","Base measurement source")} value={m.source} maxLength={500} onChange={e=>measure({source:e.target.value},false)}/></label><label>{tr("底座结构版本","Base geometry revision")}<input aria-label={tr("底座结构版本","Base geometry revision")} value={m.revision} maxLength={120} onChange={e=>measure({revision:e.target.value},false)}/></label></div></>:<p>{tr("当前为通用比例示意，可填写实测部件尺寸。","The current base uses generic proportions; measured component dimensions may be entered.")}</p>}
 <fieldset><legend>{tr("三类载荷资料（0 = 未填写）","Separate load ratings (0 = missing)")}</legend><div className="pallet-build-grid">{([["staticKg","静载额定 kg","Static payload rating kg"],["dynamicKg","动载额定 kg","Dynamic payload rating kg"],["rackKg","货架载荷额定 kg","Rack payload rating kg"]] as const).map(([k,zh,en])=><label key={k}>{tr(zh,en)}<NumericInput resetToken={resetToken} ariaLabel={tr(zh,en)} value={p.ratings[k]} max={100000} onValueChange={n=>patch({ratings:{...p.ratings,[k]:n}})} onValidityChange={v=>onValidityChange(`pallet-build:fork-${k}`,v)}/></label>)}</div><label>{tr("载荷资料来源与条件","Rating source and conditions")}<input aria-label={tr("载荷资料来源与条件","Rating source and conditions")} value={p.ratings.source} maxLength={500} onChange={e=>patch({ratings:{...p.ratings,source:e.target.value}})}/></label></fieldset>
 <p className="helper-text">{tr("三类载荷按各自适用条件记录，不自动替代当前求解承重上限。来源不全时保持未核验。","Record each rating under its stated conditions. Ratings do not automatically replace the packing payload limit; missing sources remain unverified.")}</p>
 </details>;
}
export type {ForkCheck};
