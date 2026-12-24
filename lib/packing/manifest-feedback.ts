import type {ManifestRow,ManifestSheet} from "./business-manifest";
import {DIMENSION_AXES,type DimensionSize} from "./dimension-allowance";
import {expansionFor,isCartonExpansionPercent} from "./carton-expansion";

export const FEEDBACK_KEY="cargofit.manifest.feedback.v1";
export const MIN_ORDERS=3;
export type Evidence={key:string;actual:DimensionSize;percent:DimensionSize};
export type ActualOrder={
  trip:string;at:string;planned:number[];actual:number[];verified:boolean;samples:Evidence[];
};

export function orderKey(trip:string){return trip.normalize("NFKC").trim().toUpperCase();}
export function sampleKey(row:ManifestRow){
  const p=row.product;
  return JSON.stringify([p.sku.trim(),row.part,!!row.pallets,p.length,p.width,p.height]);
}
export function feedbackOrder(sheet:ManifestSheet,trip:string,planned:number[],actual:number[],at:string,verified:boolean,
  observations:Record<number,DimensionSize>):ActualOrder{
  if(!orderKey(trip)||orderKey(trip).length>80||!planned.length||actual.length!==planned.length||
     planned.some(n=>!Number.isSafeInteger(n)||n<=0)||actual.some(n=>!Number.isSafeInteger(n)||n<0||n>1000000)||
     (verified&&actual.some((n,i)=>n!==planned[i])))throw Error("count");
  const samples:Evidence[]=[];
  for(const row of sheet.rows){
    const size=observations[row.row];
    if(!size||row.pallets)continue;
    const percent={length:0,width:0,height:0};
    for(const axis of DIMENSION_AXES){
      const mm=size[axis],ref=row.product[axis];
      if(!Number.isFinite(mm)||mm<=0||mm>100000||mm>2*ref)throw Error("sample");
      // Round the allowance outwards to 0.01 percentage points.
      percent[axis]=Math.max(0,Math.ceil((mm-ref)*10000/ref-1e-9)/100);
    }
    samples.push({key:sampleKey(row),actual:{...size},percent});
  }
  return {trip:orderKey(trip),at,planned:[...planned],actual:[...actual],verified,samples};
}

export function readFeedback(raw:string|null):ActualOrder[]{
  if(raw===null)return [];
  const list:ActualOrder[]=JSON.parse(raw);
  const ids=new Set<string>();
  if(!Array.isArray(list)||list.length>200)throw Error("feedback");
  for(const x of list){
    if(!x.trip||typeof x.trip!=="string"||orderKey(x.trip)!==x.trip||x.trip.length>80||ids.has(x.trip)||
      typeof x.verified!=="boolean"||new Date(x.at).toISOString()!==x.at||
      !Array.isArray(x.planned)||!Array.isArray(x.actual)||x.actual.length!==x.planned.length||
      !x.planned.length||x.planned.length>50||[...x.planned,...x.actual].some(n=>!Number.isSafeInteger(n)||n<0||n>1000000)||
      !Array.isArray(x.samples)||x.samples.length>200||x.samples.some(s=>typeof s.key!=="string"||
        DIMENSION_AXES.some(a=>!isCartonExpansionPercent(s.percent[a])||!Number.isFinite(s.actual[a])||s.actual[a]<=0)))throw Error("feedback");
    for(const sample of x.samples){
      const row=JSON.parse(sample.key);
      if(!Array.isArray(row)||row.length!==6||typeof row[0]!=="string"||typeof row[1]!=="string"||row[2]!==false)throw Error("key");
      for(const [i,a] of DIMENSION_AXES.entries()){
        const ref=row[i+3],mm=sample.actual[a];
        if(!Number.isFinite(ref)||ref<=0||ref>100000||mm>100000||mm>2*ref||
          sample.percent[a]!==Math.max(0,Math.ceil((mm-ref)*10000/ref-1e-9)/100))throw Error("sample");
      }
    }
    ids.add(x.trip);
  }
  return list;
}

/** One vote per shipment, even when several supplier lines have the same
 * item. A failed quantity reconciliation is evidence, not a size label. */
export function recommendation(orders:ActualOrder[],row:ManifestRow,trip:string,base:number) {
  const key=sampleKey(row),current=expansionFor(row.product,base);
  const samples=orders.filter(o=>o.trip!==orderKey(trip)&&o.actual.every((n,i)=>n===o.planned[i]))
    .map(o=>o.samples.filter(s=>s.key===key)).filter(a=>a.length);
  const rates={...current};
  if(samples.length>=MIN_ORDERS)for(const axis of DIMENSION_AXES){
    const sorted=samples.map(group=>Math.max(...group.map(s=>s.percent[axis]))).sort((a,b)=>a-b);
    rates[axis]=Math.max(current[axis],sorted[Math.ceil(0.9*sorted.length)-1]);
  }
  return {count:samples.length,rates,changed:DIMENSION_AXES.some(a=>rates[a]>current[a])};
}
