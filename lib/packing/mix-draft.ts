import type {ContainerSpec, PackingRequest, PackingResult, ProductInput} from "./types";
import type {MixLine, Scope} from "./consolidation";
import {validScenario,type MixScenario} from "./mix-scenario";
import {validRearReserve} from "./mix-reserve";
import {parseOrderLine} from "./order-lines";

export const mixCurrencies = ["USD","CNY","EUR","JPY","GBP","KRW","BRL","PLN","RUB","TWD","AED","SAR","CAD","AUD","INR"];
export const maxDraftBytes = 4 * 1024 * 1024;
export type MixEdit = Partial<Pick<MixLine,"group"|"required"|"handling"|"stop"> & Pick<ProductInput,"maxTopLoadKg">>;
export function validMixLimit(value:unknown, cap=1e9): value is number {
  return typeof value==="number" && Number.isFinite(value) && value>=0 && value<=cap;
}
export type MixDraftState = {
  scope: Scope;
  scenario?: MixScenario;
  extras: ProductInput[];
  edits: Record<string,MixEdit>;
  vehicles: {container: ContainerSpec; enabled: boolean; price: string}[];
  limit: number;
  currency: string;
  compareAuto?: boolean;
  rearReserveMm?: number;
  topReserveMm?: number;
  headReserveMm?: number;
};
const schema = "cargofit-mix-1";
export class DifferentMixSource extends Error {}
function check(condition: unknown): asserts condition {
  if (!condition) throw Error("Invalid mix data");
}
function object(v: unknown, keys: string[]): asserts v is Record<string,unknown> {
  check(v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).every(k => keys.includes(k)));
}
function integer(v: unknown, min: number, max: number): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
}
function positive(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 && v <= 1e9;
}

// Only restore fields available in the trial editor. Never import original rows,
// placements, arbitrary model geometry, pallet inventory or a previous verdict.
function readExtra(p: unknown): ProductInput {
  object(p,["id","sku","name","length","width","height","weight","quantity","priority","rotationPolicy",
    "stackable","maxStackLayers","mustLoad","color","orderLine","maxTopLoadKg"]);
  const {maxTopLoadKg}=p;
  check(maxTopLoadKg===undefined || validMixLimit(maxTopLoadKg));
  const {id,sku,name,length,width,height,weight,quantity,priority,color} = p;
  check(typeof id==="string" && /^mix-[1-9]\d{0,10}$/.test(id));
  check(typeof sku==="string" && sku.trim() && sku.length<=256 && typeof name==="string" && name.length<=512);
  check(positive(length) && positive(width) && positive(height) && positive(weight) && integer(quantity,1,1e6));
  check(integer(priority,1,100) && typeof color==="string" && /^#[a-f\d]{6}$/i.test(color));
  check(p.rotationPolicy==="upright" && p.stackable===true && p.maxStackLayers===0 && p.mustLoad===false);
  const orderLine = parseOrderLine(p.orderLine);
  return {id,sku,name,length,width,height,weight,quantity,priority,color,rotationPolicy:"upright",
    stackable:true,maxStackLayers:0,mustLoad:false,...(orderLine?{orderLine}:{}),
    ...(maxTopLoadKg!==undefined?{maxTopLoadKg}:{})};
}

// A match identifies the inputs of the calculation, not the identity of its
// author. Order of object keys, UI language, timing and plan ID are immaterial.
async function sourceKey(request: PackingRequest, plan: PackingResult, vehicles: MixDraftState["vehicles"]) {
  const counts = new Map<string,number[]>();
  for (const box of plan.placements) {
    const q = counts.get(box.productId) ?? [0,0];
    q[box.palletIds?.length ? 1 : 0]++;
    counts.set(box.productId,q);
  }
  const loaded = request.products.map(p=>counts.get(p.id)??[0,0]);
  const containers = Object.fromEntries(vehicles.map(v=>[v.container.id,v.container]));
  const data = JSON.stringify({request,loaded,containers},(_,v)=>v && typeof v==="object" && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v);
  const hash = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(data));
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
}

function readState(data: unknown, request: PackingRequest, current: MixDraftState["vehicles"]): MixDraftState {
  object(data,["schema","source","scope","extras","edits","vehicles","limit","currency","compareAuto","rearReserveMm","headReserveMm","topReserveMm","scenario"]);
  const {scope,extras,edits,vehicles,limit,currency,compareAuto,topReserveMm,headReserveMm,rearReserveMm} = data;
  check(data.scenario===undefined||validScenario(data.scenario));
  check(topReserveMm===undefined || validRearReserve(topReserveMm));
  check(headReserveMm===undefined || validRearReserve(headReserveMm));
  check(rearReserveMm===undefined || validRearReserve(rearReserveMm));
  check(compareAuto===undefined || typeof compareAuto==="boolean");
  check(data.schema===schema && (scope==="all" || scope==="fill" || scope==="balance"));
  check(integer(limit,1,40) && typeof currency==="string" && mixCurrencies.includes(currency));
  check(Array.isArray(extras) && extras.length<=10000);
  const items = extras.map(readExtra);
  const ids = new Set(request.products.map(p=>p.id));
  for (const item of items) {
    check(!ids.has(item.id));
    ids.add(item.id);
  }
  check(edits && typeof edits==="object" && !Array.isArray(edits));
  const clean: Record<string,MixEdit> = Object.create(null);
  const original=new Map(request.products.map(p=>[p.id,p]));
  for (const [id,v] of Object.entries(edits)) {
    check(ids.has(id) && !["__proto__","prototype","constructor"].includes(id));
    object(v,["group","required","handling","stop","maxTopLoadKg"]);
    // Overrides on source lines may tighten a rating but never relax it.
    // Added products store their own value, avoiding two conflicting sources.
    check(v.maxTopLoadKg===undefined || original.has(id) && validMixLimit(v.maxTopLoadKg,original.get(id)?.maxTopLoadKg));
    check(v.group===undefined || typeof v.group==="string" && v.group.length<=48);
    check(v.required===undefined || typeof v.required==="boolean");
    check(v.handling===undefined || v.handling==="loose" || v.handling==="pallet" && !request.floorPallets ||
      v.handling==="inherit" && !items.some(p=>p.id===id));
    check(v.stop===undefined || integer(v.stop,0,999));
    clean[id] = v;
  }
  check(Array.isArray(vehicles) && vehicles.length===current.length);
  const byId = new Map<string,{price:string;enabled:boolean}>();
  for (const v of vehicles) {
    object(v,["id","enabled","price"]);
    const {id,enabled,price} = v;
    check(typeof id==="string" && typeof enabled==="boolean" && typeof price==="string" &&
      (price==="" || /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(price) && Number.isFinite(Number(price))));
    byId.set(id,{enabled,price});
  }
  return {scope,...(data.scenario?{scenario:data.scenario}:{}),compareAuto,topReserveMm,headReserveMm,rearReserveMm,extras:items,edits:clean,limit,currency,vehicles:current.map(({container})=>{
    const values = byId.get(container.id);
    check(values);
    return {container,...values};
  })};
}

export async function saveMixDraft(request: PackingRequest, plan: PackingResult, state: MixDraftState) {
  const data = {schema,source:await sourceKey(request,plan,state.vehicles),...state,
    vehicles:state.vehicles.map(({container,enabled,price})=>({id:container.id,enabled,price}))};
  readState(data,request,state.vehicles);
  const text = JSON.stringify(data);
  check(new TextEncoder().encode(text).length<=maxDraftBytes);
  return text;
}

export async function restoreMixDraft(text: string, request: PackingRequest, plan: PackingResult, current: MixDraftState["vehicles"]) {
  check(text.length<=maxDraftBytes && new TextEncoder().encode(text).length<=maxDraftBytes);
  const data = JSON.parse(text);
  check(data?.schema===schema);
  if (data.source!==await sourceKey(request,plan,current)) throw new DifferentMixSource();
  return readState(data,request,current);
}
