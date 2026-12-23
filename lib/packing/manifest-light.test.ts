import {recoverKits,type Bundle} from "./manifest-search";
import {manifestEnvelope,footprintMetrics,manifestMm} from "./manifest-envelope";
import {canTurnLoose} from "./manifest-cover";
import { describe, expect, it } from "vitest";
import type { ManifestRow, ManifestSheet } from "./business-manifest";
import { manifestDoorLimit, planManifest, planManifestDraft, prepareManifest, type ManifestSettings } from "./manifest-fleet";
import { DEFAULT_CARGO_GAP, DEFAULT_LIGHT_LIMIT_KG, lightRule } from "./manifest-light";
import { manifestClearances } from "./manifest-clearances";
import { summarizeManifest } from "./manifest-comparison";

const options:ManifestSettings={containerId:"20gp",limit:1,clearance:10,stops:{},stackMode:"auto"};

// Each two-part kit has one indivisible pallet holding two pieces, and two
// loose cartons. A vehicle fits a pallet and one column, never three bases.
function example(copies=1,kg=7,edge=2800):ManifestSheet{
  const rows=[1,2].map((i):ManifestRow=>{
    const pallets=i===1?copies:0,cartons=copies*2,quantity=pallets||cartons;
    const weight=pallets?30:kg,volume=edge*2100*500*quantity/1e9;
    return {row:i,part:i+"/2",cartons,pallets,gross:weight*quantity,net:weight*quantity,
      volume,tare:0,uncertainPart:false,stackingUnspecified:true,product:{
        id:"row"+i,sku:"class-"+i,name:"Example kit",quantity,length:edge,width:2100,height:500,
        weight,priority:50,color:"#123456",rotationPolicy:"fixed",cargoType:pallets?"pallet":"carton",
        stackable:false,bottomOnly:true,maxStackLayers:1,minimumSupportRatio:1,mustLoad:true,
        orderLine:{orderReference:"PO",lineReference:String(i),batch:"",customer:"",destination:"",stop:0}
      }};
  });
  const gross=copies*(30+kg*2);
  return {name:"example",rows,totals:{cartons:4*copies,units:3*copies,pallets:copies,loose:copies*2,
    gross,net:gross,volume:rows[0].volume+rows[1].volume,tare:0}};
}

describe("automatic manifest / light loose cartons",()=>{
  it("keeps reservations intact, gives the base precedence and unloads in the opposite order",()=>{
    const sheet=example(),original=structuredClone(sheet);
    const log:number[]=[];
    const r=planManifest(sheet,options,n=>log.push(n));
    expect(sheet).toEqual(original);
    expect(r.result.complete).toBe(true);
    expect(r.counts[0][0].sets).toBe(2);
    expect(r.automatic).toMatchObject({lightLimitKg:7,topKg:7,onPallets:0,turns:0,layers:{1:1,2:2}});
    expect(r.automatic!.gap).toBeGreaterThanOrEqual(DEFAULT_CARGO_GAP);
    expect(r.review).toMatchObject({pathIssues:0,pathUnverified:0});
    const plan=r.result.loads[0].plan;
    expect(plan.metrics.grossWeight).toBe(sheet.totals.gross);
    const [bottom,top]=plan.placements.filter(b=>b.productId==="row2");
    expect(bottom.z).toBe(0);
    expect(top).toMatchObject({x:bottom.x,y:bottom.y,z:bottom.dz,weight:7,dx:2800,dy:2100,dz:500});
    expect(plan.placements.find(b=>b.productId==="row1")!.z).toBe(0);
    expect(r.unload[0].indexOf(top.id)).toBeLessThan(r.unload[0].indexOf(bottom.id));
    expect(log).toEqual(log.slice().sort((a,b)=>a-b));
    expect(log.at(-1)).toBe(100);
    expect(planManifest(sheet,{...options,stackMode:undefined}).stacked).toBe(0);
  });

  it("uses deterministic physical placements, per-vehicle kit counts, and true dimensions in a dense fleet",()=>{
    const sheet=example(2,6,2600);
    const s={...options,limit:2,cargoGap:75};
    const r=planManifest(sheet,s);
    expect(r.result.complete).toBe(true);
    expect(r.counts.map(cs=>cs[0].sets)).toEqual([2,2]);
    expect(r.stacked).toBe(2);
    for(const {plan} of r.result.loads){
      expect(manifestClearances(plan).spacing).toBeGreaterThanOrEqual(75);
      expect(plan.placements.every(b=>b.dx===2600&&b.dy===2100)).toBe(true);
    }
    const repeat=planManifest(sheet,s);
    expect(repeat.result.loads.map(l=>l.plan.placements)).toEqual(r.result.loads.map(l=>l.plan.placements));
  });

  it("does not stack a sparse order when lifting provides no vehicle saving",()=>{
    const r=planManifest(example(1,4,1200),options);
    expect(r.result.complete).toBe(true);
    expect(r.stacked).toBe(0);
    expect(r.automatic!.layers).toEqual({1:1,2:1});
  });

  it("returns exposed cartons to a narrow empty strip without moving a pallet or losing work space",()=>{
    const sheet=example(2),[pallet,carton]=sheet.rows;
    Object.assign(pallet.product,{length:4400,width:2150,height:650,weight:210});
    Object.assign(pallet,{cartons:20,gross:420,net:420,volume:2*4400*2150*650/1e9});
    Object.assign(carton.product,{length:1340,width:250,height:200,quantity:20});
    Object.assign(carton,{cartons:20,gross:140,net:140,volume:20*1340*250*200/1e9});
    Object.assign(sheet.totals,{gross:560,net:560,cartons:40,units:22,loose:20,volume:pallet.volume+carton.volume});
    const r=planManifest(sheet,{...options,limit:2,cargoGap:40,minHeadroom:900});
    expect(r.result.complete).toBe(true);
    // At most eight bases fit in the residual strip. Exact occupancy depends
    // on centring the existing columns, which must remain in place.
    expect(r.stacked).toBeGreaterThanOrEqual(4);
    expect(r.stacked).toBeLessThanOrEqual(6);
    for(const {plan} of r.result.loads){
      const m=manifestClearances(plan);
      expect(plan.placements.filter(b=>b.z>0).length).toBeLessThanOrEqual(3);
      expect(m.spacing).toBeGreaterThanOrEqual(40);
      expect(m.headroom).toBe(plan.container.doorHeight-650);
    }
    expect(summarizeManifest(r).head).toBe(r.result.loads[0].plan.container.doorHeight-650);
  });

  it.each([
    {lightLimitKg:0},{lightLimitKg:6.9999},{cargoGap:500},
    {stacking:{2:{layers:1,topKg:99}}},{stacking:{2:{layers:2,topKg:0}}},
    {stacking:{2:{layers:2,topKg:6.9999}}}
  ])("does not override an explicit limit or quietly split a kit, %o",limit=>{
    const r=planManifest(example(),{...options,...limit});
    expect(r.result.complete).toBe(false);
    expect(r.stacked).toBe(0);
    expect(r.result.remaining.map(p=>p.quantity)).toEqual([1,2]);
  });

  it("defaults to light units only and allows an explicit change of mass limit",()=>{
    const sheet=example(1,DEFAULT_LIGHT_LIMIT_KG+1);
    expect(planManifest(sheet,options).result.complete).toBe(false);
    const r=planManifest(sheet,{...options,lightLimitKg:DEFAULT_LIGHT_LIMIT_KG+1,
      stacking:{1:{layers:2,topKg:200},2:{layers:2,topKg:DEFAULT_LIGHT_LIMIT_KG+1}}});
    expect(r.result.complete).toBe(true);
    expect(r.automatic).toMatchObject({onPallets:0,layers:{1:1,2:2},topKg:DEFAULT_LIGHT_LIMIT_KG+1});
  });

  it("never lifts a pallet, including one lighter than the loose cartons",()=>{
    const sheet=example(2);
    const p=sheet.rows[0].product;
    p.weight=1;
    const prep=prepareManifest(sheet,{...options,lightLimitKg:100,stacking:{1:{layers:9,topKg:100}}});
    expect(prep.products[0]).toMatchObject({stackable:false,bottomOnly:true,maxStackLayers:1});
  });

  it("uses the lowest applicable certificate, allowed upper SKU and explicit floor-only rules",()=>{
    const row=example().rows[1];
    const settings={...options,stacking:{2:{layers:5,topKg:70}}};
    expect(lightRule(row,options,7).declaredStacking).toBe(true);
    expect(lightRule(row,settings,7)).toMatchObject({stackable:true,maxStackLayers:2,declaredStacking:false});
    row.product.maxTopLoadKg=10;
    row.product.topLoadByVerticalAxis={height:6};
    expect(lightRule(row,settings,7)).toMatchObject({stackable:false,maxTopLoadKg:6});
    row.product.topLoadByVerticalAxis={height:12};
    row.product.allowedAboveSkus=["different"];
    expect(lightRule(row,settings,7).stackable).toBe(false);
    row.product.allowedAboveSkus=[row.product.sku];
    expect(lightRule(row,settings,7)).toMatchObject({stackable:true,maxTopLoadKg:10});
    row.stackingUnspecified=false;
    expect(lightRule(row,settings,7).stackable).toBe(false);
  });

  it("honours door height, conflicting kit stops and explicit multi-stop unloading",()=>{
    const sheet=example();
    sheet.rows[1].product.height=1300;
    expect(planManifest(sheet,options).result.complete).toBe(false);
    expect(()=>planManifest(example(),{...options,stops:{1:1,2:2}})).toThrow("kit stops");
    const r=planManifest(example(),{...options,keepKits:false,stops:{1:2,2:1}});
    const p=r.result.loads[0].plan;
    expect(r.result.complete).toBe(true);
    expect(r.review).toMatchObject({unassigned:0,pathIssues:0});
    expect(r.unload[0].at(-1)).toBe(p.placements.find(b=>b.productId==="row1")!.id);
  });

  it("only relaxes the default working gap and never relaxes an entered gap",()=>{
    const sheet=example(1,7,2930);
    const auto=planManifest(sheet,options);
    expect(auto.result.complete).toBe(true);
    expect(auto.automatic!.gap).toBeLessThan(DEFAULT_CARGO_GAP);
    expect(planManifest(sheet,{...options,cargoGap:DEFAULT_CARGO_GAP}).result.complete).toBe(false);
  });

  it("does not double-count headroom and keeps measured dimensions for a printable result",()=>{
    const sheet=example();
    const container=planManifest(sheet,options).result.loads[0].plan.container;
    const headroom=Math.min(container.height,container.doorHeight)-1000;
    const s={...options,minHeadroom:headroom};
    expect(manifestDoorLimit(container,s)).toBe(1000);
    const exact=planManifest(sheet,s);
    expect(exact.result.complete).toBe(true);
    expect(exact.result.loads[0].plan.container).toEqual(container);
    expect(planManifest(sheet,{...s,minHeadroom:headroom+1}).result.complete).toBe(false);
    for(const stackMode of ["auto","loose","double","height",undefined] as const){
      const over=planManifest(sheet,{...options,stackMode,minHeadroom:container.doorHeight+1});
      expect(over.result.complete).toBe(false);
      expect(over.result.loads).toHaveLength(0);
    }
  });

  it("applies no-pallet-stacking across manual and automatic modes",()=>{
    for(const stackMode of ["auto","loose","double","height",undefined] as const){
      const s={...options,stackMode,allowPalletStack:false,stacking:{1:{layers:2,topKg:100}}};
      expect(prepareManifest(example(2),s).products[0].stackable).toBe(false);
      const enabled={...s,allowPalletStack:true};
      // An old row override must never lift a pallet in the floor-pallet-only
      // presets, even when the global switch was on for an earlier trial.
      expect(prepareManifest(example(2),enabled).products[0].stackable).toBe(stackMode!=="auto"&&stackMode!=="loose");
      if(stackMode==="loose"){
        const {allowPalletStack:permission,...legacy}=enabled;
        expect(permission).toBe(true);
        expect(prepareManifest(example(2),legacy).products[0]).toMatchObject({stackable:false,bottomOnly:true,maxStackLayers:1,maxTopLoadKg:0});
      }
    }
  });

  it("checks a fast conservative checkpoint without using a second pass or mutating the final plan",()=>{
    const sheet=example(),s={...options,limit:2,keepKits:false,allowSmallTail:true};
    const r=planManifestDraft(sheet,s);
    expect(r.result.complete).toBe(true);
    expect(r.stacked).toBe(0);
    expect(r.trials).toBe(1);
    expect(r.automatic!.layers).toEqual({1:1,2:1});
    expect(r.review).toMatchObject({pathIssues:0,pathUnverified:0});
    expect(planManifestDraft(sheet,options).result.complete).toBe(false);
    expect(planManifest(sheet,options).result.complete).toBe(true);
    const tooTall=planManifestDraft(sheet,{...s,minHeadroom:10000});
    expect(tooTall.result.loads).toHaveLength(0);
  });

  it.each([{minHeadroom:-1},{minHeadroom:1e6+1},{minHeadroom:NaN},
    {cargoGap:-1},{cargoGap:501},{cargoGap:NaN},{lightLimitKg:-.1},{lightLimitKg:Infinity},
    {lightLimitKg:1000001},{stacking:{2:{layers:2,topKg:NaN}}},{stacking:{2:{layers:2.1,topKg:10}}}])
  ("rejects invalid handling restrictions, %o",invalid=>{
    expect(()=>planManifest(example(),{...options,...invalid})).toThrow();
  });
});

describe("sheet allowances and handling constraints",()=>{
  it("keeps the sheet, units, weights and already measured pallets intact",()=>{
    const input=example();
    const original=structuredClone(input);
    expect(manifestEnvelope(input,0)).toBe(input);
    expect(()=>manifestEnvelope(input,-1)).toThrow();
    const sheet=manifestEnvelope(input,1.5);
    expect(input).toEqual(original);
    expect(sheet.rows[0]).toBe(input.rows[0]);
    expect(sheet.rows[1].product).toMatchObject({length:2842,width:2131.5,height:507.5,weight:7,quantity:2});
    expect(sheet.totals).toEqual({...input.totals,volume:input.rows[0].volume+2842*2131.5*507.5*2/1e9});
    const plan=planManifest(sheet,options).result.loads[0].plan;
    const metrics=footprintMetrics(plan);
    const c=plan.container;
    expect(metrics.floor).toBeCloseTo((2800*2100+2842*2131.5)/((c.length-20)*(c.width-20)));
    expect(metrics.volume).toBeCloseTo(sheet.totals.volume*1e9/(c.length*c.width*c.height));
    expect(metrics.end).toBe(c.length-20-Math.max(...plan.placements.map(b=>b.x+b.dx)));
  });
  it("excludes pallets, fixed and restricted cargo from turning a column",()=>{
    const [pallet,carton]=example().rows;
    expect(canTurnLoose({...pallet.product,rotationPolicy:"any"})).toBe(false);
    expect(canTurnLoose(carton.product)).toBe(false);
    expect(canTurnLoose({...carton.product,rotationPolicy:"upright",allowedOrientations:["LWH"]})).toBe(false);
    expect(canTurnLoose({...carton.product,rotationPolicy:"upright",allowedOrientations:["LWH","WLH"]})).toBe(true);
  });
  it("removes arithmetic noise from millimetres in the export only",()=>{
    expect(manifestMm(39.99999999999909)).toBe(40);
    expect(manifestMm(39.999999)).toBe(39.999999);
    expect(manifestMm(22.123456789)).toBe(22.123456789);
  });
});

describe("complete-set fallback",()=>{
  it("varies handling order only, never dropping a member or bypassing a limit",()=>{
    const kit=example();
    const c=planManifest(kit,options).result.loads[0].plan.container;
    const bundle:Bundle={id:1,sets:1,cartons:3,stop:2,lines:kit.rows.map((r,i)=>({
      product:{...r.product,weight:12,length:1600,width:1050},units:i+1
    }))};
    const source={unplaced:[bundle],loads:[],moved:0};
    expect(recoverKits(source,c,10,0)).toBe(source);
    expect(recoverKits(source,{...c,maxWeight:35},10,1).loads).toHaveLength(0);
    const result=recoverKits(source,c,10,1);
    expect(result.unplaced).toEqual([]);
    expect(result.loads[0].boxes).toHaveLength(3);
    expect(result.loads[0].bundles).toEqual([bundle]);
    expect(result.loads[0].boxes.every(b=>b.orientation==="LWH")).toBe(true);
    expect(source.unplaced).toHaveLength(1);
  });
});
