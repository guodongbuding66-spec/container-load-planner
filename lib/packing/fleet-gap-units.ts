import { doorLeft } from "./uld-profile";
import {placedQuantities,resolvePlacedQuantities} from "./automatic-quantities";
import {quarterTurnOrientation} from "./cargo-body";
import {palletQuarterTurns,rotateDeckRect} from "./deck-support";
import {getOrientations,MAX_VISIBLE_PLACEMENTS,restorePackingSnapshot,searchFixedCargo} from "./engine";
import {fleetPool} from "./fleet-inventory";
import {finishFleet,type FleetLoad,type FleetResult} from "./fleet";
import {intersects} from "./free-space";
import {palletizeThenPack} from "./palletize";
import {palletSpecifications,specificationForPallet} from "./pallet-specifications";
import {siteExclusionBoxes} from "./site-exclusions";
import {palletLoadEnvelope} from "./unit-envelope";
import type {FleetPricing} from "./fleet-costs";
import type {PackingRequest,PackingResult,PlacedBox,PlacedPallet,ProductInput} from "./types";

const EPS=.0001;
type GapBody=Pick<PlacedBox,"x"|"y"|"z"|"dx"|"dy"|"dz"|"weight">;
type Occupant={body:GapBody;gap:number};

function completeUnit(plan:PackingResult,pallet:PlacedPallet){
 const cargo=plan.placements.filter(b=>b.palletIds?.includes(pallet.id));
 const spec=specificationForPallet(plan.palletization!,pallet);
 return {pallet,cargo,body:{...palletLoadEnvelope(pallet,cargo),weight:pallet.weight+cargo.reduce((n,b)=>n+b.weight,0)},gap:spec.config.gap};
}

function occupied(plan:PackingResult,products:readonly ProductInput[]):Occupant[]{
 const gapByProduct=new Map(products.map(p=>[p.id,p.protectionGap??0]));
 return [...(plan.pallets??[]).map(p=>completeUnit(plan,p)),...plan.placements.filter(b=>!b.palletIds?.length).map(body=>({body,gap:gapByProduct.get(body.productId)??0}))];
}

/** Only an unobstructed straight insertion from the rear door or the open top is proposed. */
function insertionFits(container:PackingResult["container"],clearance:number,body:GapBody,blockers:readonly GapBody[]){
 if(Math.abs(body.z)>EPS)return false;
 if(container.loadingAccess==="open")return blockers.every(b=>!intersects({...body,dz:container.height-clearance-body.z},b));
 const left=doorLeft(container);
 if(body.y<left-EPS||body.y+body.dy>left+container.doorWidth-2*clearance+EPS||body.dz>container.doorHeight-clearance+EPS)return false;
 return blockers.every(b=>!intersects({...body,dx:container.length-2*clearance-body.x},b));
}

/** Verify the order of new whole units against the original cargo and fixed regions. */
export function gapUnitInsertionValid(before:PackingResult,after:PackingResult,products:readonly ProductInput[]){
 const ids=new Set(before.pallets?.map(p=>p.id));
 const blockers:GapBody[]=[...occupied(before,products).map(v=>v.body),...siteExclusionBoxes(before.container,before.clearance)];
 for(const pallet of after.pallets??[])if(!ids.has(pallet.id)){
  const {body}=completeUnit(after,pallet);
  if(!insertionFits(before.container,before.clearance,body,blockers))return false;
  blockers.push(body);
 }
 return true;
}

function proxy(id:string,{body,gap}:Occupant){
 const product:ProductInput={id,sku:id,name:id,length:body.dx,width:body.dy,height:body.dz,weight:body.weight,quantity:1,priority:1,
  rotationPolicy:"fixed",allowedOrientations:["LWH"],stackable:false,bottomOnly:true,maxStackLayers:1,protectionGap:gap,color:"#997947"};
 const box:PlacedBox={...body,id,productId:id,sku:id,name:id,color:product.color,layer:1,orientation:"LWH"};
 return {product,box};
}

function restoreWithUnits(local:PackingRequest,old:PackingResult,donor?:PackingResult,matches:readonly PlacedBox[]=[],allowTurns=false){
 const pallets=[...old.pallets??[]],placements=[...old.placements],build=local.palletBuild!,specifications=palletSpecifications(build);
 const palletIds=new Set(pallets.map(p=>p.id)),boxIds=new Set(placements.map(b=>b.id));
 const nextKit=new Map<string,number>();
 for(const box of placements)if(box.setCode)nextKit.set(box.setCode,Math.max(nextKit.get(box.setCode)??0,box.setNumber??0));
 const choices=[...old.palletization?.selectionChoices??[]];
 for(const match of matches){
  const from=donor!.pallets!.find(p=>p.id===match.productId)!;
  const {body,cargo}=completeUnit(donor!,from);
  const dx=match.x-body.x,dy=match.y-body.y,dz=match.z-body.z;
  let id=`gap-unit-${pallets.length+1}`;while(palletIds.has(id))id=`_${id}`;palletIds.add(id);
  const turned=allowTurns && match.orientation==="WLH";
  const rotation=(palletQuarterTurns(from)+1)%4 as 0|1|2|3;
  const deck:PlacedPallet=turned?{...from,dx:from.dy,dy:from.dx,quarterTurns:rotation,
    orientation:rotation%2?"WLH":"LWH"}:from;
  pallets.push({...deck,id,x:from.x+dx,y:from.y+dy,z:from.z+dz});
  const choice=donor!.palletization?.selectionChoices?.find(c=>c.palletId===from.id);
  if(choice)choices.push({...choice,palletId:id});
  const kits=new Map<string,number>();
  for(const box of cargo){
   let boxId=`gap-carton-${placements.length+1}`;while(boxIds.has(boxId))boxId=`_${boxId}`;boxIds.add(boxId);
   let setNumber=box.setNumber;
   if(box.setCode){
    const key=JSON.stringify([box.setCode,box.setNumber]);
    if(!kits.has(key)){const n=(nextKit.get(box.setCode)??0)+1;kits.set(key,n);nextKit.set(box.setCode,n);}
    setNumber=kits.get(key);
   }
   const pose=turned?turnCarton(box,from):box;
   placements.push({...pose,id:boxId,x:pose.x+dx,y:pose.y+dy,z:pose.z+dz,palletIds:[id],setNumber});
  }
 }
 const preparedBySpecification=Object.fromEntries(specifications.map(s=>[s.id,pallets.filter(p=>(p.specificationId??"primary")===s.id).length]));
 const palletization={...old.palletization!,looseQuantities:build.looseQuantities,preparedCount:pallets.length,
  ...(build.primaryRule || build.additionalSpecs?.length ? {specifications,preparedBySpecification} : {}),
  ...(choices.length?{selectionChoices:choices}:{})};
 const plan=restorePackingSnapshot(local,{...old,palletBuild:build,palletization,pallets,placements,deliveryIdentity:undefined});
 return {...plan,id:matches.length?`gap-units-${old.id}-${matches.length}`:old.id,createdAt:old.createdAt};
}

/** Prepare trial units from genuinely unallocated order quantities, then translate them intact into free floor space. */
export function fillFleetUnitGaps(request:PackingRequest,baseline:FleetResult,prefix:readonly FleetLoad[],cartonAllowance:ReadonlyMap<string,number>,pricing?:FleetPricing):FleetResult{
 const loads=[...prefix],allowance=new Map(cartonAllowance);
 for(let i=prefix.length;i<baseline.loads.length;i++){
  const old=baseline.loads[i];
  if(old.frozen||old.plan.deliveryIdentity)throw Error("请保留已交付柜前缀 / Preserve issued containers before filling gaps");
  const local={...fleetPool(request,loads).request,container:old.plan.container};
  const residual=fleetPool(request,[...loads,...baseline.loads.slice(i)]),stock=residual.inventory!;
  const loose=new Map(stock.loose.map(p=>[p.productId,p.remaining]));
  const products=residual.products.map(p=>({...p,quantity:Math.max(0,Math.min(allowance.get(p.id)??0,p.quantity-(loose.get(p.id)??0)))}));
  let best=restoreWithUnits(local,old.plan);
  if(stock.totalUsed<stock.totalLimit&&stock.packages.some(p=>p.remaining>0)&&products.some(p=>p.quantity>0)){
   const build={...residual.request.palletBuild!,looseQuantities:undefined};
   let donor:PackingResult|undefined;
   try{donor=palletizeThenPack({...residual.request,container:{...old.plan.container,engineering:undefined},products,palletBuild:build},build.config,build.mix,build.maxPallets,build).plan;}catch{/* No complete trial unit can be prepared under these settings. */}
   if(donor?.pallets?.length){
    const fixed=occupied(old.plan,request.products).map((body,j)=>proxy(`fixed-gap-${j}`,body));
    const donors=donor.pallets.map(p=>proxy(p.id,completeUnit(donor!,p)));
    const ids=new Set(donors.map(p=>p.product.id)),anchors=fixed.map(p=>p.box);
    const exclusions=siteExclusionBoxes(old.plan.container,request.clearance);
    const container={...old.plan.container,engineering:undefined,exclusions:old.plan.container.exclusions?.map(z=>z.accessory?{...z,accessory:{...z.accessory,relatedProductIds:[]}}:z)};
    const search:PackingRequest={...local,container,products:[...fixed,...donors].map(p=>p.product),workflow:"direct",delivery:undefined,palletBuild:undefined,floorPallets:undefined};
    for(let pass=0;pass<4;pass++){
     const found=searchFixedCargo(search,anchors,pass,(box,placed)=>insertionFits(container,request.clearance,box,[...exclusions,...placed]));
     const matches=found.filter(b=>ids.has(b.productId));
     if(!matches.length)continue;
     try{
      const candidate=restoreWithUnits(local,old.plan,donor,matches);
      if(candidate.placements.length>best.placements.length)best=candidate;
     }catch{/* A proxy placement cannot bypass validation of the complete physical plan. */}
    }
   }
  }
  const originalIds=new Set(old.plan.placements.map(b=>b.id));
  for(const b of best.placements)if(!originalIds.has(b.id))allowance.set(b.productId,(allowance.get(b.productId)??0)-1);
  loads.push({plan:best,cost:old.cost});
 }
 return finishFleet(request,loads,"原位补入完整整托 / Complete units added into existing floor gaps",pricing);
}

function turnCarton(box:PlacedBox,deck:PlacedPallet):PlacedBox {
  const local=rotateDeckRect({...box,x:box.x-deck.x,y:box.y-deck.y},deck.dx,deck.dy,1);
  return {...local,x:deck.x+local.x,y:deck.y+local.y,...quarterTurnOrientation(box)};
}

/** Repeat a saved load, leaving every existing box and lock untouched. A
 * quarter turn applies to an entire new unit or to none of its contents. */
export function trySavedPallet(request:PackingRequest, source:PackingResult, id:string, limit?:number) {
  const build = request.palletBuild;
  if (!build || request.workflow !== "palletized" || source.workflow !== "palletized" ||
      source.deliveryIdentity || !source.validation.valid || source.dimensionScenario?.proxyProductIds.length)
    throw Error("请使用未签发的有效整托装柜方案 / Use a validated, unissued pallet load");
  if (limit !== undefined && (!Number.isInteger(limit) || limit<0 || limit>200))
    throw Error("请填写 0 到 200 的整数或留空 / Enter 0 to 200 whole units or leave blank");
  const old = restorePackingSnapshot(request,source);
  const pallets = old.pallets ?? [], meta = old.palletization;
  const template = pallets.find(p=>p.id===id);
  if (!meta || !template || template.measuredEnvelope)
    throw Error("请选择未绑定单托实测记录的样板托 / Select a template without unit-specific measurements");
  if (old.summaries.some(s=>s.unloaded>0) || (meta.preparedCount??pallets.length)!==pallets.length)
    throw Error("原单仍有未装货物或待装托盘 / Finish the original order first");
  const unit = completeUnit(old,template);
  if (!unit.cargo.length || !(unit.body.weight>0))
    throw Error("请核实样板托货物和毛重 / Check template contents and gross weight");
  const products = resolvePlacedQuantities(request.products,placedQuantities(old.placements));
  const quantities = placedQuantities(unit.cargo);
  const specId = template.specificationId ?? "primary";
  const spec = palletSpecifications(build).find(s=>s.id===specId);
  if (!spec) throw Error("未找到样板规格 / Missing template specification");
  const stock = Math.min(build.maxPallets-pallets.length,
    spec.maxPallets-pallets.filter(p=>(p.specificationId??"primary")===specId).length);
  const payload = Math.floor((old.container.maxWeight-old.metrics.grossWeight+EPS)/unit.body.weight);
  const max = Math.max(0, Math.min(limit??200, stock, payload, 200-pallets.length,
    Math.floor((MAX_VISIBLE_PLACEMENTS-old.placements.length)/unit.cargo.length)));
  const empty = {added:0,plan:old,products,stock,payload,turned:0,max,specId,unitWeight:unit.body.weight};
  if (!max) return empty;

  const fixed = occupied(old,products).map((body,i)=>proxy("held-"+i,body));
  const candidate = proxy("trial-copy",unit);
  const container={...old.container,engineering:undefined,exclusions:old.container.exclusions?.map(z=>
    z.accessory?{...z,accessory:{...z.accessory,relatedProductIds:[]}}:z)};
  const search:PackingRequest = {
    mode:"mixed",workflow:"direct",strategy:old.strategy,clearance:old.clearance,
    container,practicalTargetUtilization:request.practicalTargetUtilization,
    products:[...fixed.map(f=>f.product),{...candidate.product,quantity:max}]
  };
  const regions = siteExclusionBoxes(container,old.clearance);
  const rules=new Map(products.map(p=>[p.id,p]));
  const turnable=spec.config.layout==="auto" && template.dx!==template.dy && unit.cargo.every(box=>{
    const p=rules.get(box.productId);
    const pose=turnCarton(box,template);
    return p && getOrientations(p,false).some(o=>o.label===pose.orientation &&
      o.dx===pose.dx && o.dy===pose.dy && o.dz===pose.dz);
  });
  const donor={...old,pallets:[{...template,locked:false}],
    placements:unit.cargo.map(b=>({...b,locked:false}))};
  const anchors=fixed.map(f=>({...f.box,locked:true}));
  const candidateProduct=search.products.at(-1)!;
  const modes:("LWH"|"WLH")[][]=[["LWH"]];
  if (turnable) modes.push(["LWH","WLH"],["WLH"]);
  let best=empty;
  let error:unknown;
  for (const allowedOrientations of modes) {
    if (best.added===max) break;
    const probe={...search,products:[...search.products.slice(0,-1),
      {...candidateProduct,allowedOrientations,rotationPolicy:"upright" as const}]};
    try {
      const found=searchFixedCargo(probe,anchors,0,
        (box,placed)=>insertionFits(container,old.clearance,box,[...regions,...placed]),true);
      const matches=found.filter(b=>b.productId===candidate.product.id).map(b=>({...b,productId:id}));
      const turned=matches.filter(b=>b.orientation==="WLH").length;
      if (matches.length<best.added || (matches.length===best.added && turned>=best.turned)) continue;
      const expanded=products.map(p=>({...p,quantity:p.quantity+(quantities.get(p.id)??0)*matches.length}));
      const plan=restoreWithUnits({...request,products:expanded},old,donor,matches,turnable);
      if (!gapUnitInsertionValid(old,plan,expanded) || plan.summaries.some(s=>s.unloaded>0) ||
          plan.metrics.loadedCount!==old.metrics.loadedCount+matches.length*unit.cargo.length ||
          Math.abs(plan.metrics.grossWeight-old.metrics.grossWeight-matches.length*unit.body.weight)>EPS)
        throw Error("补装后数量、毛重或进柜路径未通过复核 / Trial quantity, weight or insertion check failed");
      best={...empty,added:matches.length,plan,products:expanded,turned};
    } catch (failure) {
      // Invalid optional poses must never replace a validated baseline.
      error=failure;
    }
  }
  if (!best.added && error) throw error;
  return best;
}
