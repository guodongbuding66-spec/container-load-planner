import {stackedCover} from "./manifest-stack-cover";
import {floorCover} from "./manifest-cover";
import {auditAccess} from "./access";
import {restorePackingSnapshot} from "./engine";
import {finishFleet,reviewFleet,type FleetLoad,type FleetResult} from "./fleet";
import {fleetPool} from "./fleet-inventory";
import {validateFleet} from "./fleet-validation";
import {orderDelivery} from "./order-lines";
import {CONTAINER_PRESETS} from "./presets";
import type {PackingRequest,ContainerSpec,ProductInput} from "./types";
import type {ManifestSheet} from "./business-manifest";
import {analyseKitStock} from "./manifest-kits";
import {compactTail,denseTrial,improveTail,refillPartial,repairBalance,stackLimit,trial,rebalance,type Bundle,type Trial} from "./manifest-search";

export type StackRule={layers:number;topKg:number};
export type StackMode="loose"|"double"|"height";
export type ManifestSettings={
  stackMode?:StackMode;
  containerId:string;limit:number;clearance:number;stops:Record<number,number>;
  keepKits?:boolean;allowSmallTail?:boolean;stacking?:Record<number,StackRule>;
};

function prepare(sheet:ManifestSheet,s:ManifestSettings){
  if(s.stackMode!==undefined&&!(["loose","double","height"] as const).includes(s.stackMode))throw Error("invalid stack mode");
  const products=sheet.rows.map(r=>{
    const rule=s.stacking?.[r.row];
    // Explicit per-line restrictions, including a prohibition, take precedence.
    const declared=!!s.stackMode&&!rule&&(s.stackMode!=="loose"||!r.pallets);
    const layers=declared?(s.stackMode==="height"?99:2):rule?.layers??1,top=rule?.topKg??0;
    const stop=s.stops[r.row]??r.product.orderLine?.stop??0;
    if(!Number.isSafeInteger(layers)||layers<1||layers>99||!Number.isFinite(top)||top<0||
       !Number.isInteger(stop)||stop<0||stop>999)throw Error("invalid limits");
    const stackable=layers>1&&(declared||top>0);
    return {...r.product,orderLine:{...r.product.orderLine!,stop},stackable,bottomOnly:!stackable,
      ...(declared?{declaredStacking:true,maxTopLoadKg:undefined}:{maxTopLoadKg:top}),
      maxStackLayers:stackable?layers:1,minimumSupportRatio:1};
  });
  const byRow=new Map(sheet.rows.map((r,i)=>[r.row,{...r,p:products[i]}]));
  const bundles:Bundle[]=[];
  const stock=s.keepKits?analyseKitStock(sheet):undefined;
  const groups=stock?.result;
  const used=new Map<number,number>();
  if(stock&&groups){
    if(groups.conflicts.length)throw Error("kit conflict");
    for(const group of groups.groups){
      const stops=new Set(group.rows.map(row=>byRow.get(row)!.p.orderLine.stop));
      if(stops.size>1)throw Error("kit stops");
    }
    for(const block of stock.blocks){
      const lines=block.rows.map(({row,units})=>{
        if(!Number.isSafeInteger(units)||units<=0||!byRow.has(row))throw Error("block quantity");
        used.set(row,(used.get(row)??0)+units);
        return {product:byRow.get(row)!.p,units};
      });
      const cartons=block.rows.reduce((n,b)=>{
        const row=byRow.get(b.row)!;
        return n+b.units*(row.cartons/row.p.quantity);
      },0);
      bundles.push({id:bundles.length,lines,stop:Math.max(0,...lines.map(l=>l.product.orderLine.stop)),
        kit:block.key,sets:block.sets,cartons});
    }
  }
  const grouped=new Set(groups?.groups.flatMap(g=>g.rows));
  for(const [row,r] of byRow){
    if(grouped.has(row)){
      if(used.get(row)!==r.p.quantity)throw Error("kit mismatch");
      continue;
    }
    if(used.has(row))throw Error("unknown kit");
    for(let i=0;i<r.p.quantity;i++)bundles.push({id:bundles.length,lines:[{product:r.p,units:1}],
      stop:r.p.orderLine.stop,cartons:r.cartons/r.p.quantity,sets:0});
  }
  return {products,bundles,groups:groups?.groups??[]};
}

function less(a:number[],b:number[]){
  const diff=a.findIndex((v,i)=>v!==b[i]);
  return diff>=0&&a[diff]<b[diff];
}

function cheapScore(candidate:Trial){
  const space=candidate.loads.reduce((n,l)=>n+l.container.length*l.container.width*l.container.height,0);
  const minFill=Math.min(1,...candidate.loads.map(l=>l.area/(l.container.length*l.container.width)));
  const minVolume=Math.min(1,...candidate.loads.map(l=>l.boxes.reduce((v,b)=>v+b.dx*b.dy*b.dz,0)/
    (l.container.length*l.container.width*l.container.height)));
  const splits=candidate.loads.reduce((n,l)=>n+new Set(l.boxes.map(b=>b.productId)).size,0);
  return [candidate.unplaced.reduce((n,b)=>n+b.cartons,0),candidate.loads.length,space,
    candidate.unplaced.reduce((n,b)=>n+b.sets,0),-minFill,-minVolume,splits];
}

/** Validate child counts from final boxes (not from the allocation metadata).
 * Every signed-off group must have an equal number of every part in each bin. */
function kitCounts(sheet:ManifestSheet,groups:ReturnType<typeof prepare>["groups"],result:FleetResult){
  return result.loads.map(({plan})=>{
    const count=new Map<string,number>();
    for(const b of plan.placements)count.set(b.productId,(count.get(b.productId)??0)+1);
    return groups.map(group=>{
      const parts=Array<number>(group.parts).fill(0);
      for(const row of sheet.rows.filter(r=>group.rows.includes(r.row))){
        const index=Number(row.part.split("/")[0])-1;
        if(!Number.isInteger(index)||index<0||index>=parts.length)throw Error("part index");
        parts[index]+=(count.get(row.product.id)??0)*(row.cartons/row.product.quantity);
      }
      if(parts.some(n=>n!==parts[0]))throw Error("kit split");
      return {key:group.key,name:group.name,sets:parts[0]};
    }).filter(g=>g.sets>0);
  });
}

function validateTrial(source:Trial,request:PackingRequest,limit:number,small?:ContainerSpec,repair=false,preserve=false){
  const loads:FleetLoad[]=[];
  const options=[{container:request.container,cost:0,available:limit}];
  if(small)options.push({container:small,cost:0,available:1});
  const balanced=preserve?source:{...source,loads:source.loads.map((raw,i)=>rebalance(raw,request.clearance,i+1))};
  const candidate=repair?repairBalance(balanced,request.clearance):balanced;
  for(const l of candidate.loads){
    const pool=fleetPool(request,loads);
    const local={...pool.request,container:l.container};
    const plan=restorePackingSnapshot(local,{strategy:"practical",workflow:"direct",placements:l.boxes,delivery:request.delivery});
    plan.id="manifest-"+(loads.length+1)+"-"+plan.id;
    const placed=new Map<string,number>();
    for(const b of plan.placements){
      // Validate the support order after the engine has rebuilt the snapshot.
      if(b.z>0&&!placed.has([b.productId,b.x,b.y,b.dx,b.dy,b.z].join("/")))throw Error("late support");
      placed.set([b.productId,b.x,b.y,b.dx,b.dy,b.z+b.dz].join("/"),1);
    }
    loads.push({plan,cost:0});
  }
  const result=finishFleet(request,loads,"");
  const check=validateFleet(request,result,options,limit);
  if(!check.valid)throw Error(check.errors[0]);
  const review=reviewFleet(result);
  if(review.pathIssues||review.pathUnverified)throw Error("access");
  return {result,review,candidate};
}

export function planManifest(sheet:ManifestSheet,settings:ManifestSettings,onProgress?:(n:number)=>void){
  const {containerId,limit,clearance}=settings;
  const container=CONTAINER_PRESETS.find(c=>c.id===containerId);
  if(sheet.error||!container||!sheet.rows.length||!Number.isInteger(limit)||limit<1||limit>50||
    !Number.isFinite(clearance)||clearance<0||clearance>500)throw Error("settings");
  const small=settings.allowSmallTail&&containerId!=="20gp"?CONTAINER_PRESETS.find(c=>c.id==="20gp"):undefined;
  const {products,bundles,groups}=prepare(sheet,settings);
  const request:PackingRequest={container,clearance,products,workflow:"direct",mode:"mixed",strategy:"practical",delivery:orderDelivery(products)};
  const area=(p:ProductInput)=>p.length*p.width;
  const floorArea=products.reduce((sum,p)=>sum+area(p)*Math.ceil(p.quantity/stackLimit(p,container,clearance)),0);
  const usableArea=(container.length-clearance*2)*(Math.min(container.width,container.doorWidth)-clearance*2);
  const lowerBound=Math.max(Math.ceil(floorArea/usableArea),Math.ceil(sheet.totals.gross/container.maxWeight),
    Math.ceil(sheet.totals.volume*1e9/(usableArea*(container.height-clearance))));
  const fullFloor=products.reduce((n,p)=>n+area(p)*p.quantity,0);
  const target=Math.max(lowerBound,Math.ceil(fullFloor/usableArea));
  let special:Trial|undefined;
  if((settings.stackMode==="double"||settings.stackMode==="height")&&sheet.totals.units<=600&&
    !products.some(p=>p.maxTopLoadKg!==undefined)){
    special=stackedCover(bundles,container,clearance,limit,settings.stackMode==="double"?2:99);
  }
  if(!special&&target>=2&&target<=limit&&settings.keepKits&&groups.length&&
     (settings.stackMode==="loose"||products.every(p=>!p.stackable))&&sheet.totals.units<=600){
    special=floorCover(bundles,container,clearance,target,settings.stackMode==="loose");
  }
  let trials=Math.min(groups.length&&bundles.length<=120?48:24,Math.max(2,Math.floor(20000/sheet.totals.units)));
  const choices:{candidate:Trial;score:number[]}[]=[];
  const seen=new Set<string>();
  const add=(candidate:Trial)=>{
    const key=candidate.loads.map(l=>l.container.id+":"+l.boxes.map(b=>[b.productId,b.x,b.y,b.z,b.dx].join(",")).join(";")).join("|");
    if(seen.has(key))return;
    seen.add(key);choices.push({candidate,score:cheapScore(candidate)});
  };
  if(special){add(special);trials=1;}
  for(let pass=0;!special&&pass<trials;pass++){
    add(trial(bundles,container,clearance,pass,limit));
    onProgress?.(Math.round(65*(pass+1)/trials));
  }
  if(bundles.length<=120&&trials>=12&&choices.every(c=>c.candidate.unplaced.length)){
    for(const pass of [48,49,51,52,55,62,66,71]){
      add(trial(bundles,container,clearance,pass,limit));
      trials++;
    }
  }
  if(!special&&bundles.length<=120&&sheet.totals.units<=600&&limit>=lowerBound&&lowerBound>=2&&lowerBound<=15){
    add(denseTrial(bundles,container,clearance,limit,small));
    trials++;
  }
  choices.sort((a,b)=>less(a.score,b.score)?-1:less(b.score,a.score)?1:0);
  const shortlist=choices.slice(0,sheet.totals.units>1000?2:5);
  for(const {candidate} of shortlist)if(candidate!==special&&candidate.loads.length)add(compactTail(candidate,clearance,small));
  if(limit<lowerBound&&bundles.length<=120&&sheet.totals.units<=600){
    const distinct=shortlist.filter((choice,i)=>shortlist.findIndex(s=>s.score[0]===choice.score[0])===i);
    for(const {candidate} of distinct.slice(0,2))add(refillPartial(candidate,clearance));
  }
  choices.sort((a,b)=>less(a.score,b.score)?-1:less(b.score,a.score)?1:0);
  if(!special&&bundles.length<=120&&sheet.totals.units<=600&&choices.length){
    add(improveTail(choices[0].candidate,clearance));
    choices.sort((a,b)=>less(a.score,b.score)?-1:less(b.score,a.score)?1:0);
  }
  let best:{score:number[];result:FleetResult;review:ReturnType<typeof reviewFleet>;candidate:Trial;counts:ReturnType<typeof kitCounts>}|undefined;
  let failure:unknown;
  for(let i=0;i<choices.length;i++){
    const {score,candidate:source}=choices[i];
    if(best&&(score[0]>best.score[0]||score[1]>best.score[1]||i>=12))break;
    try{
      const repair=i===0&&bundles.length<=120&&sheet.totals.units<=600;
      const {result,review,candidate}=validateTrial(source,request,limit,small,repair&&!special,source===special);
      const counts=kitCounts(sheet,groups,result);
      const rank=[score[0],score[1],review.balanceWarnings,...cheapScore(candidate).slice(2)];
      if(!best||less(rank,best.score))best={score:rank,result,review,candidate,counts};
      if(!review.balanceWarnings)break;
    }catch(error){failure=error;}
    onProgress?.(Math.min(99,70+Math.round(29*(i+1)/choices.length)));
  }
  if(!best&&special){
    // A model check can reject a pattern after actual stock is restored.
    for(const pass of [0,1,2,3,4,5,8,13,18,23]){
      try{
        const fallback=trial(bundles,container,clearance,pass,limit);
        const checked=validateTrial(fallback,request,limit,small);
        const counts=kitCounts(sheet,groups,checked.result),score=cheapScore(checked.candidate);
        if(!best||less(score,best.score))best={...checked,counts,score};
      }catch(error){failure=error;}
      trials++;
    }
  }
  if(!best)throw failure??Error("unverified");
  const {result,review,candidate,counts}=best;
  const overArea=candidate.unplaced.flatMap(b=>{
    if(!b.kit)return [];
    const required=b.lines.reduce((a,l)=>a+area(l.product)*Math.ceil(l.units/stackLimit(l.product,container,clearance)),0);
    if(required<=usableArea)return [];
    return [{name:groups.find(group=>group.key===b.kit)!.name,sets:b.sets,required,available:usableArea}];
  });
  const tail=candidate.loads.at(-1);
  const stacked=result.loads.reduce((sum,l)=>sum+l.plan.placements.filter(b=>b.z>0).length,0);
  onProgress?.(100);
  return {result,review,trials,lowerBound,floorArea,counts,stacked,overArea,relocated:candidate.moved,
    tailFill:tail?result.loads.at(-1)!.plan.placements.reduce((sum,b)=>sum+(b.z===0?b.dx*b.dy:0),0)/((tail.container.length-2*clearance)*(tail.container.width-2*clearance)):0,
    unload:result.loads.map(l=>auditAccess(l.plan).order.map(b=>b.id))};
}
export type ManifestPlan=ReturnType<typeof planManifest>;
