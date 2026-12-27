import {isLengthUnit,isWeightUnit,type LengthUnit,type WeightUnit} from "./units";
import {parseCsvRecords,MAX_CSV_BYTES,MAX_CSV_ROWS} from "./csv";
import {orderColumnKey,ORDER_COLUMNS} from "./order-sheet-language";
import {parseCombinedDimensions,parseSmartCargoText} from "./smart-import";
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
    const key=orderColumnKey(h.replace(/\s*\([^)]+\)$/,"")).toLowerCase();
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
  const unsupported=new Set(ORDER_COLUMNS.map(k=>k.toLowerCase()).filter(k=>
    !["length","width","height","weight","lengthunit","weightunit","sku","name","customer","destination","unloadstop","quantity"].includes(k)));
  // CSV keeps an empty first cell intact and preserves quoted commas in SKUs.
  const asCsv=(row:string[])=>row.map(v=>'"'+v.replaceAll('"','""')+'"').join(",");
  const normalized=records.map((row,i)=>{
    if(hasHeader&&!i)return asCsv(labels);
    const combined=!hasHeader&&parseCombinedDimensions(row[1]??"");
    const columns=hasHeader?labels:combined?["sku","dims","weight","qty"]:["sku","length","width","height","weight","qty"];
    if(!hasHeader&&row.length!==columns.length)throw Error("#"+(i+1));
    return asCsv(row.map((cell,k)=>{
      const key=columns[k],v=cell.trim();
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
    }));
  });
  if(lengths.size>1||weights.size>1)throw Error("units");
  const parsed=parseSmartCargoText(normalized.join("\n"),[...lengths][0]??length,[...weights][0]??weight);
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
