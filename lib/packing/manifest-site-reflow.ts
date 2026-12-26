import type {ManifestSheet} from "./business-manifest";
import {fieldGeometry,fieldPath,validMeasure,type SiteMeasure,type FieldPlan} from "./manifest-site-field";
import {manifestDoorLimit, manifestKitCounts, prepareManifest, type ManifestSettings} from "./manifest-fleet";
import {restorePackingSnapshot} from "./engine";
import {fleetPool} from "./fleet-inventory";
import {validateFleet} from "./fleet-validation";
import {reviewFleet} from "./fleet";
import {orderDelivery} from "./order-lines";
import {CONTAINER_PRESETS} from "./presets";
import {auditAccess,accessReviewLimit} from "./access";
import {doorLeft} from "./uld-profile";
import {lightMetrics} from "./manifest-light";
import {stackLimit} from "./manifest-search";
import {forkStep,type SiteRequest} from "./manifest-site";
import {aisleTrials} from "./manifest-site-aisles";
import {sequenceTrials,compactLanes,deckSearch,forkSummary,laneSearch,laneTrials,travelOrder,type ForkSummary} from "./manifest-site-travel";
import type {PackingRequest, PackingResult, PlacedBox} from "./types";

const EPS=1e-7;
type Column={base:PlacedBox; stack:PlacedBox[]; stop:number; fixed:boolean; pad:number};
type Outcome={
  plan:FieldPlan;
  moved:number;
  before:number;
  after:number;
  beforeIssues:number;
  afterIssues:number;
};
export type SiteResult={status:"fixed"|"fit"|"same"|"invalid"|"failed"}|({status:"ok"}&Outcome);
export type ReflowInput={sheet:ManifestSheet; plan:FieldPlan; settings:ManifestSettings; request:SiteRequest};

function separated(a:PlacedBox,b:PlacedBox,distance:number){
  return Math.max(a.x-b.x-b.dx,b.x-a.x-a.dx,a.y-b.y-b.dy,b.y-a.y-a.dy)>=distance-EPS;
}
function endsAt(boxes:PlacedBox[]){
  return boxes.reduce((n,b)=>Math.max(n,b.x+b.dx),0);
}
function scoreBetter(a:number[],b:number[]){
  const i=a.findIndex((v,i)=>Math.abs(v-b[i])>EPS);
  return i!==-1 && a[i]<b[i];
}

// The freeze boundary is an executed load prefix, never an arbitrary order
// subset. A partly loaded column retains its footprint and pending supports.
function columnsFor(plan:PackingResult,locked:number,padding:number,measures:SiteMeasure[]){
  const columns=new Map<string,Column>();
  for (const [i,b] of plan.placements.entries()){
    const key=[b.x,b.y,b.dx,b.dy].join("/");
    const prev=columns.get(key);
    if (!prev){
      if (b.z!==0) throw Error("support");
      columns.set(key,{base:b,stack:[b],fixed:i<locked,pad:0,stop:plan.delivery?.[b.productId]?.stop||Infinity});
    } else {
      const below=prev.stack.at(-1)!;
      if (below.productId!==b.productId || Math.abs(below.z+below.dz-b.z)>EPS) throw Error("support");
      prev.stack.push(b);
    }
  }
  // Protective clearance around a partly or wholly pending footprint is
  // planning space only. Never change source dimensions, mass or coordinates
  // of locked units in the exported plan.
  const pending=new Set(plan.placements.slice(locked).map(b=>b.id));
  const values=[...columns.values()];
  const physical=new Map(fieldGeometry(plan,measures).placements.map(b=>[b.id,b]));
  for(const col of values){
    col.base=physical.get(col.base.id)!;
    if(!padding||!col.stack.some(b=>pending.has(b.id)))continue;
    col.pad=padding;
    const b=col.base;
    col.base={...b,x:b.x-padding,y:b.y-padding,dx:b.dx+2*padding,dy:b.dy+2*padding};
  }
  return values;
}

// Search a fresh skyline from the fixed envelopes. Pass 0 retains existing
// transverse lanes. Later passes can move an entire column to either side.
// Per-row orientation, stack composition and bin assignments never change.
function arrange(fixed:Column[],moves:Column[],minY:number,maxY:number,end:number,gap:number,pass:number){
  const placed=fixed.map(c=>c.base);
  const boxes=fixed.flatMap(c=>c.stack);
  const key=(b:PlacedBox)=>{
    switch (Math.floor(pass/2)){
      case 0:return b.x;
      case 1:return -b.dx*b.dy;
      case 2:return -b.dy;
      case 3:return -b.dx;
      default:return -b.weight;
    }
  };
  const ordered=[...moves].sort((a,b)=>b.stop-a.stop||key(a.base)-key(b.base)||a.base.y-b.base.y);
  for (const column of ordered){
    const base=column.base;
    const candidates=new Set([base.y]);
    if(pass){
      candidates.add(minY);candidates.add(maxY-base.dy);
      candidates.add((minY+maxY-base.dy)/2);
      for (const other of placed){
        candidates.add(other.y+other.dy+gap);
        candidates.add(other.y-gap-base.dy);
      }
    }
    let next:{x:number;y:number;score:number[]}|undefined;
    for(const y of candidates){
      if(y<minY-EPS || y+base.dy>maxY+EPS)continue;
      let x=0;
      for (const prior of placed){
        if(prior.y+prior.dy+gap>y+EPS && y+base.dy+gap>prior.y+EPS){
          x=Math.max(x,prior.x+prior.dx+gap);
        }
      }
      if(x+base.dx>end+EPS)continue;
      const side=pass%2?y-minY:maxY-y-base.dy;
      const score=[x,pass===1?Math.abs(y-base.y):side];
      if(!next||scoreBetter(score,next.score))next={x,y,score};
    }
    if(!next)return;
    const {x,y}=next;
    placed.push({...base,x,y});
    const pad=column.pad;
    boxes.push(...column.stack.map(b=>({...b,x:x+pad,y:y+pad})));
  }
  return boxes;
}

function equalPosition(a:PlacedBox,b:PlacedBox){
  return a.id===b.id && a.productId===b.productId && a.x===b.x && a.y===b.y && a.z===b.z &&
    a.dx===b.dx && a.dy===b.dy && a.dz===b.dz && a.weight===b.weight && a.orientation===b.orientation;
}

export function reflowManifest({sheet,plan,settings,request}:ReflowInput):SiteResult {
  const {selected,locked,spacing,reserve,padding=0,machine,measure}=request;
  const loads=plan.result.loads;
  const source=loads[selected]?.plan;
  const known=plan.automatic;
  if(!Number.isInteger(selected)||!source || !Number.isInteger(locked) ||
    locked<0 || locked>source.placements.length || !Number.isFinite(spacing) ||
    spacing<0||spacing<(settings.cargoGap??0)-EPS ||
    (settings.cargoGap!==undefined&&(!Number.isFinite(settings.cargoGap)||settings.cargoGap<0||settings.cargoGap>500))||
    !Number.isFinite(padding)||padding<0||padding>1e6||!Number.isFinite(reserve)||reserve<0 || !source.validation.valid ||
    settings.clearance!==source.clearance || source.placements.length>accessReviewLimit(source))return {status:"invalid"};

  const c=source.container, g=source.clearance;
  const minY=doorLeft(c),maxY=c.width-minY-2*g;
  const usable=c.length-2*g;
  const end=usable-reserve;
  const {products,groups}=prepareManifest(sheet,known?{...settings,lightLimitKg:known.lightLimitKg}:settings);
  const specification=CONTAINER_PRESETS.find(item=>item.id===settings.containerId);
  if (!specification)return {status:"invalid"};
  const original:PackingRequest={container:specification,clearance:g,products,mode:"mixed",workflow:"direct",
    strategy:"practical",delivery:orderDelivery(products)};
  const options=[{container:specification,cost:0,available:settings.limit}];
  if(settings.allowSmallTail && settings.containerId!=="20gp")
    options.push({container:CONTAINER_PRESETS.find(item=>item.id==="20gp")!,cost:0,available:1});
  // Reject stale plans, altered orders and weakened delivery constraints.
  if(!validateFleet(original,plan.result,options,settings.limit).valid)return {status:"invalid"};
  manifestKitCounts(sheet,groups,plan.result);
  const limit=manifestDoorLimit(c,settings);
  if(loads.some(({plan:p})=>p.placements.some(b=>b.z+b.dz>manifestDoorLimit(p.container,settings)+EPS)))
    return {status:"invalid"};
  const previous=plan.siteMeasured?.[selected]??[];
  const beforeGeometry=fieldGeometry(source,previous);
  const originalMeasures=previous.find(v=>v.id===measure?.id);
  const changed=measure&&(!originalMeasures||measure.dx!==originalMeasures.dx||measure.dy!==originalMeasures.dy||measure.dz!==originalMeasures.dz);
  if(measure&&(!validMeasure(measure)||!source.placements.slice(locked).some(b=>b.z===0&&b.id===measure.id)))
    return {status:"invalid"};
  const measures=measure?[...previous.filter(v=>v.id!==measure.id),measure]:previous;
  const adjusted=fieldGeometry(source,measures);
  if(adjusted.placements.some(b=>b.z+b.dz>limit+EPS))return {status:"fit"};
  const columns=columnsFor(source,locked,padding,measures);
  if(columns.some(col=>{
    const product=products.find(p=>p.id===col.base.productId);
    return !product || col.stack.length>stackLimit(product,c,g);
  }))return {status:"invalid"};
  const fixed=columns.filter(col=>col.fixed),free=columns.filter(col=>!col.fixed);
  const feasible=(floor:PlacedBox[])=>floor.every((a,i)=>a.x>=-EPS && a.y>=minY-EPS && a.y+a.dy<=maxY+EPS && a.x+a.dx<=end+EPS &&
    floor.slice(0,i).every(b=>separated(a,b,spacing)));
  if (!feasible(fixed.map(col=>col.base)))return {status:"fixed"};
  if (!free.length)return {status:"same"};

  const local={...fleetPool(original,loads.slice(0,selected)).request,container:c};
  const before=usable-endsAt(beforeGeometry.placements);
  const prefix=source.placements.slice(0,locked);
  const byId=new Map(source.placements.map(b=>[b.id,b]));
  const pinned=new Map(prefix.map((b,i)=>[b.id,i]));
  const trouble=(p:PackingResult,order:string[])=>machine?forkSummary(p,order,machine):undefined;
  const baseline=trouble(beforeGeometry,plan.unload[selected]);
  const beforeIssues=baseline?.flagged??0;
  const initialOK=feasible(columns.map(col=>col.base))&&fieldPath(adjusted,plan.unload[selected]);
  // Count independent obstructions even if an unrelated capacity or fork
  // reach warning already flags every move. Never use a lower issue count
  // as permission to break a stop, locked prefix or physical constraint.
  const score=(p:PackingResult,t:ForkSummary|undefined,door:number,moved:number)=>[
    Number(!p.metrics.centerOfGravity.balanced),t?.alerts??0,t?.corridor??0,t?.flagged??0,
    ...(machine?.forklift.sideShift?[-Math.min(door,spacing+g),-Math.min(g,t?.sideMin??0),t?.shiftMax??0,t?.shiftTotal??0]:[]),
    -door,t?.deficit??0,moved,
  ];
  const keptDoor=usable-endsAt(adjusted.placements);
  const kept=trouble(adjusted,plan.unload[selected]);
  let rank=initialOK?score(source,kept,keptDoor,0):undefined;
  let best:{load:PackingResult;unload:string[];moved:number;after:number;afterIssues:number}|undefined;
  if(changed&&initialOK)best={load:{...source},unload:plan.unload[selected],moved:0,after:keptDoor,afterIssues:kept?.flagged??0};
  const seen=new Set<string>();
  function* laneChoices(){
    yield source.placements.slice();
    const seenX=new Set([columns.map(c=>c.base.x).join(",")]);
    for(const variant of deckSearch(columns,minY,maxY,spacing,machine!)){
      yield variant;
      const revised=columnsFor({...source,placements:variant},locked,padding,measures);
      const key=revised.map(c=>c.base.x).join(",");
      if(seenX.has(key))continue;
      seenX.add(key);
      yield* laneSearch(revised,minY,maxY,spacing,machine!);
    }
    yield* laneSearch(columns,minY,maxY,spacing,machine!);
    yield* laneTrials(columns,minY,maxY,spacing,machine!);
  }
  let incumbent:{door:number;checks:ForkSummary}|undefined;
  let adjustedNose=Infinity;
  let preferredEnd=-Infinity;
  function* candidates(){
    if(machine){
      for(const lane of laneChoices()){
        yield lane;
        if(columns.length<=60)yield compactLanes(lane,columnsFor({...source,placements:[...prefix,...lane.filter(b=>!pinned.has(b.id))]},locked,padding,measures),spacing);
      }
    }
    for(let pass=0;pass<(free.length>100?5:10);pass++){
      const boxes=arrange(fixed,free,minY,maxY,end,spacing,pass);
      if(boxes)yield boxes;
    }
    if(machine&&initialOK&&!locked){
      // Compare against the previous search winner as well as the original.
      // A better wall count must not undo its door or travel clearance.
      if(best){
        const physical=fieldGeometry(best.load,measures);
        incumbent={door:best.after,checks:forkSummary(physical,best.unload,machine)};
        yield* sequenceTrials(columnsFor(best.load,locked,padding,measures),minY,maxY,spacing,machine);
      }
      yield* sequenceTrials(columns,minY,maxY,spacing,machine);
    }
    if(machine&&!locked&&!changed&&columns.length<=42){
      const current=best?.load??source;
      const physical=fieldGeometry(current,measures);
      const checks=forkSummary(physical,best?.unload??plan.unload[selected],machine);
      const door=best?.after??keptDoor;
      if(initialOK||best)incumbent={door,checks};
      // Existing balancing can leave spare space at the nose. Reclaim
      // the excess only, keeping the half gap plus all explicit padding.
      adjustedNose=Math.min(nose,spacing/2);
      const start=Math.min(...current.placements.map(b=>b.x));
      if(start>adjustedNose+padding+EPS)
        yield current.placements.map(b=>({...b,x:b.x-start+adjustedNose+padding}));
      if(!checks.wall&&!checks.corridor&&!checks.shiftMax&&door>=spacing+g-EPS)return;
      const maxDepth=Math.min(end,usable-door);
      preferredEnd=usable-(spacing+g);
      yield* sequenceTrials(columnsFor(current,locked,padding,measures),minY,maxY,spacing,machine,
        {start:adjustedNose,end:maxDepth,preferred:preferredEnd});
      if(machine.forklift.sideShift&&best)
        yield* laneTrials(columnsFor(best.load,locked,padding,measures),minY,maxY,spacing,machine);
      if(machine.forklift.sideShift||!initialOK||!checks.wall)return;
      // Reconsider blocked jambs after the first pass. Each refinement
      // keeps the previous door reserve, wall count and travel checks.
      const stage=()=>{
        const load=best?.load??source;
        const checks=forkSummary(fieldGeometry(load,measures),best?.unload??plan.unload[selected],machine);
        incumbent={door:best?.after??keptDoor,checks};
        return checks.wall?columnsFor(load,locked,padding,measures):undefined;
      };
      const revise=stage();
      if(!revise)return;
      const stop=Math.min(end,usable-(best?.after??keptDoor));
      yield* sequenceTrials(revise,minY,maxY,spacing,machine,
        {start:adjustedNose,end:stop,preferred:stop,refine:true});
      const remaining=stage();
      if(remaining)yield* aisleTrials(remaining,minY,maxY,spacing,machine,lo,hi);
      const tight=stage();
      if(tight){
        const limit=Math.min(end,usable-(best?.after??keptDoor));
        yield* sequenceTrials(tight,minY,maxY,spacing,machine,
          {start:adjustedNose,end:limit,preferred:limit,refine:true,aisle:{lower:lo,upper:hi}});
      }
    }
  }
  const palletIds=new Set(machine?.palletIds);
  const lo=Math.min(...columns.map(c=>c.base.y)),hi=Math.max(...columns.map(c=>c.base.y+c.base.dy));
  const nose=Math.min(...columns.map(c=>c.base.x));
  for(const boxes of candidates()){
    const geometry=columnsFor({...source,placements:[...prefix,...boxes.filter(b=>!pinned.has(b.id))]},locked,padding,measures).map(col=>col.base);
    if(!feasible(geometry))continue;
    if(machine&&initialOK&&geometry.some(b=>b.x<Math.min(nose,adjustedNose)-EPS||b.x+b.dx>usable-keptDoor+EPS||b.y<lo-EPS||b.y+b.dy>hi+EPS))continue;
    const index=new Map(boxes.map(b=>[b.id,b]));
    const key=source.placements.map(b=>index.get(b.id)!.x+"/"+index.get(b.id)!.y).join(";");
    if(seen.has(key))continue;
    seen.add(key);
    // With a fixed truck axis, reorderings cannot remove a jamb or fork-tip
    // warning. Probe these constraints before rebuilding the full snapshot.
    // Measurements and side shifts require the complete two-leg replay.
    if(machine&&!machine.forklift.sideShift&&!measures.length&&initialOK&&kept){
      const bound=incumbent?.checks??kept;
      let wall=0,tip=0,alerts=0;
      for(const b of boxes){
        if(!machine.all&&!palletIds.has(b.productId))continue;
        const {issues}=forkStep(source,b,0,[],machine.forklift);
        if(issues.includes("wall"))wall+=2;
        if(issues.includes("tip"))tip+=2;
        alerts+=2*issues.length;
      }
      if(wall>bound.wall||tip>bound.tip||rank&&rank[0]===0&&alerts>rank[1])continue;
    }
    let load:PackingResult;
    try {
      load=restorePackingSnapshot(local,{strategy:"practical",workflow:"direct",delivery:original.delivery,placements:boxes});
    } catch {continue;}
    load.placements.sort((a,b)=>(pinned.get(a.id)??locked)-(pinned.get(b.id)??locked));
    if (prefix.some((b,i)=>!equalPosition(b,load.placements[i])))continue;
    const audit=auditAccess(load);
    if(!audit.valid)continue;
    const order=audit.order.map(b=>b.id);
    const moved=load.placements.filter(b=>!equalPosition(b,byId.get(b.id)!)).length;
    const actual=fieldGeometry(load,measures);
    const after=usable-endsAt(actual.placements);
    const normalized=new Map(load.placements.map(b=>[b.id,b]));
    const consider=(physical:PackingResult,unload:string[])=>{
      if(!fieldPath(physical,unload))return;
      const summary=trouble(physical,unload);
      if(kept&&summary&&initialOK&&(summary.sweep>kept.sweep||summary.corridor>kept.corridor||summary.wall>kept.wall||summary.tip>kept.tip))return;
      if(incumbent&&summary&&(after<incumbent.door-EPS||summary.sweep>incumbent.checks.sweep||summary.corridor>incumbent.checks.corridor||
        summary.wall>incumbent.checks.wall||summary.tip>incumbent.checks.tip))return;
      if(best&&preferredEnd>0&&after<Math.min(usable-preferredEnd,best.after)-EPS)return;
      const next=score(load,summary,after,moved);
      if(rank&&!scoreBetter(next,rank))return;
      const aligned={...load,placements:physical.placements.map(b=>normalized.get(b.id)!)};
      if(!auditAccess(aligned).valid)return;
      rank=next;
      best={load:aligned,unload,moved,after,afterIssues:summary?.flagged??0};
    };
    consider(actual,order);
    if(machine){
      const alt=travelOrder(actual,order,machine,locked);
      if(alt)consider({...actual,placements:alt.placements},alt.unload);
    }
  }
  if (!best)return {status:initialOK?"same":"fit"};
  const {load,unload,moved,after,afterIssues}=best;
  load.id="site-"+(selected+1)+"-"+load.id;
  const revised=[...loads];
  revised[selected]={...revised[selected],plan:load};
  const result={...plan.result,loads:revised};
  const review=reviewFleet(result);
  if(review.pathIssues || review.pathUnverified || !validateFleet(original,result,options,settings.limit).valid)
    return {status:"invalid"};
  const counts=manifestKitCounts(sheet,groups,result);
  const search={...specification,doorHeight:manifestDoorLimit(specification,settings)+g};
  const automatic=known?lightMetrics(result.loads.map(l=>l.plan),sheet,products,search,settings,
    known.lightLimitKg,settings.cargoGap??0,known.trials):undefined;
  const orders=[...plan.unload];
  orders[selected]=unload;
  return {status:"ok",moved,before,after,beforeIssues,afterIssues,
    plan:{...plan,result,review,counts,automatic,unload:orders,siteMeasured:{...plan.siteMeasured,[selected]:measures}}};
}
