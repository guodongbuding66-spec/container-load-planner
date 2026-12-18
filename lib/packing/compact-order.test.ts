import {continuousRefill} from "./continuous-refill";
import {usablePatch} from "./usable-patch";
import {topTrial} from "./top-trial";
import {auditAccess} from "./access";
import {simulateSavedUnits} from "./saved-unit-trial";
import {trySavedPallet} from "./fleet-gap-units";
import {serializeWorkspaceBackup,parseWorkspaceBackup,restoreWorkspacePlans} from "./workspace-file";
import { describe,expect,it } from "vitest";
import { packLoadingWorkflow } from "./pack-loading";
import { reviewPlan } from "./plan-review";
import { scanTransportGaps } from "./transport-gaps";
import { auditPackingResult } from "./result-audit";
import { reviewPalletSpacing } from "./pallet-spacing";
import { combineStrategyResults, restorePackingSnapshot, searchFixedCargo } from "./engine";
import { DEFAULT_PALLET_BUILD } from "./loading-workflow";
import type { PackingRequest,ProductInput } from "./types";

function product(id:string, overrides:Partial<ProductInput>={}):ProductInput {
  return {id,sku:id,name:id,length:1200,width:800,height:100,weight:23,quantity:0,priority:100,
    rotationPolicy:"fixed",stackable:true,maxStackLayers:0,color:"#346789",...overrides};
}
function palletOrder(maxWeight=3950,maxPallets=14,fixed=108):PackingRequest{
  return {workflow:"palletized",mode:"mixed",strategy:"practical",clearance:0,practicalTargetUtilization:.95,
    container:{id:"sample",name:"Test",category:"container",length:6000,width:2400,height:2400,doorWidth:2400,doorHeight:2400,maxWeight},
    palletBuild:{...DEFAULT_PALLET_BUILD,config:{...DEFAULT_PALLET_BUILD.config,height:100,maxCargoHeight:1200,weight:24,layout:"long"},
      maxPallets,primaryRule:{maxPallets,cartonLimit:12}},
    products:[product("fixed",{quantity:fixed}),product("A",{setCode:"S",unitsPerSet:2,autoQuantity:true}),
      product("B",{setCode:"S",unitsPerSet:1,autoQuantity:true})]};
}
describe("complete kit compaction and remaining pallet space",()=>{
  it("finds a complete compact layout without an imported coordinate plan",()=>{
    const rows:[number,number,number,number,number,string][]=[
      [1810,530,150,24,50,"a"],[1230,560,310,35,50,"a"],[1870,380,190,34,50,"a"],
      [1270,550,250,39,50,"b"],[1850,550,170,31,50,"b"],[1270,660,110,21,50,"c"],[1540,660,110,29,30,"d"]];
    const products=rows.map(([length,width,height,weight,quantity,setCode],i)=>product("item"+i,{length,width,height,weight,quantity,
      setCode,unitsPerSet:1,rotationPolicy:"upright",minimumSupportRatio:1,mustLoad:true}));
    const plan=packLoadingWorkflow({mode:"mixed",workflow:"direct",strategy:"practical",clearance:10,practicalTargetUtilization:.935,
      container:{id:"x",name:"Test",length:12032,width:2350,height:2700,doorWidth:2340,doorHeight:2597,maxWeight:28600},products});
    expect(plan.metrics).toMatchObject({requestedCount:330,loadedCount:330,grossWeight:10070});
    expect(plan.validation.valid).toBe(true);
    expect(plan.summaries.map(s=>s.loaded)).toEqual(products.map(p=>p.quantity));
    const review=reviewPlan(plan,products);
    expect(review.transportGaps).toMatchObject({
      complete:true,largestInternalMm:0,floorSideMm:75,floorEndMm:101,
      largestSideMm:1615,largestEndMm:6371,longestEndAreaMm2:80850,longEndAreaMm2:1366100,
      supportReview:{spanning:14,unknown:299,peakKg:406},
    });
    expect(review.transportGaps!.supportReview!.examples.map(b=>b.supports).sort())
      .toEqual([...Array(5).fill(2),...Array(9).fill(4)]);
    const access=auditAccess(plan);
    expect(access.issues.every(i=>i.reason==="unassigned")).toBe(true);
    expect(access.order).toHaveLength(330);
    expect(review.checks.find(c=>c.id==="path")).toMatchObject({model:"straight-rear",state:"unverified"});
    expect(plan.placements.filter(b=>b.z===0)).toHaveLength(37);
    expect(Math.max(...plan.placements.map(b=>b.z+b.dz))).toBeLessThanOrEqual(2250);
    expect(review.checks.find(c=>c.id==="bearing")?.state).toBe("unverified");
    expect(review.transportGaps!.maxCumulativeMm).toBeLessThanOrEqual(80);
    expect(review.checks.find(c=>c.id==="securing")).toMatchObject({state:"fail",model:"blocking-wall-void"});
    const maximum=packLoadingWorkflow({mode:"mixed",workflow:"direct",strategy:"maximum",clearance:10,
      practicalTargetUtilization:.935,container:plan.container,products});
    const compared=combineStrategyResults(plan,maximum,"maximum");
    expect(compared.metrics.loadedCount).toBe(330);
    expect(compared.summaries.map(s=>s.loaded)).toEqual(products.map(p=>p.quantity));
    if(maximum.metrics.loadedCount<330)expect(compared.strategyComparison?.maximumUsesPracticalLowerBound).toBe(true);
    const input={workflow:"direct",mode:"mixed",strategy:"practical",container:plan.container,products,
      clearance:10,customContainers:[],practicalTargetPercent:93.5,lengthUnit:"mm",weightUnit:"kg",
      targetVolumePercent:100,targetWeightPercent:100} as const;
    const raw=serializeWorkspaceBackup({...input,customContainers:[]},plan.engineVersion,plan);
    const result=topTrial(raw);
    expect(result.options.map(o=>o.moves.length)).toEqual([1,2,2]);
    expect(result.options.map(o=>o.after.longEndAreaMm2)).toEqual([1192500,1018900,1018900]);
    expect(result.options.map(o=>o.unverified)).toEqual([6,12,12]);
    expect(result.minEdge).toBe(110);
    const end=result.before.examples.find(e=>e.kind==="container-end")!;
    const whole=continuousRefill({backup:raw,productId:products[5].id,gapId:"",limit:2});
    expect(whole.after).toMatchObject({count:332,weight:10112,internal:0,area:13661,bridges:15});
    expect(whole.unverified.length).toBe(21);
    expect(whole.increases[0].now).toBeCloseTo(267.59,2);
    const patch=continuousRefill({backup:raw,productId:products[5].id,gapId:end.id,limit:2});
    expect(patch.after).toMatchObject({count:332,internal:0,area:14321,bridges:16,longest:412.5});
    expect(patch.unverified.length).toBe(32);
    expect(patch.moves.map(m=>m.site.x)).toEqual([5651,6921]);
    expect(patch.moves[0].site.span).toBe(2540);
    const extra=parseWorkspaceBackup(patch.copy);
    expect(extra.products[5].quantity).toBe(52);
    const readBack=restoreWorkspacePlans(patch.copy,extra)!;
    expect(readBack.metrics.loadedCount).toBe(332);
    expect(JSON.parse(patch.copy).coordinatePlan.placements.map((b:{id:string})=>b.id))
      .toEqual(readBack.placements.map(b=>b.id));
    expect(readBack.placements.filter(b=>b.productId===products[5].id).map(b=>b.setNumber).sort((a,b)=>a!-b!))
      .toEqual(Array.from({length:52},(_,i)=>i+1));
    expect(products[5].quantity).toBe(50);
    expect(usablePatch(result,end)).toEqual([6361,495,60]);
    expect(usablePatch(result,{x:-10,y:40,dx:100,dy:100,dz:50})).toEqual([90,100,50]);
    expect(usablePatch({...result,usableLength:11912},end)).toEqual([6261,495,60]);
    const joint=result.options.find(o=>o.joint)!;
    expect(result.jointAttempts).toBeGreaterThan(0);
    expect(result.jointAttempts).toBeLessThanOrEqual(160);
    expect(joint.after.affectedCartons).toBe(170);
    expect(joint.z).toBeCloseTo(957.53,2);
    expect(new Set(joint.moves.map(m=>m.from[0])).size).toBe(2);
    expect(new Set(joint.moves.map(m=>m.base)).size).toBe(2);
    for(const m of joint.moves){
      expect(result.geometry[m.number-1].slice(0,3)).toEqual(m.from);
      expect(joint.geometry[m.newNumber-1].slice(0,3)).toEqual(m.to);
    }
    const layers=topTrial(raw,false,true);
    expect(layers.before).toMatchObject({wholeEndMm:3831,wholeSideMm:1315,reviewSideAreaMm2:9088400,wideSideAreaMm2:2217400});
    expect(layers.options.map(o=>o.after.reviewSideAreaMm2)).toEqual([8742500,9123800,9123800,10441400]);
    expect(layers.options.map(o=>o.after.wideSideAreaMm2)).toEqual([1957600,1957600,1957600,2893900]);
    expect(layers.options.map(o=>o.after.broadEndMm)).toEqual([2601,2601,3831,3831]);
    const endOption=layers.options[3];
    expect(endOption).toMatchObject({endComparison:true,unknown:299,bridges:14,after:{wholeEndMm:2001,broadSideMm:1315}});
    expect(endOption.moves.map(m=>m.number)).toEqual([313,309]);
    const broadPatch=endOption.after.examples.find(e=>e.kind==="container-end"&&e.distanceMm===3831);
    expect(broadPatch?.faceFraction).toBeCloseTo(615/660,6);
    expect(layers.layerAttempts).toBeGreaterThan(0);
    expect(layers.options.map(o=>o.unverified)).toEqual([30,30,24,12]);
    const best=layers.options[0];
    expect(layers.options[1]).toMatchObject({joint:true,after:{affectedCartons:169}});
    expect(layers.options[1].z).toBeCloseTo(956.60,2);
    expect(best).toMatchObject({joint:false,peak:406,bridges:15,unknown:300,unassigned:true,
      after:{wholeEndMm:2601,wholeSideMm:1175,largestSideMm:1175,largestEndMm:6371,largestInternalMm:0,longEndAreaMm2:1018900,affectedCartons:171}});
    expect(best.z).toBeCloseTo(958.17,2);
    expect(best.moves.filter(m=>m.bases.length===2)).toHaveLength(1);
    for(const o of layers.options){
      const next=restoreWorkspacePlans(o.copy,parseWorkspaceBackup(o.copy))!;
      expect(next.validation.valid).toBe(true);
      expect(next.metrics).toMatchObject({requestedCount:330,loadedCount:330,grossWeight:10070});
      expect(auditAccess(next).valid).toBe(true);
      expect(JSON.parse(o.copy).coordinatePlan.placements.map((b:{id:string})=>b.id)).toEqual(next.placements.map(b=>b.id));
      for(const m of o.moves){
        expect(m.bases.reduce((n,b)=>n+b.percent,0)).toBeCloseTo(100);
        expect(next.placements[m.newNumber-1].id).toBe(plan.placements[m.number-1].id);
      }
    }
    const lockedPair=JSON.parse(raw);
    lockedPair.coordinatePlan.placements.find((b:{id:string})=>b.id===plan.placements[best.moves[2].number-1].id).locked=true;
    const remaining=topTrial(JSON.stringify(lockedPair),false,true).options;
    expect(remaining).toHaveLength(1);
    expect(remaining[0].endComparison).toBe(true);
    expect(remaining[0].moves.map(m=>m.number)).toEqual([313,309]);
    const strict=topTrial(raw,true);
    expect(strict.options).toHaveLength(0);
    expect(strict.restricted).toBeGreaterThan(0);
    for(const o of result.options){
      expect(o).toMatchObject({margin:5,peak:406,unknown:299,increases:[{sku:"item1",was:175,now:210}],
        after:{largestInternalMm:0,largestSideMm:1315,largestEndMm:6371,floorSideMm:75,floorEndMm:101}});
      const restored=restoreWorkspacePlans(o.copy,parseWorkspaceBackup(o.copy))!;
      expect(restored.validation.valid).toBe(true);
      expect(restored.metrics).toMatchObject({requestedCount:330,loadedCount:330,grossWeight:10070});
      expect(auditAccess(restored).issues.every(i=>i.reason==="unassigned")).toBe(true);
    }
    const locked=JSON.parse(raw);
    for(const box of locked.coordinatePlan.placements)box.locked=true;
    expect(topTrial(JSON.stringify(locked)).options).toHaveLength(0);
    const capped=JSON.parse(raw);
    capped.inputs.products[1].maxTopLoadKg=200;
    expect(topTrial(JSON.stringify(capped)).options).toHaveLength(0);
    expect(topTrial(JSON.stringify(capped),false,true).options).toHaveLength(0);
    capped.inputs.products[1].maxTopLoadKg=210;
    expect(topTrial(JSON.stringify(capped)).options.map(o=>o.unverified)).toEqual([0,0,0]);
    expect(scanTransportGaps(plan.placements,plan.container,plan.clearance).largestSideMm).toBe(1615);
  },30000);
  it("finds a corner between locked cartons without moving the order or accepting overload",()=>{
    const products = [
      product("origin",{length:500,width:500,height:500,quantity:1}),
      product("front",{length:600,width:300,height:500,quantity:1}),
      product("side",{length:300,width:600,height:500,quantity:1}),
      product("square",{length:600,width:600,height:500,quantity:1}),
    ];
    const request: PackingRequest = {mode:"mixed",strategy:"practical",workflow:"direct",clearance:0,
      container:{id:"bay",name:"Bay",length:1200,width:1200,height:500,doorWidth:1200,doorHeight:500,maxWeight:92},
      practicalTargetUtilization:.95, products};
    // Stagger the edges. No single locked carton has (600,600) as its
    // own corner. The right and far boundaries force both coordinates.
    const fixed = products.slice(0,3).map((p,i) => ({
      id:p.id+"-"+i,productId:p.id,sku:p.sku,name:p.name,color:p.color,weight:p.weight,
      x:i===2 ? 900 : 0,y:i===1 ? 900 : 0,z:0,dx:p.length,dy:p.width,dz:p.height,
      locked:true,orientation:"LWH",layer:1
    }));
    const before = structuredClone(fixed);
    const filled = searchFixedCargo(request,fixed,0,()=>true);
    expect(filled.slice(0,3)).toEqual(before);
    expect(filled).toHaveLength(4);
    expect(filled[3]).toMatchObject({x:600,y:600,z:0,productId:"square"});
    expect(searchFixedCargo(request,fixed,0,()=>false)).toEqual(before);
    expect(searchFixedCargo({...request,container:{...request.container,maxWeight:91}},fixed,0,()=>true)).toEqual(before);
    expect(fixed).toEqual(before);
  });
  it("reviews loaded pallet envelopes separately from carton contact without signing off",()=>{
    const request = palletOrder();
    const result = packLoadingWorkflow(request);
    const review = reviewPlan(result,request.products);
    expect(review.transportGaps).toBeUndefined();
    expect(review.palletSpacing).toMatchObject({count:13,gaps:{complete:true}});
    expect(review.palletSpacing?.offsets).toHaveLength(13);
    expect(review.checks.find(c=>c.id==="securing")?.state).toBe("unverified");
    const loose = {...result,placements:result.placements.map((b,i)=>i?b:{...b,palletIds:[]})};
    expect(reviewPalletSpacing(loose)).toBeUndefined();
    expect(reviewPalletSpacing({...result,workflow:"pallet-only"})).toBeUndefined();
    expect(reviewPalletSpacing({...result,container:{...result.container,loadingAccess:"open"}})?.gaps.closedWalls).toBe(false);
  });
  it("retains moved, locked pallet and carton coordinates when repeating a historical template",()=>{
    const req=palletOrder(985,14,12);
    req.products=req.products.slice(0,1);
    const plan=packLoadingWorkflow(req);
    const unit=plan.pallets![0];
    const shift=1200-unit.x;
    unit.x+=shift;
    unit.locked=true;
    for (const box of plan.placements) {box.x+=shift;box.locked=true;}
    const original=structuredClone(plan);
    const backup=serializeWorkspaceBackup({...req, strategy:"practical",practicalTargetPercent:95,
      customContainers:[],targetVolumePercent:100,targetWeightPercent:100,lengthUnit:"mm",weightUnit:"kg"},plan.engineVersion,plan);
    const auto=simulateSavedUnits({backup,id:unit.id});
    expect(auto).toMatchObject({added:2,total:3,cartons:24,remaining:85,turned:0,stop:"payload"});
    const inputs=parseWorkspaceBackup(auto.copy!);
    const after=restoreWorkspacePlans(auto.copy!,inputs)!;
    expect(inputs.products[0].quantity).toBe(36);
    expect(after.pallets?.find(p=>p.id===unit.id)).toMatchObject({locked:true,x:1200,y:unit.y});
    for(const b of original.placements) expect(after.placements.find(a=>a.id===b.id)).toMatchObject({locked:true,x:b.x,y:b.y,z:b.z});
    expect(after.pallets?.filter(p=>p.locked)).toHaveLength(1);
    expect(after.placements.filter(b=>b.locked)).toHaveLength(12);
    expect(after.deliveryIdentity).toBeUndefined();
    expect(plan).toEqual(original);
    expect(simulateSavedUnits({backup,id:unit.id,limit:1})).toMatchObject({added:1,remaining:385});
    expect(simulateSavedUnits({backup,id:unit.id,limit:0})).toMatchObject({added:0,copy:undefined,stop:"limit"});
    expect(()=>simulateSavedUnits({backup,id:unit.id,limit:1.5})).toThrow();
  });
  it("turns only new whole units into the remaining 800 by 1200 floor slot",()=>{
    const req=palletOrder(990,3,12);
    req.products=req.products.slice(0,1);
    req.products[0].rotationPolicy="upright";
    req.container={...req.container,length:2000,width:1200,doorWidth:1200};
    const plan=packLoadingWorkflow(req);
    const deck=plan.pallets![0];
    expect(deck.orientation).toBe("LWH");
    deck.locked=true;
    for(const b of plan.placements)b.locked=true;
    expect(trySavedPallet(req,plan,deck.id).added).toBe(0);
    req.palletBuild!.config.layout="auto";
    plan.palletization!.config.layout="auto";
    for (const spec of plan.palletization!.specifications??[]) spec.config.layout="auto";
    plan.palletBuild=req.palletBuild;
    const old=structuredClone(plan);
    const backup=serializeWorkspaceBackup({...req,strategy:"practical",practicalTargetPercent:95,
      customContainers:[],targetVolumePercent:100,targetWeightPercent:100,lengthUnit:"mm",weightUnit:"kg"},plan.engineVersion,plan);
    const trial=simulateSavedUnits({backup,id:deck.id});
    expect(trial).toMatchObject({added:1,turned:1,total:2,remaining:390,stop:"search"});
    const restored=restoreWorkspacePlans(trial.copy!,parseWorkspaceBackup(trial.copy!))!;
    expect(restored.pallets![0]).toMatchObject({id:deck.id,locked:true,x:deck.x,y:deck.y});
    expect(restored.pallets![1]).toMatchObject({x:1200,y:0,dx:800,dy:1200,orientation:"WLH"});
    const rotated=restored.placements.filter(b=>b.palletIds?.[0]!==deck.id);
    expect(rotated).toHaveLength(12);
    expect(rotated.every(b=>b.x===1200 && b.dx===800 && b.dy===1200 && !b.locked)).toBe(true);
    expect(plan).toEqual(old);
    req.products[0].rotationPolicy="fixed";
    expect(trySavedPallet(req,plan,deck.id).added).toBe(0);
  });
  it("tries an inset door jamb when the wall-aligned anchor fails straight entry",()=>{
    const req=palletOrder(985,3,12);
    req.products=req.products.slice(0,1);
    req.container={...req.container,length:2400,width:1000,doorWidth:900};
    const plan=packLoadingWorkflow(req);
    const deck=plan.pallets![0];
    const trial=trySavedPallet(req,plan,deck.id);
    expect(trial.added).toBe(1);
    const added=trial.plan.pallets!.find(p=>p.id!==deck.id)!;
    expect(added.y).toBeGreaterThanOrEqual(50);
    expect(added.y+added.dy).toBeLessThanOrEqual(950);
  });
  it("counts only remaining stock, repeats complete kits and rejects missing templates",()=>{
    const req=palletOrder(3950,2);
    req.products=req.products.slice(1).map(p=>({...p,autoQuantity:undefined,quantity:p.id==="A"?8:4}));
    const plan=packLoadingWorkflow(req);
    const id=plan.pallets![0].id;
    const trial=trySavedPallet(req,plan,id);
    expect(trial).toMatchObject({added:1,stock:1});
    expect(trial.products.map(p=>p.quantity)).toEqual([16,8]);
    expect(trial.plan.setSummaries?.[0].loadedSets).toBe(8);
    expect(new Set(trial.plan.placements.map(b=>b.setNumber)).size).toBe(8);
    expect(trySavedPallet({...req,container:{...req.container,maxWeight:599}},plan,id).added).toBe(0);
    expect(()=>trySavedPallet(req,plan,"no-such-template")).toThrow();
  });
  it("adds short gaps on one line without combining adjacent lanes or layers",()=>{
    const boxes=[0,1,2,3].flatMap(i=>[0,1,2].map(j=>({id:i+"-"+j,sku:"X",x:3000*i,y:j===1?500:0,z:j===2?300:0,
      dx:2940,dy:500,dz:300})));
    expect(scanTransportGaps(boxes,{length:12000,width:1000},0)).toMatchObject({largestInternalMm:60,maxCumulativeMm:180,complete:true});
  });
  it("preserves fixed positions and adds 4 full 300kg units from 1250kg, including tare exactly once",()=>{
    const request=palletOrder();
    const fixed=packLoadingWorkflow({...request,products:request.products.slice(0,1)});
    const result=packLoadingWorkflow(request);
    expect(result.pallets?.slice(0,9)).toEqual(fixed.pallets);
    expect(result.pallets).toHaveLength(13);
    expect(result.metrics.grossWeight).toBe(3900);
    expect(result.summaries.map(s=>s.loaded)).toEqual([108,32,16]);
    expect(result.setSummaries?.[0].loadedSets).toBe(16);
    const restored=restorePackingSnapshot(request,result);
    expect(auditPackingResult(restored,request.products).hasErrors).toBe(false);
    expect(request.products[1].quantity).toBe(0);
  });
  it.each([[2700,14,108,9],[5000,11,108,11],[5000,20,108,15],[3950,14,200,13],[100,14,0,0]])(
    "respects payload %i, preparation cap %i and fixed order %i",(kg,limit,fixed,total)=>{
      const result=packLoadingWorkflow(palletOrder(kg,limit,fixed));
      expect(result.pallets).toHaveLength(total);
      expect(result.palletization?.preparedCount).toBeLessThanOrEqual(limit);
      if(result.summaries[0].unloaded) expect(result.summaries.slice(1).map(s=>s.loaded)).toEqual([0,0]);
    });
  it("rejects ambiguous groups and an incomplete kit recipe",()=>{
    const req=palletOrder();
    expect(()=>packLoadingWorkflow({...req,products:[...req.products,product("extra",{autoQuantity:true})]})).toThrow("一个产品");
    req.palletBuild!.primaryRule!.cartonLimit=11;
    expect(()=>packLoadingWorkflow(req)).toThrow("完整套装");
  });
});
