import {describe, expect, it} from "vitest";
import {doorPalletRows} from "./door-pallet-rows";
import {PUBLIC_WORKBENCH_CASES} from "./industry-cases";
import type {PreparedUnit} from "./palletize";
import type {PackingRequest, PlacedBox, ProductInput} from "./types";

function alternatives(capacity: number, nextStop=1, differentDeck=false) {
  const grid=PUBLIC_WORKBENCH_CASES["compact-grid"];
  const products=["a","b"].map(id=>({...grid.products[0],id,sku:id,quantity:1}));
  const request:PackingRequest={
    mode:"mixed",workflow:"palletized",strategy:"practical",clearance:10,practicalTargetUtilization:.8,
    container:{...grid.container,length:1220,width:1100,doorWidth:1040,loadingAccess:"rear"},products,
    delivery:{a:{stop:1,customer:"",destination:""},b:{stop:nextStop,customer:"",destination:""}},
  };
  const byId=new Map<string,PreparedUnit>();
  const units:ProductInput[]=products.map((p,i)=>{
    const id="deck-"+i;
    const box:PlacedBox={id:p.id,productId:p.id,sku:p.id,name:p.name,color:p.color,x:0,y:0,z:0,
      dx:1200,dy:1000,dz:400,weight:p.weight,orientation:"LWH",layer:1};
    byId.set(id,{id,cargo:[box],specificationId:i&&differentDeck?"second":"same",height:544,
      weight:43,tail:i===1,topCapacity:i?0:capacity});
    return {...p,id,length:1200,width:1000,height:544,weight:43,allowedOrientations:["LWH"],
      stackable:i===0,maxTopLoadKg:i?0:capacity,maxStackLayers:2};
  });
  const baseline={...byId.get(units[0].id)!.cargo[0],productId:units[0].id,dz:544,weight:43};
  return [...doorPalletRows(request,units,byId,[baseline])].filter(row=>row.length===2);
}

describe("complementary intact pallets",()=>{
  it("uses a supported column for two different SKUs on the same route",()=>{
    const [stack]=alternatives(43);
    expect(stack.map(p=>[p.productId,p.z])).toEqual([["deck-0",0],["deck-1",544]]);
    expect(stack[0].x).toBe(stack[1].x);
    expect(stack[0].y).toBe(stack[1].y);
  });
  it("preserves tare, stops and specification identity",()=>{
    expect(alternatives(42.99)).toEqual([]);
    expect(alternatives(50,2)).toEqual([]);
    expect(alternatives(50,1,true)).toEqual([]);
    expect(alternatives(50,0)).toEqual([]);
  });
});
