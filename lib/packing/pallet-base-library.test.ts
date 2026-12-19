import {describe,expect,it} from "vitest";
import {PALLET_BASE_LIBRARY,drawPalletBase,palletBaseModel} from "./pallet-base-library";
import {DEFAULT_PACKAGING,packagingParts,packagingReservations} from "./packaging";
import {BASE_PRESETS,withBasePreset,withCatalogPallet} from "./packaging-presets";
import {parseFloorPalletConfig} from "./floor-pallets";
import {inspectPalletCartonContact} from "./pallet-layout-contact";
import {canSuggestPalletSize} from "./pallet-recipe";
import type {FloorPalletConfig} from "./types";
const old:FloorPalletConfig={length:1200,width:800,height:144,presetId:"custom",name:"Legacy",count:1,weight:22,maxLoad:700,gap:4,layout:"auto",allowFloorCargo:false,maxCargoHeight:1000,packaging:DEFAULT_PACKAGING};
const overlap=(a:ReturnType<typeof drawPalletBase>[number],b:typeof a)=>Math.min(a.x+a.dx,b.x+b.dx)-Math.max(a.x,b.x)>1e-6&&Math.min(a.y+a.dy,b.y+b.dy)-Math.max(a.y,b.y)>1e-6&&Math.min(a.z+a.dz,b.z+b.dz)-Math.max(a.z,b.z)>1e-6;
describe("reference product geometry and conversions",()=>{
 for(const p of PALLET_BASE_LIBRARY)it(p.id,()=>{
  const [length,width,height]=p.size, parts=drawPalletBase(p),c=parseFloorPalletConfig(withCatalogPallet(old,p));
  expect(c.packaging?.baseProfile).toBe(p.id);
  expect(c.maxLoad).toBe(700);
  expect(c.weight).toBe(p.tare??old.weight);
  expect(c.layout).toBe("auto");
  expect(c.forkInterface).toBeUndefined();
  expect(canSuggestPalletSize(c)).toBe(false);
  expect([c.length,c.width,c.height]).toEqual([...p.size]);
  expect(packagingParts(length,width,height,c.packaging)).toEqual(parts);
  for(const [i,a] of parts.entries()){
   expect(a.x>=0&&a.y>=0&&a.z>=0&&a.dx>0&&a.dy>0&&a.dz>0).toBe(true);
   expect(a.x+a.dx).toBeLessThanOrEqual(length+1e-6);expect(a.y+a.dy).toBeLessThanOrEqual(width+1e-6);expect(a.z+a.dz).toBeLessThanOrEqual(height+1e-6);
   expect(parts.slice(i+1).some(b=>overlap(a,b))).toBe(false);
  }
  expect(Math.max(...parts.map(x=>x.z+x.dz))).toBeCloseTo(height,6);
  expect(packagingReservations({id:"tab",name:c.name,presetId:c.presetId,x:0,y:0,z:0,dx:length,dy:width,dz:height,orientation:"LWH",maxLoad:c.maxLoad,weight:c.weight,packaging:c.packaging})).toHaveLength(1);
 });
 it("dimensions, materials, and legacy override",()=>{
  const p=palletBaseModel("epal-1")!,c=withCatalogPallet(old,p);
  expect(drawPalletBase(p).filter(p=>p.kind==="board")).toHaveLength(11);
  expect(drawPalletBase(p).filter(p=>p.kind==="block")).toHaveLength(9);
  expect(drawPalletBase(palletBaseModel("epal-7")!).filter(a=>a.finish==="steel")).toHaveLength(18);
  expect(drawPalletBase(palletBaseModel("peco-half")!).filter(p=>p.kind==="board")).toHaveLength(15);
  expect(drawPalletBase(palletBaseModel("peco-half")!).filter(p=>p.kind==="block")).toHaveLength(6);
  expect(drawPalletBase(palletBaseModel("epal-7")!).filter(p=>p.visualShape==="cylinder")).toHaveLength(3);
  expect(palletBaseModel("peco-full")?.size[0]).toBeCloseTo(48*25.4,9);
  expect(withBasePreset(c,BASE_PRESETS[0]).packaging?.baseProfile).toBeUndefined();
  expect(packagingParts(1500,c.width,c.height,c.packaging)).toEqual(packagingParts(1500,c.width,c.height,{...c.packaging!,baseProfile:undefined}));
 });
 it("separates top coverage, edge overhang and corner registration",()=>{
  const lower={id:"L",x:0,y:0,z:144,dx:600,dy:400,dz:250,weight:4};
  const exact={...lower,id:"U",z:394};
  const face={x:0,y:0,dx:1200,dy:800};
  const first=inspectPalletCartonContact([lower,exact],face,144)!;
  expect(first.column).toBe(1);expect(first.offset).toBe(0);expect(first.topCoverage).toBe(.25);
  const shifted=inspectPalletCartonContact([lower,{...exact,x:300,weight:14}],face,144)!;
  expect(shifted.offset).toBe(1);expect(shifted.heavier).toBe(1);expect(shifted.summary[0].area).toBe(.5);
  expect(inspectPalletCartonContact([{...lower,x:-1}],face,144)?.outside).toBe(1);
 });
});
