import { describe,expect,it } from "vitest";
import { packLoadingWorkflow } from "./pack-loading";
import { reviewPlan } from "./plan-review";
import { scanTransportGaps } from "./transport-gaps";
import { auditPackingResult } from "./result-audit";
import { restorePackingSnapshot } from "./engine";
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
      supportReview:{spanning:15,unknown:299,peakKg:406},
    });
    expect(plan.placements.filter(b=>b.z===0)).toHaveLength(37);
    expect(Math.max(...plan.placements.map(b=>b.z+b.dz))).toBeLessThanOrEqual(2250);
    expect(review.checks.find(c=>c.id==="bearing")?.state).toBe("unverified");
    expect(review.transportGaps!.maxCumulativeMm).toBeLessThanOrEqual(80);
    expect(review.checks.find(c=>c.id==="securing")?.state).toBe("unverified");
  },30000);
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
