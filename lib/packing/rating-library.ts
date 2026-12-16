import {ratingColumns,type BearingDraft,validRating} from "./bearing-entry";
import type {ProductInput} from "./types";

export const RATING_LIBRARY="cargo-fit-ratings-v1";
type Values=Partial<Record<typeof ratingColumns[number],string>>;
export type RatingRecord={name:string;date:string;rows:{spec:string;values:Values}[]};

// Never use a line ID from a different order. A reused SKU alone cannot
// identify a packaging specification. Retain external packaging references.
export function ratingSpec(p:ProductInput){
  return JSON.stringify([p.sku.trim(),p.length,p.width,p.height,p.weight,p.cargoType??"carton",
    p.cargoShape??"box",p.source?.skuId,p.source?.packageId,p.packaging?.revision,p.packaging?.effectiveDate]);
}
function eligible(products:ProductInput[]){
  const counts=new Map<string,number>();
  for(const p of products){
    const spec=ratingSpec(p);
    counts.set(spec,(counts.get(spec)??0)+1);
  }
  return products.filter(p=>p.sku.trim()&&counts.get(ratingSpec(p))===1&&!p.solidModel&&!p.longSupport&&
    (!p.cargoShape||p.cargoShape==="box")&&(!p.cargoType||p.cargoType==="carton"));
}
function original(p:ProductInput,k:typeof ratingColumns[number]){
  return k==="total"?p.maxTopLoadKg:p.topLoadByVerticalAxis?.[k];
}
export function captureRatings(products:ProductInput[],name:string):RatingRecord{
  if(!name.trim()||name.trim().length>80)throw Error("Invalid reference");
  const rows=eligible(products).flatMap(p=>{
    const values:Values={};
    for(const k of ratingColumns){
      const n=original(p,k);
      if(n===undefined)continue;
      if(!validRating(String(n)))throw Error("Invalid value");
      values[k]=String(n);
    }
    return Object.keys(values).length?[{spec:ratingSpec(p),values}]:[];
  });
  return {name:name.trim(),date:new Date().toISOString(),rows};
}
export function readRatings(raw:string|null):RatingRecord[]{
  if(raw===null)return [];
  const data=JSON.parse(raw) as RatingRecord[];
  if(!Array.isArray(data)||data.length>50||data.some(t=>typeof t.name!=="string"||!t.name.trim()||
    t.name.length>80||!Number.isFinite(Date.parse(t.date))||!Array.isArray(t.rows)||!t.rows.length||
    new Set(t.rows.map(r=>r.spec)).size!==t.rows.length||t.rows.some(r=>typeof r.spec!=="string"||
      !r.values||typeof r.values!=="object"||!Object.keys(r.values).length||
      Object.entries(r.values).some(([k,n])=>!ratingColumns.some(c=>c===k)||typeof n!=="string"||!n.trim()||!validRating(n)))))
    throw Error("Invalid ratings archive");
  return data;
}
export function fillMissing(products:ProductInput[],draft:BearingDraft,t:RatingRecord){
  const next={...draft},matches=new Map(t.rows.map(r=>[r.spec,r.values]));
  let filled=0;
  for(const p of eligible(products)){
    const row=matches.get(ratingSpec(p));
    if(!row)continue;
    const edit=Object.hasOwn(draft,p.id)?draft[p.id]:{};
    for(const k of ratingColumns){
      if(!Object.hasOwn(row,k)||original(p,k)!==undefined||edit[k]!==undefined)continue;
      next[p.id]={...(Object.hasOwn(next,p.id)?next[p.id]:{}),[k]:row[k]};
      filled++;
    }
  }
  return {next,filled};
}
