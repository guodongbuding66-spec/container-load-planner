import {it,expect} from "vitest";
import {focusBounds,resolveReviewFocus,sharedSupports} from "./review-focus";
import {reviewTransportGaps} from "./transport-gaps";
import {pack} from "./engine";
import {SAMPLE_PRODUCTS,CONTAINER_PRESETS} from "./presets";

function fixture(){
  const plan=pack({mode:"mixed",workflow:"direct",strategy:"practical",container:CONTAINER_PRESETS[2],
    clearance:10,products:[{...SAMPLE_PRODUCTS[0],quantity:1,length:100,width:100,height:100}]});
  const a={...plan.placements[0],id:"a",x:0,y:0,z:0,dx:1790,dy:150,dz:190};
  plan.placements=[a,{...a,id:"b",y:150,dy:380},{...a,id:"c",x:1790,dx:20},
    {...a,id:"d",x:1790,y:150,dx:20,dy:380},{...a,id:"upper",dx:1810,dy:530,z:190,dz:150}];
  const report=reviewTransportGaps(plan,{loads:new Map(),unknown:0})!;
  return {report,bridges:sharedSupports(plan.placements)};
}
it("locates a 20 × 150 mm strip at the true contact plane and switches bases without moving cargo",()=>{
  const {bridges,report}=fixture();
  expect(bridges).toHaveLength(1);
  const pick={kind:"support" as const,id:"upper"};
  const a=resolveReviewFocus(report,bridges,pick)!;
  expect(a.mark).toMatchObject({x:1790,y:0,z:190,dx:20,dy:150,dz:0,surface:true,caption:"#3 · 0.31%"});
  const b=resolveReviewFocus(report,bridges,{...pick,lowerId:"d"})!;
  expect(b.mark).toMatchObject({x:1790,y:150,z:190,dx:20,dy:380,dz:0});
  expect(bridges[0].patches.reduce((s,p)=>s+p.percent,0)).toBeCloseTo(100);
  expect(resolveReviewFocus(report,bridges,{...pick,lowerId:"missing"})).toBeUndefined();
  expect(resolveReviewFocus({...report,complete:false},bridges,pick)).toBeUndefined();
});
it("frames negative reserves and tall end gaps together with the source carton",()=>{
  const {report,bridges}=fixture();
  const source=bridges[0].box;
  const gap=report.examples[0];
  expect(resolveReviewFocus(report,bridges,{kind:"gap",id:gap.id})?.mark).toMatchObject({id:gap.id,dx:gap.dx,dy:gap.dy,dz:gap.dz});
  expect(resolveReviewFocus(report,bridges,{kind:"gap",id:"gone"})).toBeUndefined();
  expect(focusBounds(source,{x:-10,y:0,z:250,dx:3000,dy:30,dz:120})).toEqual({x:-10,y:0,z:190,dx:3000,dy:530,dz:180});
});
it("only highlights category maxima in red when the scan is complete",()=>{
  const {report,bridges}=fixture();
  const end=report.examples.find(g=>g.kind==="container-end"&&g.distanceMm===report.largestEndMm)!;
  const pick={kind:"gap" as const,id:end.id};
  expect(resolveReviewFocus(report,bridges,pick)!.mark.color).toBe("#dc2626");
  expect(resolveReviewFocus({...report,complete:false},bridges,pick)!.mark.color).toBe("#db670f");
});
