import {describe,expect,it} from "vitest";
import {verifyPackingOracle} from "./benchmark-oracle";
import {packLoadingWorkflow} from "./pack-loading";
import {CONTAINER_PRESETS} from "./presets";
import {parseSiteExclusions,siteExclusionBoxes} from "./site-exclusions";
import type {PackingRequest,ProductInput} from "./types";

const container=CONTAINER_PRESETS.find(c=>c.id==="20gp")!;
const product:ProductInput={id:"rect",name:"Rectangular carton",sku:"F600",length:600,width:400,height:400,weight:15,quantity:0,
  rotationPolicy:"any",stackable:true,maxStackLayers:0,priority:50,color:"#3377aa"};
const request:PackingRequest={container,products:[{...product,autoQuantity:true}],strategy:"practical",mode:"mixed",workflow:"direct",clearance:0};

describe("single plain SKU with blank quantity",()=>{
  it.each([0,10])("recovers a validated same-policy layout at %s mm clearance",clearance=>{
    const auto={...request,clearance};
    const single=packLoadingWorkflow({...auto,mode:"single",workflow:"single-capacity",products:[product]});
    const inferred=packLoadingWorkflow(auto);
    expect(single.metrics.loadedCount).toBe(255);
    expect(inferred.validation.valid).toBe(true);
    expect(inferred.metrics.loadedCount).toBe(single.metrics.loadedCount);
    expect(inferred.metrics.grossWeight).toBe(3825);
    expect(inferred.metrics.volumeUtilization).toBeLessThanOrEqual(inferred.practicalTargetUtilization);
    expect(inferred.mode).toBe("mixed");
    expect(inferred.workflow).toBe("direct");
    expect(inferred.summaries.map(row=>[row.requested,row.loaded,row.unloaded])).toEqual([[255,255,0]]);
    expect(verifyPackingOracle(inferred,{...auto,products:[{...product,quantity:255}]}).passed).toBe(true);
  });
  it("preserves a feasible maximum reference at or above the known 265-carton plan",()=>{
    const input={...request,strategy:"maximum" as const,clearance:10};
    const result=packLoadingWorkflow(input);
    // The bounded maximum search may find an additional layout before its clock expires.
    const found=result.metrics.loadedCount;
    expect(result.strategy).toBe("maximum");
    expect(result.validation.valid).toBe(true);
    expect(found).toBeGreaterThanOrEqual(265);
    expect(verifyPackingOracle(result,{...input,products:[{...product,quantity:found}]}).passed).toBe(true);
  });
  it.each([0,10])("retains absolute CBM when only the denominator changes at %s mm clearance",clearance=>{
    const r=packLoadingWorkflow({...request,clearance,products:[{...product,quantity:200}]});
    const grossMm3=container.length*container.width*container.height;
    expect(r.metrics.loadedCount).toBe(200);
    expect(r.metrics.loadedVolume).toBe(19_200_000_000);
    expect(r.metrics.grossWeight).toBe(3000);
    expect(r.metrics.loadedVolume/grossMm3).toBeCloseTo(0.57770534,8);
    expect(r.metrics.volumeUtilization).toBeCloseTo(clearance===0?0.57770534:0.58709310,8);
  });
  it.each(["obstacle","reserved"] as const)("keeps valid %s exclusion in the mixed search",kind=>{
    const region={id:"e3-block",kind,name:"Synthetic E3 area",x:1000,y:0,z:0,dx:600,dy:2352,dz:2395};
    expect(()=>parseSiteExclusions([{...region,id:undefined}],container)).toThrow(/Invalid site region identity/);
    expect(()=>parseSiteExclusions([{...region,kind:undefined}],container)).toThrow(/Invalid site region identity/);
    const input={...request,container:{...container,exclusions:parseSiteExclusions([region],container)}};
    const r=packLoadingWorkflow(input);
    expect(r.validation.valid).toBe(true);
    expect(r.metrics.loadedCount).toBe(215);
    expect(r.metrics.effectiveVolume).toBe(29_855_112_000);
    expect(siteExclusionBoxes(input.container,0)).toHaveLength(1);
    expect(r.placements.every(b=>b.x+b.dx<=1000.0001||b.x>=1599.9999)).toBe(true);
  });
});
