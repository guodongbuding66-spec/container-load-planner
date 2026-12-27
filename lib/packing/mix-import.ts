import {isLengthUnit,isWeightUnit,toKilograms,type LengthUnit,type WeightUnit} from "./units";
import {validMixLimit} from "./mix-draft";
import {parseCsvRecords,MAX_CSV_BYTES,MAX_CSV_ROWS} from "./csv";
import {orderColumnKey,ORDER_COLUMNS} from "./order-sheet-language";
import {parseCombinedDimensions,parseNumber,parseSmartCargoText} from "./smart-import";
import type {ContainerSpec} from "./types";
import type {SmartImportRow} from "./smart-import";

// Explicit table units override the display defaults. Never coerce a mixed-unit
// table to the last detected unit or silently discard a user-specified stop.
export function parsePool(text:string,length:LengthUnit,weight:WeightUnit,stopLabel:string,qtyLabel:string){
  if(new TextEncoder().encode(text).length>MAX_CSV_BYTES)throw Error("limit");
  const raw=text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n");
  const first=raw.split("\n").find(l=>l.trim())??"";
  const sep=first.includes("\t")?"\t":first.includes("|")?"|":first.includes(";")?";":",";
  const records=sep===","?parseCsvRecords(raw):raw.split("\n").filter(l=>l.trim()).map(l=>l.split(sep));
  if(!records.length||records.length>MAX_CSV_ROWS+1||records.some(row=>row.some(v=>/[\n\t]/.test(v))))throw Error("rows");
  const lengths=new Set<LengthUnit>(),weights=new Set<WeightUnit>();
  const remember=(unit:string,kind:string)=>{
    const key=unit.toLowerCase().trim().replace(/^inch(es)?$|^["″]$/,"in").replace(/^(lb|kg)s$/,"$1");
    if(kind==="weight"&&isWeightUnit(key))weights.add(key);
    else if(kind==="length"&&isLengthUnit(key))lengths.add(key);
    else throw Error("units");
  };
  const header=records[0].map(h=>h.trim().replace(/^"|"$/g,"").replace(/（/g,"(").replace(/）/g,")"));
  const labels=header.map(h=>{
    if(h===stopLabel||h==="卸货站次")return "stop";
    if(h===qtyLabel)return "qty";
    const bare=h.replace(/\s*\([^)]+\)$/,"").trim();
    // Localized order templates include "(kg)" in this column name. Its
    // unit is independent of the gross weight column and workspace unit.
    if(orderColumnKey(bare+" (kg)")==="maxTopLoadKg"||
      /^(?:maxTopLoadKg|(?:max(?:imum)?\s*)?top[- ]?load(?:\s*kg)?|(?:单箱)?(?:最大|允许|实测|额定|顶部)?(?:承压|上压)(?:限重|限额|上限)?(?:\s*kg)?)$/i.test(bare))return "maxtoploadkg";
    const key=orderColumnKey(bare).toLowerCase();
    if(/^(stop|unload(\s*stop|\s*order)?|卸货顺序|卸货站点|顺序)$/.test(key))return "stop";
    if(/^(qty|quantity|ctns?|cartons?|pcs|boxes|箱数|数量|需求箱数|件数)$/.test(key))return "qty";
    if(/^(l|len(gth)?|长|外箱长)$/.test(key))return "length";
    if(/^(w|wid(th)?|宽|外箱宽)$/.test(key))return "width";
    if(/^(h|hei(ght)?|高|外箱高)$/.test(key))return "height";
    if(/^(g\.?w\.?|gross(\s*weight)?|wt|weight|毛重|单箱毛重|重量)$/.test(key))return "weight";
    if(/^(size|dim(ension)?s?|l\s*[*x×]\s*w\s*[*x×]\s*h|外箱尺寸|箱规|尺寸|规格)$/.test(key))return "dims";
    return key;
  });
  const hasHeader=labels.filter(k=>["length","width","height","weight","qty","dims","stop"].includes(k)).length>=2;
  if(hasHeader){
    if(new Set(labels).size!==labels.length)throw Error("duplicate");
    labels.forEach((key,i)=>{
      const unit=header[i].match(/\(([^)]+)\)$/)?.[1];
      if(unit&&["length","width","height","dims","weight"].includes(key))remember(unit,key==="weight"?"weight":"length");
    });
  }
  const topIndex=hasHeader?labels.indexOf("maxtoploadkg"):-1;
  const limits=new Map<number,number>();
  if(topIndex>=0){
    const title=header[topIndex];
    const normalize=(token:string)=>token.trim().toLowerCase().replace(/^(lb|kg)s$/,"$1");
    const suffix=title.match(/\(([^)]+)\)$/)?.[1];
    const fixedKg=/kg$/i.test(title.replace(/\s*\([^)]+\)$/,""));
    const columnUnit=normalize(suffix??"kg");
    if(!isWeightUnit(columnUnit)||fixedKg&&columnUnit!=="kg")throw Error("units");
    for(let i=1;i<records.length;i++){
      const row=records[i];
      if(row.length!==header.length)throw Error("#"+(i+1));
      const value=row[topIndex].trim();
      if(!value)continue;
      const m=value.match(/^((?:\d+|[.,]\d+)[\d.,]*)\s*([a-z]+)?$/i);
      if(!m)throw Error("#"+(i+1));
      const unit=normalize(m[2]??columnUnit);
      if(!isWeightUnit(unit)||(suffix||fixedKg)&&unit!==columnUnit)throw Error("units");
      const kg=toKilograms(parseNumber(m[1].replace(/^,/,"0,")),unit);
      if(!validMixLimit(kg))throw Error("#"+(i+1));
      limits.set(i+1,kg);
    }
  }
  const unsupported=new Set(ORDER_COLUMNS.map(k=>k.toLowerCase()).filter(k=>
    !["length","width","height","weight","lengthunit","weightunit","sku","name","customer","destination","unloadstop","quantity"].includes(k)));
  // CSV keeps an empty first cell intact and preserves quoted commas in SKUs.
  const asCsv=(row:string[])=>row.map(v=>'"'+v.replaceAll('"','""')+'"').join(",");
  const normalized=records.map((row,i)=>{
    if(hasHeader&&!i)return asCsv(labels.filter((_,j)=>j!==topIndex));
    const combined=!hasHeader&&parseCombinedDimensions(row[1]??"");
    const columns=hasHeader?labels:combined?["sku","dims","weight","qty"]:["sku","length","width","height","weight","qty"];
    if(!hasHeader&&row.length!==columns.length)throw Error("#"+(i+1));
    return asCsv(row.map((cell,k)=>{
      const key=columns[k],v=cell.trim();
      if(k===topIndex)return "";
      if(hasHeader&&v&&unsupported.has(key))throw Error("advanced");
      if(key==="stop"&&v&&!/^\d{1,3}$/.test(v)||key==="qty"&&!/^\d+\s*(ctns?|pcs)?$/i.test(v))throw Error("#"+(i+1));
      if(key==="lengthunit"||key==="weightunit"){if(v)remember(v,key==="lengthunit"?"length":"weight");return v;}
      if(key==="dims"){
        const dims=parseCombinedDimensions(v);
        if(!dims)throw Error("#"+(i+1));
        if(dims.unit)remember(dims.unit,"length");
      }
      if(!["length","width","height","weight"].includes(key))return v;
      const number=v.match(/^(\d+(?:[.,]\d+)*|[.,]\d+)\s*([a-z]+|["″])?$/i);
      if(!number)throw Error("#"+(i+1));
      if(number[2])remember(number[2],key==="weight"?"weight":"length");
      // Preserve grouping and decimal punctuation for the shared parser.
      return number[1].replace(/^,/,"0,");
    }).filter((_,j)=>j!==topIndex));
  });
  if(lengths.size>1||weights.size>1)throw Error("units");
  const parsed=parseSmartCargoText(normalized.join("\n"),[...lengths][0]??length,[...weights][0]??weight);
  if(topIndex>=0){
    if(!parsed.headerMatched||parsed.rows.length!==records.length-1)throw Error("rows");
    for(const row of parsed.rows){
      const limit=limits.get(row.rowIndex);
      if(limit!==undefined)row.maxTopLoadKg=limit;
    }
  }
  return {...parsed,explicitLength:lengths.size===1,explicitWeight:weights.size===1};
}

// This only identifies dimensions that cannot fit even when orientation,
// doors and stacking rules are ignored. Validity remains the solver’s job.
export function outsideEveryVehicle(row:SmartImportRow,vehicles:readonly ContainerSpec[]) {
  if(!vehicles.length||row.errors.length)return false;
  const size=[row.lengthMm,row.widthMm,row.heightMm].sort((a,b)=>b-a);
  return vehicles.every(c=>{
    if(row.weightKg>c.maxWeight)return true;
    const bounds=[c.length,c.width,c.height].sort((a,b)=>b-a);
    return size.some((v,i)=>v>bounds[i]+.0001);
  });
}
