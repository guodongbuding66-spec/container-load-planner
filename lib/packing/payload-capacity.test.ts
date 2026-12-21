import {describe, expect, it} from "vitest";
import {calculateReverseCounts, explainUnloaded, pack} from "./engine";
import {payloadCapacity, payloadMass} from "./payload-capacity";
import type {PackingRequest} from "./types";

function request(maxWeight: number, weight = 29.6): PackingRequest {
  return {mode:"single", strategy:"maximum", workflow:"direct", clearance:0, practicalTargetUtilization:0.95,
    container:{id:"fractional-payload",name:"Synthetic decimal payload",category:"container",loadingAccess:"rear",
      length:1600,width:100,height:100,doorWidth:100,doorHeight:100,maxWeight},
    products:[{id:"p",sku:"P",name:"Audit carton",length:100,width:100,height:100,quantity:16,weight,
      rotationPolicy:"fixed",stackable:false,maxStackLayers:1,priority:50,color:"#123456"}]};
}

describe("decimal payload bound", () => {
  it.each([[177.599999,5],[177.6,6],[177.600001,6],[207.199999,6],[207.2,7]])(
    "honors kg equality without rounding up a strictly insufficient %.6f kg", (kg,count) => {
      const input=request(kg);
      for(const strategy of ["maximum","practical"] as const){
        const result=pack({...input,strategy});
        expect(result.validation.valid).toBe(true);
        expect(result.metrics.loadedCount).toBe(count);
        expect(result.quoteEstimate?.predictedSets).toBe(count);
        expect(result.quoteEstimate?.withinWeightBound).toBe(true);
        expect(result.quoteEstimate?.predictedGrossWeightKg).toBeLessThanOrEqual(kg);
      }
      const reverse=calculateReverseCounts(input,1,1);
      expect(reverse.weightLimitedTotal).toBe(count);
      expect(reverse.recommendedTotal).toBe(count);
    },
  );
  it("keeps exact two-carton premiums and canonical decimal tare before the floor", () => {
    expect(payloadCapacity([1.2,-0.3], [0.1,0.2])).toBe(3);
    expect(payloadCapacity([1.199999,-0.3], [0.1,0.2])).toBe(2);
    expect(payloadCapacity([[27,0.4],-10.2],[[0.1,2],0.1])).toBe(2);
    expect(payloadMass([[0.1,3]])).toBe(0.3);
    expect(payloadCapacity(0.0000003,0.0000001)).toBe(3);
    expect(payloadCapacity(0.29999999999999993,0.1)).toBe(2);
  });
});

it.each([[243.499999,true],[243.5,false],[243.500001,false]] as const)(
  "labels %.6f kg as a hard constraint only if the next carton exceeds it", (kg,expected) => {
    const input=request(kg,24.35);
    input.container.length=900;
    input.mode="mixed";
    const result=pack(input);
    expect(result.validation.valid).toBe(true);
    expect(result.metrics.loadedCount).toBe(9);
    expect(result.metrics.grossWeight).toBe(219.15);
    expect(explainUnloaded(result,input.products)[0].reasons.some(reason=>reason.includes("剩余载重不足"))).toBe(expected);
  },
);
