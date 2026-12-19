import {describe,expect,it} from "vitest";
import {pack} from "./engine";
import type {PackingRequest, ProductInput} from "./types";

function request(caseName: "pinwheel"|"scale", unit: number, reverse:boolean): PackingRequest {
  const pin=caseName==="pinwheel", length=(pin?4:6)*unit, width=(pin?4:5)*unit, height=unit;
  const dimensions: ReadonlyArray<readonly [number,number,number,ProductInput["rotationPolicy"]]> =
    pin ? [[2,2,2,"upright"],[1,3,4,"upright"],[2,3,3,"upright"]] : [[3,1,2,"fixed"],[3,1,4,"upright"],[1,4,4,"upright"]];
  const products=dimensions.map(([l,w,qty,rotationPolicy],i):ProductInput=>({
    id:"sku-"+i,sku:"SKU-"+i,name:"Synthetic carton "+i,length:l*unit,width:w*unit,height:unit,
    weight:10,quantity:qty,rotationPolicy,stackable:false,maxStackLayers:1,priority:50,color:"#224477"
  }));
  return {container:{id:"compact-floor",name:"Synthetic floor",category:"container",loadingAccess:"rear",length,width,height,doorWidth:width,doorHeight:height,maxWeight:pin?120:90},
    mode:"mixed",workflow:"direct",strategy:"maximum",clearance:0,products:reverse?products.reverse():products};
}
describe("bounded compact-floor candidate",()=>{
  for (const [weight,capacity] of [[0.14,0.7],[0.28,1.4],[0.56,2.8],[19.46,97.3]]) {
    it("combines the pinwheel with the exact decimal payload limit "+capacity,()=>{
      const input=request("pinwheel",100,false);
      input.products=input.products.map(p=>({...p,weight}));
      for(const [maxWeight,expected] of [[capacity,5],[Number((capacity-0.001).toFixed(4)),4]]) {
        const result=pack({...input,container:{...input.container,maxWeight}});
        expect(result.validation.valid).toBe(true);
        expect(result.metrics.loadedCount).toBe(expected);
      }
    });
  }
  for(const unit of [25.4, 100, 101.6]) for(const reverse of [false,true]){
    it("finds five pinwheel cartons ("+unit+" mm, reverse="+reverse+")",()=>{
      const result=pack(request("pinwheel",unit,reverse));
      expect(result.validation.valid).toBe(true);
      expect(result.metrics.loadedCount).toBe(5);
      expect(result.metrics.grossWeight).toBe(50);
    });
    it("finds nine loaded cartons despite decimal scale ("+unit+" mm, reverse="+reverse+")",()=>{
      const result=pack(request("scale",unit,reverse));
      expect(result.validation.valid).toBe(true);
      expect(result.metrics.loadedCount).toBe(9);
      expect(result.metrics.grossWeight).toBe(90);
    });
  }
});
