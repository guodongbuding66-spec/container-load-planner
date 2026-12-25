import {describe,expect,it} from "vitest";
import {fleetTailFixture} from "../../tests/fleet-tail-fixture";
import {auditAccess} from "./access";
import type {ManifestSheet} from "./business-manifest";
import {allocateFleet} from "./fleet";
import {parseFleetBackup,serializeFleetBackup} from "./fleet-file";
import {fleetPool} from "./fleet-inventory";
import {reviewPlan} from "./plan-review";
import {fleetSceneProducts,adoptManifestScene,adoptOrderScene} from "./fleet-scene-adoption";
import {planManifest,prepareManifest,type ManifestSettings} from "./manifest-fleet";
import {editPlan} from "./plan-edit";
import {SAMPLE_PRODUCTS} from "./presets";
import type {PackingRequest,PackingResult} from "./types";

const settings:ManifestSettings={containerId:"20gp",limit:5,clearance:10,stops:{5:1,6:1},keepKits:true,cargoGap:40};

function fixture(quantity=1):ManifestSheet{
  const rows=[0,1].map(i=>({row:i+5,cartons:quantity,pallets:0,gross:quantity*10,net:quantity*10,
    tare:0,volume:quantity*.4,part:(i+1)+"/2",uncertainPart:false,
    product:{...SAMPLE_PRODUCTS[i],name:"Desk",length:1000,width:800,height:500,weight:10,quantity,
      stackable:false,rotationPolicy:"upright" as const,allowedOrientations:undefined,
      orderLine:{customer:"",destination:"",orderReference:"D",batch:"",lineReference:String(i),stop:1}}
  }));
  return {name:"S",rows,totals:{cartons:2*quantity,pallets:0,loose:2*quantity,units:2*quantity,
    gross:20*quantity,net:20*quantity,volume:.8*quantity,tare:0}};
}

function pair(source:PackingResult,spacing=40){
  return {...source,id:"moved",placements:source.placements.map((b,i)=>({...b,x:2000+i*(1000+spacing),
    y:650,z:0,dx:1000,dy:800,dz:500,orientation:"LWH"}))};
}

describe("business-sheet scene adoption",()=>{
  it("rebuilds totals, load order and complete kits without trusting the edited metrics",()=>{
    const sheet=fixture(),plan=planManifest(sheet,settings),copy=structuredClone(plan);
    const source=plan.result.loads[0].plan,candidate=pair(source);
    candidate.placements.reverse();
    candidate.metrics={...candidate.metrics,grossWeight:999,loadedCount:999};
    const result=adoptManifestScene(sheet,plan,settings,0,candidate)!;
    expect(plan).toEqual(copy);
    expect(result.counts).toEqual(plan.counts);
    expect(result.counts[0][0].sets).toBe(1);
    expect(result.result.loads[0].plan.metrics).toMatchObject({grossWeight:20,loadedCount:2});
    expect(result.unload[0]).toEqual(candidate.placements.map(b=>b.id));
    expect(result.unload[0]).toEqual(auditAccess(result.result.loads[0].plan).order.map(b=>b.id));
    expect(result.result.loads[0].plan.placements[0].x).toBe(2000);
    expect(result.review.pathIssues).toBe(0);
    expect(adoptManifestScene(sheet,plan,settings,0,candidate)).toEqual(result);
  });
  it("accepts a seventh-step rotation and rebuilds the automatic policy and tail footprint",()=>{
    const sheet=fixture(),s={...settings,stackMode:"auto" as const};
    const plan=planManifest(sheet,s),source=plan.result.loads[0].plan;
    const {products}=prepareManifest(sheet,{...s,lightLimitKg:plan.automatic!.lightLimitKg});
    const candidate=editPlan(source,products,source.placements.map(b=>b.id),"selection",
      {x:200,y:0,z:0},0,0,true);
    const adopted=adoptManifestScene(sheet,plan,s,0,candidate)!;
    expect(adopted.automatic?.turns).toBe(candidate.placements.filter(b=>b.orientation!=="LWH").length);
    expect(adopted.tailFill).toBeCloseTo(plan.tailFill);
    expect(adopted.stacked).toBe(0);
  });
  it("rejects a lost half kit, collisions, lost separation, unsupported cargo, stale stop data and measured loads",()=>{
    const sheet=fixture(),plan=planManifest(sheet,settings),source=plan.result.loads[0].plan;
    const reject=(candidate:PackingResult)=>expect(adoptManifestScene(sheet,plan,settings,0,candidate)).toBeUndefined();
    reject(pair(source,39.999));
    reject(pair(source,-100));
    reject({...source,placements:source.placements.slice(1)});
    for(const change of [{z:500},{dx:999},{weight:11},{orientation:"LHW"},{id:"unknown"},{setCode:"x"}]){
      const candidate=pair(source);
      Object.assign(candidate.placements[0],change);
      reject(candidate);
    }
    reject({...source,delivery:{}});
    expect(adoptManifestScene(sheet,plan,{...settings,minHeadroom:2100},0,source)).toBeUndefined();
    expect(adoptManifestScene(sheet,{...plan,siteMeasured:{0:[{id:source.placements[0].id,dx:1100,dy:800,dz:500}]}},
      settings,0,source)).toBeUndefined();
    expect(adoptManifestScene(sheet,plan,settings,-1,source)).toBeUndefined();
  });
  it("preserves all other bins and rejects unloading a later stop across an earlier one",()=>{
    const sheet=fixture(10),plan=planManifest(sheet,settings);
    expect(plan.result.loads.length).toBeGreaterThan(1);
    const source=plan.result.loads[1].plan;
    const next=adoptManifestScene(sheet,plan,settings,1,source)!;
    expect(next.result.loads[0]).toBe(plan.result.loads[0]);
    expect(next.unload[0]).toBe(plan.unload[0]);
    const stale=structuredClone(plan);
    stale.unload[0].pop();
    expect(adoptManifestScene(sheet,stale,settings,1,source)).toBeUndefined();
    const single=fixture(),s={...settings,keepKits:false,stops:{5:1,6:2}};
    const staged=planManifest(single,s);
    const blocked=pair(staged.result.loads[0].plan);
    blocked.placements.sort((a,b)=>a.productId===b.productId?0:a.productId===single.rows[0].product.id?-1:1);
    blocked.placements.forEach((b,i)=>{b.x=1000+i*1400;});
    expect(adoptManifestScene(single,staged,s,0,blocked)).toBeUndefined();
    blocked.placements.forEach((b,i)=>{b.x=2400-i*1400;});
    expect(adoptManifestScene(single,staged,s,0,blocked)).toBeDefined();
  });
});

describe("order scene adoption",()=>{
  it("round trips a moved whole pallet while retaining its stock and all other vehicles",()=>{
    const value=fleetTailFixture(),before=structuredClone(value),source=value.result.loads[1].plan;
    const products=fleetPool(value.request,value.result.loads.slice(0,1)).products;
    const candidate=editPlan(source,products,[source.pallets![0].id],"pallet",{x:100,y:0,z:0});
    const next=adoptOrderScene(value,1,candidate)!;
    expect(value).toEqual(before);
    expect(next.result.loads[0]).toBe(value.result.loads[0]);
    expect(next.result.loads[2]).toBe(value.result.loads[2]);
    expect(next.result.loads[1].plan.pallets![0].x).toBe(100);
    expect(next.result.loads[1].plan.placements[0].x).toBe(100);
    expect(next.result.inventory).toEqual(value.result.inventory);
    expect(next.result.costs).toEqual(value.result.costs);
    const saved=parseFleetBackup(serializeFleetBackup(next),value.request);
    expect(saved.result).toEqual(JSON.parse(JSON.stringify(next.result)));
  });
  it("refuses locked prefixes, broken prices, malformed indices and forged pallet geometry",()=>{
    const value=fleetTailFixture(),source=value.result.loads[1].plan;
    for(const index of [-1,1.2,Infinity,NaN,99])expect(adoptOrderScene(value,index,source)).toBeUndefined();
    const forged=structuredClone(source);
    forged.pallets![0].dx-=5;
    expect(adoptOrderScene(value,1,forged)).toBeUndefined();
    expect(adoptOrderScene({...value,pricing:undefined},1,source)).toBeUndefined();
    value.result.loads[2].plan.placements[0].locked=true;
    expect(adoptOrderScene(value,1,source)).toBeUndefined();
  });
  it("rebuilds a direct order and does not accept a new product or a fabricated valid flag",()=>{
    const sheet=fixture(),{products}=prepareManifest(sheet,settings);
    const request:PackingRequest={container:{id:"T",name:"T",length:6000,width:2300,height:2400,
      doorWidth:2300,doorHeight:2300,maxWeight:2000},products,mode:"mixed",workflow:"direct",strategy:"practical",clearance:10};
    const options=[{container:request.container,cost:50,available:2}];
    const value={request,options,objective:"count" as const,limit:2,result:allocateFleet(request,options,2,"count")};
    const candidate=pair(value.result.loads[0].plan);
    expect(adoptOrderScene(value,0,candidate)?.result.loads[0].plan.placements[0].x).toBe(2000);
    candidate.placements[0].x=9000;
    expect(adoptOrderScene(value,0,candidate)).toBeUndefined();
    candidate.placements[0].x=2000;
    candidate.placements[0].productId="tampered";
    expect(adoptOrderScene(value,0,candidate)).toBeUndefined();
  });
});

it("reviews each cabinet against its remaining pool without treating the next cabinet as a shortage",()=>{
  const sheet=fixture(16),{products}=prepareManifest(sheet,settings);
  const {result}=planManifest(sheet,settings);
  expect(result.complete).toBe(true);
  expect(result.loads.length).toBeGreaterThan(1);
  const inputs=products.map(p=>({...p,mustLoad:true}));
  for(const [i,load] of result.loads.entries()){
    const scoped=fleetSceneProducts(inputs,result,i);
    expect(reviewPlan(load.plan,scoped).checks.find(c=>c.id==="data")?.state).toBe("pass");
    expect(scoped.every(p=>p.quantity===load.plan.summaries.find(s=>s.productId===p.id)?.requested)).toBe(true);
  }
  const partial={...result,loads:result.loads.slice(0,1)};
  expect(reviewPlan(partial.loads[0].plan,fleetSceneProducts(inputs,partial,0)).checks.find(c=>c.id==="data")?.state).toBe("fail");
  expect(inputs.every(p=>p.mustLoad&&p.quantity===16)).toBe(true);
});
