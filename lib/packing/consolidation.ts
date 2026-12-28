import type {ContainerSpec,PackingRequest,PackingResult,ProductInput} from "./types";
import type {FleetLoad} from "./fleet";
import {reviewPlan,type ReviewCheck} from "./plan-review";
import {fleetPool} from "./fleet-inventory";
import {DEFAULT_PALLET_BUILD} from "./loading-workflow";
import {looseReservationErrors} from "./loose-cargo";
import {packLoadingWorkflow} from "./pack-loading";
import {restorePackingSnapshot} from "./engine";
import {alignMixDoor} from "./mix-door";
import {completeMixOffer,improveMixLoad,MIX_END_TARGET_MM} from "./mix-secure";
import {mixScreen,type MixScreen} from "./mix-screen";
import {accessReviewLimit,auditAccess,DIRECT_CARTON_REVIEW_LIMIT,type PathIssue} from "./access";
import {EMPTY_ORDER_LINE,orderDelivery} from "./order-lines";
import {availablePackingVolume} from "./site-exclusions";
import {mixVehicleForReserve,validRearReserve} from "./mix-reserve";
import {normalizedSetCode,normalizedUnitsPerSet} from "./set-utils";

export type Scope="balance"|"fill"|"all";
export type Handling="inherit"|"loose"|"pallet";
export type MixLine={product:ProductInput; extra:boolean; required:boolean; group:string; handling:Handling; stop:number; loose:number};
export type Vehicle={container:ContainerSpec; rate:number|null};
export type MixInput={compareAuto?:boolean; rearReserveMm?:number; headReserveMm?:number; topReserveMm?:number; request:PackingRequest; scope:Scope; lines:MixLine[]; options:Vehicle[]; limit:number};
export type MixLoad={screen?:MixScreen; plan:PackingResult; products:ProductInput[]; route:"ok"|"blocked"|"unknown"; routeReason?:PathIssue["reason"]|"limit"; failedChecks?:ReviewCheck["id"][]; moves:number; rate:number|null};
export type MixPlan={autoLayout?:boolean; loads:MixLoad[]; left:number[]; missing:number; added:number; utilization:number; freight:number|null; moves:number; issues:number; unknown:number; failures:number};
export type MixReport={plans:MixPlan[]; attempts:number; limited:boolean; rejected:number};
export type MixGoal="space"|"money"|"handling";
export type MixError="invalid"|"kit"|"none"|"rearReserve"|"headReserve"|"topReserve"|"failed";

export const boxVolume=(p:ProductInput)=>p.length*p.width*p.height;
export function orderScope(request:PackingRequest,plan:PackingResult,scope:Scope){
  const loaded=new Map<string,number>(),loose=new Map<string,number>();
  for(const b of plan.placements){
    loaded.set(b.productId,(loaded.get(b.productId)??0)+1);
    if(!b.palletIds?.length)loose.set(b.productId,(loose.get(b.productId)??0)+1);
  }
  const lines:MixLine[]=request.products.map(product=>{
    const n=loaded.get(product.id)??0;
    const q=scope==="fill"?n:scope==="balance"?product.quantity-n:product.quantity;
    const reserved=request.workflow==="palletized"?(request.palletBuild?.looseQuantities?.[product.id]??0):product.quantity;
    const used=loose.get(product.id)??0;
    return {product:{...product,autoQuantity:false,quantity:q},extra:false,required:true,group:"",handling:"inherit",
      stop:product.orderLine?.stop??request.delivery?.[product.id]?.stop??0,
      loose:request.workflow!=="palletized"?q:scope==="fill"?used:scope==="balance"?reserved-used:reserved};
  });
  return lines.filter(l=>l.product.quantity>0);
}

function sideReserve(candidate:MixPlan){
  // Last tie-break only. Missing measurements cannot claim extra room.
  return candidate.loads.reduce((n,l)=>Math.min(n,l.screen?.door?.extraSide??0),Infinity);
}

function endReserve(candidate:MixPlan){
  if(candidate.loads.length!==1)return 0;
  const {screen,plan}=candidate.loads[0];
  const rear=plan.container.rearDoorClearanceMm;
  if(!rear||!screen?.door)return 0;
  return Math.min(screen.door.head-plan.clearance,screen.door.rear-plan.clearance-rear);
}

// Once the front target is met, prefer a lower peak over surplus
// rear space. Missing pressure evidence cannot be scored as zero.
function pressure(candidate:MixPlan){
  const l=candidate.loads[0];
  if(candidate.loads.length!==1||!l.plan.container.rearDoorClearanceMm||
     !l.screen?.door||l.screen.door.head<l.plan.clearance+MIX_END_TARGET_MM)return Infinity;
  return l.screen.support?.peakKg??Infinity;
}

function ratedPressure(candidate:MixPlan){
  // Compare the highest known fraction, not a sum that favours fewer loads.
  // A tight-head alternative must not outrank one that preserves both ends.
  if(candidate.loads.length===1&&candidate.loads[0].plan?.container.rearDoorClearanceMm&&
     !Number.isFinite(pressure(candidate)))return Infinity;
  let value:number|undefined;
  for(const load of candidate.loads){
    const current=load.screen?.support?.rated?.ratio;
    if(current!==undefined)value=Math.max(value??0,current);
  }
  return value??Infinity;
}

export function mixCompare(goal:MixGoal,a:MixPlan,b:MixPlan){
  // Never buy a cheaper result by dropping required cartons or ignoring a blocked route.
  // No stop data leaves *every* shipment unverified, whether it uses one
  // vehicle or several. A count here would silently override a lower quote.
  const gate=a.missing-b.missing||a.issues-b.issues||a.failures-b.failures||Number(a.unknown>0)-Number(b.unknown>0);
  const cost=a.freight!==null&&b.freight!==null?a.freight-b.freight:Number(a.freight===null)-Number(b.freight===null);
  const count=a.loads.length-b.loads.length, space=b.utilization-a.utilization;
  const noAddition=Number(!a.added)-Number(!b.added);
  return gate||(goal==="money"?cost||count||space:goal==="handling"?noAddition||a.moves-b.moves||count||space:count||space)
    ||b.added-a.added||a.moves-b.moves||sideReserve(b)-sideReserve(a)
    ||ratedPressure(a)-ratedPressure(b)||pressure(a)-pressure(b)||endReserve(b)-endReserve(a);
}

function prepare(input:MixInput) {
  const {request,lines,options,limit,rearReserveMm=0,headReserveMm=0,topReserveMm=0}=input;
  if(!validRearReserve(rearReserveMm)||!validRearReserve(headReserveMm)||!validRearReserve(topReserveMm))throw Error("invalid");
  if(input.scope==="fill"&&(options.length!==1||options[0].container.id!==request.container.id||lines.some(l=>!l.extra&&!l.required)))throw Error("invalid");
  const ids=new Set(lines.map(l=>l.product.id));
  if(request.mode!=="mixed"||!lines.length||ids.size!==lines.length||!options.length||new Set(options.map(v=>v.container.id)).size!==options.length||!Number.isInteger(limit)||limit<1||limit>40||
    options.some(o=>o.rate!==null&&(!Number.isFinite(o.rate*limit)||o.rate<0))||
    lines.some(l=>!l.product.id.trim()||!l.product.sku.trim()||!Number.isInteger(l.product.quantity)||l.product.quantity<1||l.product.quantity>1000000||
    l.product.maxTopLoadKg!==undefined&&(!Number.isFinite(l.product.maxTopLoadKg)||l.product.maxTopLoadKg<0)||
    !Number.isInteger(l.stop)||l.stop<0||l.stop>999||[l.product.length,l.product.width,l.product.height,l.product.weight].some(n=>!Number.isFinite(n)||n<=0)))throw Error("invalid");
  const groups=new Map<string,number[]>(),kits=new Map<string,number[]>();
  const products=lines.map(({product:p,group,stop,required},i)=>{
    const kit=normalizedSetCode(p);
    for(const [map,key] of [[kits,kit],[groups,group.trim()]] as const){
      if(!key)continue;
      const members=map.get(key);
      if(members)members.push(i);else map.set(key,[i]);
    }
    const original=p.orderLine??request.delivery?.[p.id];
    return {...p,mustLoad:required,autoQuantity:false,orderLine:stop||original?{...EMPTY_ORDER_LINE,...original,stop}:undefined};
  });
  for(const kit of kits.values()){
    const sets=kit.map(i=>products[i].quantity/normalizedUnitsPerSet(products[i]));
    if(sets.some(n=>!Number.isInteger(n)||n!==sets[0])||kit.some(i=>lines[i].required!==lines[kit[0]].required||
      lines[i].group.trim()!==lines[kit[0]].group.trim()))throw Error("kit");
  }
  const loose=Object.fromEntries(lines.map(l=>[l.product.id,l.handling==="pallet"?0:l.handling==="loose"?l.product.quantity:l.loose]));
  if(Object.values(loose).some(q=>!Number.isSafeInteger(q)||q<0))throw Error("invalid");
  if(looseReservationErrors(loose,products).length)throw Error("kit");
  const needsPallet=products.some(p=>loose[p.id]<p.quantity);
  // A direct floor support layout is not interchangeable with prepared units.
  if(request.floorPallets&&needsPallet)throw Error("invalid");
  const build=request.palletBuild??DEFAULT_PALLET_BUILD;
  // Keep zero-demand source rows for package eligibility and accessory references.
  const all=[...products,...request.products.filter(p=>!ids.has(p.id)).map(p=>({...p,autoQuantity:false,quantity:0,mustLoad:false}))];
  const base:PackingRequest={...request,preparedPalletLayout:undefined,workflow:needsPallet?"palletized":"direct",
    products:all,delivery:orderDelivery(all),palletBuild:needsPallet?{...build,looseQuantities:loose}:undefined};
  return {base,groups:[...groups.values()],kits:[...kits.values()]};
}

function review(plan:PackingResult,products:ProductInput[],rate:number|null):MixLoad{
  const moves=plan.palletization?(plan.pallets?.length??0)+plan.placements.filter(p=>!p.palletIds?.length).length:plan.placements.length;
  const audit=moves<=accessReviewLimit(plan)?auditAccess(plan):null;
  // Match reviewPlan: running out of maneuver-search budget is inconclusive.
  const blocker=audit?.issues.find(i=>i.reason!=="unassigned"&&i.reason!=="search");
  const routeReason=!audit?"limit":blocker?.reason??audit.issues[0]?.reason;
  return {plan,products,rate,moves,routeReason,route:blocker?"blocked":routeReason?"unknown":"ok"};
}

// Add the quoted decimal amounts as integers on a shared scale, including
// scientific notation. A floating-point residue must not win a freight tie.
function totalFreight(loads:MixLoad[]):number|null{
  const terms:{digits:string;power:number}[]=[];
  for(const {rate} of loads){
    if(rate===null)return null;
    const [mantissa,exponent]=rate.toExponential().split("e");
    const digits=mantissa.replace(".","");
    terms.push({digits,power:Number(exponent)+1-digits.length});
  }
  const scale=Math.min(0,...terms.map(t=>t.power));
  const sum=terms.reduce((n,t)=>n+BigInt(t.digits+"0".repeat(t.power-scale)),BigInt(0));
  return Number(sum.toString()+"e"+scale);
}

function summarize(lines:MixLine[],loads:MixLoad[]):MixPlan{
  const counts=new Map<string,number>();
  let volume=0,capacity=0,moves=0,issues=0,unknown=0;
  for(const {plan,route,moves:n} of loads){
    for(const b of plan.placements)counts.set(b.productId,(counts.get(b.productId)??0)+1);
    // Keep packaging out of the objective: adding pallets must not improve the cargo score.
    volume+=plan.summaries.reduce((s,b)=>s+b.loadedVolume,0);
    capacity+=plan.metrics.effectiveVolume;
    moves+=n;issues+=Number(route==="blocked");unknown+=Number(route==="unknown");
  }
  let missing=0,added=0;
  const left=lines.map(({product:p,required})=>{
    const used=counts.get(p.id)??0;
    if(required)missing+=p.quantity-used;else added+=used;
    return p.quantity-used;
  });
  return {loads,left,missing,added,moves,issues,unknown,freight:totalFreight(loads),failures:0,utilization:capacity?volume/capacity:0};
}

export function compareMix(input:MixInput,progress?:(done:number)=>void):MixReport{
  const {base,groups,kits}=prepare(input);
  const {lines,scope,rearReserveMm=0,headReserveMm=0,topReserveMm=0}=input;
  const options=input.options.flatMap(v=>{
    const container=mixVehicleForReserve(v.container,base.clearance,rearReserveMm,!!base.accessConfig?.maneuver,topReserveMm);
    return container?[{...v,container}]:[];
  });
  if(!options.length)throw Error(topReserveMm>0?"topReserve":"rearReserve");
  const limit=scope==="fill"?1:input.limit;
  const required=lines.map(l=>l.required);
  const obligations=new Set(lines.filter(l=>l.required).map(l=>l.product.id));
  const candidates=lines.flatMap((l,i)=>l.required||l.group.trim()||normalizedSetCode(l.product)?[]:[i]);
  const solids=lines.every(l=>!l.product.solidModel&&(!l.product.cargoShape||l.product.cargoShape==="box")&&!l.product.nestingDeltaHeightMm);
  const optional=lines.some(l=>!l.required);
  // auditAccess keeps unassigned goods until after all known stops. Try
  // stowing those goods deepest, without inventing a stop or verifying it.
  const stops=[...new Set(lines.map(l=>l.stop))].sort((a,b)=>(a||Infinity)-(b||Infinity));
  const hasStops=stops.length>1;
  const stopPriority=new Map(stops.map((stop,i)=>[stop,Math.round(100*(i+1)/stops.length)]));
  const plans:MixPlan[]=[],seen=new Set<string>();
  let attempts=0,rejected=0,limited=false;
  const budget=Math.max(48,options.length*limit+12);
  const started=Date.now();
  // Direct loads share no packaging inventory. Reuse exactly matching offers
  // across uniform, mixed-price and tail trials. Never cache an infeasible
  // group: the requesting trial needs its own fragmentation diagnostics.
  const memo=new Map<string,MixLoad>();
  const source=new WeakMap<PackingResult,PackingRequest>();
  const refined=new WeakMap<PackingResult,MixLoad>();
  let tailRefinements=0;
  const fullRefinements=new Set<string>();
  function exhausted(){
    return limited ||= attempts>=budget||Date.now()-started>45000;
  }
  // A minimum at the closed end includes normal wall clearance. Translate
  // only mobile direct cartons and send the result through the same inventory,
  // path, support and engineering checks as every other layout change.
  function clearHead(l:MixLoad):MixLoad {
    const p=l.plan, work=source.get(p);
    if(!work||headReserveMm<=p.clearance||p.workflow!=="direct"||p.pallets?.length||
       p.floorPallets||work.floorPallets||work.preparedPalletLayout||p.dimensionScenario||
       p.container.exclusions?.length||p.handlingTasks?.length||p.accessConfig?.maneuver||
       work.accessConfig?.maneuver||p.placements.some(b=>b.locked))return l;
    const dx=headReserveMm-p.clearance-p.placements.reduce((m,b)=>Math.min(m,b.x),Infinity);
    if(dx<=1e-7||p.placements.some(b=>b.x+b.dx+dx>p.container.length-2*p.clearance-(p.container.rearDoorClearanceMm??0)+1e-7))return l;
    try{
      const products=work.products.map(v=>v.mustLoad?{...v,mustLoad:false}:v);
      const shifted=restorePackingSnapshot({...work,products},{strategy:p.strategy,workflow:p.workflow,
        accessConfig:p.accessConfig??work.accessConfig,delivery:p.delivery??work.delivery,
        placements:p.placements.map(b=>({...b,x:b.x+dx})),pallets:[]});
      return validateLayout(l,work,products,{...shifted,warnings:p.warnings});
    }catch{return l;}
  }
  function remember(loads:MixLoad[],autoLayout=false){
    if(headReserveMm>0)loads=loads.map(clearHead);
    if(!loads.length)return;
    const plan=summarize(lines,loads);
    const key=JSON.stringify(loads.map(l=>[l.plan.container.id,l.route,l.plan.placements.map(b=>[b.productId,b.x,b.y,b.z,b.dx,b.dy,b.dz])]));
    if(seen.has(key))return;
    seen.add(key);
    // An order-line obligation can be satisfied by a later load. Keep missing counts
    // visible across the fleet without declaring complete lines short on every truck.
    plan.loads=loads.map(l=>{
      const products=l.products.map((p,i)=>p.mustLoad&&plan.left[i]===0?{...p,mustLoad:false}:p);
      const checks=reviewPlan(l.plan,products);
      plan.failures+=checks.failed;
      return {...l,products,screen:mixScreen(l.plan,checks,products),failedChecks:checks.checks.filter(c=>c.state==="fail").map(c=>c.id)};
    });
    // Recheck the physical result including pallet overhang. A missing
    // measurement cannot satisfy an explicit minimum, even on a mixed fleet.
    if(topReserveMm>0&&plan.loads.some(({screen,plan:p})=>!screen?.door||
       !(screen.door.top+1e-7>=Math.max(topReserveMm,p.clearance)))){
      rejected++;return;
    }
    if(rearReserveMm>0&&plan.loads.some(({screen,plan:p})=>!screen?.door||
      screen.door.rear+1e-7<Math.max(rearReserveMm,p.clearance+(p.container.rearDoorClearanceMm??0)))){
      rejected++;return;
    }
    if(autoLayout)plan.autoLayout=true;
    // Exclude the original without pruning a tighter, feasible alternative.
    if(headReserveMm>0&&plan.loads.some(l=>!l.screen?.door||
        !(l.screen.door.head+1e-7>=Math.max(headReserveMm,l.plan.clearance))))rejected++;
    else plans.push(plan);
    // Keep the original as a separate, selectable load. A shorter wall
    // arrangement may increase the load on its lower cartons.
    if((rearReserveMm>0||headReserveMm>0)&&loads.length===1&&!plan.failures&&!plan.issues&&!plan.left.some(Boolean)&&
       (plan.loads[0].screen?.door?.head??Infinity)<Math.max(headReserveMm,base.clearance+MIX_END_TARGET_MM)&&!exhausted()){
      const load=loads[0],work=source.get(load.plan);
      if(work){
        const choices:MixLoad[]=[];
        const alternate=checkedLayout(load,work,true,choices);
        if(alternate!==load&&!exhausted())remember([alternate],autoLayout);
        for(const option of choices)if(!exhausted())remember([option],autoLayout);
      }
    }
  }
  // The generic solver only knows the standard clearance. Restrict its
  // search envelope, then restore and validate against the real equipment.
  // Leave fixed site geometry intact and apply the final screen in all cases.
  function packWithinDoor(work:PackingRequest, allow:()=>boolean):PackingResult {
    const c=work.container;
    if(topReserveMm<=work.clearance||c.exclusions?.length)
      return alignMixDoor(work,packLoadingWorkflow(work),allow);
    const limit=c.doorHeight-(topReserveMm-work.clearance);
    const search={...work,container:{...c,height:Math.min(c.height,limit),doorHeight:limit}};
    const trial=alignMixDoor(search,packLoadingWorkflow(search),allow);
    if(!trial.validation.valid||!trial.placements.length)throw Error("topReserve");
    const restored=restorePackingSnapshot(work,trial);
    return {...restored,warnings:trial.warnings};
  }
  // Same-group rows are indivisible, unlike a kit that can ship several complete sets.
  const completions=new Set<string>();
  function tryOne(pool:PackingRequest,option:Vehicle,kind:string,include:(i:number)=>boolean,cap?:number[],fragmented?:Set<number>):MixLoad|undefined{
    if(exhausted())return;
    const offer=pool.products.map((p,i)=>{
      const route=kind==="route"&&i<lines.length;
      const priority=route?stopPriority.get(lines[i].stop)!:kind==="reverse"?100-p.priority:p.priority;
      return {...p,quantity:i<lines.length&&include(i)?Math.min(p.quantity,cap?.[i]??p.quantity):0,priority};
    });
    if(!offer.some(p=>p.quantity>0))return;
    const build=pool.palletBuild;
    const quotas=Object.fromEntries(offer.map(p=>[p.id,Math.min(p.quantity,build?.looseQuantities?.[p.id]??0)]));
    const work:PackingRequest={...pool,container:option.container,products:offer,comparisonTrial:true,
      palletBuild:build?{...build,looseQuantities:quotas}:undefined};
    const key=work.workflow==="direct"&&kind!=="replay"
      ? JSON.stringify([option.container.id,work.loadingRules?.layout,offer.map(p=>[p.quantity,p.priority,p.mustLoad])])
      : undefined;
    const prior=key&&memo.get(key);
    if(prior)return prior;
    attempts++;progress?.(attempts);
    try{
      let full:PackingResult|undefined;
      if(kind==="auto-pickup"||kind==="reserve-pickup"){
        // Shortlist extra pickup choices independently of the current
        // layout. A failed quick probe is not evidence of infeasibility.
        let checks=0;
        const capChecks=kind==="reserve-pickup"?2200:900;
        full=completeMixOffer(work,()=>++checks<=capChecks&&!exhausted(),topReserveMm);
        if(!full)return;
      }else if(solids&&(kind==="auto-layout"||kind==="normal")&&!cap&&
         work.workflow==="direct"&&(!work.loadingRules||work.loadingRules.layout==="auto")&&
         !completions.has(option.container.id)){
        completions.add(option.container.id);
        full=completeMixOffer(work,()=>!exhausted(),topReserveMm);
      }
      const plan=full??packWithinDoor(work,()=>{
        if(exhausted())return false;
        attempts++;progress?.(attempts);return true;
      });
      if(!plan.validation.valid||!plan.placements.length){rejected++;return;}
      const used=new Map<string,number>();
      for(const b of plan.placements)used.set(b.productId,(used.get(b.productId)??0)+1);
      const broken=groups.filter(g=>g.some(i=>used.has(offer[i].id))&&g.some(i=>(used.get(offer[i].id)??0)!==lines[i].product.quantity));
      if(broken.length){
        for(const group of broken)for(const i of group)fragmented?.add(i);
        rejected++;return;
      }
      const load=review(plan,offer,option.rate);
      source.set(plan,work);
      if(full)refined.set(plan,load);
      // Selection and physical order are separate. A first-stop mandatory
      // carton may need to enter *after* a later-stop optional carton. Replay
      // only the selected quantities, preserving the actual loose allocation.
      if(hasStops&&load.route==="blocked"&&kind!=="replay"&&!exhausted()){
        const selected=offer.map((p,i)=>({...p,quantity:used.get(p.id)??0,mustLoad:true,
          priority:i<lines.length?stopPriority.get(lines[i].stop)!:p.priority}));
        const loose:Record<string,number>={};
        for(const b of plan.placements)if(!b.palletIds?.length)loose[b.productId]=(loose[b.productId]??0)+1;
        const retry=tryOne({...work,products:selected,palletBuild:build?{...build,looseQuantities:loose}:undefined},option,"replay",()=>true);
        if(retry&&retry.route!=="blocked"&&retry.plan.placements.length===plan.placements.length){
          return {...retry,products:retry.products.map((p,i)=>({...p,mustLoad:offer[i].mustLoad}))};
        }
      }
      if(key&&memo.size<96)memo.set(key,load);
      return load;
    }catch{rejected++;return;}
  }
  function refine(l:MixLoad,single:boolean):MixLoad{
    const work=source.get(l.plan);
    if(!work||work.workflow!=="direct"||work.loadingRules&&work.loadingRules.layout!=="auto")return l;
    const prior=refined.get(l.plan);
    if(prior)return prior;
    if(l.plan.placements.length<2||exhausted())return l;
    // A three-vehicle alternative must not consume the only refinement
    // opportunities of the next two single-vehicle alternatives.
    if(single&&!fullRefinements.has(l.plan.container.id))fullRefinements.add(l.plan.container.id);
    else if(tailRefinements>=4)return l;
    else tailRefinements++;
    const next=checkedLayout(l,work,false);
    refined.set(l.plan,next);
    return next;
  }
  function checkedLayout(l:MixLoad,work:PackingRequest,compareEnds:boolean,choices?:MixLoad[]):MixLoad{
    try{
      // All required rows are accounted for across this fleet. Do not ask
      // the validator to find cartons from other vehicles in this one.
      const products=work.products.map(p=>p.mustLoad?{...p,mustLoad:false}:p);
      const alternatives:PackingResult[]=[];
      const plan=improveMixLoad({...work,products},l.plan,()=>!exhausted(),compareEnds,alternatives,topReserveMm);
      const selected=validateLayout(l,work,products,plan);
      if(choices)for(const candidate of alternatives){
        if(exhausted())break;
        const checked=validateLayout(l,work,products,candidate);
        if(checked!==l)choices.push(checked);
      }
      return selected;
    }catch{return l;}
  }
  function validateLayout(l:MixLoad,work:PackingRequest,products:ProductInput[],plan:PackingResult):MixLoad{
    try{
      if(plan===l.plan||!plan.validation.valid||plan.container.id!==l.plan.container.id||
        plan.clearance!==l.plan.clearance||plan.palletization||plan.pallets?.length||
        plan.placements.length!==l.plan.placements.length)return l;
      // Compare per-line physical counts, including duplicated commercial SKUs.
      // An improved layout may never change kit, group or inventory decisions.
      const qty=new Map<string,number>();
      for(const b of l.plan.placements)qty.set(b.productId,(qty.get(b.productId)??0)+1);
      for(const b of plan.placements)qty.set(b.productId,(qty.get(b.productId)??0)-1);
      if([...qty.values()].some(n=>n!==0))return l;
      const next=review(plan,l.products,l.rate);
      if(next.route==="blocked"||next.route==="unknown"&&l.route==="ok")return l;
      const before=reviewPlan(l.plan,products),after=reviewPlan(plan,products);
      if(after.checks.some(c=>c.state==="fail"||c.state==="unverified"&&before.checks.some(b=>b.id===c.id&&b.state==="pass")))return l;
      source.set(plan,work);
      return next;
    }catch{return l;}
  }
  const groupOf=new Map(groups.flatMap(g=>g.map(i=>[i,g] as const)));
  const unitOf=new Map([...kits,...groups].flatMap(g=>g.map(i=>[i,g] as const)));
  const core=[...required];
  for(const g of groups)if(g.some(i=>required[i]))for(const i of g)core[i]=true;
  function run(vehicles:Vehicle[],kind:string,only?:number,prefix:MixLoad[]=[]){
    const loads:MixLoad[]=[...prefix];
    for(let index=loads.length;index<limit&&!exhausted();index++){
      const committed:FleetLoad[]=loads.map(l=>({plan:l.plan,cost:l.rate??0}));
      const debited=fleetPool(base,committed).request;
      const pool:PackingRequest=kind==="auto-layout"&&debited.loadingRules
        ?{...debited,loadingRules:{...debited.loadingRules,layout:"auto"}}:debited;
      if(index&&!pool.products.some((p,i)=>p.quantity&&required[i]))break;
      const proposals:MixLoad[]=[];
      for(const v of vehicles){
        const accepts=(i:number)=>core[i]||kind!=="base"&&(only===undefined||i===only||unitOf.has(i)&&unitOf.get(i)===unitOf.get(only));
        const add=(l?:MixLoad)=>{
          if(!l||required.some(Boolean)&&!l.plan.placements.some(b=>obligations.has(b.productId)))return false;
          proposals.push(l);return true;
        };
        // A single fragmented group must not throw away all the other
        // intact groups, or force a dedicated truck with empty space.
        const fragmented=new Set<number>();
        let found=false;
        do{
          const before=fragmented.size;
          found=add(tryOne(pool,v,kind,i=>accepts(i)&&!fragmented.has(i),undefined,fragmented));
          if(before===fragmented.size)break;
        }while(!exhausted());
        if(!found&&groups.length){
          for(const g of groups){
            if(!g.some(i=>accepts(i)&&pool.products[i].quantity>0)||exhausted())continue;
            if(add(tryOne(pool,v,kind,i=>g.includes(i))))break;
          }
          add(tryOne(pool,v,kind,i=>accepts(i)&&!groupOf.has(i)));
        }
      }
      if(!proposals.length)break;
      const scored=proposals.map(l=>({l,p:summarize(lines,[...loads,l])}));
      scored.sort((a,b)=>mixCompare(kind==="cost"?"money":"space",a.p,b.p));
      const selected=scored[0].l;
      // Debit only the chosen coordinates, never a rejected trial's inventory.
      fleetPool(base,[...committed,{plan:selected.plan,cost:selected.rate??0}]);
      loads.push(selected);
    }
    if(loads.length>prefix.length){
      const complete=summarize(lines,loads).missing===0;
      if(complete&&solids&&(kind==="auto-layout"||kind==="normal")){
        // Work from the door back, starting with the last (often partial) load.
        // A successful repair only replaces the auto-layout variant.
        for(let i=loads.length-1;i>=prefix.length;i--)loads[i]=refine(loads[i],loads.length===1);
      }
      if(scope!=="fill"||complete)remember(loads,kind==="auto-layout");
    }
    return loads;
  }
  // Try the largest single-load envelope early while the shared time budget
  // is available. Restore the caller's order for indexed tail calculations.
  const headroom=(v:Vehicle)=>availablePackingVolume(v.container,base.clearance);
  const searchOrder=base.workflow==="direct"&&solids
    ?options.slice().sort((a,b)=>headroom(b)-headroom(a)):options;
  const uniformByOption=new Map(searchOrder.map(v=>[v,run([v],"normal")]));
  const uniform=options.map(v=>uniformByOption.get(v)!);
  // Keep the requested layout as a candidate. Compare whole fleets, not
  // independent first loads: a few leftover cartons can cost another vehicle.
  if(input.compareAuto&&base.loadingRules&&base.loadingRules.layout!=="auto"){
    for(const v of searchOrder)run([v],"auto-layout");
    if(options.length>1&&limit>1)run(options,"auto-layout");
  }
  if(options.length>1&&limit>1){
    run(options,"normal");
    if(options.every(o=>o.rate!==null)){
      run(options,"cost");
      // Retain the prefixes of verified homogeneous fleets and reprice
      // their last load with smaller vehicles. Greedy maximum counts at
      // the first step otherwise rule out e.g. a cheaper 3 + 2 combination.
      for(const loads of uniform){
        if(loads.length<2||exhausted())continue;
        // An incomplete low-cost fleet can instead finish by upgrading
        // just its final vehicle, e.g. 2 + 2 + 3 instead of 3 + 3 + 2.
        const incomplete=summarize(lines,loads).missing>0;
        const alternatives=options.filter(o=>o.container.id!==loads[0].plan.container.id&&(incomplete||o.rate!<loads[0].rate!));
        if(alternatives.length)run(alternatives,"cost",undefined,loads.slice(0,-1));
      }
    }
  }
  // A complete automatic load may leave only failed fixed-layout
  // alternatives when the planner asks for fewer handling operations.
  // Compare the mandatory base, a light joint pickup and a single line
  // as complete wall layouts too. Keep the requested layout and run the
  // ordinary quantity search even if a quick probe cannot fit everything.
  if(candidates.length&&required.some(Boolean)&&solids&&base.workflow==="direct"&&lines.length>=2&&
      (!base.loadingRules||base.loadingRules.layout==="auto"||input.compareAuto)){
    const pool=base.loadingRules?{...base,loadingRules:{...base.loadingRules,layout:"auto" as const}}:base;
    const head=lines.map((l,i)=>core[i]?l.product.quantity:0);
    const caps=[head];
    const joint=[...head];
    for(const i of candidates)joint[i]=1;
    caps.push(joint);
    // A group or kit is never split to create a smaller pickup.
    const singles=candidates.slice(0,3);
    for(const i of singles){
      const alone=[...head];
      alone[i]=lines[i].product.quantity;
      caps.push(alone);
    }
    // A one-carton pickup is the lower bound for loose handling. Prefer
    // the larger carton when two one-move alternatives are otherwise tied.
    for(const i of singles.sort((a,b)=>boxVolume(lines[b].product)-boxVolume(lines[a].product))){
      const one=[...head];
      one[i]=1;
      caps.push(one);
    }
    const vehicles=searchOrder.filter(v=>plans.some(p=>!p.missing&&p.loads.length===1&&
      p.loads[0].plan.container.id===v.container.id));
    // A door allowance can remove one complete course, even when all
    // additions look affordable by volume. Try progressively smaller mixes,
    // retaining the bulkier items first, and also test proportional splits.
    // Core rows and whole groups stay intact. Debits and review are always
    // taken from actual coordinates, never from the quantity estimate.
    if(rearReserveMm>0){
      let remaining=10;
      const byVolume=candidates.slice().sort((a,b)=>boxVolume(lines[b].product)-boxVolume(lines[a].product));
      const stock=byVolume.reduce((s,i)=>s+lines[i].product.quantity,0);
      const bound=Math.min(stock,DIRECT_CARTON_REVIEW_LIMIT-head.reduce((a,b)=>a+b,0));
      for(const v of searchOrder){
        if(bound<=0||!remaining||exhausted())break;
        const sameVehicle=(p:MixPlan)=>!p.missing&&!p.issues&&!p.failures&&
          p.loads.length===1&&p.loads[0].plan.container.id===v.container.id;
        // Retain an all-stock result that just fits the hard minimum,
        // but also offer a less cramped choice if its nose gap is tight.
        const ample=(p:MixPlan)=>(p.loads[0].screen?.door?.head??0)>=base.clearance+30;
        if(plans.some(p=>sameVehicle(p)&&ample(p)&&p.left.every(n=>!n)))continue;
        const attemptsForVehicle=new Set<string>();
        const tested=plans.filter(p=>sameVehicle(p)&&ample(p)).map(p=>p.added);
        let best=Math.max(0,...tested);
        const levels=Array.from({length:8},(_,i)=>Math.floor(bound*(8-i)/8))
          .filter(n=>n>best&&n!==stock);
        // With a reviewed single-container baseline, try the nearest improvement
        // before spending the remaining budget on larger speculative pickups.
        // The ordinary descending pass still gets every larger offer.
        if(limit===1&&options.length===1&&best>0&&levels.length>1){
          levels.unshift(levels.pop()!);
        }
        for(const quantity of levels){
          if(!remaining||exhausted())break;
          if(quantity<=best)continue;
          for(const proportional of [false,true]){
            let slots=quantity;
            const cap=[...head];
            for(const i of byVolume){
              const available=lines[i].product.quantity;
              const take=proportional?Math.round(available*quantity/stock):available;
              cap[i]=Math.min(slots,take);
              slots-=cap[i];
            }
            const key=cap.join();
            if(attemptsForVehicle.has(key)||!remaining||exhausted())continue;
            attemptsForVehicle.add(key);
            remaining--;
            const load=tryOne(pool,v,"reserve-pickup",()=>true,cap);
            if(!load||summarize(lines,[load]).missing)continue;
            fleetPool(base,[{plan:load.plan,cost:load.rate??0}]);
            remember([load],!!base.loadingRules&&base.loadingRules.layout!=="auto");
            if(plans.some(p=>sameVehicle(p)&&ample(p)&&p.loads[0].plan===load.plan)){
              best=quantity-slots;
              break;
            }
          }
        }
      }
    }
    // Keep the existing global time/attempt budget. Give the largest
    // vehicle first access to the single-pickup test on broad comparisons.
    let probes=0;
    const tried=new Set<string>();
    pickup:for(const cap of caps){
      if(cap.every((n,i)=>n===lines[i].product.quantity)||tried.has(cap.join()))continue;
      tried.add(cap.join());
      for(const v of vehicles){
        if(probes++>=10||exhausted())break pickup;
        const load=tryOne(pool,v,"auto-pickup",()=>true,cap);
        if(!load||summarize(lines,[load]).missing)continue;
        fleetPool(base,[{plan:load.plan,cost:load.rate??0}]);
        remember([load],!!base.loadingRules&&base.loadingRules.layout!=="auto");
      }
    }
  }
  if(optional&&required.some(Boolean))for(const v of options)run([v],"base");
  if(hasStops)for(const v of options)run([v],"route");
  if(new Set(lines.map(l=>l.product.priority)).size>1)for(const v of options)run([v],"reverse");
  // Probe non-greedy mixtures. The arithmetic bound only sets trial quantities.
  // No space or weight estimate is accepted without generating actual placements.
  if(candidates.length>1&&solids&&!exhausted()){
    for(const [index,v] of options.entries()){
      if(exhausted())break;
      // A large order may leave a usable strip only in its last vehicle.
      // Freeze earlier loads and respect their packaging and cargo debits.
      const prefix=uniform[index].slice(0,-1);
      const committed=prefix.map(l=>({plan:l.plan,cost:l.rate??0}));
      const pool=fleetPool(base,committed).request;
      const head=lines.map((_,i)=>core[i]?pool.products[i].quantity:0);
      const residual=(metric:(p:ProductInput)=>number,stock:number)=>head.reduce((n,q,i)=>n-q*metric(lines[i].product),stock);
      const free=residual(boxVolume,availablePackingVolume(v.container,base.clearance));
      const kg=residual(p=>p.weight,v.container.maxWeight);
      if(free<=0||kg<=0)continue;
      const active=candidates.filter(i=>{
        const p=pool.products[i];
        return p.quantity>0&&boxVolume(p)<=free&&p.weight<=kg;
      });
      if(active.length<2)continue;
      const bounds=active.map(i=>{
        const p=pool.products[i];
        return Math.floor(Math.min(p.quantity,free/boxVolume(p),kg/p.weight));
      });
      const probes:number[][]=[];
      // Fair shares allow combinations that a single longest edge or priority sort misses.
      for(const f of [1,.5,1.5]){
        const cap=[...head];
        active.forEach((i,j)=>cap[i]=Math.min(bounds[j],Math.max(1,Math.floor(f*bounds[j]/active.length))));
        probes.push(cap);
      }
      for(let k=1;k<=6;k++)for(let j=0;j<Math.min(4,active.length);j++){
        const cap=[...head],pivot=active[j];
        cap[pivot]=bounds[j]<=7?Math.min(k,bounds[j]):Math.floor(k*bounds[j]/7);
        const p=pool.products[pivot];
        for(const i of active)if(i!==pivot){
          const b=pool.products[i];
          cap[i]=Math.min(b.quantity,Math.floor((free-cap[pivot]*boxVolume(p))/boxVolume(b)),Math.floor((kg-cap[pivot]*p.weight)/b.weight));
        }
        probes.push(cap);
      }
      // After a one-vehicle solution has taken every available carton with
      // no failed checks, smaller mixes cannot improve space or the quote.
      // Still test the smallest joint pickup for handling, plus the solo
      // and original-only runs. Do not prune a failed or partial solution.
      if(!prefix.length&&pool.workflow==="direct"&&plans.some(p=>p.loads.length===1&&
          p.loads[0].plan.container.id===v.container.id&&!p.issues&&!p.failures&&p.left.every(n=>n===0))){
        const small=[...head];
        for(const i of active)small[i]=1;
        probes.splice(0,probes.length,small);
      }
      // If a reviewed automatic blend already exists, retain some fixed
      // layout probes but avoid exhausting the budget on near-duplicates.
      const adjusted=rearReserveMm>0&&!prefix.length&&plans.some(p=>!p.missing&&!p.issues&&
        !p.failures&&p.loads.length===1&&p.loads[0].plan.container.id===v.container.id&&
        active.filter(i=>p.left[i]<pool.products[i].quantity).length>1);
      const tested=new Set<string>();
      for(const cap of probes){
        if(exhausted())break;
        if(tested.has(cap.join())||cap.some(n=>n<0)||active.filter(i=>cap[i]>0).length<2)continue;
        tested.add(cap.join());
        const load=tryOne(pool,v,"normal",()=>true,cap);
        if(load&&!summarize(lines,[...prefix,load]).missing){
          fleetPool(base,[...committed,{plan:load.plan,cost:load.rate??0}]);
          remember([...prefix,load]);
        }
        if(tested.size>=(adjusted?4:12))break;
      }
    }
  }
  if(optional)for(let i=0;i<lines.length&&!exhausted();i++){
    if(!core[i]&&(!unitOf.has(i)||unitOf.get(i)![0]===i)){
      for(const v of options)run([v],"solo",i);
    }
  }
  if(!plans.length)throw Error(topReserveMm>0?"topReserve":headReserveMm>0?"headReserve":rearReserveMm>0?"rearReserve":"none");
  return {plans,attempts,limited,rejected};
}
