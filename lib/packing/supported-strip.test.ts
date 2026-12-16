import {expect,it} from "vitest";
import {orderCapacityFixture} from "../../tests/order-capacity-fixture";
import {packLoadingWorkflow} from "./pack-loading";
import {inspectSupportedStrip} from "./supported-strip";

it("matches independent 1-cell scans across stepped and discontinuous surfaces",()=>{
  const request=orderCapacityFixture(1);
  request.workflow="direct";
  request.palletBuild=undefined;
  const plan=packLoadingWorkflow(request);
  const sample=plan.placements[0];
  const item={...request.products[0],minimumSupportRatio:1,length:400,width:200,height:200};
  plan.clearance=0;
  plan.container={...plan.container,length:700,width:500,height:600};
  let state=21;
  const next=()=>{state=(state*16807)%2147483647;return state%6;};
  for(let trial=0;trial<50;trial++){
    const columns=Array.from({length:7},()=>Array.from({length:5},()=>next()));
    plan.placements=columns.flatMap((row,x)=>row.flatMap((h,y)=>!h?[]:
      [{...sample,id:x+"-"+y,x:100*x,y:100*y,z:0,dx:100,dy:100,dz:h*100}]));
    const result=inspectSupportedStrip(plan,[item],item)!;
    for(const strip of result.strips){
      let longest=0;
      for(let z=0;z<=4;z++)for(let y=0;y+strip.width/100<=5;y++){
        let run=0;
        for(const row of columns){
          run=row.slice(y,y+strip.width/100).every(h=>h===z)?run+100:0;
          longest=Math.max(longest,run);
        }
      }
      expect(strip.length).toBe(longest);
    }
  }
  expect(inspectSupportedStrip({...plan,workflow:"palletized"},[item],item)).toBeUndefined();
  expect(inspectSupportedStrip(plan,[item],{...item,protectionGap:10})).toBeUndefined();
  expect(inspectSupportedStrip(plan,[item],{...item,rotationPolicy:"any"})).toBeUndefined();
});
