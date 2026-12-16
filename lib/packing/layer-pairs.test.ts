import {it,expect} from "vitest";
import {adjacentPairs,relocate} from "./layer-pairs";
import {rowFixture} from "../../scripts/row-trial-fixture.mjs";
import type {PlacedBox} from "./types";

function rows(){
  const base=rowFixture().coordinatePlan.placements[0] as PlacedBox;
  const a={...base,x:0,y:0,locked:false};
  return [a,{...a,id:"low",z:400},{...a,id:"high",z:800},
    {...a,id:"left",y:600,dy:300},{...a,id:"right",y:900,dy:300}];
}
it("moves both upper cartons without touching their shared foundation",()=>{
  const source=rows();
  const [steps]=adjacentPairs(source,source[0].id,new Set(),1200,1200);
  const result=relocate(source,steps);
  expect(source).toEqual(rows());
  expect(result.map(b=>b.y)).toEqual([0,600,600,600,900]);
  expect(result.map(b=>b.z)).toEqual([0,400,800,0,0]);
});
it("rejects a cracked or uneven shelf, locked pair, repeated move and insufficient height",()=>{
  for(const [index,delta] of [[3,{dy:299}],[3,{dz:399}],[1,{locked:true}],[2,{locked:true}]] as const){
    const source=rows();
    Object.assign(source[index],delta);
    expect(adjacentPairs(source,"high",new Set(),1200,1200)).toEqual([]);
  }
  expect(adjacentPairs(rows(),"high",new Set(["low"]),1200,1200)).toEqual([]);
  expect(adjacentPairs(rows(),"high",new Set(),1199,1200)).toEqual([]);
});
