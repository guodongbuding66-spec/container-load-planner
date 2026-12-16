import {it,expect} from "vitest";
import {palletTripleFixture} from "../../scripts/pallet-pair-fixture.mjs";
import {simulateSavedUnits} from "./saved-unit-trial";
import {parseWorkspaceBackup,restoreWorkspacePlans} from "./workspace-file";
import {gapUnitInsertionValid} from "./fleet-gap-units";

// All templates are fixed at 800 mm wide. Independently enumerate quantities
// and lane assignments for the five remaining slots in these fixtures.
function fits(lengths:number[],free:number[]):boolean {
  if(!lengths.length)return true;
  return free.some((space,i)=>{
    if(space<lengths[0])return false;
    const next=free.slice();
    next[i]-=lengths[0];
    return fits(lengths.slice(1),next);
  });
}

for(const lanes of [1,2,3])it("matches bounded enumeration with "+lanes+" fixed-width lanes",()=>{
  let tested=0;
  for(const length of [2600,3199,3200,3399,3400,3800,4200,4600,5199,5200,5400,6000])
  for(const weight of [650,799,800,1000,1200,1300,1500,4000])
  for(const stocks of [[1,1,1],[2,1,2],[3,2,4]]){
    const f=palletTripleFixture();
    Object.assign(f.inputs.container,{length,width:lanes*800,doorWidth:lanes*800,maxWeight:weight});
    f.inputs.palletBuild.primaryRule.maxPallets=stocks[0]+1;
    f.coordinatePlan.palletization.specifications.forEach((s,i)=>s.maxPallets=stocks[i]+1);
    const free=Array.from({length:lanes},(_,i)=>length-(i===0?2600:0));
    let best=0,upper=0;
    for(let a=0;a<=stocks[0];a++)for(let b=0;b<=stocks[1];b++)for(let c=0;c<=stocks[2];c++){
      if(a+b+c>5||650+300*a+200*b+150*c>weight)continue;
      upper=Math.max(upper,a+b+c);
      if(fits([...Array(a).fill(1200),...Array(b).fill(800),...Array(c).fill(600)],free))best=Math.max(best,a+b+c);
    }
    const backup=JSON.stringify(f);
    const trial=simulateSavedUnits({backup,id:"deck-0",secondId:"deck-1",thirdId:"deck-2"});
    expect(trial.upper).toBe(upper);
    expect(trial.added,JSON.stringify({lanes,length,weight,stocks})).toBe(best);
    if(best){
      const inputs=parseWorkspaceBackup(trial.copy!);
      const plan=restoreWorkspacePlans(trial.copy!,inputs)!;
      const before=restoreWorkspacePlans(backup,parseWorkspaceBackup(backup))!;
      expect(plan.validation.valid&&gapUnitInsertionValid(before,plan,inputs.products)).toBe(true);
      expect(plan.metrics.grossWeight).toBeLessThanOrEqual(weight);
      for(const box of before.placements)expect(plan.placements.find(p=>p.id===box.id)).toEqual(box);
      for(const deck of before.pallets!)expect(plan.pallets!.find(p=>p.id===deck.id)).toEqual(deck);
    }
    tested++;
  }
  expect(tested).toBe(288);
},60000);
