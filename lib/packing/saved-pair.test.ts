import {it,expect} from "vitest";
import {palletPairFixture,palletTripleFixture} from "../../scripts/pallet-pair-fixture.mjs";
import {simulateSavedUnits} from "./saved-unit-trial";
import {parseWorkspaceBackup,restoreWorkspacePlans} from "./workspace-file";

const id="deck-0", secondId="deck-1";
it("fills with two templates, keeps locks and round trips the physical draft",()=>{
  const backup=JSON.stringify(palletPairFixture());
  for(const template of [id,secondId])expect(simulateSavedUnits({backup,id:template}).added).toBe(1);
  const trial=simulateSavedUnits({backup,id,secondId});
  expect(trial).toMatchObject({counts:[1,1],added:2,cartons:2,remaining:100,total:4,stop:"stock"});
  const inputs=parseWorkspaceBackup(trial.copy!);
  const plan=restoreWorkspacePlans(trial.copy!,inputs)!;
  expect(inputs.products.map(p=>p.quantity)).toEqual([2,2]);
  expect(plan.palletization?.preparedBySpecification).toEqual({primary:2,mini:2});
  for(const group of [plan.pallets!,plan.placements]){
    expect(group.filter(p=>p.locked).map(p=>p.x)).toEqual([0,1200]);
    expect(group.filter(p=>!p.locked)).toHaveLength(2);
  }
});

it("shares the numeric limit across both templates and rejects ambiguous requests",()=>{
  const backup=JSON.stringify(palletPairFixture());
  const trial=(limit?:number,other=secondId)=>simulateSavedUnits({backup,id,secondId:other,limit});
  expect(trial(0)).toMatchObject({counts:[0,0],added:0,copy:undefined,stop:"limit"});
  expect(trial(1)).toMatchObject({counts:[1,0],added:1,stop:"limit"});
  for(const n of [201,-1,.1,NaN])expect(()=>trial(n)).toThrow();
  for(const other of [id,"missing",""])expect(()=>trial(0,other)).toThrow();
});
it("respects shared fleet stock and does not claim geometry when the only spare is too heavy",()=>{
  const f=palletPairFixture();
  const trial=()=>simulateSavedUnits({backup:JSON.stringify(f),id,secondId});
  f.inputs.palletBuild.maxPallets=3;
  expect(trial()).toMatchObject({added:1,stop:"stock"});
  f.inputs.palletBuild.maxPallets=4;
  f.inputs.container.maxWeight=700;
  expect(trial()).toMatchObject({added:1,counts:[0,1],remaining:0,stop:"payload"});
  f.inputs.container.maxWeight=699;
  expect(trial()).toMatchObject({added:0,copy:undefined,stop:"payload"});
  f.inputs.container.maxWeight=1100;
  f.inputs.container.length=2799;
  expect(trial()).toMatchObject({added:0,copy:undefined,stop:"search"});
});
it("chooses two short units when a long first unit would strand floor space",()=>{
  const f=palletPairFixture();
  f.inputs.container.length=3600;
  f.inputs.palletBuild.additionalSpecs[0].maxPallets=3;
  const backup=JSON.stringify(f);
  expect(simulateSavedUnits({backup,id,secondId})).toMatchObject({added:2,counts:[0,2],remaining:200});
  expect(simulateSavedUnits({backup,id:secondId,secondId:id})).toMatchObject({added:2,counts:[2,0],remaining:200});
});
it("shares inventory across different physical templates using the same specification",()=>{
  const f=palletPairFixture();
  const {pallets,palletization}=f.coordinatePlan;
  f.inputs.container.length=6000;
  f.inputs.container.maxWeight=3000;
  f.inputs.palletBuild.primaryRule.maxPallets=3;
  Object.assign(palletization.specifications[0],{maxPallets:3});
  Object.assign(palletization.preparedBySpecification,{primary:2,mini:0});
  Object.assign(pallets[1],{...pallets[0],id:secondId,x:1200});
  const trial=simulateSavedUnits({backup:JSON.stringify(f),id,secondId});
  expect(trial).toMatchObject({added:1,total:3,stop:"stock"});
});
it("leaves a 1200 mm opening for the long deck, then finishes the other lane with a fourth short deck",()=>{
  const f=palletPairFixture();
  Object.assign(f.inputs.container,{length:3200,doorWidth:1600,width:1600,maxWeight:3500});
  f.inputs.palletBuild.primaryRule.maxPallets=4;
  f.coordinatePlan.palletization.specifications[0].maxPallets=4;
  f.inputs.palletBuild.additionalSpecs[0].maxPallets=5;
  const backup=JSON.stringify(f);
  for(const [a,b] of [[id,secondId],[secondId,id]]){
    const r=simulateSavedUnits({backup,id:a,secondId:b});
    expect(r).toMatchObject({added:5,total:7,counts:a===id?[1,4]:[4,1],remaining:1900});
    const plan=restoreWorkspacePlans(r.copy!,parseWorkspaceBackup(r.copy!))!;
    expect(plan.pallets?.find(p=>!p.locked&&p.dx===1200)).toMatchObject({x:2000,y:0});
    expect(plan.pallets?.filter(p=>p.dy===800&&p.y===800)).toHaveLength(4);
    expect(plan.placements.filter(b=>b.locked)).toHaveLength(2);
  }
});

it("uses three templates with a shared limit and retains all six locks and stock counters",()=>{
  const f=palletTripleFixture(),backup=JSON.stringify(f),thirdId="deck-2";
  const result=simulateSavedUnits({backup,id,secondId,thirdId});
  expect(result).toMatchObject({added:3,cartons:3,total:6,remaining:200,counts:[1,1,1],stop:"stock"});
  const copy=restoreWorkspacePlans(result.copy!,parseWorkspaceBackup(result.copy!))!;
  expect(copy.pallets!.filter(p=>p.locked)).toHaveLength(3);
  expect(copy.placements.filter(b=>b.locked)).toHaveLength(3);
  expect(copy.palletization?.preparedBySpecification).toEqual({primary:2,mini:2,short:2});
  for(const limit of [0,1,2,3]){
    const r=simulateSavedUnits({backup,id,secondId,thirdId,limit});
    expect(r.added).toBe(limit);
    expect(r.counts.reduce((a,b)=>a+b,0)).toBe(limit);
  }
  expect(()=>simulateSavedUnits({backup,id,thirdId})).toThrow();
  expect(()=>simulateSavedUnits({backup,id,secondId,thirdId:id})).toThrow();
  f.inputs.container.maxWeight=800;
  expect(simulateSavedUnits({backup:JSON.stringify(f),id,secondId,thirdId}))
    .toMatchObject({added:1,counts:[0,0,1],remaining:0,stop:"payload"});
});

it("separates per-spec stock, payload and the user limit from actual fit",()=>{
  const f=palletPairFixture();
  const run=(limit?:number)=>simulateSavedUnits({backup:JSON.stringify(f),id,secondId,limit});
  expect(run(0)).toMatchObject({stockBound:2,upper:2,added:0,stop:"limit"});
  f.inputs.container.maxWeight=999;
  expect(run()).toMatchObject({stockBound:2,upper:1,added:1});
  f.inputs.container.maxWeight=1000;
  f.inputs.container.length=2799;
  expect(run()).toMatchObject({stockBound:2,upper:2,added:0,stop:"search"});
  f.inputs.palletBuild.maxPallets=3;
  expect(run()).toMatchObject({stockBound:1,upper:1});
});

it("does not count the same stock twice when selecting two units of one spec",()=>{
  const f=palletPairFixture();
  const plan=f.coordinatePlan;
  f.inputs.container.maxWeight=4000;
  f.inputs.container.length=6000;
  f.inputs.palletBuild.primaryRule.maxPallets=3;
  plan.palletization.specifications[0].maxPallets=3;
  const first=simulateSavedUnits({backup:JSON.stringify(f),id,limit:1});
  const other=JSON.parse(first.copy!).coordinatePlan.pallets.find((p:{locked?:boolean})=>!p.locked);
  const trial=simulateSavedUnits({backup:first.copy!,id,secondId:other.id});
  expect(trial).toMatchObject({stockBound:1,upper:1,added:1});
});
