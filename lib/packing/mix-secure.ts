import {accessReviewLimit,auditAccess,DIRECT_CARTON_REVIEW_LIMIT} from "./access";
import {transferCourses} from "./mix-course-transfer";
import {bearingLimit,bearingLoads,contactArea} from "./bearing";
import {createShoulderRanker} from "./dual-shoulder-search";
import {assertValidRequest,getPracticalOrientations,recommendedPracticalTarget,requestedUprightCartons,restorePackingSnapshot} from "./engine";
import {availablePackingVolume} from "./site-exclusions";
import {orderDelivery} from "./order-lines";
import {mixScreen,ratedPressure,type MixScreen} from "./mix-screen";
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
export function improveMixLoad(request:PackingRequest,plan:PackingResult,allow:()=>boolean=()=>true,compareEnds=false,alternates?:PackingResult[],topReserveMm=0):PackingResult {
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
    if(!stock)return plan;
    const balanced=relieveHead(request,stock,plan,allow,true,topReserveMm);
    return reducePressure(request,plan,balanced,allow,alternates,topReserveMm);
  }
  const selected=solveWalls(request,plan.placements,allow,plan,topReserveMm)??plan;
  return improveRatedSlots(request,selected,allow);
}

/** One unsaved automatic offer, generated from the complete set of rows.
 * No saved placements, edited positions or vehicle inventories are inputs.
 * Return nothing if the full order cannot be validated in this vehicle. */
export function completeMixOffer(request:PackingRequest,allow:()=>boolean,topReserveMm=0):PackingResult|undefined {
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
  const room=trialRoom(request,topReserveMm);
  if(!count||count>DIRECT_CARTON_REVIEW_LIMIT||mass>c.maxWeight||
     volume>(room.length-room.rear)*room.width*room.height)return;
  try{
    assertValidRequest(request);
    if(!withinVolumeBudget(request,volume))return;
    const fresh=requestedUprightCartons(request.products,DIRECT_CARTON_REVIEW_LIMIT);
    if(!fresh||fresh.length!==count)return;
    return solveWalls(request,fresh,allow,undefined,topReserveMm);
  }catch{
    // Defer invalid/unsupported offers to the ordinary solver and its diagnostics.
    return;
  }
}

function trialRoom(request:PackingRequest,topReserveMm:number){
  const c=request.container,reserve=request.clearance;
  const goal=Math.max(25,reserve+15);
  return {reserve,goal,rear:c.rearDoorClearanceMm??0,length:c.length-2*reserve,width:c.doorWidth-2*goal,
    height:Math.min(c.height-Math.max(50,reserve),c.doorHeight-Math.max(50,reserve,topReserveMm)),wall:c.width-2*reserve};
}

// Keep measured, interchangeable cartons in the same slots when possible.
// Assign the strongest to the heaviest through loads and reserve unloaded
// positions for cartons marked no-top-load. Keep unknown ratings in place.
// Every move is still subject to the ordinary restoration and route checks.
function assignRatedSlots(stock:Stock[],boxes:PlacedBox[],loads:Map<string,number>){
  const byId=new Map(stock.map(s=>[s.id,s]));
  const groups=new Map<string,{i:number;limit:number;load:number}[]>();
  for(const [i,b] of boxes.entries()){
    const limit=bearingLimit(b,byId.get(b.productId));
    if(limit===undefined)continue;
    const key=[b.dx,b.dy,b.dz,b.orientation].join("/");
    const group=groups.get(key)??[];
    group.push({i,limit,load:loads.get(b.id)??0});
    groups.set(key,group);
  }
  let moved=false;
  const next=boxes.slice();
  for(const group of groups.values()){
    if(group.length<2||group.every(b=>b.limit===group[0].limit))continue;
    const demand=group.slice().sort((a,b)=>b.load-a.load||b.limit-a.limit);
    const supply=group.sort((a,b)=>b.limit-a.limit||b.load-a.load);
    for(let k=0;k<supply.length;k++){
      const {i}=demand[k];
      if(i===supply[k].i)continue;
      const {x,y,z,layer}=boxes[i];
      next[i]={...boxes[supply[k].i],x,y,z,layer};
      moved=true;
    }
  }
  return moved?next:undefined;
}

function improveRatedSlots(request:PackingRequest,plan:PackingResult,allow:()=>boolean){
  const {products}=request;
  if(!allow()||!products.some(p=>p.maxTopLoadKg!==undefined||p.topLoadByVerticalAxis))return plan;
  const stock=looseStock(request,plan.placements);
  if(!stock)return plan;
  const loads=bearingLoads(plan.placements,products);
  const placements=assignRatedSlots(stock,plan.placements,loads);
  if(!placements)return plan;
  const before=ratedPressure(plan.placements,products,loads),after=ratedPressure(placements,products);
  if(!before||!after||after.ratio>=before.ratio||after.loadKg>after.limitKg)return plan;
  try{
    const moved=restorePackingSnapshot(request,{workflow:"direct",strategy:plan.strategy,
      accessConfig:plan.accessConfig,delivery:plan.delivery,placements});
    if(!allow()||!moved.validation.valid||!moved.metrics.centerOfGravity.balanced||
       moved.placements.length!==placements.length||!auditAccess(moved).valid)return plan;
    const previous=reviewPlan(plan,products),checks=reviewPlan(moved,products);
    if(!allow()||checks.failed||previous.checks.some(old=>old.state==="pass"&&
      !checks.checks.some(c=>c.id===old.id&&c.state==="pass")))return plan;
    return {...moved,warnings:plan.warnings};
  }catch{
    // A rating by itself does not permit an orientation, a stop change
    // or an otherwise forbidden support. Keep the original valid order.
    return plan;
  }
}

function solveWalls(request:PackingRequest,cartons:PlacedBox[],allow:()=>boolean,plan?:PackingResult,topReserveMm=0):PackingResult|undefined {
  if(!allow())return;
  const stock=looseStock(request,cartons);
  if(!stock)return;
  const c=request.container,room=trialRoom(request,topReserveMm),{reserve,goal}=room;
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
      if(door.head<reserve+30)return relieveHead(request,stock,plan,allow,false,topReserveMm);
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
  function* ratedTrials(items:Stock[]){
    const rated=items.some(p=>p.maxTopLoadKg!==undefined||p.topLoadByVerticalAxis);
    const limits=new Map(items.map(p=>[p.id,bearingLimit(p.boxes[0],p)??Infinity]));
    const interchangeable=items.some((p,i)=>items.some((q,j)=>i!==j&&p.height===q.height&&
      (p.length===q.length&&p.width===q.width||p.length===q.width&&p.width===q.length)));
    // Every wall course here requires full support. Two cartons which
    // forbid a load above them cannot share the same vertical projection.
    if(items.reduce((area,p)=>area+(limits.get(p.id)===0?p.boxes.length*p.length*p.width:0),0)>
       (room.length-room.rear)*room.width+.0001)return;
    let exchanged=false,seeds=0;
    for(const placements of continuousWalls(items,room,more)){
      if(++seeds>until)return;
      if(!rated){yield placements;continue;}
      if(!allow())return;
      // A consecutive full-face column alone can exceed its rating.
      // Avoid building a complete support graph for obvious rejections.
      let column=0;
      let excess=!interchangeable&&placements.some((b,i)=>{
        const prev=placements[i-1];
        column=prev&&prev.productId===b.productId&&prev.x===b.x&&prev.y===b.y&&
          prev.dx===b.dx&&prev.dy===b.dy&&prev.z+prev.dz===b.z?column+b.weight:0;
        return column>limits.get(b.productId)!+.00001;
      });
      if(!excess){
        const loads=bearingLoads(placements,items);
        excess=placements.some(b=>(loads.get(b.id)??0)>limits.get(b.productId)!+.00001);
        const next=interchangeable&&assignRatedSlots(items,placements,loads);
        if(next){
          const trial=ratedPressure(next,items);
          if(trial&&(excess||trial.ratio<(ratedPressure(placements,items,loads)?.ratio??Infinity)))yield next;
        }
      }
      if(!excess){yield placements;continue;}
      // An over-limit seed cannot be restored or shown as an option. Try
      // exchanging its courses once before abandoning this vehicle. Validate
      // the new coordinates with the original limits, including axis ratings.
      if(!exchanged&&!plan&&room.rear){
        exchanged=true;
        const head=Math.max(MIX_END_TARGET_MM+1,Math.min(...placements.map(b=>b.x)))+reserve;
        for(const fillLast of [false,true])
          yield* lighterWalls({container:c,clearance:reserve,placements},head,allow,request,fillLast,topReserveMm);
      }
    }
  }
  for(const placements of ratedTrials(stock)){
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
         screen.door.top<topReserveMm||screen.door.rear<reserve+Math.max(room.rear,30)-.0001||
         after.checks.some(check=>check.state!=="pass"&&before?.checks.some(
           prev=>prev.id===check.id&&prev.state==="pass")))continue;
      if(result.metrics.centerOfGravity.balanced){
        const spread=spreadEdgeColumns(request,result,after,screen,allow);
        const chosen=screen.door.head<reserve+30?relieveHead(request,stock,spread,allow,false,topReserveMm):spread;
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
function relieveHead(request:PackingRequest,stock:Stock[],base:PackingResult,allow:()=>boolean,compareEnds=false,topReserveMm=0){
  if(!allow())return base;
  const before=reviewPlan(base,request.products);
  const {gaps,door}=mixScreen(base,before);
  if(before.failed||!gaps?.walls||!door)return base;
  const room=trialRoom(request,topReserveMm);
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

// Only already loaded cartons can carry a later one. Require a complete
// footprint even for offers whose general support policy allows less.
function fullySupported(placements:PlacedBox[]){
  return !placements.some((b,i)=>{
    if(!b.z)return false;
    let covered=0;
    for(let j=0;j<i;j++){
      const a=placements[j];
      if(Math.abs(a.z+a.dz-b.z)<.0001)covered+=contactArea(a,b);
    }
    return Math.abs(covered-b.dx*b.dy)>.0001;
  });
}

type Band={start:number; end:number; boxes:PlacedBox[]};
const floor=(b:PlacedBox)=>b.z===0;

// Split at cuts which do not intersect a carton, regardless of SKU order.
// A mixed row of short and long columns may border a row of short ones.
// Re-form two equal rows with the long columns on the outside. Their
// shoulders can occupy the shallow slots beside two transverse runs.
// Keep each carton intact; never scale a footprint to close a seam.
function* lighterWalls(base:Pick<PackingResult,"placements"|"clearance"|"container">,minimumHead:number,allow:()=>boolean,request:PackingRequest,fillLast=false,topReserveMm=0){
  const bands:Band[]=[];
  for(const b of [...base.placements].sort((a,b)=>a.x-b.x)){
    let band=bands.at(-1);
    if(!band||b.x>=band.end){
      band={start:b.x,end:b.x+b.dx,boxes:[]};
      bands.push(band);
    }
    band.boxes.push(b);
    band.end=Math.max(band.end,b.x+b.dx);
  }
  const room=base.container.length-2*base.clearance-(base.container.rearDoorClearanceMm??0);
  const rank=createShoulderRanker();
  const frame={left:-base.clearance,right:base.container.width-base.clearance,
    head:-base.clearance,door:base.container.length-base.clearance};
  let trials=0,expanded=0;
  for(let i=0;i+4<bands.length;i++){
    if(!allow())return;
    const [mixed,short,deck,first,last]=bands.slice(i,i+5);
    const middle=mixed.boxes.concat(short.boxes), span=short.end-short.start;
    const small=short.boxes[0];
    if(!short.boxes.every(b=>b.productId===small.productId&&b.dx===span&&b.dy===small.dy)||
       !mixed.boxes.some(b=>b.productId===small.productId))continue;
    const long=middle.find(b=>b.dx>span);
    if(!long||!middle.every(b=>b.productId===long.productId?b.dx===long.dx&&b.dy===long.dy:
       b.productId===small.productId&&b.dx===span&&b.dy===small.dy))continue;
    const side=middle.filter(b=>b.productId===long.productId);
    const core=middle.filter(b=>b.productId===small.productId);
    const lanes=core.filter(floor).length/2;
    if(side.filter(floor).length!==2||side.length%2||!Number.isInteger(lanes)||lanes<1||core.length%(2*lanes))continue;
    const bottom=deck.boxes.filter(floor);
    const edge=bottom.reduce((a,b)=>a.y>b.y?a:b);
    const tops=deck.boxes.filter(b=>b.productId!==edge.productId);
    const width=deck.end-deck.start;
    if(!bottom.every(b=>b.productId===edge.productId&&b.dx===width&&b.x===deck.start)||!tops.length)continue;
    const pitch=first.end-first.start;
    const rows=first.boxes.concat(last.boxes);
    const ridges=first.boxes.filter(floor).sort((a,b)=>a.y-b.y||a.x-b.x);
    const lane=ridges.at(-1)!;
    const across=ridges[0],copies=ridges.length-1;
    const repeats=rows.filter(b=>b.productId===across.productId);
    const lateral=rows.filter(b=>b.productId===lane.productId);
    const lifted=rows.filter(b=>b.productId===long.productId);
    const placementWidth=across.dy+lane.dy;
    const columns=placementWidth/long.dy;
    if(last.end-last.start!==pitch||copies<1||copies*across.dx!==pitch||
       lane.dx!==long.dx||lane.dz!==across.dz||pitch<=lane.dx||
       !Number.isInteger(columns)||columns<1||lifted.length%columns||!lifted.length||
       repeats.length!==copies*lateral.length||repeats.length+lateral.length+lifted.length!==rows.length||
       !repeats.every(b=>b.dx===across.dx&&b.dy===across.dy&&b.dz===lane.dz)||
       !lateral.every(b=>b.dx===lane.dx&&b.dy===lane.dy&&b.dz===lane.dz)||
       !lifted.every(b=>b.dx===long.dx&&b.dy===long.dy&&b.dz===long.dz))continue;
    const roofDepth=Math.max(...tops.map(b=>b.x+b.dx))-deck.start;
    const recess=pitch-lane.dx;
    const extension=2*(long.dx-span);
    const shift=Math.min(width-roofDepth,recess,extension);
    const projection=extension-shift;
    if(shift<=0||projection<=0||projection>=recess)continue;
    const midY=Math.min(...short.boxes.map(b=>b.y));
    const coreHeight=core.length/(2*lanes);
    const high=Math.min(base.container.height-base.clearance,base.container.doorHeight-Math.max(base.clearance,topReserveMm));
    const ceiling=lifted.length/columns,levels=lateral.length;
    const lead=bands.slice(0,i).flatMap(w=>w.boxes);
    const tail=bands.slice(i+5).flatMap(w=>w.boxes);
    const need=Math.max(0,...lead.map(b=>b.z+b.dz));
    const low=Math.max(0,...tail.map(b=>b.z+b.dz));
    const head=minimumHead-base.clearance;
    const move=head-bands[0].start;
    const x=mixed.start+move;
    // Try centring the upper course over the load-bearing transverse
    // cartons. Also keep a flush variant with more unoccupied length.
    for(const offset of new Set([Math.floor(recess/2),recess-projection])){
      const midX=x+offset+lane.dx+projection;
      const deckX=midX+2*span;
      const rearX=deckX+width;
      const adjust=rearX+pitch-last.end;
      if(bands.at(-1)!.end+adjust>room||offset+projection<recess)continue;
      for(let d=ceiling;d>=0;d--){
        if(!allow())return;
        const min=Math.max(1,Math.ceil((need-long.dz*d)/lane.dz));
        const max=Math.min(levels-1,Math.floor((high-long.dz*d)/lane.dz));
        for(let n=min;n<=max;n++){
          if(++trials>120||!allow())return;
          const backHeight=(levels-n)*lane.dz+(ceiling-d)*long.dz;
          if(backHeight<low||backHeight>high)continue;
          const next=lead.map(b=>({...b,x:b.x+move}));
          const cursor=new Map<PlacedBox[],number>();
          const add=(list:PlacedBox[],count:number,x:number,y:number,z=0,layer=1)=>{
            let start=cursor.get(list)??0;
            for(let j=0;j<count;j++){
              const b=list[start++];
              next.push({...b,x,y,z:z+b.dz*j,layer:layer+j});
            }
            cursor.set(list,start);
          };
          const bridge=(at:number,levels:number,h:number,delta:number)=>{
            for(let t=0;t<copies;t++)add(repeats,levels,at+t*across.dx,across.y);
            add(lateral,levels,at+delta,across.y+across.dy);
            for(let t=0;t<columns;t++)add(lifted,h,at+delta,across.y+t*long.dy,levels*lane.dz,levels+1);
          };
          bridge(x,n,d,offset);
          const firstMiddle=next.length;
          for(let r=0;r<2;r++){
            for(let t=0;t<lanes;t++)add(core,coreHeight,midX+r*span,midY+t*small.dy);
            add(side,side.length/2,midX-projection+r*long.dx,midY+lanes*small.dy);
          }
          const firstDeck=next.length;
          // Footprints sharing a support move together. Every piece of the
          // crown must still be fully carried by the translated deck.
          for(const b of deck.boxes)next.push({...b,x:b.x+deckX-deck.start+
            (b.y===edge.y||b.productId!==edge.productId?shift:0)});
          const firstRear=next.length;
          bridge(rearX,levels-n,ceiling-d,recess);
          const firstTail=next.length;
          for(const b of tail)next.push({...b,x:b.x+adjust});
          if(d===ceiling&&n===min){
            // Keep exchanges from multiplying the cost of order restoration.
            // Score every proposal against the declared ratings, then pass
            // only the most promising valid envelopes to the full audit.
            const trials=transferCourses({
              lead:next.slice(0,lead.length),middle:next.slice(firstMiddle,firstDeck),
              deck:next.slice(firstDeck,firstRear),tail:next.slice(firstTail),
              cross:repeats,side:lateral,upper:lifted,x,rearX,inset:offset,copies,
              levels,headLayers:n,upperLayers:d,ceiling:high,clearance:base.clearance,room,
            },allow,fillLast);
            const shortlist=[];
            for(const placements of trials){
              if(placements.length!==base.placements.length||!allow())break;
              const score=rank(placements.map(({x,y,z,dx,dy,dz})=>({x,y,z,dx,dy,dz,t:0})),frame);
              if(score.internal>=TRANSPORT_GAP_REVIEW_MM||score.side>=TRANSPORT_WALL_VOID_REVIEW_MM)continue;
              if(!fullySupported(placements))continue;
              const loads=bearingLoads(placements,request.products);
              const rating=ratedPressure(placements,request.products,loads);
              if(rating&&rating.loadKg>rating.limitKg+.00001)continue;
              const peak=Math.max(0,...loads.values());
              shortlist.push({placements,peak,ratio:rating?.ratio??Infinity});
            }
            shortlist.sort((a,b)=>a.ratio-b.ratio||a.peak-b.peak);
            const seen=new Set<string>();
            for(const {placements,peak,ratio} of shortlist){
              // At equal static pressure both a different rear setback
              // and a different row footprint can change the full audit.
              // Never let a centred trial evict its staggered fallback.
              const footprint=placements.filter(t=>floor(t)||t.dy>placementWidth/2&&t.dx<t.dy&&t.z>0)
                .map(t=>[t.x,t.y,t.dx,t.dy].join(",")).join(";");
              const key=ratio+"/"+peak+"/"+Math.max(...placements.map(t=>t.x+t.dx))+"/"+footprint;
              if(seen.has(key))continue;
              seen.add(key);
              yield placements;
              // Two extra envelopes for the equal-bearing course must
              // not crowd out an older candidate with tighter cargo gaps.
              if(seen.size===10)break;
            }
          }
          if(fillLast)continue;
          const cheap=rank(next.map(({x,y,z,dx,dy,dz})=>({x,y,z,dx,dy,dz,t:0})),frame);
          if(cheap.internal>=TRANSPORT_GAP_REVIEW_MM||cheap.side>=TRANSPORT_WALL_VOID_REVIEW_MM)continue;
          if(++expanded>6)return;
          yield next;
        }
      }
    }
  }
}

// A lower peak can consume the *extra* rear space but never the user's
// allowance. The complete, previously validated layout remains selectable.
function reducePressure(request:PackingRequest,base:PackingResult,balanced:PackingResult,
                        allow:()=>boolean,alternates?:PackingResult[],topReserveMm=0){
  if(!allow())return base;
  const before=reviewPlan(base,request.products);
  const {door,gaps}=mixScreen(base,before);
  const c=base.container,minimum=c.rearDoorClearanceMm;
  if(!minimum||before.failed||!door||!gaps?.walls||door.head>=base.clearance+MIX_END_TARGET_MM)return balanced;
  const compact=balanced===base?undefined:mixScreen(balanced,reviewPlan(balanced,request.products),request.products);
  const head=Math.max(compact?.door?.head??0,base.clearance+MIX_END_TARGET_MM+1);
  let peak=compact?.support?.peakKg??Infinity,ratio=compact?.support?.rated?.ratio??Infinity;
  let best=balanced;
  const options=new Map<string,{plan:PackingResult;peak:number;ratio:number}>();
  // Keep existing headroom when possible. Only if measured load limits
  // preclude a two-end solution, try a mixed cap within the same door
  // envelope and search margin used for a fresh offer.
  let mixedCap=false;
  function* trials(){
    yield* lighterWalls(base,head,allow,request,false,topReserveMm);
    if(best===base&&request.products.some(p=>p.quantity&&(p.maxTopLoadKg!==undefined||p.topLoadByVerticalAxis))){
      mixedCap=true;
      yield* lighterWalls(base,head,allow,request,true,topReserveMm);
    }
  }
  const minTop=Math.max(50,base.clearance,topReserveMm);
  for(const placements of trials()){
    if(!allow())return base;
    if(placements.length!==base.placements.length)continue;
    try{
      if(!fullySupported(placements))continue;
      const result=restorePackingSnapshot(request,{workflow:"direct",strategy:base.strategy,
        accessConfig:base.accessConfig,delivery:base.delivery,placements});
      if(!result.validation.valid||!result.metrics.centerOfGravity.balanced||
         result.placements.length!==placements.length||!auditAccess(result).valid)continue;
      const review=reviewPlan(result,request.products);
      if(review.failed||before.checks.some(old=>old.state==="pass"&&
         !review.checks.some(c=>c.id===old.id&&c.state==="pass")))continue;
      const {door:next,gaps:after,support}=mixScreen(result,review,request.products);
      if(!next||!after?.walls||!support||next.head<head||next.rear<Math.max(door.rear,minimum+base.clearance)||
         next.left<door.left||next.right<door.right||next.top<(mixedCap&&support.rated?minTop:Math.max(door.top,topReserveMm))||
         after.cumulative>gaps.cumulative||after.walls.sideMm>gaps.walls.sideMm||
         gapMargin(after)<gapMargin(gaps)||Math.abs(result.metrics.centerOfGravity.longitudinalRatio-.5)>.05)continue;
      const candidate={...result,warnings:base.warnings};
      const fraction=support.rated?.ratio??Infinity;
      if(fraction<ratio||fraction===ratio&&support.peakKg<peak){
        ratio=fraction;peak=support.peakKg;best=candidate;
      }
      // Do not hide a tighter restraint envelope just because a lower
      // pressure layout needs the same length.
      const key=[next.rear,after.cumulative,after.walls.endMm].join("/");
      const previous=options.get(key);
      if(!previous||fraction<previous.ratio||fraction===previous.ratio&&support.peakKg<previous.peak)
        options.set(key,{plan:candidate,peak:support.peakKg,ratio:fraction});
    }catch{
      // An infeasible transfer is no reason to change the original rules.
    }
  }
  if(!allow())return base;
  if(alternates&&best!==balanced){
    for(const {plan} of options.values())if(plan!==best)alternates.push(plan);
    if(balanced!==base)alternates.push(balanced);
  }
  return best;
}
