import {it} from "vitest";
import assert from "node:assert/strict";
import {palletPairFixture} from "../../scripts/pallet-pair-fixture.mjs";
import {simulateSavedUnits} from "./saved-unit-trial";
import {parseWorkspaceBackup,restoreWorkspacePlans} from "./workspace-file";
import {gapUnitInsertionValid} from "./fleet-gap-units";

// Independent enumeration for this family only. Both decks span exactly
// one lane, have fixed orientations, and can be inserted front to back.
function fits(lanes:number[],a:number,b:number):boolean {
  if(!lanes.length)return a===0&&b===0;
  for(let u=0;u<=a;u++)for(let v=0;v<=b;v++)
    if(1200*u+800*v<=lanes[0]&&fits(lanes.slice(1),a-u,b-v))return true;
  return false;
}
for(const count of [1,2,3])it("matches exhaustive deck counts on 600 layouts with "+count+" lane(s)",()=>{
  let improved=0;
  for(const length of [2000,2799,2800,3199,3200,3600,3999,4000,4400,4799,4800,5199,5200,6000,8800])
  for(const weight of [500,699,700,799,800,900,999,1000,1500,3500])
  for(const [na,nb] of [[0,3],[1,1],[3,1],[3,4]]){
    const f=palletPairFixture();
    Object.assign(f.inputs.container,{length,width:count*800,doorWidth:count*800,maxWeight:weight});
    f.inputs.palletBuild.primaryRule.maxPallets=na+1;
    f.coordinatePlan.palletization.specifications[0].maxPallets=na+1;
    f.inputs.palletBuild.additionalSpecs[0].maxPallets=nb+1;
    const lanes=Array.from({length:count},(_,i)=>i?length:length-2000);
    let best=0,solo=0,upper=0;
    for(let a=0;a<=na;a++)for(let b=0;b<=nb;b++){
      if(a+b>6||500+300*a+200*b>weight)continue;
      upper=Math.max(upper,a+b);
      if(!fits(lanes,a,b))continue;
      best=Math.max(best,a+b);
      if(!a||!b)solo=Math.max(solo,a+b);
    }
    const backup=JSON.stringify(f);
    const r=simulateSavedUnits({backup,id:"deck-0",secondId:"deck-1"});
    const [a,b]=r.counts;
    const info=JSON.stringify({length,weight,na,nb,a,b,best,stop:r.stop});
    assert.equal(r.upper,upper,info);
    assert.equal(r.added,best,info);
    assert.equal(a+b,r.added,info);
    assert(a<=na&&b<=nb&&r.remaining===weight-500-300*a-200*b,info);
    assert.equal(Boolean(r.copy),best>0,info);
    if(!r.copy)continue;
    const inputs=parseWorkspaceBackup(r.copy),plan=restoreWorkspacePlans(r.copy,inputs)!;
    const original=restoreWorkspacePlans(backup,parseWorkspaceBackup(backup))!;
    assert(plan.validation.valid&&gapUnitInsertionValid(original,plan,inputs.products),info);
    for(const p of original.pallets!)assert.deepEqual(plan.pallets!.find(u=>u.id===p.id),p,info);
    for(const p of original.placements)assert.deepEqual(plan.placements.find(u=>u.id===p.id),p,info);
    if(best>solo)improved++;
  }
  assert.equal(improved,[38,88,90][count-1]);
});
