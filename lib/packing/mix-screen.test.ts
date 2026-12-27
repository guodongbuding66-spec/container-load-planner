import {describe, expect, it} from "vitest";
import {mixCompare, type MixPlan, type MixLoad} from "./consolidation";
import {mixScreen,ratedPressure} from "./mix-screen";
import {packLoadingWorkflow} from "./pack-loading";
import {reviewPlan} from "./plan-review";
import {CONTAINER_PRESETS,SAMPLE_PRODUCTS} from "./presets";
import type {PlacedPallet} from "./types";
import {unitContentsKey} from "./unit-envelope";

function fixture(){
  const products=[{...SAMPLE_PRODUCTS[0],quantity:1,length:1000,width:600,height:800}];
  const container={...CONTAINER_PRESETS[0],width:2400,doorWidth:2300,doorHeight:2100};
  const plan=packLoadingWorkflow({container,products,workflow:"direct",clearance:10,mode:"mixed"});
  const checks=reviewPlan(plan,products);
  const box={...plan.placements[0],x:200,y:80,z:0,dx:1000,dy:600,dz:800};
  return {plan:{...plan,placements:[box]},box,checks};
}

describe("vehicle-specific consolidation review",()=>{
  it("shows static load and missing ratings only for a complete scan",()=>{
    const {plan,checks}=fixture();
    const gaps=checks.transportGaps!;
    const supportReview={peakKg:573.75,peakSku:"B",unknown:7,spanning:0,examples:[]};
    const scan=(complete:boolean)=>mixScreen(plan,{...checks,transportGaps:{...gaps,complete,supportReview}});
    expect(scan(true).support).toEqual({peakKg:573.75,peakSku:"B",unknown:7});
    expect(scan(false).support).toBeUndefined();
    expect(mixScreen(plan,{...checks,transportGaps:undefined}).support).toBeUndefined();
  });
  it("uses real line IDs and the stricter upright limit, preserving zero and unknown ratings",()=>{
    const {box}=fixture();
    const a={...box,id:"x",productId:"item-1",z:0};
    const b={...box,id:"y",productId:"item-2",z:a.dz};
    const p={...SAMPLE_PRODUCTS[0],sku:a.sku,height:a.dz,id:a.productId};
    const q={...p,id:b.productId,maxTopLoadKg:0};
    expect(ratedPressure([a,b],[p])).toBeUndefined();
    expect(ratedPressure([a,b],[p,q])).toMatchObject({productId:q.id,loadKg:0,limitKg:0,ratio:0});
    const critical=ratedPressure([a,b],[{...p,maxTopLoadKg:b.weight*5,topLoadByVerticalAxis:{height:b.weight*2}},q]);
    expect(critical).toMatchObject({productId:p.id,ratio:.5,limitKg:b.weight*2,loadKg:b.weight});
    expect(ratedPressure([a,b],[{...p,maxTopLoadKg:0},q])).toBeUndefined();
  });
  it("counts clearance once, distinguishes extra width and preserves signed deficits",()=>{
    const {plan,checks,box}=fixture();
    expect(mixScreen(plan,checks).door).toEqual({left:40,right:1660,top:1300,head:210,rear:plan.container.length-1210,extraSide:30});
    const shifted={...box,y:1740.25,z:1300.125};
    expect(mixScreen({...plan,placements:[shifted]},checks).door)
      .toEqual({left:1700.25,right:-.25,top:-.125,head:210,rear:plan.container.length-1210,extraSide:-10.25});
  });
  it("includes the measured deck envelope and suppresses stale measurements",()=>{
    const {plan,checks,box}=fixture();
    const deck:PlacedPallet={id:"deck",presetId:"deck",name:"deck",orientation:"LWH",
      x:100,y:65,z:0,dx:1200,dy:930,dz:120,weight:35,maxLoad:1200};
    const placements=[{...box,z:120,palletIds:[deck.id]}];
    deck.measuredEnvelope={version:1,date:"2026-02-04",source:"tape",contentsKey:unitContentsKey(deck,placements),
      length:1200,width:950,height:1100,leftProtrusion:20,noseProtrusion:0};
    const withDeck={...plan,pallets:[deck],placements,palletization:{} as NonNullable<typeof plan.palletization>};
    expect(mixScreen(withDeck,checks).door).toEqual({left:5,right:1345,top:1000,head:110,rear:plan.container.length-1310,extraSide:-5});
    expect(mixScreen({...withDeck,placements:[{...placements[0],z:125}]},checks).door).toBeUndefined();
  });
  it("does not infer a pass from an omitted check, an open deck or partial coordinates",()=>{
    const {plan,checks}=fixture();
    expect(mixScreen({...plan,placements:[]},checks).door).toBeUndefined();
    expect(mixScreen({...plan,container:{...plan.container,loadingAccess:"open"}},checks).door).toBeUndefined();
    expect(mixScreen(plan,{...checks,transportGaps:undefined,checks:[]})).toMatchObject({
      gaps:undefined,securing:"unverified",
    });
  });
  it("uses extra door width only as a tie-break after completion, access and engineering review",()=>{
    const option=(extraSide:number):MixPlan=>({
      loads:[{screen:{door:{extraSide}}} as MixLoad],left:[0],missing:0,added:20,
      utilization:.82,freight:300,moves:12,issues:0,unknown:0,failures:0,
    });
    for(const goal of ["space","money","handling"] as const){
      expect(mixCompare(goal,option(50),option(10))).toBeLessThan(0);
      for(const key of ["issues","failures","missing","unknown"] as const)
        expect(mixCompare(goal,{...option(50),[key]:1},option(10))).toBeGreaterThan(0);
    }
  });
});
