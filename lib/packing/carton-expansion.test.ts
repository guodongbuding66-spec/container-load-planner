import { describe, expect, it } from "vitest";
import { cartonBackupRows, cartonsForCalculation, editableCartons, expandedCartonSize, nominalForCartonTarget, withNominalCartonSizes } from "./carton-expansion";
import { cartonExpansionLabels } from "./carton-expansion-labels";
import { emptyDimensionAllowance } from "./dimension-allowance";
import { packLoadingWorkflow } from "./pack-loading";
import { CONTAINER_PRESETS, SAMPLE_PRODUCTS } from "./presets";
import { parseWorkspaceBackup, restoreWorkspaceForEditing, serializeWorkspaceBackup, type WorkspaceInputs } from "./workspace-file";
import { SUPPORTED_LANGUAGES } from "./ui-registry";
import { fromMillimeters, toMillimeters } from "./units";
import type { ProductInput } from "./types";

const dims = {length:600, width:400, height:300};
const carton: ProductInput = {
  ...SAMPLE_PRODUCTS[0], ...dims, id:"c1", sku:"C", cargoType:"carton", cargoShape:"box", quantity:2,
  stackable:false, allowedOrientations:["LWH"], rotationPolicy:"fixed", weight:20, setCode:"",
};
const container = { ...CONTAINER_PRESETS[2], length:1230, width:430, height:340, doorWidth:430, doorHeight:340 };
const inputs: WorkspaceInputs = {
  container, mode:"mixed", strategy:"practical", practicalTargetPercent:85, workflow:"direct",
  clearance:10, products:[carton], customContainers:[], targetVolumePercent:85, targetWeightPercent:90, lengthUnit:"cm", weightUnit:"kg",
};

describe("carton expansion uses physical dimensions and preserves nominal input", () => {
  it("applies the percentage to each axis and rounds outward exactly once", () => {
    expect(expandedCartonSize(dims, 1.5)).toEqual({length:609,width:406,height:304.5});
    expect(expandedCartonSize(dims, 3)).toEqual({length:618,width:412,height:309});
    expect(expandedCartonSize({length:0.001,width:123.456,height:2.5},1.5)).toEqual({length:0.002,width:125.308,height:2.538});
    expect(expandedCartonSize({...dims,length:0.00011},0).length).toBe(0.00011);
    expect(expandedCartonSize({...dims,length:toMillimeters(20,"in")},1.5).length).toBe(515.62);
    expect(expandedCartonSize({...dims,length:toMillimeters(0.8,"ft")},1.5).length).toBe(247.498);
  });
  it("keeps imperial template round trips exact before rounding expanded dimensions outward", () => {
    const sample = {length:1800, width:150, height:100};
    for (const unit of ["in","ft","cm","m"] as const) {
      const roundTrip = (mm:number) => toMillimeters(fromMillimeters(mm,unit),unit);
      const imported = {length:roundTrip(sample.length), width:roundTrip(sample.width), height:roundTrip(sample.height)};
      expect(expandedCartonSize(imported,1.5)).toEqual({length:1827,width:152.25,height:101.5});
      expect(expandedCartonSize(imported,0)).toEqual(imported);
      const archived = cartonBackupRows([{...carton,...imported}],1.5);
      expect(archived.products[0].length).toBe(1827);
      expect(editableCartons(archived)[0]).toMatchObject(imported);
      for (const length of [12.2, 58.4, 1200, 2150, 3854.8]) {
        expect(expandedCartonSize({...sample,length:roundTrip(length)},1.5))
          .toEqual(expandedCartonSize({...sample,length},1.5));
      }
    }
    expect(expandedCartonSize({...sample,length:1800.00000000001},1.5).length).toBe(1827.001);
    expect(expandedCartonSize({...sample,length:0.00000001},1.5).length).toBe(0.001);
    expect(expandedCartonSize(sample,1.5000000001).length).toBe(1827.001);
  });
  it.each([-1, 100.01, NaN, Infinity])("rejects invalid percentages %s", bad => {
    expect(() => expandedCartonSize(dims,bad)).toThrow();
  });
  it("excludes measured cartons, non-box geometry, nesting, pallets, crates and bases", () => {
    const measured = { ...carton, dimensionAllowance:{...emptyDimensionAllowance(),measured:dims} };
    const excluded: ProductInput[] = [measured, {...carton, cargoType:"crate"}, {...carton, cargoType:"pallet"},
      {...carton, cargoShape:"wedge"}, {...carton, nestingDeltaHeightMm:20}, {...carton, palletBaseHeight:100}];
    const rows = cartonsForCalculation([carton,...excluded],1.5);
    expect(rows[0]).toMatchObject({length:609,weight:20,quantity:2});
    excluded.forEach((p,i)=>expect(rows[i+1]).toBe(p));
    expect(carton.length).toBe(600);
  });
  it.each(["practical","maximum"] as const)("changes the actual fit of two cartons under %s without changing the ten millimetre wall gap", strategy => {
    const before = packLoadingWorkflow({...inputs,strategy});
    const after = packLoadingWorkflow({...inputs,strategy,...cartonBackupRows(inputs.products,1.5)});
    expect(before.metrics.loadedCount).toBe(2);
    expect(after.metrics.loadedCount).toBe(1);
    expect(after.placements[0]).toMatchObject({dx:609,dy:406,dz:304.5});
    expect(after.clearance).toBe(10);
  });
  it("reopens archived coordinates, toggles the rate, then restores original sizes after several cycles", () => {
    let original = inputs.products;
    for (const percent of [1.5,3,2.25,1.5,0]) {
      const saved = {...inputs, ...cartonBackupRows(original,percent)};
      const plan = packLoadingWorkflow(saved);
      const raw = serializeWorkspaceBackup(saved,plan.engineVersion,plan);
      const reopened = restoreWorkspaceForEditing(raw);
      expect(reopened.plan?.placements).toEqual(plan.placements);
      expect(reopened.inputs.cartonExpansion?.percent ?? 0).toBe(percent);
      original = editableCartons(reopened.inputs);
      expect(original[0]).toMatchObject(dims);
      expect(original[0].weight).toBe(20);
    }
  });
  it("rejects a mismatched factor, nominal size or ID while preserving old backups", () => {
    const data = {...inputs,...cartonBackupRows(inputs.products,3)};
    const raw = JSON.parse(serializeWorkspaceBackup(data,"test"));
    for (const patch of [{percent:-1},{percent:1.5},{nominal:[]},{nominal:[{...dims,id:"x"}]},{nominal:[{...dims,id:"c1",height:450}]}]) {
      const bad = structuredClone(raw);
      Object.assign(bad.inputs.cartonExpansion,patch);
      expect(()=>parseWorkspaceBackup(JSON.stringify(bad))).toThrow();
    }
    expect(parseWorkspaceBackup(serializeWorkspaceBackup(inputs,"old")).cartonExpansion).toBeUndefined();
  });
  it("capacity and dimension trials do not apply a second expansion", () => {
    const next = cartonsForCalculation([{...carton,quantity:34}],3);
    expect(withNominalCartonSizes(next,inputs.products)[0]).toMatchObject({...dims,quantity:34});
    const changed = withNominalCartonSizes([{...next[0],length:585}],inputs.products,3);
    expect(changed[0]).toMatchObject({width:400,height:300,quantity:34});
    expect(cartonsForCalculation(changed,3)[0].length).toBe(585);
    for (const pct of [0,1.5,3,2.25,100]) {
      const target = {...dims, length:585.125};
      expect(expandedCartonSize(nominalForCartonTarget(target,pct),pct)).toEqual(target);
    }
  });
  it("keeps per-axis overrides through physical backups, zero defaults and reverse trials",()=>{
    const axisPercent={length:2,width:0,height:1.5};
    const sku={...carton,dimensionAllowance:{...emptyDimensionAllowance(),axisPercent}};
    const copy={...carton,id:"other",sku:"Other"};
    const [a,b]=cartonsForCalculation([sku,copy],4);
    expect(a).toMatchObject({length:612,width:400,height:304.5});
    expect(b).toMatchObject({length:624,width:416,height:312});
    const saved=cartonBackupRows([sku],0);
    const parsed=parseWorkspaceBackup(serializeWorkspaceBackup({...inputs,...saved},"test"));
    const rows=editableCartons(parsed);
    expect(rows[0]).toMatchObject(dims);
    expect(rows[0].dimensionAllowance?.axisPercent).toEqual(axisPercent);
    expect(cartonsForCalculation(rows,0)[0]).toMatchObject({length:612,width:400,height:304.5});
    const resized=withNominalCartonSizes([{...a,length:588}],[sku],0);
    expect(cartonsForCalculation(resized,0)[0].length).toBe(588);
  });
  it("has a full, explicit label set in each supported language", () => {
    expect(SUPPORTED_LANGUAGES.length).toBe(14);
    for (const {code:id} of SUPPORTED_LANGUAGES) {
      const copy = cartonExpansionLabels(id);
      expect(Object.values(copy).every(x=>!!x.trim())).toBe(true);
      if (id !== "en") expect(copy.title).not.toBe(cartonExpansionLabels("en").title);
    }
  });
});
