import { describe, expect, it } from "vitest";
import { retainAutomaticLayout } from "./automatic-retention";
import { packLoadingWorkflow } from "./pack-loading";
import type { PackingRequest, ProductInput } from "./types";

const p = (id: string, quantity: number, extra: Partial<ProductInput> = {}): ProductInput => ({
  id, sku: id, name: id, length: 100, width: 100, height: 100, weight: 10, color: "#478f95",
  quantity, priority: 50, rotationPolicy: "upright", stackable: true, maxStackLayers: 0, ...extra,
});
const input: PackingRequest = {
  mode: "mixed", workflow: "direct", strategy: "maximum", clearance: 0,
  container: { id: "fixture", name: "Fixture", length: 1000, width: 1000, height: 1000, maxWeight: 100, doorWidth: 1000, doorHeight: 1000 },
  products: [p("fixed",4),p("A",0,{autoQuantity:true,setCode:"K",unitsPerSet:1}),p("B",0,{autoQuantity:true,setCode:"K",unitsPerSet:2})],
};
const full = packLoadingWorkflow(input);
const weak = packLoadingWorkflow({ ...input, products: input.products.map(p => ({...p,autoQuantity:false})) });

describe("retaining a stronger automatic layout", () => {
  it("keeps a stronger independently checked plan with complete kits", () => {
    const result = retainAutomaticLayout(input, weak, full);
    expect(result.automaticRetainedLayout).toBe(true);
    expect(result.validation.valid).toBe(true);
    expect(result.metrics.loadedCount).toBe(10);
    expect(result.setSummaries[0].loadedSets).toBe(2);
    expect(result.placements.map(b=>b.id).sort()).toEqual(full.placements.map(b=>b.id).sort());
  });

  it("does not discard a fresh equal or better plan, nor switch strategies", () => {
    expect(retainAutomaticLayout(input, full, full)).toBe(full);
    expect(retainAutomaticLayout(input, weak, {...full,strategy:"practical"})).toBe(weak);
  });

  it("rejects incomplete demand, incomplete sets, and invalid coordinates", () => {
    for (const id of ["fixed","B"]) {
      const i = full.placements.findIndex(b=>b.productId===id);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(retainAutomaticLayout(input, weak, { ...full, placements: full.placements.filter((_,j)=>j!==i) })).toBe(weak);
    }
    const corrupt = full.placements.map((b,i)=>i?b:{...b,x:-1});
    expect(retainAutomaticLayout(input, weak, {...full, placements:corrupt})).toBe(weak);
  });

  it("does not use previous stock to fill an explicit zero or changed constraints", () => {
    const zero = {...input, products: input.products.map(p=>({...p,autoQuantity:false}))};
    expect(retainAutomaticLayout(zero, weak, full)).toBe(weak);
    expect(retainAutomaticLayout({...input,container:{...input.container,maxWeight:90}}, weak, full)).toBe(weak);
    expect(retainAutomaticLayout({...input,products:input.products.map(p=>p.id==="B"?{...p,length:110}:p)},weak,full)).toBe(weak);
  });
});
