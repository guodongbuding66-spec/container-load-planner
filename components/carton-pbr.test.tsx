import {describe,expect,it} from "vitest";
import {cartonTapeRect,KRAFT_TILE_MM,KRAFT_MAP_PATHS} from "./carton-pbr";

describe("carton finish physical scale",()=>{
 it("keeps tape 48 mm across normal packaging and rotates with original flaps",()=>{
  expect(cartonTapeRect(600,400,600,400,"horizontal")).toEqual([0,176,600,48]);
  expect(cartonTapeRect(400,600,400,600,"vertical")).toEqual([176,0,48,600]);
  expect(cartonTapeRect(600,400,300,200,"horizontal")).toEqual([0,88,300,24]);
  expect(cartonTapeRect(100,40,100,40,"horizontal")[3]).toBeCloseTo(13.6);
 });
 it("specifies one calibrated seamless tile and independently loaded channels",()=>{
  expect(KRAFT_TILE_MM).toBe(422);
  expect(KRAFT_MAP_PATHS).toEqual(["/workbench-pbr/kraft-basecolor.webp","/workbench-pbr/kraft-normal-gl.webp","/workbench-pbr/kraft-orm.webp"]);
 });
});
