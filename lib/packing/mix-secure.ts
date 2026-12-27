import {accessReviewLimit,auditAccess,DIRECT_CARTON_REVIEW_LIMIT} from "./access";
import {createShoulderRanker} from "./dual-shoulder-search";
import {assertValidRequest,getPracticalOrientations,recommendedPracticalTarget,requestedUprightCartons,restorePackingSnapshot} from "./engine";
import {availablePackingVolume} from "./site-exclusions";
import {orderDelivery} from "./order-lines";
import {mixScreen,type MixScreen} from "./mix-screen";
import {continuousWalls,sharedDeckWalls,type Stock} from "./mix-walls";
import {reviewPlan,type PlanReview} from "./plan-review";
import {hasBlockingInternalCargoGap,hasBlockingWallVoid,scanTransportGaps,addCartonRearHeightProfile,TRANSPORT_GAP_REVIEW_MM,TRANSPORT_WALL_VOID_REVIEW_MM} from "./transport-gaps";
import type {PackingRequest,PackingResult,PlacedBox} from "./types";
import {uldProfile} from "./uld-profile";

// A search target on top of the requested clearances, not a safety limit.
export const MIX_END_TARGET_MM=20;

function eligible(request:PackingRequest) {
  const c=request.container;
  return request.workflow==="direct"&&request.mode==="mixed"&&
    (!request.loadingRules||request.loadingRules.layout==="auto")&&
    (!request.loadingRules?.cargoOrder||request.loadingRules.cargoOrder==="auto")&&
    request.searchPass===undefined&&!c.engineering&&!request.products.some(p=>p.autoQuantity)&&
    !request.floorPallets&&!request.preparedPalletLayout&&!request.palletBuildStage&&
    !request.accessConfig?.maneuver&&!c.exclusions?.length&&c.loadingAccess==="rear"&&
    !uldProfile(c)&&c.doorWidth<=c.width;
}

function withinVolumeBudget(request:PackingRequest,volume:number){
  if(request.strategy!=="practical")return true;
  const target=request.practicalTargetUtilization??recommendedPracticalTarget(request.container);
  return volume<=availablePackingVolume(request.container,request.clearance)*target+0.0001;
}

function looseStock(request:PackingRequest,cartons:PlacedBox[]):Stock[]|undefined {
  const loaded=new Map<string,PlacedBox[]>();
  for(const b of cartons) {
    if(b.locked||b.supportOnly||b.nestedDepth||b.palletIds?.length||b.rollDeg||b.pitchDeg||b.yawDeg||
       b.unrotated||b.orientationSigns)return;
    const group=loaded.get(b.productId);
    if(group)group.push(b);
    else loaded.set(b.productId,[b]);
  }
  const stock:Stock[]=[];
  for(const p of request.products) {
    const boxes=loaded.get(p.id);
    if(p.mustLoad&&(boxes?.length??0)!==p.quantity)return;
    if(!boxes) continue;
    if(!(p.weight>0)||!Number.isFinite(p.weight)||p.solidModel||p.longSupport||p.cargoShape&&p.cargoShape!=="box"||p.cargoType&&p.cargoType!=="carton"||
       p.dimensionAllowance||p.nestingDeltaHeightMm||p.palletBaseHeight||p.protectionGap||!p.stackable||p.bottomOnly||
       p.maxStackLayers>0||![p.length,p.width,p.height].every(x=>Number.isFinite(x)&&x>0))return;
    // An edited input and stale coordinates must be solved afresh. They
    // cannot be combined into a nominally equivalent inventory.
    if(boxes.some(b=>b.sku!==p.sku||b.weight!==p.weight||b.dz!==p.height||
      (b.orientation==="LWH"?b.dx!==p.length||b.dy!==p.width:
       b.orientation!=="WLH"||b.dx!==p.width||b.dy!==p.length)))return;
    const directions=getPracticalOrientations(p);
    if(!directions.some(o=>o.label==="LWH"))return;
    stock.push({...p,boxes,canTurn:directions.some(o=>o.label==="WLH")});
  }
  if(stock.length===loaded.size&&new Set(stock.map(p=>p.id)).size===stock.length&&
     stock.length>=2&&stock.length<=12)return stock;
}

/** Post-process one selected direct load only. Keep identities, original
 * commercial quantities and clearance. A good geometric result has no
 * authority to confirm a missing rating, delivery stop or restraint. */
export function improveMixLoad(request:PackingRequest,plan:PackingResult,allow:()=>boolean=()=>true,compareEnds=false):PackingResult {
  const c=plan.container;
  if(!allow()||!eligible(request)||!plan.validation.valid||plan.workflow!=="direct"||
     plan.deliveryIdentity||plan.mode!==request.mode||plan.strategy!==(request.strategy??"maximum")||
     (plan.loadingRules?.cargoOrder??"auto")!=="auto"||(plan.loadingRules?.layout??"auto")!=="auto"||
     (c.rearDoorClearanceMm??0)!==(request.container.rearDoorClearanceMm??0)||
     (plan.strategy==="practical"&&plan.practicalTargetUtilization!==(
       request.practicalTargetUtilization??recommendedPracticalTarget(c)))||
     plan.floorPallets||plan.pallets?.length||plan.palletization||plan.dimensionScenario||
     plan.accessConfig?.maneuver||plan.handlingTasks?.length||plan.placements.length>accessReviewLimit(plan)||
     c.exclusions?.length||c.engineering||request.clearance!==plan.clearance||
     !withinVolumeBudget(request,plan.placements.reduce((sum,b)=>sum+b.dx*b.dy*b.dz,0))||
     (["id","width","length","height","doorWidth","doorHeight","maxWeight","loadingAccess"] as const)
       .some(k=>request.container[k]!==c[k]))return plan;
  try{
    assertValidRequest(request);
    // Preserve the chosen stop for every original line. Future request
    // changes must go through a fresh solve before they can be reordered.
    const delivery=orderDelivery(request.products,request.delivery);
    for(const p of request.products){
      const previous=plan.delivery?.[p.id],next=delivery?.[p.id];
      if(previous?.stop!==next?.stop||previous?.destination!==next?.destination||
        previous?.customer!==next?.customer)return plan;
    }
  }catch{
    return plan;
  }
  if(compareEnds){
    const stock=looseStock(request,plan.placements);
    return stock?relieveHead(request,stock,plan,allow,true):plan;
  }
  return solveWalls(request,plan.placements,allow,plan)??plan;
}

/** One unsaved automatic offer, generated from the complete set of rows.
 * No saved placements, edited positions or vehicle inventories are inputs.
 * Return nothing if the full order cannot be validated in this vehicle. */
export function completeMixOffer(request:PackingRequest,allow:()=>boolean):PackingResult|undefined {
  if(!allow()||!eligible(request))return;
  const c=request.container;
  let count=0,volume=0,mass=0;
  for(const p of request.products){
    if(!p.quantity)continue;
    if(!Number.isSafeInteger(p.quantity)||p.quantity<0||!(p.weight>0)||!Number.isFinite(p.weight))return;
    count+=p.quantity;
    volume+=p.length*p.width*p.height*p.quantity;
    mass+=p.weight*p.quantity;
  }
  const room=trialRoom(request);
  if(!count||count>DIRECT_CARTON_REVIEW_LIMIT||mass>c.maxWeight||
     volume>(room.length-room.rear)*room.width*room.height)return;
  try{
    assertValidRequest(request);
    if(!withinVolumeBudget(request,volume))return;
    const fresh=requestedUprightCartons(request.products,DIRECT_CARTON_REVIEW_LIMIT);
    if(!fresh||fresh.length!==count)return;
    return solveWalls(request,fresh,allow);
  }catch{
    // Defer invalid/unsupported offers to the ordinary solver and its diagnostics.
    return;
  }
}

function trialRoom(request:PackingRequest){
  const c=request.container,reserve=request.clearance;
  const goal=Math.max(25,reserve+15);
  return {reserve,goal,rear:c.rearDoorClearanceMm??0,length:c.length-2*reserve,width:c.doorWidth-2*goal,
    height:Math.min(c.height,c.doorHeight)-Math.max(50,reserve),wall:c.width-2*reserve};
}

function solveWalls(request:PackingRequest,cartons:PlacedBox[],allow:()=>boolean,plan?:PackingResult):PackingResult|undefined {
  if(!allow())return;
  const stock=looseStock(request,cartons);
  if(!stock)return;
  const c=request.container,room=trialRoom(request),{reserve,goal}=room;
  if(!Number.isFinite(reserve)||reserve<0||![room.length,room.height,room.width,room.wall].every(n=>Number.isFinite(n)&&n>0))return;
  const before=plan?reviewPlan(plan,request.products):undefined;
  // Keep looking past a tight first solution. Five percent of the usable
  // length is a search stopping condition, never an engineering minimum.
  const target=Math.max(reserve+30,room.length*.05);
  // A centred row already leaving substantial space at both ends
  // need not be swept again merely to increase the rear measurement.
  const settled=(d:NonNullable<MixScreen["door"]>)=>d.rear>=target||
    Math.min(d.head,d.rear)>=Math.max(reserve+30,target/3);
  let preferred:PackingResult|undefined;
  let preferredScreen:MixScreen|undefined;
  if(plan&&before&&!before.failed){
    const screen=mixScreen(plan,before),door=screen.door;
    if(door&&Math.min(door.left,door.right)>=goal&&door.rear>=reserve+30){
      if(door.head<reserve+30)return relieveHead(request,stock,plan,allow);
      if(settled(door))return plan;
      preferred=plan;
      preferredScreen=screen;
    }
  }
  const rank=createShoulderRanker(),indices=new Map(stock.map((p,i)=>[p.id,i]));
  const frame={left:-reserve,right:c.width-reserve,head:-reserve,door:c.length-reserve};
  const balanced=!plan||plan.metrics.centerOfGravity.balanced;
  let fallback:PackingResult|undefined;
  let expanded=0,examined=0,until=preferred?160:512,extraWork=0;
  const more=()=>allow()&&(!preferred||++extraWork<=750);
  for(const placements of continuousWalls(stock,room,more)){
    if(++examined>until||!allow())break;
    if(placements.length!==cartons.length)continue;
    // Skip equal and longer options before the geometry and route reviews.
    // Keep a complete, verified fallback while looking for a shorter stow.
    const prior=preferredScreen?.door;
    if(prior&&placements.some(b=>c.length-reserve-b.x-b.dx<=prior.rear+.0001))continue;
    // Only upright, gapless columns reach this projection. It is a cheap
    // shortlist, never a certificate for a void or an exposed end wall.
    const score=rank(placements.map(({productId,x,y,z,dx,dy,dz})=>
      ({t:indices.get(productId)!,x,y,z,dx,dy,dz})),frame);
    if(score.internal>=TRANSPORT_GAP_REVIEW_MM||
       Math.max(score.side,score.floorSide)>=TRANSPORT_WALL_VOID_REVIEW_MM)continue;
    // A short, partly filled shipment can remain outside the recommended
    // centre band. Keep looking for a balanced option without making a
    // previously balanced load worse, or rewriting its centre-of-mass test.
    let moment=0,mass=0;
    for(const b of placements){moment+=b.weight*(b.x+b.dx/2);mass+=b.weight;}
    if((balanced||fallback)&&mass>0&&
       (moment<.4*room.length*mass||moment>.6*room.length*mass))continue;
    if(++expanded>40)break;
    // This pass is a reject-only filter. Never reuse the input plan's
    // cached geometry, warnings or engineering evidence as proof.
    const gaps=addCartonRearHeightProfile(scanTransportGaps(placements,c,reserve),placements);
    if(!gaps?.complete||hasBlockingInternalCargoGap(gaps)||hasBlockingWallVoid(gaps))continue;
    try{
      const result=restorePackingSnapshot(request,{strategy:plan?.strategy??request.strategy??"maximum",workflow:"direct",
        delivery:plan?.delivery??request.delivery,accessConfig:plan?.accessConfig??request.accessConfig,placements});
      if(!result.validation.valid||!auditAccess(result).valid||result.placements.length!==cartons.length)continue;
      const after=reviewPlan(result,request.products),screen=mixScreen(result,after);
      if(after.failed||!screen.gaps||!screen.door||Math.min(screen.door.left,screen.door.right)<goal||
         screen.door.rear<reserve+Math.max(room.rear,30)-.0001||
         after.checks.some(check=>check.state!=="pass"&&before?.checks.some(
           prev=>prev.id===check.id&&prev.state==="pass")))continue;
      if(result.metrics.centerOfGravity.balanced){
        const spread=spreadEdgeColumns(request,result,after,screen,allow);
        const chosen=screen.door.head<reserve+30?relieveHead(request,stock,spread,allow):spread;
        if(!allow())return plan;
        const next=chosen===result?screen:mixScreen(chosen,reviewPlan(chosen,request.products));
        const old=preferredScreen?.gaps;
        const {door,gaps}=next;
        if(!door||!gaps)continue;
        if(prior&&old&&(door.rear<=prior.rear||door.head<prior.head||door.left<prior.left||
          door.right<prior.right||door.top<prior.top||gaps.single>old.single||
          gaps.cumulative>old.cumulative||gapMargin(gaps)<gapMargin(old)))continue;
        until=Math.min(until,examined+160);
        preferred=plan?{...chosen,warnings:plan.warnings}:chosen;
        preferredScreen=next;
        if(settled(door))return preferred;
      }
      if(!balanced)fallback??=plan?{...result,warnings:plan.warnings}:result;
    }catch{
      // Unsupported equipment or a failed snapshot validation cannot be
      // repaired by relaxing a product rule. Keep trying the remaining walls.
    }
  }
  return allow()?preferred??fallback??plan:plan;
}

/** Keep a margin to both types of transport screen. This ranks two verified
 * geometries, never substitutes an actual lashing or bearing assessment. */
function gapMargin(gaps:NonNullable<MixScreen["gaps"]>){
  return Math.min(
    TRANSPORT_WALL_VOID_REVIEW_MM - Math.max(gaps.walls?.sideMm??Infinity,gaps.walls?.endMm??Infinity),
    TRANSPORT_GAP_REVIEW_MM - Math.max(gaps.single,gaps.cumulative),
  );
}

function spreadEdgeColumns(request:PackingRequest,base:PackingResult,verified:PlanReview,
                           source:MixScreen,allow:()=>boolean){
  const {gaps,door}=source;
  if(!gaps?.walls||!door||gaps.walls.sideMm<=TRANSPORT_WALL_VOID_REVIEW_MM-20)return base;
  let best=base,bestGaps=gaps;
  for(const offset of [20,15]){
    const target=TRANSPORT_WALL_VOID_REVIEW_MM-offset;
    if(target>=gaps.walls.sideMm||!allow())break;
    // Boxes sharing a footprint get the same translation. Short upper
    // cartons may only move within their real support on the next pass.
    let moved=false;
    const placements=base.placements.map(b=>{
      const left=base.clearance+b.y,right=base.container.width-left-b.dy;
      const dy=left>target&&left<TRANSPORT_WALL_VOID_REVIEW_MM ? target-left :
        right>target&&right<TRANSPORT_WALL_VOID_REVIEW_MM ? right-target : 0;
      if(!dy)return b;
      moved=true;
      return {...b,y:b.y+dy};
    });
    if(!moved)continue;
    try{
      const candidate=restorePackingSnapshot(request,{
        workflow:"direct",strategy:base.strategy,accessConfig:base.accessConfig,delivery:base.delivery,placements,
      });
      if(!candidate.validation.valid||candidate.placements.length!==placements.length||
         !candidate.metrics.centerOfGravity.balanced||!auditAccess(candidate).valid||!allow())continue;
      const checks=reviewPlan(candidate,request.products);
      if(checks.failed||checks.checks.some(c=>c.state!=="pass"&&verified.checks.some(v=>v.id===c.id&&v.state==="pass")))continue;
      const {gaps:next,door:opening}=mixScreen(candidate,checks);
      if(!next?.walls||next.walls.sideMm>=gaps.walls.sideMm||!opening||
         opening.left<door.left||opening.right<door.right||opening.top<door.top||
         opening.head<door.head||opening.rear<door.rear)continue;
      const gain=gapMargin(next)-gapMargin(bestGaps);
      if(gain>0||gain===0&&next.cumulative<bestGaps.cumulative){
        best=candidate;
        bestGaps=next;
      }
    }catch{
      // An invalid translation is discarded. The verified candidate is retained.
    }
  }
  return best;
}

// If a residual end carton consumes the head allowance, try sharing a
// supported level instead. Never trade headroom, access, or a passed
// review for an apparent improvement at the end wall.
function relieveHead(request:PackingRequest,stock:Stock[],base:PackingResult,allow:()=>boolean,compareEnds=false){
  if(!allow())return base;
  const before=reviewPlan(base,request.products);
  const {gaps,door}=mixScreen(base,before);
  if(before.failed||!gaps?.walls||!door)return base;
  const room=trialRoom(request);
  let tested=0;
  function* alternatives(){
    if(!compareEnds){yield* sharedDeckWalls(stock,room,allow);return;}
    // A large door reservation can consume nearly the entire surplus at
    // the head. Search only layouts which give the head back its margin.
    // Filter by total length *before* spending the geometry review budget.
    if(!room.rear||!allow())return;
    let work=0;
    const shorter={...room,length:room.length-2*MIX_END_TARGET_MM};
    for(const boxes of continuousWalls(stock,shorter,()=>++work<=900&&allow())){
      const start=Math.min(...boxes.map(b=>b.x));
      const length=Math.max(...boxes.map(b=>b.x+b.dx))-start;
      const head=Math.min(50,Math.floor((room.length-length-room.rear)/2));
      const offset=head-start;
      yield boxes.map(b=>({...b,x:b.x+offset}));
    }
  }
  for(const placements of alternatives()){
    if(!allow()||++tested>8)break;
    if(placements.length!==base.placements.length)continue;
    try{
      const restored=restorePackingSnapshot(request,{
        workflow:"direct",strategy:base.strategy,accessConfig:base.accessConfig,delivery:base.delivery,placements,
      });
      if(!restored.validation.valid||restored.placements.length!==placements.length||!auditAccess(restored).valid)continue;
      const checks=reviewPlan(restored,request.products);
      if(checks.failed)continue;
      const candidate=spreadEdgeColumns(request,restored,checks,mixScreen(restored,checks),allow);
      if(!allow())return base;
      const review=candidate===restored?checks:reviewPlan(candidate,request.products);
      if(review.failed||before.checks.some(old=>old.state==="pass"&&
        !review.checks.some(c=>c.id===old.id&&c.state==="pass")))continue;
      const {door:next,gaps:after}=mixScreen(candidate,review);
      const centre=candidate.metrics.centerOfGravity;
      if(!next||!after?.walls||!centre.balanced||
         next.head<room.reserve+(compareEnds?MIX_END_TARGET_MM:30)||next.head<=door.head||next.rear<door.rear||
         next.left<door.left||next.right<door.right||next.top<door.top||
         after.cumulative>gaps.cumulative||
         after.walls.sideMm>gaps.walls.sideMm||gapMargin(after)<gapMargin(gaps))continue;
      if(compareEnds){
        if(next.rear<room.reserve+room.rear+MIX_END_TARGET_MM||Math.abs(centre.longitudinalRatio-.5)>.05)continue;
      }else if(after.single>gaps.single||
          Math.abs(centre.longitudinalRatio-.5)>Math.abs(base.metrics.centerOfGravity.longitudinalRatio-.5))continue;
      if(!allow())return base;
      return {...candidate,warnings:base.warnings};
    }catch{
      // A failed trial cannot replace the original validated arrangement.
    }
  }
  return base;
}
