import {mixVehicleForReserve} from "./mix-reserve";
import {topReserveCopy} from "./mix-reserve-copy";
import {mixWords} from "./mix-copy";
import {SUPPORTED_LANGUAGES} from "./ui-registry";
import {describe,expect,it} from "vitest";
import {CONTAINER_PRESETS,SAMPLE_PRODUCTS} from "./presets";
import {packLoadingWorkflow} from "./pack-loading";
import {DEFAULT_PALLET_BUILD} from "./loading-workflow";
import {compareMix,mixCompare,orderScope,type MixLine,type MixInput} from "./consolidation";

const small={...CONTAINER_PRESETS[0],length:2000,width:1000,height:1000,doorWidth:1000,doorHeight:1000};
const large={...small,id:"long",length:4000};
const row=(id:string,q=1,required=true):MixLine=>({
 product:{...SAMPLE_PRODUCTS[0],id,sku:id,length:1000,width:1000,height:1000,weight:100,quantity:q,rotationPolicy:"fixed",priority:50},
 extra:false,required,group:"",handling:"inherit",stop:1,loose:q,
});
function input(...lines:MixLine[]):MixInput{
 return {scope:"all",request:{container:small,clearance:0,mode:"mixed",workflow:"direct",strategy:"maximum",products:lines.map(l=>l.product)},
 lines,options:[{container:small,rate:90}],limit:3};
}
describe("step eight",()=>{
 it("rejects invalid or unmeasurable overhead clearance instead of silently substituting zero",()=>{
   const q=input(row("fixed"));
   for(const v of [NaN,Infinity,-1,1e6+1,null,"97"]){
     expect(()=>compareMix({...q,topReserveMm:v as number})).toThrow("invalid");
   }
   for(const c of [{...small,loadingAccess:"open" as const},{...small,doorHeight:NaN},{...small,doorHeight:97}]){
     expect(()=>compareMix({...q,options:[{container:c,rate:null}],topReserveMm:97})).toThrow("topReserve");
   }
   for(const language of SUPPORTED_LANGUAGES){
     expect(topReserveCopy[language.code].every(x=>x.trim().length>0)).toBe(true);
   }
 });
 it("repacks shorter courses into a second vehicle and reports the original physical door",()=>{
   const cargo=row("low",4);
   cargo.product.height=480;
   const q=input(cargo);
   expect(compareMix(q).plans.some(p=>p.loads.length===1&&!p.missing)).toBe(true);
   const solutions=compareMix({...q,topReserveMm:97}).plans;
   expect(solutions.some(p=>p.loads.length===2&&!p.missing)).toBe(true);
   for(const p of solutions)for(const l of p.loads){
     expect(l.screen?.door?.top).toBeGreaterThanOrEqual(97);
     expect(l.plan.container.doorHeight).toBe(1000);
     expect(l.plan.container.height).toBe(1000);
     expect(l.plan.validation.valid).toBe(true);
   }
 });
 it("enforces all three minima and accepts equality with the overhead reserve, including base clearance",()=>{
   const cargo=row("fixed");
   Object.assign(cargo.product,{height:903,width:950});
   const q=input(cargo);q.request.clearance=10;
   const req={...q,headReserveMm:31,rearReserveMm:650,topReserveMm:97};
   for(const p of compareMix(req).plans)for(const l of p.loads){
     expect(l.screen?.door?.top).toBe(97);
     expect(l.screen?.door?.head).toBeGreaterThanOrEqual(31);
     expect(l.screen?.door?.rear).toBeGreaterThanOrEqual(650);
   }
   expect(()=>compareMix({...req,topReserveMm:97.0001})).toThrow("topReserve");
 });
 it("enforces a physical front gap on every load, separately from the rear",()=>{
   const q=input(row("loose",1));
   for(const n of [-1,NaN,Infinity,1e6+1,null]){
     expect(()=>compareMix({...q,headReserveMm:n as number})).toThrow("invalid");
   }
   expect(()=>compareMix({...q,headReserveMm:1200})).toThrow("headReserve");
   // A translation which introduces a securing failure must be rejected.
   expect(()=>compareMix({...q,headReserveMm:400,rearReserveMm:500})).toThrow("headReserve");
   const results=compareMix({...q,headReserveMm:31,rearReserveMm:500}).plans;
   expect(results.length).toBeGreaterThan(0);
   for(const plan of results)for(const l of plan.loads){
     expect(l.screen?.door?.head).toBeGreaterThanOrEqual(31);
     expect(l.screen?.door?.rear).toBeGreaterThanOrEqual(500);
     expect(l.plan.validation.valid).toBe(true);
   }
 });
 it("keeps measured carton limits attached to each balance and supplemental line",()=>{
  const original=row("original",4),extra={...row("new",2,false),extra:true};
  original.product.maxTopLoadKg=0;
  extra.product.maxTopLoadKg=55;
  extra.product.sku=original.product.sku;
  const {request}=input(original);
  const balance=orderScope(request,packLoadingWorkflow(request),"balance");
  expect(balance[0].product).toMatchObject({quantity:2,maxTopLoadKg:0});
  const mix=input(...balance,extra);
  const best=compareMix(mix).plans[0];
  for(const load of best.loads){
    expect(load.products.find(p=>p.id==="original")?.maxTopLoadKg).toBe(0);
    expect(load.products.find(p=>p.id==="new")?.maxTopLoadKg).toBe(55);
  }
  for(const malformed of [-1,NaN,Infinity]){
    extra.product.maxTopLoadKg=malformed;
    expect(()=>compareMix(mix)).toThrow("invalid");
  }
 });
 it("renders every field for the fourteen supported languages",()=>{
  expect(SUPPORTED_LANGUAGES).toHaveLength(14);
  for(const lang of SUPPORTED_LANGUAGES){
    const labels=mixWords(lang.code);
    expect(Object.values(labels).every(v=>v.trim())).toBe(true);
    if(!["zh","zh-TW","ja"].includes(lang.code))expect(Object.values(labels).join("")).not.toMatch(/[\u4e00-\u9fff]/);
  }
 });
 it("fills a remaining strip with a non-greedy mixture of 4 and 3",()=>{
  const required=row("order"),a=row("A",3,false),b=row("B",4,false);
  a.product.length=400;b.product.length=300;
  const result=compareMix({...input(required,a,b),limit:1});
  const best=result.plans.sort((a,b)=>mixCompare("space",a,b))[0];
  expect(best.left).toEqual([0,2,2]);
  expect(best.utilization).toBeCloseTo(1);
 });
 it("derives residual and current counts by source id, not SKU",()=>{
  const a=row("a",2),b=row("b",1);b.product.sku=a.product.sku;
  const {request}=input(a,b);
  const p=packLoadingWorkflow(request);
  expect(p.metrics.loadedCount).toBe(2);
  for(const l of [a,b]){
   const n=(scope:"balance"|"fill")=>orderScope(request,p,scope).find(v=>v.product.id===l.product.id)?.product.quantity??0;
   expect(n("balance")+n("fill")).toBe(l.product.quantity);
  }
 });
 it("preserves current load before adding optional goods, respects payload and never uses a second vehicle",()=>{
  const q=input(row("a"),row("b",6,false),row("c",4,false));
  q.scope="fill";
  q.lines[1].extra=q.lines[2].extra=true;
  const before=JSON.stringify(q);
  const r=compareMix(q);
  expect(r.plans.every(p=>!p.missing&&p.loads.length===1)).toBe(true);
  expect(r.plans.some(p=>p.left[1]===5)).toBe(true);
  expect(r.plans.some(p=>p.left[2]===3)).toBe(true);
  const limited=input(row("a"),row("b",4,false));
  limited.options=[{container:{...large,maxWeight:150},rate:null}];
  expect(compareMix(limited).plans.every(p=>p.added===0&&p.freight===null)).toBe(true);
  expect(JSON.stringify(q)).toBe(before);
 });
 it("keeps whole order lines on one vehicle and refuses impossible groups",()=>{
  const a={...row("a",2),group:"aa"},b={...row("b"),group:"aa"};
  const q=input(a,b);
  expect(()=>compareMix(q)).toThrow("none");
  q.options.push({container:large,rate:150});
  const {plans}=compareMix(q);
  expect(plans.every(p=>p.loads.length===1&&p.missing===0&&p.loads[0].plan.container.id==="long")).toBe(true);
 });
 it("compares freight and space independently, with no zero-valued blank quote",()=>{
  const q=input(row("a",4));
  q.options.push({container:large,rate:230});
  const {plans}=compareMix(q);
  expect(plans.sort((a,b)=>mixCompare("money",a,b))[0].freight).toBe(180);
  expect(plans.sort((a,b)=>mixCompare("space",a,b))[0].loads.length).toBe(1);
 });
 it("does not accept conflicting kit constraints or invalid stops",()=>{
  const a=row("a"),b=row("b");a.product.setCode=b.product.setCode="A";
  b.handling="pallet";
  expect(()=>compareMix(input(a,b))).toThrow("kit");
  b.stop=1000;
  expect(()=>compareMix(input(a,b))).toThrow("invalid");
 });
 it("checks the top of a prepared pallet against the original physical door",()=>{
  const a=row("pallet");
  Object.assign(a.product,{length:800,width:600,height:500});
  a.handling="pallet";
  const q=input(a);
  q.request.palletBuild={...DEFAULT_PALLET_BUILD,maxPallets:1,primaryRule:{maxPallets:1,cartonLimit:1}};
  const c=CONTAINER_PRESETS[0];
  q.request.container=c;q.options[0].container=c;
  const measured=compareMix(q).plans[0].loads[0].screen!.door!.top;
  expect(measured).toBeLessThan(c.doorHeight-500);
  const plans=compareMix({...q,topReserveMm:measured}).plans;
  expect(plans.length).toBeGreaterThan(0);
  for(const p of plans)for(const load of p.loads){
    expect(load.plan.container.doorHeight).toBe(c.doorHeight);
    expect(load.screen?.door?.top).toBeGreaterThanOrEqual(measured);
    expect(load.plan.placements[0].palletIds?.length).toBe(1);
  }
  expect(()=>compareMix({...q,topReserveMm:measured+1})).toThrow("topReserve");
 });
 it("debits shared pallets and combines loose and prepared items",()=>{
  const a=row("a",2),b=row("b",1);
  for(const l of [a,b])Object.assign(l.product,{length:800,width:600,height:500});
  a.handling="pallet";b.handling="loose";
  const q=input(a,b);
  q.request.palletBuild={...DEFAULT_PALLET_BUILD,maxPallets:1,primaryRule:{maxPallets:1,cartonLimit:1}};
  q.request.container=CONTAINER_PRESETS[0];q.options[0].container=q.request.container;
  const {plans}=compareMix(q);
  for(const p of plans){
    expect(p.left[0]).toBe(1);
    expect(p.left[1]).toBe(0);
    const boxes=p.loads.flatMap(l=>l.plan.placements);
    expect(boxes.find(b=>b.productId==="a")?.palletIds?.length).toBe(1);
    expect(boxes.find(b=>b.productId==="b")?.palletIds?.length??0).toBe(0);
  }
 });
 it("checks unload order against door obstructions and marks missing stops",()=>{
  const a=row("a"),b=row("b");b.stop=2;
  const r=compareMix(input(a,b));
  const first=r.plans.sort((a,b)=>mixCompare("handling",a,b))[0];
  expect(first.loads[0].route).toBe("ok");
  expect(first.loads[0].plan.placements.find(v=>v.productId==="a")!.x).toBe(1000);
  a.stop=0;
  expect(compareMix(input(a)).plans[0].unknown).toBe(1);
 });
 it("finds a cheaper mixed fleet even when the largest first load packs more",()=>{
  const q=input(row("order",5));
  q.limit=2;
  q.options=[{container:small,rate:80},{container:{...small,id:"mid",length:3000},rate:120},{container:large,rate:200}];
  const best=compareMix(q).plans.sort((a,b)=>mixCompare("money",a,b))[0];
  expect(best.missing).toBe(0);
  expect(best.freight).toBe(200);
  expect(best.loads.map(l=>l.plan.metrics.loadedCount).sort()).toEqual([2,3]);
 });
 it("retries complete optional groups when a higher-priority single breaks the group",()=>{
  const a=row("a",1,false),b=row("b",1,false),c=row("c",1,false);
  a.group=b.group="ab";
  c.product.priority=100;
  const q=input(a,b,c);
  const best=compareMix(q).plans.sort((a,b)=>mixCompare("space",a,b))[0];
  expect(best.left).toEqual([0,0,1]);
 });
 it("keeps intact groups while filling spare space with single cartons",()=>{
  const a=row("a"),b=row("b"),c=row("c"),d=row("d"),e=row("e",2);
  a.group=b.group="ab";c.group=d.group="cd";
  for(const l of [a,b,c,d])l.product.priority=100;
  const q=input(a,b,c,d,e);
  q.limit=2;
  q.options=[{container:{...small,id:"mid",length:3000},rate:120}];
  const best=compareMix(q).plans.sort((a,b)=>mixCompare("space",a,b))[0];
  expect(best.left).toEqual([0,0,0,0,0]);
  expect(best.loads.every(l=>l.plan.placements.filter(b=>b.productId==="e").length===1)).toBe(true);
 });
 it("honors delivery order across must-load and optional cargo once required quantities fit",()=>{
  const early=row("early"),late=row("late",1,false);
  late.stop=2;
  const q=input(early,late);
  q.scope="fill";late.extra=true;
  const best=compareMix(q).plans.sort((a,b)=>mixCompare("space",a,b))[0];
  expect(best.loads[0].route).toBe("ok");
  expect(best.left).toEqual([0,0]);
  expect(best.loads[0].plan.placements.find(b=>b.productId==="early")?.x).toBe(1000);
 });
 it("keeps decimal freight totals exact, including different quoted scales",()=>{
  const q=input(row("a",5));
  q.limit=2;
  q.options=[{container:small,rate:0.0000001},{container:{...small,id:"mid",length:3000},rate:0.2}];
  const best=compareMix(q).plans.sort((a,b)=>mixCompare("money",a,b))[0];
  expect(best.missing).toBe(0);
  expect(best.freight).toBe(0.2000001);
 });
 it("still probes complementary cartons around required groups and large optional catalogs",()=>{
  for(const many of [false,true]){
    const order=row("order"),a=row("A",3,false),b=row("B",4,false);
    a.product.length=400;b.product.length=300;
    if(!many)order.group="do not split";
    const rest=many?Array.from({length:50},(_,i)=>row("oversize"+i,1,false)):[];
    for(const r of rest)r.product.length=3000;
    const q=input(order,...rest,a,b);
    q.limit=1;
    const best=compareMix(q).plans.sort((a,b)=>mixCompare("space",a,b))[0];
    expect(best.left.slice(-2),many?"large catalog":"group").toEqual([2,2]);
    expect(best.utilization).toBeCloseTo(1);
  }
 });
 it("never reports an unassigned stop as a verified route",()=>{
  const a=row("a");a.stop=0;
  const [load]=compareMix(input(a)).plans[0].loads;
  expect(load.route).toBe("unknown");
  expect(load.routeReason).toBe("unassigned");
  expect(load.failedChecks).not.toContain("path");
 });
 it("ignores an unshippable pallet allocation and retains the remaining loose quantities",()=>{
  const a=row("pallet"),b=row("loose");
  a.handling="pallet";b.handling="loose";
  const q=input(a,b);
  q.request.palletBuild={...DEFAULT_PALLET_BUILD,maxPallets:1,primaryRule:{maxPallets:0,cartonLimit:1}};
  q.request.container=CONTAINER_PRESETS[0];q.options[0].container=q.request.container;
  const r=compareMix(q);
  expect(r.plans.every(p=>p.left[0]===1&&p.left[1]===0)).toBe(true);
 });
 it("optimizes the last vehicle against stock left after committed loads",()=>{
  const order=row("order",3),a=row("A",3,false),b=row("B",4,false);
  a.product.length=400;b.product.length=300;
  const q=input(order,a,b);q.limit=2;
  const report=compareMix(q);
  const best=report.plans.sort((a,b)=>mixCompare("space",a,b))[0];
  expect(best.loads).toHaveLength(2);
  expect(best.left).toEqual([0,2,2]);
  expect(best.utilization).toBeCloseTo(1);
  for(const plan of report.plans)for(const [i,l] of q.lines.entries()){
    const shipped=plan.loads.flatMap(x=>x.plan.placements).filter(b=>b.productId===l.product.id).length;
    expect(shipped+plan.left[i]).toBe(l.product.quantity);
    expect(plan.left[i]).toBeGreaterThanOrEqual(0);
  }
 });
 it("puts a known first stop ahead of unassigned goods but keeps the route unverified",()=>{
  const a=row("a"),b=row("b");b.stop=0;
  const [best]=compareMix(input(a,b)).plans.sort((a,b)=>mixCompare("handling",a,b));
  expect(best.loads[0].route).toBe("unknown");
  expect(best.loads[0].routeReason).toBe("unassigned");
  expect(best.loads[0].plan.placements.find(b=>b.productId==="a")?.x).toBe(1000);
  expect(best.loads[0].plan.delivery?.b?.stop??0).toBe(0);
 });
 it("can upgrade the last vehicle of a cheaper, incomplete fleet",()=>{
  const q=input(row("order",7));q.limit=3;
  q.options=[{container:small,rate:80},{container:{...small,id:"mid",length:3000},rate:145},{container:large,rate:280}];
  const best=compareMix(q).plans.sort((a,b)=>mixCompare("money",a,b))[0];
  expect(best.missing).toBe(0);
  expect(best.freight).toBe(305);
 });
 it("compares the original and automatic layouts without mutating the selected rules",()=>{
  const lines=[row("a"),row("b"),row("c",2)];
  [[1500,1500,500],[500,1000,500],[2000,500,1000]].forEach(([length,width,height],i)=>{
    Object.assign(lines[i].product,{length,width,height,rotationPolicy:"upright",maxStackLayers:0,stackable:true});
  });
  const q=input(...lines);
  q.request.container=q.options[0].container={...small,length:3000,width:2000,doorWidth:2000};
  q.request.strategy="practical";
  q.request.loadingRules={layout:"deep-first",search:"smart",cargoOrder:"auto"};
  const original=structuredClone(q);
  const plans=compareMix({...q,compareAuto:true}).plans.sort((a,b)=>mixCompare("space",a,b));
  expect(plans.map(p=>[!!p.autoLayout,p.loads.length,p.missing])).toEqual([[true,1,0],[false,2,0]]);
  expect(compareMix(q).plans.map(p=>p.loads.length)).toEqual([2]);
  expect(q).toEqual(original);
 });
});

describe("step eight physical door allowance",()=>{
  const c={...small,loadingAccess:"rear" as const,length:2220.5,width:1020,doorWidth:1020,height:1010,doorHeight:1010};
  const reserved=(rearReserveMm:number,container:MixInput["request"]["container"]=c)=>{
    const q=input(row("core",2));
    q.request={...q.request,container,clearance:10};
    return {...q,rearReserveMm,limit:1,options:[{container,rate:90}]};
  };
  it("includes the base gap once, preserves stricter equipment and rejects unavailable measurements",()=>{
    expect(mixVehicleForReserve(c,10,0,false)).toBe(c);
    expect(mixVehicleForReserve(c,10,5,false)).toBe(c);
    expect(mixVehicleForReserve(c,10,210.5,false)?.rearDoorClearanceMm).toBe(200.5);
    expect(mixVehicleForReserve(c,10,210.5,true)).toBeUndefined();
    expect(mixVehicleForReserve({...c,loadingAccess:"open"},10,20,false)).toBeUndefined();
    const stricter={...c,rearDoorClearanceMm:210};
    expect(mixVehicleForReserve(stricter,10,100,false)).toBe(stricter);
    for(const n of [NaN,Infinity,-.001,1e6+1])expect(()=>compareMix(reserved(n))).toThrow("invalid");
    for(const n of [c.length-10,c.length,1e6])expect(()=>compareMix(reserved(n))).toThrow("rearReserve");
  });
  it("retains every mandatory carton at exact fit, and marks the shortage above it",()=>{
    const input=reserved(210.5);
    const before=JSON.stringify(input);
    const best=compareMix(input).plans[0];
    expect(best.missing).toBe(0);
    expect(best.loads[0].screen?.door?.rear).toBeCloseTo(210.5);
    expect(JSON.stringify(input)).toBe(before);
    for(const q of [reserved(210.51),reserved(100,{...c,rearDoorClearanceMm:210})]){
      const plans=compareMix(q).plans;
      expect(plans.every(p=>p.missing===1&&p.left[0]===1)).toBe(true);
      expect(()=>compareMix({...q,scope:"fill"})).toThrow("rearReserve");
    }
  });
  it("checks every vehicle and keeps indivisible rows intact",()=>{
    const q=input(row("core",2),{...row("A",1,false),group:"pair"},{...row("B",1,false),group:"pair"},row("extra",2,false));
    q.request={...q.request,container:c,clearance:10};
    q.options=[{container:{...c,id:"open",loadingAccess:"open"},rate:0},{container:c,rate:5}];
    const {plans}=compareMix({...q,rearReserveMm:211,limit:2});
    for(const p of plans){
      expect(p.left[1]).toBe(1);
      expect(p.left[2]).toBe(1);
      expect(p.left.every((n,i)=>n>=0&&n<=q.lines[i].product.quantity)).toBe(true);
      for(const l of p.loads){
        expect(l.plan.container.id).toBe(c.id);
        expect(l.screen?.door?.rear).toBeGreaterThanOrEqual(211);
      }
    }
    expect(plans.some(p=>p.loads.length===2&&!p.missing)).toBe(true);
  });
});
