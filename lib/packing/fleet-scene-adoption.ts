import {accessReviewLimit,auditAccess} from "./access";
import type {ManifestSheet} from "./business-manifest";
import {restorePackingSnapshot,revisePackingResult} from "./engine";
import {finishFleet,reviewFleet,type FleetResult} from "./fleet";
import {retainedFleetPrefix} from "./fleet-field";
import {parseFleetBackup,serializeFleetBackup,type FleetBackup} from "./fleet-file";
import {fleetPool} from "./fleet-inventory";
import type {FleetSnapshot} from "./fleet-tail";
import {fleetCanonical,validateFleet} from "./fleet-validation";
import {manifestClearances} from "./manifest-clearances";
import {manifestDoorLimit,manifestKitCounts,prepareManifest,type ManifestSettings} from "./manifest-fleet";
import {DEFAULT_LIGHT_LIMIT_KG,lightMetrics} from "./manifest-light";
import {stackLimit} from "./manifest-search";
import {fieldGeometry,fieldPath,fieldStacks,type FieldPlan} from "./manifest-site-field";
import {orderDelivery} from "./order-lines";
import {CONTAINER_PRESETS} from "./presets";
import type {PackingRequest,PackingResult,PlacedPallet} from "./types";

const EPS=1e-7;
const same=(a:unknown,b:unknown)=>fleetCanonical(a)===fleetCanonical(b);

function palletSpec(p:PlacedPallet){
  return {...p,x:0,y:0,z:0,dx:0,dy:0,orientation:undefined,quarterTurns:undefined};
}

// Only the geometry of known, unchanged units can cross the editor boundary.
// In particular a valid standalone plan is not evidence that its inventory,
// stock reservations, package assignments or delivery stops belong to this bin.
function rebuild(request:PackingRequest,result:FleetResult,selected:number,candidate:PackingResult){
  const entry=result.loads[selected];
  if(!Number.isInteger(selected)||!entry||entry.frozen||!candidate.validation.valid)return;
  if(typeof candidate.id!=="string"||!candidate.id.trim()||typeof candidate.createdAt!=="string")return;
  const source=entry.plan;
  if(source.deliveryIdentity||source.pallets?.some(p=>p.measuredEnvelope||p.locked)||
    source.placements.some(b=>b.locked)||!source.validation.valid)return;
  for(const key of ["container","clearance","mode","strategy","workflow","delivery","accessConfig","floorPallets",
    "palletBuild","palletization","deliveryIdentity","loadingRules","singleCartonLimit","summaries","setSummaries"] as const)
    if(!same(source[key],candidate[key]))return;
  const boxes=new Map(source.placements.map(b=>[b.id,b]));
  if(boxes.size!==candidate.placements.length)return;
  const placements=candidate.placements.map(b=>{
    const old=boxes.get(b.id);
    if(!old||b.sku!==old.sku||b.productId!==old.productId||b.weight!==old.weight||b.locked||
      b.setCode!==old.setCode||b.setNumber!==old.setNumber||b.setItemNumber!==old.setItemNumber||
      !same(b.palletIds,old.palletIds))throw Error("cargo");
    return {...old,x:b.x,y:b.y,z:b.z,dx:b.dx,dy:b.dy,dz:b.dz,orientation:b.orientation,orientationSigns:b.orientationSigns};
  });
  const units=new Map((candidate.pallets??[]).map(p=>[p.id,p]));
  if(units.size!==(candidate.pallets??[]).length||units.size!==(source.pallets??[]).length)return;
  const pallets=(source.pallets??[]).map(old=>{
    const p=units.get(old.id);
    if(!p||!same(palletSpec(old),palletSpec(p)))throw Error("pallet");
    const turn=p.orientation!==old.orientation;
    if(p.dx!==(turn?old.dy:old.dx)||p.dy!==(turn?old.dx:old.dy))throw Error("dimensions");
    return {...old,x:p.x,y:p.y,z:p.z,dx:p.dx,dy:p.dy,orientation:p.orientation,quarterTurns:p.quarterTurns};
  });
  // Derive layers, supports and load order first. Then restore against the
  // actual stock remaining before this bin, never the editor's cached totals.
  const local={...fleetPool(request,result.loads.slice(0,selected)).request,container:source.container};
  const edited=revisePackingResult(source,placements,local.products,pallets);
  const load=restorePackingSnapshot(local,edited);
  if(load.placements.some(b=>!same(boxes.get(b.id)?.palletIds,b.palletIds)))return;
  const moves=load.palletization?(load.pallets?.length??0)+load.placements.filter(b=>!b.palletIds?.length).length:load.placements.length;
  if(moves>accessReviewLimit(load))return;
  const audit=auditAccess(load);
  if(!audit.valid)return;
  // The editor owns the revision ID and timestamp. Restoration creates
  // transient IDs, which must not change when the same edit is replayed.
  load.id=candidate.id;
  load.createdAt=candidate.createdAt;
  load.dimensionScenario=source.dimensionScenario;
  const loads=result.loads.slice();
  loads[selected]={...entry,plan:load};
  const revised=finishFleet(request,loads,result.reason,result.pricing,result.candidateNotes);
  if(!same(result.remaining,revised.remaining)||!same(result.inventory,revised.inventory)||
    !same(result.costs,revised.costs)||result.complete!==revised.complete||result.totalCost!==revised.totalCost)return;
  return {load,revised,unload:audit.order.map(b=>b.id)};
}

/** Apply a same-bin edit atomically, preserving committed loads and quotes. */
export function adoptOrderScene(value:FleetSnapshot|FleetBackup,selected:number,candidate:PackingResult):FleetBackup|undefined{
  try{
    if("format" in value&&(value.format!=="cargo-fit-fleet-v1"||![1,2].includes(value.version)||
      value.version===1&&value.result.loads.some(l=>l.frozen!==undefined)))return;
    if(selected<retainedFleetPrefix(value.result))return;
    const change=rebuild(value.request,value.result,selected,candidate);
    if(!change||!validateFleet(value.request,value.result,value.options,value.limit).valid)return;
    const next={...value,result:change.revised};
    const checked=parseFleetBackup(serializeFleetBackup(next),value.request);
    return {...next,format:checked.format,version:checked.version};
  }catch{return;}
}

function validManifestLoad(load:PackingResult,settings:ManifestSettings,products:PackingRequest["products"],gap:number){
  const limit=manifestDoorLimit(load.container,settings);
  if(load.placements.some(b=>b.z+b.dz>limit+EPS||!["LWH","WLH"].includes(b.orientation)))return false;
  const spacing=manifestClearances(load).spacing;
  if(spacing!==null&&spacing+EPS<gap)return false;
  const byId=new Map(products.map(p=>[p.id,p]));
  return fieldStacks(load).every(({base,units})=>{
    const product=byId.get(base.productId);
    return product&&units.length<=stackLimit(product,load.container,load.clearance)&&
      units.every(b=>b.productId===base.productId&&b.orientation===base.orientation);
  });
}

/** Recheck business-sheet rules that are stricter than the single-bin editor. */
export function adoptManifestScene(sheet:ManifestSheet,plan:FieldPlan,settings:ManifestSettings,
  selected:number,candidate:PackingResult):FieldPlan|undefined{
  try{
    const policy=plan.automatic;
    if(sheet.error||plan.siteMeasured?.[selected]?.length||!!policy!==(settings.stackMode==="auto"))return;
    if(policy&&(!Number.isFinite(policy.lightLimitKg)||policy.lightLimitKg<0||
      policy.lightLimitKg>(settings.lightLimitKg??DEFAULT_LIGHT_LIMIT_KG)+EPS))return;
    const gap=Math.max(settings.cargoGap??0,policy?.gap??0);
    if(!Number.isFinite(gap)||gap<0||settings.cargoGap!==undefined&&
      (!Number.isFinite(settings.cargoGap)||settings.cargoGap<0||settings.cargoGap>500))return;
    const container=CONTAINER_PRESETS.find(c=>c.id===settings.containerId);
    if(!container||plan.result.loads.some(l=>l.plan.clearance!==settings.clearance))return;
    const options=[{container,cost:0,available:settings.limit}];
    if(settings.allowSmallTail&&container.id!=="20gp")
      options.push({container:CONTAINER_PRESETS.find(c=>c.id==="20gp")!,cost:0,available:1});
    const {products,groups}=prepareManifest(sheet,policy?{...settings,lightLimitKg:policy.lightLimitKg}:settings);
    const request:PackingRequest={container,products,clearance:settings.clearance,workflow:"direct",mode:"mixed",
      strategy:"practical",delivery:orderDelivery(products)};
    const change=rebuild(request,plan.result,selected,candidate);
    if(!change||plan.unload.length!==plan.result.loads.length)return;
    const result=change.revised;
    const loads=result.loads.map(l=>l.plan);
    if(!loads.every(load=>validManifestLoad(load,settings,products,gap))||
      !validateFleet(request,result,options,settings.limit).valid)return;
    const review=reviewFleet(result);
    if(review.pathIssues||review.pathUnverified)return;
    const counts=manifestKitCounts(sheet,groups,result);
    const unload=plan.unload.slice();
    unload[selected]=change.unload;
    // Other bins retain the exact published sequence, including valid
    // alternative tie breaks from a forklift trial. Check it without
    // replacing it by a newly solved order or ignoring field measurements.
    for(const [i,load] of loads.entries()){
      const physical=fieldGeometry(load,plan.siteMeasured?.[i]??[]);
      if(!fieldPath(physical,unload[i]))return;
      const stops=new Map(physical.placements.map(b=>[b.id,physical.delivery?.[b.productId]?.stop||Infinity]));
      if(unload[i].some((id,k)=>k>0&&stops.get(unload[i][k-1])!>stops.get(id)!))return;
    }
    const search={...container,doorHeight:manifestDoorLimit(container,settings)+settings.clearance};
    const automatic=policy?lightMetrics(loads,sheet,products,search,settings,policy.lightLimitKg,gap,policy.trials):undefined;
    const stacked=loads.reduce((n,load)=>n+load.placements.filter(b=>b.z>0).length,0);
    const tail=loads.at(-1)!;
    const tailFill=tail.placements.reduce((sum,b)=>sum+(b.z?0:b.dx*b.dy),0)/
      ((tail.container.length-2*tail.clearance)*(tail.container.width-2*tail.clearance));
    return {...plan,result,review,counts,unload,automatic,stacked,tailFill};
  }catch{return;}
}

// A fleet snapshot's requested counts are the pool *before* this container.
// Count the actual units assigned elsewhere by immutable product id, not SKU.
// Order-wide mandatory shortfalls stay visible even when a bin is full.
export function fleetSceneProducts(products:PackingRequest["products"],result:FleetResult,index:number){
  if(!result.loads[index])return [];
  const previous=new Map<string,number>(),allocated=new Map<string,number>();
  for(const [i,entry] of result.loads.entries()){
    for(const {productId:id} of entry.plan.placements){
      if(i<index)previous.set(id,(previous.get(id)??0)+1);
      allocated.set(id,(allocated.get(id)??0)+1);
    }
  }
  return products.map(p=>({
    ...p,quantity:p.quantity-(previous.get(p.id)??0),
    mustLoad:p.mustLoad&&(allocated.get(p.id)??0)!==p.quantity,
  }));
}
