import {expect,it} from "vitest";
import {restorePackingSnapshot,explainUnloaded} from "./engine";
import type {PackingRequest,ProductInput} from "./types";
const p:ProductInput={id:"p",sku:"P",name:"P",length:100.1,width:89.1,height:100.4,weight:24.35,quantity:10,rotationPolicy:"fixed",stackable:false,maxStackLayers:1,priority:50,color:"#123456"};
function replay(count:number,dim:{length:number,width:number,height:number},product=p,nested=false) {
  const input:PackingRequest={mode:"mixed",strategy:"maximum",workflow:"direct",clearance:0,container:{id:"c",name:"C",...dim,doorWidth:dim.width,doorHeight:dim.height,maxWeight:1000},products:[product]};
  const placements=Array.from({length:count},(_,i)=>({id:"b"+i,sku:product.sku,productId:product.id,x:nested?0:Number((i*product.length).toFixed(6)),y:0,z:nested?i*20:0,dx:product.length,dy:product.width,dz:product.height,layer:nested?i+1:1,weight:product.weight,orientation:"LWH"}));
  const result=restorePackingSnapshot(input,{placements,strategy:"maximum"});expect(result.validation.valid).toBe(true);expect(result.metrics.loadedCount).toBe(count);return result;
}
it("never calls the last exactly fitting decimal carton volume impossible",()=>{
  const dim={length:1001,width:p.width,height:p.height};
  const nine=replay(9,dim),ten=replay(10,dim);
  expect(ten.metrics.loadedCount).toBe(10);
  expect(explainUnloaded(nine,[p])[0].reasons.join(";")).not.toContain("剩余总容积不足");
});
it("accepts fitting nested item before diagnosing a hard volume limit",()=>{
  const q={...p,length:100,width:100,height:100,weight:1,stackable:true,maxStackLayers:0,maxTopLoadKg:1000,nestingDeltaHeightMm:20,quantity:3};
  const dim={length:100,width:100,height:140};
  const two=replay(2,dim,q,true);expect(replay(3,dim,q,true).metrics.loadedCount).toBe(3);
  expect(explainUnloaded(two,[q])[0].reasons.join(";")).not.toContain("剩余总容积不足");
});
it.each([[1000.999,true],[1001,false],[1001.001,false]] as const)("strict decimal adjacent capacity %s", (length,expected)=>{
  const nine=replay(9,{length,width:p.width,height:p.height});
  expect(explainUnloaded(nine,[p])[0].reasons.some(s=>s.includes("剩余总容积不足"))).toBe(expected);
});
it("does not use an approximate effective/occupied aggregate as proof",()=>{
  const nine=replay(9,{length:1001,width:p.width,height:p.height});
  const approximate={...nine,metrics:{...nine.metrics,effectiveVolume:100,loadedVolume:99}};
  expect(explainUnloaded(approximate,[p])[0].reasons.join(";")).not.toContain("剩余总容积不足");
});
it("does not turn removed site space or a non-cuboid proxy into certainty",()=>{
  const nine=replay(9,{length:1001,width:p.width,height:p.height});
  const fixture={...nine,container:{...nine.container,exclusions:[{id:"z",name:"reserved",kind:"reserved" as const,x:900.9,y:0,z:0,dx:60,dy:60,dz:60}]},metrics:{...nine.metrics,effectiveVolume:nine.metrics.effectiveVolume-216000}};
  expect(explainUnloaded(fixture,[p])[0].reasons.join(";")).not.toContain("剩余总容积不足");
  expect(explainUnloaded(fixture,[{...p,cargoShape:"cylinder"}])[0].reasons.join(";")).not.toContain("剩余总容积不足");
});
