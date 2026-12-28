import {describe,it,expect,vi} from "vitest";
import {compareMix,mixCompare,type MixInput} from "./consolidation";
import {bearingLoads} from "./bearing";
import {auditAccess} from "./access";
import {requestedUprightCartons,restorePackingSnapshot} from "./engine";
import {mixScreen} from "./mix-screen";
import {completeMixOffer,improveMixLoad} from "./mix-secure";
import {packLoadingWorkflow} from "./pack-loading";
import {reviewPlan} from "./plan-review";
import {CONTAINER_PRESETS,SAMPLE_PRODUCTS} from "./presets";
import {TRANSPORT_GAP_REVIEW_MM,TRANSPORT_WALL_VOID_REVIEW_MM} from "./transport-gaps";
import type {PackingRequest,PackingResult} from "./types";

const dimensions=[
  [1810,530,150,24],[1230,560,310,35],[1870,380,190,34],
  [1270,550,250,39],[1850,550,170,31],[1270,660,110,21],[1540,660,110,29],
];

function order(qty:number[]):PackingRequest {
  return {
    container:CONTAINER_PRESETS.find(c=>c.id==="40hq")!,clearance:10,
    workflow:"direct",mode:"mixed",strategy:"practical",practicalTargetUtilization:.805,
    loadingRules:{layout:"auto",search:"smart",cargoOrder:"auto",supportByType:{carton:1}},
    products:dimensions.map(([length,width,height,weight],i)=>({
      ...SAMPLE_PRODUCTS[0],id:"line-"+i,sku:"SKU-"+i,name:"Order line "+i,
      length,width,height,weight,quantity:qty[i]??0,minimumSupportRatio:1,
      rotationPolicy:"upright",setCode:i<3?"kit-1":i<5?"kit-2":undefined,unitsPerSet:1,
    })),
  };
}

function trace(v:PackingResult){
  return v.placements.map(b=>[b.id,b.productId,b.setCode,b.setNumber,b.setItemNumber,b.weight]).sort();
}

describe("continuous direct walls for consolidation",()=>{
  for(const qty of [[49,49,49,48,48],[50,50,50,50,50,50,30],[49,49,49,48,48,60,40],[49,49,49,48,48,50,30]]){
    const size=qty.reduce((n,q)=>n+q,0);
    it("retains every ordered item and removes geometric blockers for "+size+" cartons",()=>{
      const request=order(qty);
      const initial=packLoadingWorkflow(request);
      expect(initial.placements).toHaveLength(size);
      const before=JSON.stringify(initial);
      const result=improveMixLoad(request,initial);
      expect(JSON.stringify(initial)).toEqual(before);
      expect(result.validation.valid).toBe(true);
      expect(trace(result)).toEqual(trace(initial));
      expect(result.container).toEqual(request.container);
      expect(result.clearance).toBe(request.clearance);
      expect(result.metrics.loadedVolume).toBeCloseTo(initial.metrics.loadedVolume);
      expect(result.metrics.grossWeight).toBe(initial.metrics.grossWeight);
      const restored=restorePackingSnapshot(request,result);
      expect(auditAccess(restored).valid).toBe(true);
      const checks=reviewPlan(restored,request.products);
      expect(checks.failed).toBe(0);
      expect(checks.checks.filter(c=>c.state==="unverified").map(c=>c.id)).toEqual(["bearing","path","securing"]);
      const {door,gaps}=mixScreen(restored,checks);
      expect(door!.extraSide).toBeGreaterThanOrEqual(40);
      expect(door!.top).toBeGreaterThanOrEqual(50);
      if(size===330)expect(door!.rear).toBeGreaterThanOrEqual(222);
      if(size===343){
        expect(door!.rear).toBeGreaterThanOrEqual(600);
        expect(door!.head).toBeGreaterThanOrEqual(60);
        expect(door!.top).toBeGreaterThanOrEqual(97);
        expect(result.metrics.centerOfGravity.longitudinalRatio).toBeGreaterThan(.47);
        const loads=bearingLoads(result.placements,request.products);
        expect(Math.max(...loads.values())).toBeLessThan(462);
      }
      const end=Math.max(...restored.placements.map(b=>b.x+b.dx));
      expect(request.container.length-end-request.clearance).toBeGreaterThanOrEqual(70);
      expect(gaps!.single).toBeLessThan(TRANSPORT_GAP_REVIEW_MM);
      expect(gaps!.cumulative).toBeLessThanOrEqual(TRANSPORT_GAP_REVIEW_MM-10);
      expect(gaps!.walls!.endMm).toBeLessThan(TRANSPORT_WALL_VOID_REVIEW_MM);
      expect(gaps!.walls!.sideMm).toBeLessThanOrEqual(TRANSPORT_WALL_VOID_REVIEW_MM-15);
      expect(improveMixLoad(request,result)).toBe(result);
    });
  }

  it("leaves an unsupported or cancelled request untouched",()=>{
    const request=order([49,49,49,48,48]);
    const first=packLoadingWorkflow(request);
    const locked={...first,placements:first.placements.map((b,i)=>i?b:{...b,locked:true})};
    expect(improveMixLoad(request,locked)).toBe(locked);
    expect(improveMixLoad({...request,container:{...request.container,width:2550}},first)).toBe(first);
    expect(improveMixLoad({...request,clearance:0},first)).toBe(first);
    expect(improveMixLoad({...request,loadingRules:{...request.loadingRules!,layout:"deep-first"}},first)).toBe(first);
    let calls=0;
    expect(improveMixLoad(request,first,()=>++calls<3)).toBe(first);
    expect(calls).toBeGreaterThanOrEqual(3);
    for(const rule of [{maxStackLayers:2},{protectionGap:5},{bottomOnly:true},{stackable:false},
      {maxTopLoadKg:0},{length:1890},{allowedOrientations:["LWH"] as ("LWH")[]}]){
      const products=request.products.map((p,i)=>i?p:{...p,...rule});
      expect(improveMixLoad({...request,products},first)).toBe(first);
    }
  });

  it("can repair unrelated similarly sized lines sharing a SKU without combining their identities",()=>{
    const request=order([0,0,0,0,0]);
    request.products=Array.from({length:3},(_,i)=>({...SAMPLE_PRODUCTS[0],id:"row-"+i,sku:"COMMON",
      length:900+37*i,width:560,height:121+i,weight:12+i,quantity:12,rotationPolicy:"upright"}));
    const first=packLoadingWorkflow(request);
    const tight=restorePackingSnapshot(request,{...first,placements:first.placements.map((b,i)=>{
      const j=Number(b.productId.slice(-1)),p=request.products[j],k=i%3;
      return {...b,x:j*1250,y:5+Math.floor(i%12/3)*560,z:k*p.height,
        orientation:"LWH",dx:p.length,dy:p.width,dz:p.height,layer:k+1};
    })});
    const result=improveMixLoad(request,tight);
    expect(result).not.toBe(tight);
    expect(trace(result)).toEqual(trace(tight));
    expect(reviewPlan(result,request.products).failed).toBe(0);
  });
});

describe("validated step-eight whole-order alternatives",()=>{
  for(const [first,second] of [[0,0],[1,0],[10,10],[17,30],[18,29],[20,55],
    [25,60],[25,45],[50,50],[60,60],[76,10],[80,10],[81,9],[83,10],[10,79],[10,80],[10,81],[0,100]]){
    it('fits uneven order tails '+first+' / '+second+' without relaxing restraints',()=>{
      const request=order([49,49,49,48,48,first,second]);
      request.products.forEach(p=>{if(p.quantity)p.mustLoad=true;});
      const before=JSON.stringify(request);
      const plan=completeMixOffer(request,()=>true);
      expect(JSON.stringify(request)).toBe(before);
      expect(plan).toBeDefined();
      const restored=restorePackingSnapshot(request,plan!);
      expect(restored.validation.valid).toBe(true);
      expect(restored.placements).toHaveLength(243+first+second);
      expect(new Set(restored.placements.map(b=>b.id)).size).toBe(restored.placements.length);
      for(const p of request.products){
        const loaded=restored.placements.filter(b=>b.productId===p.id);
        expect(loaded).toHaveLength(p.quantity!);
        if(p.setCode)expect(new Set(loaded.map(b=>b.setNumber)).size).toBe(p.quantity);
      }
      expect(restored.metrics.centerOfGravity.balanced).toBe(true);
      expect(auditAccess(restored).valid).toBe(true);
      const review=reviewPlan(restored,request.products);
      expect(review.failed).toBe(0);
      const {door,gaps}=mixScreen(restored,review);
      expect(Math.min(door!.left,door!.right)).toBeGreaterThanOrEqual(50);
      expect(door!.rear).toBeGreaterThanOrEqual(40);
      expect(door!.head).toBeGreaterThanOrEqual(request.clearance);
      expect(door!.top).toBeGreaterThanOrEqual(50);
      expect(gaps!.single).toBeLessThan(TRANSPORT_GAP_REVIEW_MM);
      expect(gaps!.cumulative).toBeLessThanOrEqual(TRANSPORT_GAP_REVIEW_MM-10);
      expect(gaps!.walls!.endMm).toBeLessThan(TRANSPORT_WALL_VOID_REVIEW_MM);
      expect(gaps!.walls!.sideMm).toBeLessThanOrEqual(TRANSPORT_WALL_VOID_REVIEW_MM-15);
      expect(review.checks.find(c=>c.id==="securing")?.state).toBe("unverified");
    },15000);
  }

  it("respects the solver's actual volume budget, order, cancellation and scope",()=>{
    const request=order([49,49,49,48,48,60,40]);
    const candidate=completeMixOffer(request,()=>true);
    expect(candidate).toBeDefined();
    const old=packLoadingWorkflow(request);
    for(const change of [
      {practicalTargetUtilization:.5},
      {searchPass:1},
      {container:{...request.container,maxWeight:1000}},
      {container:{...request.container,engineering:{}}},
      {container:{...request.container,doorWidth:1400}},
      {loadingRules:{...request.loadingRules!,cargoOrder:"small-first" as const}},
      {loadingRules:{...request.loadingRules!,cargoOrder:"large-first" as const}},
      {loadingRules:{...request.loadingRules!,layout:"layers" as const}},
      {delivery:{[request.products[1].id]:{stop:1,customer:"First",destination:"Depot"}}},
      {products:request.products.map((p,i)=>i?p:{...p,autoQuantity:true})},
      {products:request.products.map((p,i)=>i?p:{...p,maxStackLayers:1})},
      {products:request.products.map((p,i)=>i?p:{...p,weight:0})},
    ]){
      const input={...request,...change} as PackingRequest;
      expect(completeMixOffer(input,()=>true)).toBeUndefined();
      expect(improveMixLoad(input,old)).toBe(old);
    }
    expect(completeMixOffer(request,()=>false)).toBeUndefined();
    let calls=0;
    expect(completeMixOffer(request,()=>++calls<4)).toBeUndefined();
    expect(calls).toBeGreaterThanOrEqual(4);
    expect(completeMixOffer({...request,clearance:0},()=>true)).toBeDefined();
    expect(completeMixOffer({...request,strategy:"maximum",practicalTargetUtilization:.5},()=>true)).toBeDefined();
  },15000);

  it("never changes an issued, mismatched or stale coordinate snapshot",()=>{
    const request=order([49,49,49,48,48,60,40]);
    const old=packLoadingWorkflow(request);
    for(const change of [
      {strategy:"maximum"},
      {practicalTargetUtilization:.5},
      {deliveryIdentity:{planId:"issued",revisionId:"2",units:[]}},
      {container:{...old.container,rearDoorClearanceMm:80}},
      {loadingRules:{...old.loadingRules!,cargoOrder:"large-first"}},
      {loadingRules:{...old.loadingRules!,layout:"layers"}},
      {delivery:{[request.products[0].id]:{stop:2,customer:"C",destination:"D"}}},
    ]){
      const stale={...old,...change} as PackingResult;
      expect(improveMixLoad(request,stale)).toBe(stale);
    }
  });
});


describe("selectable automatic pickup sizes",()=>{
  it("offers full, individual, minimum-move and base loads without rewriting the fixed layout",()=>{
    const request=order([49,49,49,48,48,60,40]);
    request.loadingRules!.layout="deep-first";
    const input:MixInput={
      request,scope:"balance",limit:1,compareAuto:true,options:[{container:request.container,rate:1900}],
      lines:request.products.map((product,i)=>({
        product,required:i<5,extra:i>=5,group:"",handling:"loose",loose:product.quantity,stop:0,
      })),
    };
    const before=JSON.stringify(input);
    const {plans}=compareMix(input);
    const auto=plans.filter(p=>p.autoLayout&&!p.missing&&!p.issues&&!p.failures);
    expect(auto.map(p=>p.added)).toEqual(expect.arrayContaining([0,1,2,40,60,100]));
    expect(plans.some(p=>!p.autoLayout&&p.loads[0].plan.loadingRules?.layout==="deep-first")).toBe(true);
    expect([...plans].sort((a,b)=>mixCompare("handling",a,b))[0].moves).toBe(244);
    expect([...plans].sort((a,b)=>mixCompare("space",a,b))[0].added).toBe(100);
    for(const p of auto) {
      const load=p.loads[0];
      expect(p.freight).toBe(1900);
      expect(load.screen?.securing).toBe("unverified");
      expect(load.plan.placements).toHaveLength(243+p.added);
      expect(load.screen?.door?.extraSide).toBeGreaterThanOrEqual(40);
      for(const [i,line] of input.lines.entries()){
        const onboard=load.plan.placements.filter(b=>b.productId===line.product.id).length;
        expect(onboard+p.left[i]).toBe(line.product.quantity);
        if(line.required)expect(p.left[i]).toBe(0);
      }
    }
    expect(JSON.stringify(input)).toBe(before);
  },30000);
});

describe("reclaim end clearance without increasing the peak",()=>{
  for(const [a,b] of [[7,16],[10,30],[10,50],[18,50]]){
    it("keeps two low transverse remainders together on full support "+a+" / "+b,()=>{
      const request=order([49,49,49,48,48,a,b]);
      const original=JSON.stringify(request);
      const candidate=completeMixOffer(request,()=>true);
      expect(candidate).toBeDefined();
      expect(JSON.stringify(request)).toBe(original);
      const result=restorePackingSnapshot(request,candidate!);
      const review=reviewPlan(result,request.products);
      const {door,gaps}=mixScreen(result,review);
      expect(result.validation.valid).toBe(true);
      expect(auditAccess(result).valid).toBe(true);
      expect(review.failed).toBe(0);
      expect(review.checks.filter(c=>c.state==="unverified").map(c=>c.id)).toEqual(["bearing","path","securing"]);
      expect(result.metrics.centerOfGravity.longitudinalRatio).toBeGreaterThan(.44);
      expect(result.metrics.centerOfGravity.longitudinalRatio).toBeLessThan(.56);
      expect(door!.head).toBeGreaterThanOrEqual(200);
      expect(door!.rear).toBeGreaterThanOrEqual(200);
      expect(Math.min(door!.left,door!.right)).toBeGreaterThanOrEqual(50);
      expect(door!.top).toBeGreaterThanOrEqual(197);
      expect(gaps!.single).toBeLessThanOrEqual(50);
      expect(gaps!.cumulative).toBeLessThanOrEqual(100);
      expect(gaps!.walls!.sideMm).toBeLessThanOrEqual(280);
      expect(gaps!.walls!.endMm).toBeLessThanOrEqual(280);
      expect(new Set(result.placements.map(x=>x.id)).size).toBe(243+a+b);
      for(const product of request.products){
        const boxes=result.placements.filter(b=>b.productId===product.id);
        expect(boxes).toHaveLength(product.quantity!);
        if(product.setCode)expect(new Set(boxes.map(b=>b.setNumber)).size).toBe(product.quantity);
      }
      expect(improveMixLoad(request,result)).toBe(result);
    },15000);
  }

  it("retains a compliant original when the platform would exceed a supplied top load",()=>{
    const request=order([49,49,49,48,48,7,16]);
    const platform=request.products[4];
    const projected=(r:PackingResult)=>{
      const loads=bearingLoads(r.placements,request.products);
      return Math.max(...r.placements.filter(b=>b.productId===platform.id).map(b=>loads.get(b.id)??0));
    };
    const trial=completeMixOffer(request,()=>true)!;
    expect(projected(trial)).toBeGreaterThan(350);
    platform.maxTopLoadKg=350;
    const constrained=completeMixOffer(request,()=>true)!;
    expect(constrained).toBeDefined();
    expect(projected(constrained)).toBeLessThanOrEqual(350);
    expect(reviewPlan(constrained,request.products).failed).toBe(0);
    expect(improveMixLoad(request,constrained)).toBe(constrained);
    expect(trace(constrained)).toEqual(trace(trial));
    platform.maxStackLayers=12;
    expect(completeMixOffer(request,()=>true)).toBeUndefined();
    expect(improveMixLoad(request,constrained)).toBe(constrained);
  },15000);
});

it("puts stronger identical cartons under heavier loads without mixing up duplicate SKU lines",()=>{
  const request=order([]);
  request.container={...request.container,width:2300,length:1500,doorWidth:2300,doorHeight:2100,height:2200};
  request.products=[25,100].map((maxTopLoadKg,i)=>({
    ...SAMPLE_PRODUCTS[0],id:"row-"+i,sku:"same",length:1100,width:1000,height:300,
    quantity:2,weight:20,maxTopLoadKg,rotationPolicy:"upright" as const,
  }));
  const boxes=requestedUprightCartons(request.products,20)!;
  const placements=boxes.map((b,i)=>({...b,x:190,y:140+1000*(i%2),z:300*(i>>1),layer:1+(i>>1)}));
  const plan=restorePackingSnapshot(request,{workflow:"direct",strategy:"practical",placements});
  const before=JSON.stringify(plan);
  const next=improveMixLoad(request,plan);
  const margin=(p:PackingResult)=>mixScreen(p,reviewPlan(p,request.products),request.products).support?.rated;
  expect(margin(plan)).toMatchObject({productId:"row-0",ratio:.8});
  expect(margin(next)).toMatchObject({productId:"row-1",ratio:.2});
  expect(trace(next)).toEqual(trace(plan));
  expect(JSON.stringify(plan)).toBe(before);
  request.products[1].allowedAboveSkus=[];
  expect(improveMixLoad(request,plan)).toBe(plan);
});

it("balances floor loads across 343 cartons and preserves the alternative end clearances",()=>{
  const request=order([49,49,49,48,48,60,40]);
  const input:MixInput={
    request,scope:"balance",limit:1,rearReserveMm:650,options:[{container:request.container,rate:1900}],
    lines:request.products.map((product,i)=>({
      product,required:i<5,extra:i>=5,group:"",handling:"loose",loose:product.quantity,stop:0,
    })),
  };
  const unchanged=JSON.stringify(input);
  const {plans}=compareMix(input);
  expect(JSON.stringify(input)).toBe(unchanged);
  const all=plans.filter(p=>!p.left.some(Boolean)&&!p.failures&&!p.issues);
  const best=[...plans].sort((a,b)=>mixCompare("space",a,b))[0];
  const next=best.loads[0];
  const lower=all.find(p=>(p.loads[0].screen?.door?.head??Infinity)<30)!.loads[0];
  const spare=all.find(p=>p!==best&&(p.loads[0].screen?.door?.rear??0)>=670&&
    (p.loads[0].screen?.support?.peakKg??Infinity)<510)!.loads[0];
  const compact=all.find(p=>(p.loads[0].screen?.door?.head??0)>=31&&
    (p.loads[0].screen?.gaps?.single??Infinity)<=70)!.loads[0];
  expect(best.added).toBe(100);
  expect(next.screen?.door?.head).toBeGreaterThanOrEqual(31);
  expect(next.screen?.door?.rear).toBeGreaterThanOrEqual(650);
  expect(next.screen?.door?.top).toBeGreaterThanOrEqual(97);
  const peak=(load:typeof next)=>Math.max(...bearingLoads(load.plan.placements,load.products).values());
  expect(peak(lower)).toBeLessThan(462);
  expect(peak(next)).toBeCloseTo(428,6);
  const distributed=bearingLoads(next.plan.placements,next.products);
  const deckFeet=next.plan.placements.filter(t=>t.productId===request.products[4].id&&!t.z);
  expect(deckFeet).toHaveLength(4);
  for(const foot of deckFeet)expect(distributed.get(foot.id)).toBeCloseTo(428,6);
  expect(next.screen?.gaps?.single).toBeLessThanOrEqual(55);
  expect(next.screen?.gaps?.cumulative).toBeLessThanOrEqual(110);
  expect(next.screen?.gaps?.walls?.endMm).toBeLessThanOrEqual(31);
  expect(next.screen?.gaps?.walls?.sideMm).toBeLessThanOrEqual(270);
  // Include narrow exposed slits, not just broad or contiguous voids.
  const lateral=reviewPlan(next.plan,next.products).transportGaps!;
  expect(lateral.largestSideMm).toBeLessThanOrEqual(1560);
  expect(lateral.wideSideAreaMm2).toBeLessThanOrEqual(110700);
  expect(lateral.reviewSideAreaMm2).toBeLessThanOrEqual(19465500);
  // Keep the full rear allowance and the closer-fitting option available
  // at the same peak, plus the smaller cumulative-gap option.
  const tight=all.map(p=>p.loads[0]).filter(l=>(l.screen?.door?.head??0)>=31&&
    (l.screen?.door?.top??0)>=97&&(l.screen?.gaps?.walls?.endMm??Infinity)<=40);
  const flush=tight.find(l=>peak(l)<=428&&l.screen!.gaps!.walls!.endMm<=31)!;
  expect(flush.screen?.door?.rear).toBeGreaterThanOrEqual(672);
  expect(flush.screen?.gaps?.cumulative).toBeLessThanOrEqual(120);
  expect(tight.some(l=>peak(l)<=464&&l.screen!.gaps!.cumulative<=110)).toBe(true);
  expect(next.screen?.door?.rear).toBeGreaterThanOrEqual(681);
  expect(peak(spare)).toBeLessThan(508);
  expect(peak(compact)).toBeLessThan(574);
  for(const load of [lower,next,flush,spare,compact]){
    expect(trace(load.plan)).toEqual(trace(lower.plan));
    if(load!==lower)expect(load.screen?.door?.head).toBeGreaterThanOrEqual(31);
    const work={...request,container:load.plan.container,products:load.products};
    const restored=restorePackingSnapshot(work,load.plan);
    expect(restored.placements).toHaveLength(343);
    expect(restored.validation.valid&&auditAccess(restored).valid).toBe(true);
    expect(restored.metrics.centerOfGravity.balanced).toBe(true);
    const checks=reviewPlan(restored,work.products);
    expect(checks.failed).toBe(0);
    expect(checks.checks.filter(c=>c.state==="unverified").map(c=>c.id)).toEqual(["bearing","path","securing"]);
    const screen=mixScreen(restored,checks);
    expect(screen.gaps!.single).toBeLessThan(TRANSPORT_GAP_REVIEW_MM);
    expect(screen.gaps!.cumulative).toBeLessThanOrEqual(TRANSPORT_GAP_REVIEW_MM-10);
    expect(screen.gaps!.walls!.sideMm).toBeLessThanOrEqual(TRANSPORT_WALL_VOID_REVIEW_MM-15);
    expect(screen.door!.rear).toBeGreaterThanOrEqual(650);
    expect(screen.door!.head).toBe(request.clearance+Math.min(...restored.placements.map(b=>b.x)));
    expect(screen.door!.rear).toBe(request.container.length-request.clearance-Math.max(...restored.placements.map(b=>b.x+b.dx)));
  }
},60000);

it.each([428,432.685,450,463,463.999,464,498,500])("checks all transferred loads against a %s kg carton rating",rating=>{
  const request=order([49,49,49,48,48,60,40]);
  request.container={...request.container,rearDoorClearanceMm:640};
  for(const product of request.products)product.maxTopLoadKg=rating;
  const lower=completeMixOffer(request,()=>true,97)!;
  expect(lower.placements).toHaveLength(343);
  const candidate=improveMixLoad(request,lower,()=>true,true,undefined,97);
  expect(Math.max(...bearingLoads(candidate.placements,request.products).values())).toBeLessThanOrEqual(rating);
  const review=reviewPlan(candidate,request.products);
  const screen=mixScreen(candidate,review,request.products);
  expect(review.failed).toBe(0);
  expect(candidate.validation.valid&&auditAccess(candidate).valid).toBe(true);
  expect(screen.door).toMatchObject({head:31,rear:681,top:97});
  expect(screen.support?.peakKg).toBeCloseTo(428,6);
  expect(screen.support?.rated?.ratio).toBeLessThanOrEqual(1);
  expect(screen.gaps?.single).toBeLessThanOrEqual(110);
  expect(screen.gaps?.cumulative).toBeLessThanOrEqual(120);
  expect(screen.gaps?.walls?.sideMm).toBeLessThanOrEqual(270);
  expect(screen.gaps?.walls?.endMm).toBeLessThanOrEqual(40);
  expect(trace(candidate)).toEqual(trace(lower));
  let calls=0;
  expect(improveMixLoad(request,lower,()=>++calls<5,true)).toBe(lower);
},15000);

it("rejects an exchange even just below its calculated load",()=>{
  const request=order([49,49,49,48,48,60,40]);
  request.container={...request.container,rearDoorClearanceMm:640};
  for(const product of request.products)product.maxTopLoadKg=427.999;
  expect(completeMixOffer(request,()=>true,97)).toBeUndefined();
},30000);

it.each([
  // A weak lane used by the initial offer cannot prevent a legal exchange.
  {index:5,limit:340,actual:282,peak:428},
  {index:6,limit:470,actual:401.45454545454544,peak:428},
  {index:6,limit:401.5,actual:401.45454545454544,peak:428},
  // When the secondary deck has a lower rating, retain the transverse run.
  {index:4,limit:390,actual:375.819897084048,peak:483.95},
  // A valid lower peak may concentrate load on this nearly full deck.
  {index:4,limit:430,actual:375.819897084048,peak:483.95},
])("balances a single known SKU rating at $index, $limit kg",({index,limit,actual,peak})=>{
  const request=order([49,49,49,48,48,60,40]);
  request.container={...request.container,rearDoorClearanceMm:640};
  request.products[index].maxTopLoadKg=limit;
  const before=JSON.stringify(request);
  const initial=completeMixOffer(request,()=>true)!;
  expect(initial).toBeDefined();
  const candidate=improveMixLoad(request,initial,()=>true,true);
  const review=reviewPlan(candidate,request.products);
  const screen=mixScreen(candidate,review,request.products);
  expect(screen.door?.head).toBeGreaterThanOrEqual(31);
  expect(screen.door?.rear).toBeGreaterThanOrEqual(650);
  expect(candidate.placements).toHaveLength(343);
  expect(candidate.validation.valid&&auditAccess(candidate).valid).toBe(true);
  expect(review.failed).toBe(0);
  expect(screen.support?.peakKg).toBeCloseTo(peak,6);
  expect(screen.support?.unknown).toBeGreaterThan(0);
  const critical=screen.support!.rated!;
  expect(critical.sku).toBe(request.products[index].sku);
  expect(critical.loadKg).toBeCloseTo(actual,6);
  expect(critical.limitKg).toBe(limit);
  expect(critical.ratio).toBeCloseTo(actual/limit,6);
  const loads=bearingLoads(candidate.placements,request.products);
  for(const box of candidate.placements)if(box.productId===critical.productId)
    expect(loads.get(box.id)??0).toBeLessThanOrEqual(limit);
  expect(JSON.stringify(request)).toBe(before);
},30000);

function doorPickup():MixInput{
  const request=order([49,49,49,48,48,60,40]);
  return {
    request,scope:"balance",limit:1,rearReserveMm:800,options:[{container:request.container,rate:1900}],
    lines:request.products.map((product,i)=>({
      product,required:i<5,extra:i>=5,group:"",handling:"loose",loose:product.quantity,stop:0,
    })),
  };
}

it("keeps a screened incremental pickup when the reserve search runs out of time",()=>{
  const input=doorPickup();
  const clock=vi.spyOn(Date,"now").mockReturnValue(0);
  try{
    const report=compareMix(input,n=>{if(n===5)clock.mockReturnValue(45001);});
    const best=report.plans.sort((a,b)=>mixCompare("space",a,b))[0];
    expect(report.limited).toBe(true);
    expect(best.missing+best.issues+best.failures).toBe(0);
    expect(best.added).toBeGreaterThanOrEqual(75);
    expect(best.loads[0].screen?.door?.rear).toBeGreaterThanOrEqual(800);
    expect(best.left.slice(0,5)).toEqual([0,0,0,0,0]);
    expect(best.loads[0].screen?.securing).toBe("unverified");
  }finally{clock.mockRestore();}
},60000);

it("changes only optional pickups when the door allowance no longer fits all 343 cartons",()=>{
  const input=doorPickup(),request=input.request;
  const before=JSON.stringify(input);
  const {plans}=compareMix(input);
  expect(JSON.stringify(input)).toBe(before);
  for(const p of plans)for(const load of p.loads){
    const end=Math.max(...load.plan.placements.map(b=>b.x+b.dx));
    expect(request.container.length-end-request.clearance).toBeGreaterThanOrEqual(800);
    expect(load.screen?.door?.rear).toBeGreaterThanOrEqual(800);
    expect(load.plan.container.rearDoorClearanceMm).toBe(790);
  }
  const best=plans.sort((a,b)=>mixCompare("space",a,b))[0];
  expect(best.missing+best.issues+best.failures).toBe(0);
  expect(best.left.slice(0,5)).toEqual([0,0,0,0,0]);
  expect(best.added).toBeGreaterThanOrEqual(75);
  expect(best.added).toBeLessThan(100);
  expect(best.loads[0].screen?.securing).toBe("unverified");
  expect(best.loads[0].plan.placements).toHaveLength(243+best.added);
  expect(auditAccess(best.loads[0].plan).valid).toBe(true);
  for(const [i,line] of input.lines.entries()){
    const carried=best.loads[0].plan.placements.filter(b=>b.productId===line.product.id);
    expect(carried.length+best.left[i]).toBe(line.product.quantity);
  }
},60000);
