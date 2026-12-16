import {expect,it} from "vitest";
import {refillFixture} from "../../scripts/row-trial-fixture.mjs";
import {continuousRefill} from "./continuous-refill";
import {parseWorkspaceBackup,restoreWorkspacePlans} from "./workspace-file";
import {refillProducts} from "./refill-products";
import {scan} from "./row-shifts";

function probe(f:ReturnType<typeof refillFixture>,limit=2){
  const backup=JSON.stringify(f);
  return continuousRefill({backup,productId:"C",gapId:"",limit});
}
it("fills an outstanding carton across two locked supports and outside the highlighted patch",()=>{
  const backup=JSON.stringify(refillFixture());
  const plan=restoreWorkspacePlans(backup,parseWorkspaceBackup(backup))!;
  const gap=scan(plan,plan.placements).examples[0];
  expect(gap.dz).toBe(100);
  const r=continuousRefill({backup,productId:"C",gapId:gap.id,limit:8});
  expect(r.moves).toEqual([expect.objectContaining({site:expect.objectContaining({x:1000,z:400,dz:200,span:2000}),supports:[2,3]})]);
  expect(r.after).toMatchObject({count:4,weight:120,peak:15,bridges:1});
  const inputs=parseWorkspaceBackup(r.copy);
  expect(inputs.products[2].quantity).toBe(1);
  const saved=restoreWorkspacePlans(r.copy,inputs)!;
  expect(saved.placements.filter(b=>b.locked)).toEqual(plan.placements);
  expect(saved.metrics.requestedCount).toBe(4);
  expect(refillProducts(plan,inputs.products)).toEqual([inputs.products[2]]);
  expect(refillProducts(plan,inputs.products.map(p=>({...p,setCode:"KIT"})))).toEqual([]);
});
it("never joins supports across even a one millimetre slit",()=>{
  const f=refillFixture();
  f.inputs.container.length+=1;
  f.coordinatePlan.placements[2].x++;
  const r=probe(f);
  expect(r.first?.strips[0].length).toBe(1000);
  expect(r.moves).toHaveLength(0);
  expect(r.copy).toBe("");
});
it("distinguishes a zero rating, exact limit, missing ratings and payload targets",()=>{
  const f=refillFixture(),base=f.inputs.products[1];
  for(const maxTopLoadKg of [0,14,15,undefined]){
    Object.assign(base,{maxTopLoadKg});
    const r=probe(f);
    expect(r.moves.length).toBe(maxTopLoadKg===15||maxTopLoadKg===undefined?1:0);
    expect(r.unverified.length).toBe(maxTopLoadKg===undefined?2:0);
  }
  f.inputs.targetWeightPercent=5;
  expect(probe(f).failures.target).toBeGreaterThan(0);
});
it("rejects obsolete patch ids and invalid limits instead of adding unexpected cargo",()=>{
  for(const n of [0,NaN,-1,1.5,9])expect(()=>probe(refillFixture(),n)).toThrow();
  expect(()=>continuousRefill({backup:JSON.stringify(refillFixture()),productId:"C",gapId:"missing",limit:2})).toThrow();
});
