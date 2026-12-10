import { describe, expect, it } from "vitest";
import { isOpaqueClosedCrate, summarizeUnitCargo } from "./crate-identification";
import { DEFAULT_PACKAGING } from "./packaging";
import type { PlacedPallet } from "./types";

const crate: PlacedPallet = {
  id:"P1",name:"crate",presetId:"crate",orientation:"LWH",x:0,y:0,z:0,dx:1000,dy:800,dz:144,
  weight:25,maxLoad:500,enclosureHeight:480,packaging:{...DEFAULT_PACKAGING,enclosure:"panel",opacity:1,lid:true},
};

describe("opaque crate identification",()=>{
  it("applies to closed opaque panel crates, not open/transparent structures",()=>{
    expect(isOpaqueClosedCrate(crate)).toBe(true);
    expect(isOpaqueClosedCrate(crate,100)).toBe(true);
    expect(isOpaqueClosedCrate(crate,0)).toBe(false);
    expect(isOpaqueClosedCrate({...crate,enclosureHeight:144})).toBe(false);
    expect(isOpaqueClosedCrate({...crate,packaging:{...crate.packaging!,lid:false}})).toBe(false);
    expect(isOpaqueClosedCrate({...crate,packaging:{...crate.packaging!,enclosure:"none"}})).toBe(false);
  });
  it("counts distinct SKU totals once per carton, including the same SKU on multiple order lines",()=>{
    expect(summarizeUnitCargo([
      {id:"1",sku:"B",productId:"P1"},{id:"2",sku:"A",productId:"P2"},
      {id:"1",sku:"B",productId:"P1"},{id:"3",sku:"B",productId:"P3"},
    ])).toEqual([{sku:"A",count:1},{sku:"B",count:2}]);
  });
});
