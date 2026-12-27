import {expect,it} from "vitest";
import {mixEndMargins} from "./mix-reserve";

it("reports only the surplus beyond the effective door minimum",()=>{
  const base={clearance:10,container:{}};
  expect(mixEndMargins({head:60,rear:602},base,0)).toEqual({minimum:10,head:50,rear:592});
  expect(mixEndMargins({head:12,rear:650},base,650)).toEqual({minimum:650,head:2,rear:0});
  expect(mixEndMargins({head:60,rear:1342},base,800)).toEqual({minimum:800,head:50,rear:542});
  const preset={clearance:10,container:{rearDoorClearanceMm:790}};
  expect(mixEndMargins({head:60,rear:1342},preset,650)).toEqual({minimum:800,head:50,rear:542});
  expect(mixEndMargins({head:60,rear:799},preset,0).rear).toBe(-1);
});
