import {catalogTrial,truckExamples,quarterTurn,turnFields,turnPose} from "./manifest-site-turn";
import {describe,it,expect} from "vitest";
import {aisleTrials} from "./manifest-site-aisles";
import {reflowBatch} from "./manifest-site-batch";
import {forkSummary,sequenceTrials,travelOrder} from "./manifest-site-travel";
import {siteCopy,batchCopy} from "./manifest-site-copy";
import {fieldGeometry,fieldPath,fieldSteps,fieldStacks,retainFieldChecks,type SiteMeasure} from "./manifest-site-field";
import {forkReplay,forkFrame,forkRequirements,hasMachine,type Forklift,type SiteRequest} from "./manifest-site";
import {reflowManifest} from "./manifest-site-reflow";
import {planManifest,type ManifestSettings,type ManifestPlan} from "./manifest-fleet";
import {auditAccess} from "./access";
import {CONTAINER_PRESETS,SAMPLE_PRODUCTS} from "./presets";
import type {ManifestSheet} from "./business-manifest";
import type {PackingResult,PlacedBox} from "./types";

const sample:Forklift={truckWidth:1000,truckLength:2000,mast:2040,forkLength:1000,forkSpan:700,
  rise:70,maxLift:1900,payload:600,turnRadius:2500,apron:5100};
const options={all:true,palletIds:[],forklift:sample};
const settings:ManifestSettings={containerId:"40hq",limit:10,clearance:10,stops:{5:1,6:1},keepKits:true};
const spec=CONTAINER_PRESETS.find(c=>c.id==="40hq")!;
function sheet(quantity=4):ManifestSheet {
  const rows=[0,1].map(i=>({row:i+5,cartons:quantity,pallets:0,gross:quantity*10,net:quantity*10,tare:0,volume:quantity*.5,part:(i+1)+"/2",uncertainPart:false,
    product:{...SAMPLE_PRODUCTS[i],name:"Desk",length:1000,width:1000,height:500,weight:10,quantity,rotationPolicy:"upright" as const,
      orderLine:{customer:"",destination:"",orderReference:"D",batch:"",lineReference:String(i),stop:1}}
  }));
  return {name:"S",rows,totals:{cartons:2*quantity,pallets:0,loose:2*quantity,units:2*quantity,gross:20*quantity,net:20*quantity,volume:quantity,tare:0}};
}
function b(id:string,x:number,y:number,z=0):PlacedBox{
  return {id,productId:id,name:id,sku:id,x,y,z,dx:1000,dy:1000,dz:500,weight:600,orientation:"LWH",layer:1,color:"#999"};
}
function dock(...placements:PlacedBox[]){
  return {container:spec,clearance:10,placements} as PackingResult;
}
const request:SiteRequest={locked:1,selected:0,spacing:30,reserve:100};
describe("forklift straight sweeps",()=>{
  it("retains order, enumerates the loaded leg and rejects stale unload lists",()=>{
    const a=b("A",500,600);
    const plan=dock(a);
    expect(forkReplay(plan,["A"],"load",options)[0].issues).toEqual([]);
    expect(forkReplay(plan,["A"],"unload",options)[0].issues).toEqual([]);
    expect(forkFrame(plan,a,sample,"load",1)).toMatchObject({x:500,face:1500,tip:500,z:0});
    expect(forkFrame(plan,a,sample,"unload",0)).toEqual(forkFrame(plan,a,sample,"load",1));
    expect(forkFrame(plan,a,sample,"unload",1).x).toBe(spec.length-10);
    expect(forkFrame(plan,a,sample,"load",.5).z).toBe(70);
    expect(()=>forkReplay(plan,[],"load",options)).toThrow();
    expect(()=>forkReplay(plan,["A","A"],"load",options)).toThrow();
  });
  it.each([
    [{truckWidth:2500},"wall"],[{mast:spec.doorHeight-9},"roof"],[{payload:599.999},"capacity"],
    [{maxLift:69},"lift"],[{forkLength:999},"short"],[{forkLength:1510},"tip"],
    [{forkSpan:1001},"span"],[{turnRadius:1400},"radius"],[{apron:5019},"turn"]
  ] as const)("flags %o as %s",(override,why)=>{
    const plan=dock(b("A",500,600));
    const machine={...options,forklift:{...sample,...override}};
    expect(forkReplay(plan,["A"],"load",machine)[0].issues).toContain(why);
  });
  it("counts cargo in place only and checks previous loose cartons with pallets-only mode",()=>{
    const a=b("A",500,180), other=b("X",2000,1210);
    const machine={all:false,palletIds:["A"],forklift:{...sample,truckWidth:1200}};
    const step=forkReplay(dock(other,a),["X","A"],"load",machine);
    expect(step).toHaveLength(1);
    expect(step[0]).toMatchObject({ordinal:2,blocking:["X"]});
    expect(forkReplay(dock(other,a),["X","A"],"unload",machine)[0].blocking).toEqual([]);
    expect(forkReplay(dock(a,other),["A","X"],"unload",machine)[0].blocking).toEqual(["X"]);
  });
  it("tests the raised load and door rather than only its final position",()=>{
    const base=b("A",500,500), top=b("B",500,500,500);
    const machine={...options,forklift:{...sample,rise:spec.doorHeight-1005}};
    expect(forkReplay(dock(base,top),["B","A"],"unload",machine)[0].issues).toContain("roof");
    expect(forkReplay(dock(base,top),["B","A"],"unload",options)[0].blocking).toEqual([]);
  });
  it("uses only declared side travel, leaving the load and fork centred throughout each leg",()=>{
    const a={...b("A",20,25),dy:640};
    const plan=dock(a);
    const f={...sample,forkSpan:600,sideShift:160};
    const machine={...options,forklift:f};
    expect(forkRequirements(plan,["A"],machine)).toEqual([{
      id:"A",load:1,unload:1,depth:1000,width:640,weight:600,side:0,truckLimit:1000,
      reachLimit:1020,loadShift:160,unloadShift:160,forkLength:1000,issues:[]
    }]);
    for(const phase of ["load","unload"] as const){
      const [step]=forkReplay(plan,["A"],phase,machine);
      expect(forkFrame(plan,a,f,phase,.5,step.shift)).toMatchObject({truckY:5,forkY:45});
      const right=dock({...a,y:spec.width-20-a.dy-a.y});
      expect(forkReplay(right,["A"],phase,machine)[0].shift).toBe(-160);
    }
    const buffered={...options,forklift:{...f,sideShift:175}};
    expect(forkRequirements(plan,["A"],buffered)[0]).toMatchObject({side:10,loadShift:170,unloadShift:170});
    for(const sideShift of [undefined,0,159.99])
      expect(forkReplay(plan,["A"],"load",{...options,forklift:{...f,sideShift}})[0].issues).toContain("wall");
    expect(forkReplay(plan,["A"],"load",{...options,forklift:{...f,forkSpan:700}})[0].issues).toEqual(["wall","span"]);
    expect(forkReplay(plan,["A"],"load",{...options,forklift:{...f,turnRadius:1560,payload:599}})[0].issues)
      .toEqual(["capacity","radius"]);
  });
  it("uses different obstacles on entry and exit and never shifts the body into standing cargo",()=>{
    const a={...b("A",20,25),dy:640}, other=b("X",2000,855);
    const machine={all:false,palletIds:["A"],forklift:{...sample,forkSpan:600,sideShift:220}};
    const plan=dock(other,a);
    expect(forkRequirements(plan,["X","A"],machine)[0]).toMatchObject({
      load:2,unload:2,loadShift:0,unloadShift:170,issues:["wall"],truckLimit:680
    });
    expect(forkRequirements(plan,["A","X"],machine)[0]).toMatchObject({
      loadShift:0,unloadShift:0,issues:["wall"]
    });
  });
  it("limits adjustable forks at both ends, preserving tip, depth and load warnings",()=>{
    const a={...b("A",20,600),dx:1420};
    const f={...sample,forkLength:3070,minForkLength:1000};
    const review=(forklift:Forklift)=>forkRequirements(dock(a),["A"],{...options,forklift})[0];
    expect(review(f)).toMatchObject({depth:1420,reachLimit:1440,forkLength:1420,issues:[]});
    expect(forkFrame(dock(a),a,f,"unload",0).tip).toBe(20);
    expect(review({...f,minForkLength:undefined}).issues).toContain("tip");
    expect(review({...f,minForkLength:1500})).toMatchObject({forkLength:1500,issues:["tip"]});
    expect(review({...f,forkLength:1400,payload:500})).toMatchObject({forkLength:1400,issues:["short","capacity"]});
    const other=b("X",20,600),target=b("A",1100,600);
    const machine={all:false,palletIds:["A"],forklift:{...f,minForkLength:1100}};
    expect(forkRequirements(dock(other,target),["A","X"],machine)[0]).toMatchObject({
      reachLimit:1080,forkLength:1100,issues:["corridor"]
    });
  });
  it("refuses missing and non-finite measurements",()=>{
    expect(hasMachine({})).toBe(false);
    for(const sideShift of [NaN,-1,Infinity])expect(hasMachine({...sample,sideShift})).toBe(false);
    for(const minForkLength of [NaN,0,-1,Infinity,1001])expect(hasMachine({...sample,minForkLength})).toBe(false);
    expect(hasMachine({...sample,minForkLength:1000,sideShift:0})).toBe(true);
    for (const rise of [-1,NaN,Infinity,0]) expect(hasMachine({...sample,rise})).toBe(false);
  });
});
describe("live reflow",()=>{
  it("rebuilds unlocked coordinates without changing stock, kits, starts, or the input",()=>{
    const s=sheet(), plan=planManifest(s,settings);
    const before=structuredClone(plan);
    const next=reflowManifest({plan,settings,sheet:s,request:{...request,padding:5}});
    expect(next.status).toBe("ok");
    if(next.status!=="ok")return;
    expect(plan).toEqual(before);
    expect(next.plan.counts).toEqual(plan.counts);
    expect(next.plan.result.remaining).toEqual(plan.result.remaining);
    expect(next.moved).toBeGreaterThan(0);
    const after=next.plan.result.loads[0].plan;
    const old=plan.result.loads[0].plan;
    expect(after.placements[0]).toEqual(old.placements[0]);
    expect(after.metrics.grossWeight).toBe(old.metrics.grossWeight);
    expect(after.placements.map(x=>x.id).sort()).toEqual(old.placements.map(x=>x.id).sort());
    expect(next.after).toBeGreaterThanOrEqual(105);
    expect(next.plan.unload[0]).toEqual(auditAccess(after).order.map(x=>x.id));
    expect(auditAccess(after).valid).toBe(true);
    for (const [i,b] of after.placements.entries()){
      if(i) expect(b.x).toBeGreaterThanOrEqual(5);
      for (const [j,p] of after.placements.slice(0,i).entries()){
        expect(Math.max(p.x-b.x-b.dx,b.x-p.x-p.dx,p.y-b.y-b.dy,b.y-p.y-p.dy)).toBeGreaterThanOrEqual(j?40:35);
      }
    }
  });
  it("keeps a partial column anchored and upper units above supports",()=>{
    const s=sheet(6), cfg={...settings,stackMode:"loose" as const};
    const plan=planManifest(s,cfg);
    const out=reflowManifest({sheet:s,settings:cfg,plan,request});
    expect(out.status).toBe("ok");
    if (out.status!=="ok")return;
    const moved=out.plan.result.loads[0].plan;
    const first=plan.result.loads[0].plan.placements[0];
    expect(moved.placements[0]).toEqual(first);
    expect(moved.placements.some(b=>b.z===first.dz&&b.x===first.x&&b.y===first.y)).toBe(true);
    expect(out.plan.stacked).toBe(plan.stacked);
    expect(auditAccess(moved).valid).toBe(true);
  });
  it("does not touch other containers",()=>{
    const s=sheet(10), cfg={...settings,containerId:"20gp"};
    const plan=planManifest(s,cfg);
    expect(plan.result.loads.length).toBeGreaterThan(1);
    const out=reflowManifest({sheet:s,settings:cfg,plan,request:{...request,selected:1,locked:0,spacing:0,reserve:0}});
    expect(out.status).toBe("ok");
    if(out.status!=="ok")return;
    expect(out.plan.result.loads[0]).toBe(plan.result.loads[0]);
    expect(out.plan.counts).toEqual(plan.counts);
  });
  it("reports incompatible locked prefixes and impossible searches without applying them",()=>{
    const s=sheet(),plan=planManifest(s,settings);
    const run=(r:Partial<SiteRequest>,p:ManifestPlan=plan)=>reflowManifest({sheet:s,settings,plan:p,request:{...request,...r}});
    expect(run({locked:999}).status).toBe("invalid");
    expect(run({locked:1.5}).status).toBe("invalid");
    expect(run({spacing:-1}).status).toBe("invalid");
    expect(run({reserve:Infinity}).status).toBe("invalid");
    expect(run({padding:-2}).status).toBe("invalid");
    expect(run({reserve:12000}).status).toBe("fixed");
    expect(run({locked:0,reserve:12000}).status).toBe("fit");
    expect(run({locked:8,spacing:0,reserve:0}).status).toBe("same");
  });
});
describe("field checks and measured envelopes",()=>{
  it("aggregates one load per original footprint while keeping stop sequence",()=>{
    const plan=dock(b("A",0,0),b("B",0,0,500),b("C",1200,0));
    plan.delivery={A:{stop:3,customer:"",destination:""},B:{stop:2,customer:"",destination:""}};
    expect(fieldStacks(plan).map(c=>[c.height,c.total,c.massPerArea])).toEqual([[1000,1200,1200],[500,600,600]]);
    expect(fieldSteps(plan,["C","B","A"]).map(r=>[r.load,r.unload,r.stop])).toEqual([[3,1,0],[2,2,2],[1,3,3]]);
    expect(()=>fieldSteps(plan,["A","B","A"])).toThrow();
    expect(()=>fieldStacks(dock(b("A",0,0,20)))).toThrow();
  });
  it("does not release space for undersized measurements or distort the nominal stack",()=>{
    const plan=dock(b("A",0,0),b("B",0,0,500),b("C",1200,0));
    const m={id:"A",dx:900,dy:1100,dz:1100};
    const physical=fieldGeometry(plan,[m]);
    expect(physical.placements[0]).toMatchObject({dx:1000,dy:1100,dz:500});
    expect(physical.placements[1]).toMatchObject({dx:1000,dy:1100,dz:600,z:500});
    expect(plan.placements[1]).toMatchObject({dx:1000,dy:1000,dz:500});
    expect(()=>fieldGeometry(plan,[m,m])).toThrow();
    expect(()=>fieldGeometry(plan,[{...m,id:"B"}])).toThrow();
    expect(()=>fieldGeometry(plan,[{...m,dy:Number.NaN}])).toThrow();
    expect(fieldPath(physical,["C","B","A"])).toBe(true);
    expect(fieldPath(physical,["B","A","C"])).toBe(false);
    expect(fieldPath(physical,["C","A","B"])).toBe(false);
    expect(fieldPath(fieldGeometry(plan,[{...m,dx:1300}]),["C","B","A"])).toBe(false);
  });
  it("refuses changing locked units and applies measured dimensions to unlocked floor columns only",()=>{
    const s=sheet(),plan=planManifest(s,settings),initial=plan.result.loads[0].plan;
    const run=(m:SiteMeasure)=>reflowManifest({sheet:s,settings,plan,request:{...request,measure:m}});
    const m={id:initial.placements[1].id,dx:1050,dy:1010,dz:550};
    expect(run({...m,id:initial.placements[0].id}).status).toBe("invalid");
    expect(run({...m,dz:0}).status).toBe("invalid");
    expect(run({...m,dz:3000}).status).toBe("fit");
    expect(run({...m,dy:3000}).status).toBe("fit");
    const out=run(m);
    expect(out.status).toBe("ok");
    if(out.status!=="ok")return;
    const revised=out.plan.result.loads[0].plan;
    expect(revised.placements[0]).toEqual(initial.placements[0]);
    expect(revised.placements.find(b=>b.id===m.id)?.dx).toBe(1000);
    expect(out.plan.siteMeasured?.[0]).toEqual([m]);
    const actual=fieldGeometry(revised,[m]);
    expect(actual.placements.find(b=>b.id===m.id)?.dx).toBe(1050);
    expect(fieldPath(actual,out.plan.unload[0])).toBe(true);
    expect(out.plan.counts).toEqual(plan.counts);
    expect(reflowManifest({plan:out.plan,settings,sheet:s,request:{...request,reserve:12000}}).status).toBe("fixed");
  });
  it("enforces custom headroom and minimum gap while preserving automatic policy",()=>{
    const s=sheet(), cfg={...settings,stackMode:"auto" as const,cargoGap:30,minHeadroom:300};
    const plan=planManifest(s,cfg);
    const run=(r:Partial<SiteRequest>)=>reflowManifest({sheet:s,settings:cfg,plan,request:{...request,...r}});
    expect(run({spacing:29}).status).toBe("invalid");
    const base=plan.result.loads[0].plan.placements.find((b,i)=>!b.z&&i>0)!;
    expect(run({measure:{id:base.id,dx:1000,dy:1000,dz:spec.doorHeight-299}}).status).toBe("fit");
    const revised=run({spacing:50});
    expect(revised.status).toBe("ok");
    if(revised.status==="ok"){
      expect(revised.plan.automatic?.gap).toBeGreaterThanOrEqual(50);
      expect(revised.plan.automatic?.onPallets).toBe(0);
      expect(revised.plan.automatic?.lightLimitKg).toBe(plan.automatic?.lightLimitKg);
    }
  });
  it("keeps a typed gap outside automatic mode when a unit is locked",()=>{
    const s=sheet(),cfg={...settings,cargoGap:50};
    const plan=planManifest(s,cfg);
    expect(reflowManifest({sheet:s,settings:cfg,plan,request:{...request,spacing:49}}).status).toBe("invalid");
    expect(reflowManifest({sheet:s,settings:cfg,plan,request:{...request,spacing:55}}).status).not.toBe("invalid");
  });
  it("invalidates stale photos and operation marks after movement, changed envelopes or reordered stops",()=>{
    const s=sheet(),plan=planManifest(s,settings);
    const [a,b]=plan.result.loads[0].plan.placements;
    const mark={load:true,photos:{load:"local-only"}};
    const saved={[a.id]:mark,[b.id]:mark};
    expect(retainFieldChecks(plan,plan,0,saved)).toEqual(saved);
    const after=structuredClone(plan);
    after.result.loads[0].plan.placements[0].y+=10;
    expect(retainFieldChecks(plan,after,0,saved)).toEqual({[b.id]:mark});
    const measured={...plan,siteMeasured:{0:[{id:a.id,dx:a.dx+15,dy:a.dy,dz:a.dz}]}};
    expect(retainFieldChecks(plan,measured,0,saved)).toEqual({[b.id]:mark});
    const reversed=structuredClone(plan);
    reversed.unload[0].reverse();
    expect(retainFieldChecks(plan,reversed,0,saved)).toEqual({});
  });
  it("supplies every on-site message and localized error across all supported languages",()=>{
    const languages=["zh","zh-TW","en","de","fr","es","pt","ja","ko","ar","ru","it","pl","nl"] as const;
    for(const lang of languages){
      const trial=Object.values(batchCopy(lang));
      expect(trial).toHaveLength(7);
      expect(trial.every(label=>label.trim().length>0)).toBe(true);
      if(!["zh","zh-TW","ja"].includes(lang))expect(trial.join(" ")).not.toMatch(/\p{Script=Han}/u);
      const messages=Object.values(siteCopy(lang));
      expect(messages).toHaveLength(88);
      expect(messages.every(x=>x.trim()&&!x.includes("undefined"))).toBe(true);
      if(!["zh","zh-TW","ja"].includes(lang))expect(messages.join(" ")).not.toMatch(/\p{Script=Han}/u);
      if(lang!=="en")expect(siteCopy(lang).scope).not.toEqual(siteCopy("en").scope);
    }
  });
});

describe("equipment-aware sequence and fleet trial",()=>{
  const machine={all:false,palletIds:["A"],forklift:{...sample,truckWidth:1200,forkLength:900}};
  const cargo=b("A",500,180),other=b("X",2000,1210);
  const load=dock(other,cargo);
  const order=["A","X"];
  it("separates an avoidable obstruction from a reach warning on the same move",()=>{
    expect(forkSummary(load,order,machine)).toMatchObject({flagged:2,short:2,corridor:2});
    const next=travelOrder(load,order,machine,0)!;
    expect(next.placements).toEqual([cargo,other]);
    expect(next.unload).toEqual(["X","A"]);
    expect(forkSummary({...load,placements:next.placements},next.unload,machine))
      .toMatchObject({flagged:2,short:2,corridor:0});
    expect(load.placements).toEqual([other,cargo]);
  });
  it("never bypasses locked positions, earlier stops or supporting cargo",()=>{
    const fixed=travelOrder(load,order,machine,1)!;
    expect(fixed.placements[0]).toBe(other);
    expect(forkSummary({...load,placements:fixed.placements},fixed.unload,machine).corridor).toBe(1);
    const stops={...load,delivery:{A:{stop:1,customer:"",destination:""},X:{stop:2,customer:"",destination:""}}};
    const next=travelOrder(stops,order,machine,0)!;
    expect(next.unload).toEqual(order);
    expect(forkSummary({...stops,placements:next.placements},next.unload,machine).corridor).toBe(1);
    const upper=b("B",500,180,500);
    const stacked=travelOrder(dock(cargo,upper),["A","B"],options,0)!;
    expect(stacked.unload).toEqual(["B","A"]);
    expect(stacked.placements).toEqual([cargo,upper]);
  });
  it("fits three narrow pallets between cartons without reducing the door reserve",()=>{
    // The skyline and lane heuristics alone leave one pallet against a wall.
    const sizes=[[1100,700],[1100,800],[1100,600],[1100,300],[1200,300],[1400,400],[700,300],[900,500],[1300,400]];
    const rows=sizes.map(([length,width],i)=>({
      row:i+5,cartons:1,pallets:i<3?1:0,gross:100,net:100,tare:0,volume:length*width/1e6,part:"1/1",uncertainPart:false,
      product:{...SAMPLE_PRODUCTS[0],id:"a"+i,sku:"a"+i,name:"Item "+i,length,width,height:1000,weight:100,quantity:1,
        rotationPolicy:"upright" as const,orderLine:{customer:"",destination:"",orderReference:"D",batch:"",lineReference:String(i),stop:1}}
    }));
    const source:ManifestSheet={name:"S",rows,totals:{cartons:9,pallets:3,loose:6,units:9,gross:900,net:900,
      volume:rows.reduce((sum,r)=>sum+r.volume,0),tare:0}};
    const cfg={...settings,containerId:"20gp",limit:1,stops:{},keepKits:false,stackMode:"auto" as const,cargoGap:40};
    const plan=planManifest(source,cfg);
    const truck={all:false,palletIds:["a0","a1","a2"],forklift:{...sample,forkLength:1100,forkSpan:500}};
    const params={plan,sheet:source,settings:cfg,margins:{},machine:truck};
    const result=reflowBatch(params);
    expect(result.status).toBe("ok");
    if(result.status!=="ok")return;
    expect(result.after).toMatchObject({units:3,flagged:0});
    expect(result.after.depth).toBeGreaterThanOrEqual(1574);
    expect(result.plan.counts).toEqual(plan.counts);
    const load=result.plan.result.loads[0].plan;
    expect(fieldPath(load,result.plan.unload[0])).toBe(true);
    expect(forkSummary(load,result.plan.unload[0],truck)).toMatchObject({moves:6,corridor:0,wall:0});
    const retry=reflowBatch(params);
    expect(retry.status==="ok"&&retry.plan.result.loads[0].plan.placements).toEqual(load.placements);
  });
  it("preserves whole stacks, padded footprints and locked columns in sequence trials",()=>{
    const lower={...b("A",0,25),dy:600},upper={...lower,id:"A2",z:500};
    const columns=[lower,{...b("B",0,685),dy:500},{...b("C",0,1245),dy:400}].map(base=>({
      base:{...base,x:base.x-10,y:base.y-10,dx:base.dx+20,dy:base.dy+20},
      stack:base===lower?[lower,upper]:[base],pad:10,fixed:false,
    }));
    const trial=()=>[...sequenceTrials(columns,5,2325,40,machine)];
    const candidates=trial();
    expect(candidates.length).toBeGreaterThan(0);
    for(const [a,top,b,c] of candidates){
      expect(top).toMatchObject({id:"A2",x:a.x,y:a.y,z:500});
      for(const [left,right] of [[a,b],[b,c],[a,c]]){
        expect(Math.max(left.y-right.y-right.dy,right.y-left.y-left.dy)).toBeGreaterThanOrEqual(60);
      }
    }
    expect(lower.y).toBe(25);
    columns[1].fixed=true;
    expect(trial()).toHaveLength(0);
  });
  it("counts affected units once, validates the batch, and keeps order quantities and cargo gaps",()=>{
    const source=sheet(10),cfg={...settings,containerId:"20gp",cargoGap:40,stackMode:"auto" as const};
    const plan=planManifest(source,cfg);
    const baseline=structuredClone(plan);
    const params={plan,sheet:source,settings:cfg,margins:{},machine:{...options,forklift:{...sample,forkLength:100}}};
    const result=reflowBatch(params);
    expect(result.status).toBe("ok");
    if(result.status!=="ok")return;
    expect(plan).toEqual(baseline);
    expect(result.plan.counts).toEqual(plan.counts);
    expect(result.before.counts.short).toBe(20);
    expect(result.after.counts.short).toBe(20);
    expect(result.plan.automatic?.gap).toBeGreaterThanOrEqual(40);
    expect(result.after.depth).toBeGreaterThanOrEqual(result.before.depth);
    for(const [i,l] of result.plan.result.loads.entries()){
      expect(l.plan.placements.map(p=>p.id).sort()).toEqual(plan.result.loads[i].plan.placements.map(p=>p.id).sort());
      expect(fieldPath(l.plan,result.plan.unload[i])).toBe(true);
    }
    expect(reflowBatch({...params,margins:{0:{reserve:20000,spacing:40}}}).status).toBe("fit");
    expect(reflowBatch({...params,machine:{...options,forklift:{...sample,payload:NaN}}}).status).toBe("invalid");
  });
});

describe("forklift aisle refinements",()=>{
  const fixedAxis={all:false,palletIds:["A"],forklift:sample};
  it("reassigns a narrow pallet away from the jamb, retaining its stack, padding and door reserve",()=>{
    const low={...b("A",20,25),dx:1200,dy:600,weight:750};
    const high={...low,id:"upper",z:500};
    const loose=[{...b("B",20,685),dy:800},{...b("C",20,1545),dy:500}];
    const columns=[low,...loose].map(base=>({
      base:{...base,x:base.x-10,y:base.y-10,dx:base.dx+20,dy:base.dy+20},
      stack:base===low?[low,high]:[base],fixed:false,pad:10
    }));
    const list=()=>[...aisleTrials(columns,5,2325,40,fixedAxis,15,2315)];
    const candidates=list();
    expect(candidates.length).toBeGreaterThan(0);
    expect(list()).toEqual(candidates);
    for(const [base,top,left,right] of candidates){
      expect(base.x).toBe(low.x);
      expect(top).toMatchObject({x:base.x,y:base.y,z:500});
      const order=[base,left,right].sort((a,b)=>a.y-b.y);
      for(let i=1;i<order.length;i++)expect(order[i].y-order[i-1].y-order[i-1].dy).toBeGreaterThanOrEqual(60);
      const p=dock(base,top,left,right);
      const summary=forkSummary(p,["upper","A","B","C"],fixedAxis);
      expect(summary).toMatchObject({wall:0,capacity:4,span:4,short:4});
    }
    expect([...aisleTrials(columns,5,2325,40,{...fixedAxis,forklift:{...sample,sideShift:100}},15,2315)]).toHaveLength(0);
    columns[1].fixed=true;
    expect(list()).toHaveLength(0);
  });
  it("keeps at least one warning when three pallet centres cannot fit in the available truck travel",()=>{
    // The two centre intervals total at least 2 * (630 + 40) = 1340.
    // A 1000 mm truck has only 1320 mm across this opening after clearance.
    const columns=[0,1,2].map(i=>{
      const base={...b(String(i),20,25+670*i),dy:630};
      return {base,stack:[base],fixed:false,pad:0};
    });
    const candidates=[...aisleTrials(columns,5,2325,40,options,25,2305)];
    expect(candidates.length).toBeGreaterThan(0);
    const counts=candidates.map(boxes=>forkSummary(dock(...boxes),["0","1","2"],options).wall);
    expect(Math.min(...counts)).toBe(2);
    const polish={start:20,end:1020,preferred:1020,refine:true};
    const revised=[...sequenceTrials(columns,5,2325,40,options,polish)];
    expect(revised.length).toBeGreaterThan(0);
    for(const boxes of revised){
      expect(boxes.every(b=>b.x===20&&b.dx===1000)).toBe(true);
      expect(forkSummary(dock(...boxes),["0","1","2"],options).wall).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("loaded constant-radius turns",()=>{
  const long={...b("A",100,250),dx:2750,dy:730,weight:835};
  const p=dock(long);
  const f={...catalogTrial,axleRadius:880,axleOffset:395};
  it("keeps partial and impossible axle measurements out of the model",()=>{
    for(const k of turnFields){
      expect(hasMachine({...f,[k]:undefined})).toBe(false);
      expect(hasMachine({...f,[k]:NaN})).toBe(false);
      expect(hasMachine({...f,[k]:-1})).toBe(false);
    }
    expect(hasMachine({...f,axleOffset:f.truckLength+1})).toBe(false);
    expect(hasMachine({...sample,centerLimit:0})).toBe(false);
    expect(hasMachine({...sample,centerLimit:500})).toBe(true);
    expect(quarterTurn(p,long,sample,0,sample.forkLength)).toBeUndefined();
  });
  it("keeps the stated capacity independent of the centre limit and both turns",()=>{
    const opts={...options,forklift:{...f,yardWidth:400,yardDepth:400}};
    for(const phase of ["load","unload"] as const){
      expect(forkReplay(p,["A"],phase,opts)[0].issues).toEqual(expect.arrayContaining(["short","capacity","center","sweep"]));
      const forklift={...opts.forklift,centerLimit:long.dx/2,payload:long.weight,yardWidth:18000,yardDepth:20000};
      expect(forkReplay(p,["A"],phase,{...opts,forklift})[0].issues).toEqual(["short"]);
    }
  });
  it("checks the entire sweep including protruding forks, side-shift and the inside of an arc",()=>{
    const turn=quarterTurn(p,long,f,140,2880)!;
    for(const [i,route] of turn.candidates.entries()){
      const first=turnPose(turn,i,0),last=turnPose(turn,i,1);
      expect(first.x).toBe(route.pivotX);
      expect(first.y).toBeCloseTo(turn.y);
      expect(last.x).toBeCloseTo(route.pivotX+f.axleRadius);
      expect(last.y).toBeCloseTo(route.pivotY);
      let min=Infinity,max=-Infinity,width=0,ends=0;
      for(let step=0;step<=1200;step++){
        const t=turnPose(turn,i,step/1200);
        for(const part of turn.parts)for(const u of [part.x,part.x+part.w])for(const v of [part.y,part.y+part.h]){
          const x=t.x+u*Math.cos(t.angle)-v*Math.sin(t.angle);
          const y=t.y+u*Math.sin(t.angle)+v*Math.cos(t.angle);
          min=Math.min(min,x);max=Math.max(max,x);
          width=Math.max(width,Math.abs(y));
          if(step===0||step===1200)ends=Math.max(ends,x);
        }
      }
      expect(min).toBeCloseTo(p.clearance,2);
      expect(width+p.clearance).toBeCloseTo(route.width/2,2);
      expect(max+p.clearance).toBeCloseTo(route.depth,2);
      expect(max).toBeGreaterThan(ends+1);
    }
  });
  it("distinguishes a single available approach from a blocked yard",()=>{
    const turn=quarterTurn(p,long,f,0,f.forkLength)!;
    const [small,big]=turn.candidates.map(r=>r.width).sort((x,y)=>x-y);
    expect(big).toBeGreaterThan(small+1);
    const forklift={...f,yardDepth:20000,yardWidth:small};
    expect(forkReplay(p,["A"],"load",{...options,forklift})[0].issues).not.toContain("sweep");
    expect(forkReplay(p,["A"],"load",{...options,forklift:{...forklift,yardWidth:small-.001}})[0].issues).toContain("sweep");
  });
});

it("compares compact and standard trucks without substituting the nominal capacity or Wa into a loaded turn",()=>{
  for(const example of Object.values(truckExamples)){
    expect(example.trial).toMatchObject(example.spec);
    expect(example.trial.payload).toBe(600);
    expect(example.trial.payload).toBeLessThan(example.reference.kg);
    expect(example.trial.axleRadius).not.toBe(example.reference.wa);
    expect(example.trial.turnRadius).not.toBe(example.reference.wa);
  }
  expect(truckExamples.still.trial.truckWidth).toBe(990);
  expect(truckExamples.linde.trial.truckWidth).toBe(1086);
});
