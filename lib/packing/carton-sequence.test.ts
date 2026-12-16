import { cartonFootprints, footprintLabel } from "./carton-footprints";
import { expect, it } from "vitest";
import { auditAccess, accessReviewLimit } from "./access";
import { DEFAULT_ACCESS } from "./maneuver";
import { reviewPlan } from "./plan-review";
import { pack } from "./engine";
import { scanTransportGaps } from "./transport-gaps";
import { alignUpperRows } from "./align-upper-rows";
import type { ProductInput } from "./types";

const product:ProductInput={id:"p",sku:"P",name:"P",length:100,width:100,height:100,
  weight:1,quantity:1,priority:1,rotationPolicy:"fixed",stackable:true,maxStackLayers:0,color:"#118888"};
function fixture(){
  const plan=pack({mode:"mixed",strategy:"practical",workflow:"direct",container:{id:"c",name:"C",
    length:500,width:300,height:300,doorWidth:300,doorHeight:300,maxWeight:4000},clearance:0,products:[product]});
  plan.workflow="direct";
  const a={...plan.placements[0],id:"a",x:0,y:0,z:0};
  const b={...a,id:"b",x:100};
  const bridge={...a,id:"bridge",productId:"other",x:50,z:100};
  const door={...a,id:"door",x:200,z:100};
  plan.placements=[a,b,bridge,door];
  return {plan,a,b,bridge,door};
}
const stop=(n:number)=>({customer:"",destination:"",stop:n});
it("removes the door blocker, then the bridge before either base at the same stop",()=>{
  const {plan}=fixture();
  const original=structuredClone(plan.placements);
  const result=auditAccess(plan,{p:stop(1),other:stop(1)});
  expect(result.order.map(b=>b.id)).toEqual(["door","bridge","b","a"]);
  expect(result.issues).toEqual([]);
  expect(plan.placements).toEqual(original);
});
it("keeps incompatible stops and flags late supports in a saved loading order",()=>{
  const {plan,a,b,bridge}=fixture();
  plan.placements=[a,bridge,b];
  const result=auditAccess(plan,{p:stop(1),other:stop(2)});
  expect(result.order.map(b=>b.id)).toEqual(["b","a","bridge"]);
  expect(result.issues).toContainEqual({id:"bridge",phase:"load",reason:"support",obstacles:["b"]});
  expect(result.issues).toContainEqual({id:"b",phase:"unload",reason:"support",obstacles:["bridge"]});
  const unassigned=auditAccess(plan);
  expect(unassigned.issues[0].reason).toBe("support");
  expect(unassigned.complete).toBe(false);
});
it("keeps stop 999 distinct from an unassigned carton",()=>{
  const {plan,a,b}=fixture();
  plan.placements=[a,{...b,productId:"other"}];
  const r=auditAccess(plan,{p:stop(999)});
  expect(r.order[0].id).toBe("a");
  expect(r.issues[0].reason).toBe("blocked");
});
it("reviews up to 650 direct cartons and retains the smaller budget for maneuvers",()=>{
  const {plan,a}=fixture();
  plan.container.length=65100;
  plan.placements=Array.from({length:650},(_,i)=>({...a,id:String(i),x:100*i}));
  plan.metrics.loadedCount=650;
  expect(accessReviewLimit(plan)).toBe(650);
  expect(reviewPlan(plan,[product]).checks.find(c=>c.id==="path")?.model).toBe("straight-rear");
  plan.placements.push({...a,id:"end",x:65000});
  plan.metrics.loadedCount++;
  expect(reviewPlan(plan,[product]).checks.find(c=>c.id==="path")?.model).toBe("review-budget");
  plan.accessConfig={...DEFAULT_ACCESS,maneuver:true};
  expect(accessReviewLimit(plan)).toBe(240);
});
it("sums only unobstructed patches strictly over 3000 mm",()=>{
  const {a,b}=fixture();
  const space={length:3200,width:300};
  const r=scanTransportGaps([a,{...b,dy:30}],space,0);
  expect(r.longEndAreaMm2).toBe(70*100);
  expect(scanTransportGaps([a],{...space,loadingAccess:"open"},0).longEndAreaMm2).toBe(0);
});
it("does not touch locked or nested cartons or use an incomplete gap profile",()=>{
  const {plan}=fixture();
  const space={length:500,width:300,height:300};
  for(const flags of [{locked:true},{nestedDepth:1},{x:0.5}]){
    const boxes=plan.placements.map(b=>({...b,...flags}));
    expect(alignUpperRows(boxes,space,[product],()=>{throw Error("should not scan")})).toBeUndefined();
  }
  expect(alignUpperRows(plan.placements,space,[product],()=>undefined)).toBeUndefined();
});

it("ranks shared supports by smallest base overlap and never normalizes away unsupported area",()=>{
  const {a,b,bridge}=fixture();
  const next={...bridge,id:"next",x:99.997};
  const {contacts,bridges}=cartonFootprints([a,b,bridge,next]);
  expect(bridges).toEqual([3,2]);
  expect(contacts[2].map(c=>c.percent)).toEqual([50,50]);
  expect(contacts[3].map(c=>footprintLabel(c.percent))).toEqual(["<0.01%",">99.99%"]);
  expect(cartonFootprints([a,bridge]).contacts[1]).toEqual([{index:0,percent:50}]);
  expect(footprintLabel(.3126)).toBe("0.31%");
  expect(footprintLabel(100)).toBe("100%");
});

it("keeps a narrow 1850 mm floor interruption separate from wall clearance",()=>{
  const {a}=fixture();
  const boxes=[
    {...a,id:"left",x:0,y:25,dx:3801,dy:2280,dz:190},
    {...a,id:"middle",x:3801,y:65,dx:1850,dy:2200,dz:170},
    {...a,id:"right",x:5651,y:10,dx:1270,dy:2310,dz:110}
  ];
  const space={length:7000,width:2350};
  const r=scanTransportGaps(boxes,space,10);
  expect(r).toMatchObject({complete:true,largestInternalMm:1850,floorSideMm:75});
  expect(r.examples).toContainEqual(expect.objectContaining({kind:"between-cargo",dy:40,dx:1850,z:0}));
  boxes[1]={...boxes[1],y:25,dy:2280};
  expect(scanTransportGaps(boxes,space,10).largestInternalMm).toBe(0);
  boxes[0]={...boxes[0],y:215,dy:1900};
  expect(scanTransportGaps(boxes,space,10)).toMatchObject({floorSideMm:225,largestInternalMm:0});
});
