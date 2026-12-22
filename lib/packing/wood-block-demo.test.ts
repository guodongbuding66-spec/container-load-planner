import { expect,it } from "vitest";
import { PUBLIC_WORKBENCH_CASES } from "./industry-cases";
import { packLoadingWorkflow } from "./pack-loading";
import { verifyPackingOracle } from "./benchmark-oracle";
import type { PackingRequest } from "./types";

it("loads the actual 1200×800×144 mm timber order without altering the loose shed kit",()=>{
 const demo=PUBLIC_WORKBENCH_CASES["wood-block-demo"];
 const req:PackingRequest={...demo,palletBuild:demo.onePallet,workflow:"pallet-only",mode:"mixed",strategy:"practical",clearance:0};
 const result=packLoadingWorkflow(req);
 expect(result.validation.valid).toBe(true);
 expect(verifyPackingOracle(result,req).passed).toBe(true);
 expect(result.metrics.loadedCount).toBe(8);
 expect(result.pallets).toHaveLength(1);
 const p=result.pallets![0];
 expect([p.dx,p.dy,p.dz]).toEqual([1200,800,144]);
 expect(result.placements.every(x=>x.z>=144)).toBe(true);
 expect(PUBLIC_WORKBENCH_CASES["shed-kit"].onePallet).toBeUndefined();
});
