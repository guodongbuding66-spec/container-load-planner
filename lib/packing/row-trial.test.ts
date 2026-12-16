import {it,expect} from "vitest";
import {parseWorkspaceBackup,restoreWorkspacePlans} from "./workspace-file";
import {improvesGapReport,improveFreshRows,scan} from "./row-shifts";
import {rowTrial,supportsRowTrial} from "./row-trial";
import {cartonFootprints} from "./carton-footprints";

import {rowFixture as fixture} from "../../scripts/row-trial-fixture.mjs";
function restore(data:string){return restoreWorkspacePlans(data,parseWorkspaceBackup(data))!;}
it("closes a one metre internal gap without moving either locked row or splitting a stack",()=>{
  const raw=JSON.stringify(fixture());
  const before=restore(raw);
  const {change:c}=rowTrial(raw);
  expect(c).toMatchObject({dy:300,moved:2,original:100,balance:0,before:{largestInternalMm:1000},
    after:{largestInternalMm:0,largestSideMm:300}});
  const next=restore(c!.copy);
  expect(improveFreshRows(before)).toEqual(next.placements);
  expect(next.placements.filter(b=>b.locked)).toEqual(before.placements.filter(b=>b.locked));
  expect(cartonFootprints(next.placements)).toEqual(cartonFootprints(before.placements));
  expect(next.metrics.grossWeight).toBe(180);
  expect(rowTrial(c!.copy).change).toBeUndefined();
  expect(improvesGapReport(c!.before,{...c!.after,complete:false})).toBe(false);
  expect(improvesGapReport(c!.before,{...c!.after,longEndAreaMm2:c!.before.longEndAreaMm2+1})).toBe(false);
});
it("respects locks, door limits, accessories and pallet scope",()=>{
  const f=fixture(true);
  expect(rowTrial(JSON.stringify(f))).toEqual({attempts:0,change:undefined});
  const p=restore(JSON.stringify(f));
  expect(supportsRowTrial({...p,workflow:"palletized"})).toBe(false);
  expect(supportsRowTrial({...p,container:{...p.container,loadingAccess:"open"}})).toBe(false);
  f.inputs.container.doorWidth=1100;
  expect(()=>rowTrial(JSON.stringify(f))).toThrow();
});
it("shortens a seven metre end gap without consuming door margin or breaking a stack",()=>{
  const base=restore(JSON.stringify(fixture()));
  const container={...base.container,length:10000,width:1800,doorWidth:1800};
  const placements=base.placements.slice(0,4).map((b,i)=>({...b,locked:i>=2,x:i<2?0:3000,dx:3000,y:i<2?0:600}));
  const shifted=improveFreshRows({container,clearance:0,placements});
  expect(shifted?.map(b=>b.y)).toEqual([600,600,600,600]);
  expect(placements[0].y).toBe(0);
  const geometry={container,clearance:0,placements};
  expect(scan(geometry,placements).largestEndMm).toBe(7000);
  expect(scan(geometry,shifted!).largestEndMm).toBe(4000);
});
