import { describe, expect, it } from "vitest";
import type { Bundle } from "./manifest-search";
import type { ContainerSpec, ProductInput } from "./types";
import { stackedCover } from "./manifest-stack-cover";

const container:ContainerSpec={
  id:"test",name:"Synthetic box",category:"container",loadingAccess:"rear",
  length:3020,width:2040,height:2200,doorHeight:2010,doorWidth:2020,maxWeight:10000
};
function order(layers:2|99,height=500):Bundle[]{
  const count=4*Math.min(layers,Math.floor(2000/height));
  const lines=["a","b"].map((id,i)=>{
    const product:ProductInput={id,name:id,sku:"shared-sku",length:1500,width:1000,height,weight:80+i*3,
      color:"#abcdef",priority:50,rotationPolicy:"upright",allowedOrientations:["LWH"],
      stackable:true,maxStackLayers:layers,quantity:count,minimumSupportRatio:1};
    return {product,units:1};
  });
  return Array.from({length:count},(_,id)=>({id,kit:"pair",sets:1,cartons:2,stop:2,lines}));
}

describe("complete kits in explicitly enabled stack estimates",()=>{
  for(const [layers,height,limit] of [[2,500,2],[99,500,4],[99,501,3],[99,250,8]] as const){
    it(`limits each stand to ${limit} same-row units at ${height} mm and keeps every reservation`,()=>{
      const input=order(layers,height),snapshot=structuredClone(input);
      const result=stackedCover(input,container,10,2,layers);
      expect(input).toEqual(snapshot);
      expect(result?.loads).toHaveLength(2);
      expect(result?.unplaced).toEqual([]);
      const loaded=result!.loads.flatMap(l=>l.boxes);
      expect(new Set(loaded.map(b=>b.id)).size).toBe(input.length*2);
      expect(result!.loads.flatMap(l=>l.bundles.map(b=>b.id)).sort((a,b)=>a-b)).toEqual(input.map(b=>b.id));
      for(const {boxes,bundles,area} of result!.loads){
        expect(area).toBe(6000000);
        expect(bundles).toHaveLength(input.length/2);
        for(const id of ["a","b"])expect(boxes.filter(b=>b.productId===id)).toHaveLength(input.length/2);
        for(const [i,b] of boxes.entries()){
          expect(b.orientation).toBe("LWH");
          expect(b.weight).toBe(b.productId==="a"?80:83);
          expect(b.y>=10&&b.y+b.dy<=2010&&b.x>=0&&b.x+b.dx<=3000).toBe(true);
          expect(b.z+b.dz).toBeLessThanOrEqual(2000);
          expect(b.layer).toBeLessThanOrEqual(limit);
          if(b.z)expect(boxes.slice(0,i).filter(a=>a.productId===b.productId&&a.x===b.x&&a.y===b.y&&a.z+a.dz===b.z)).toHaveLength(1);
          for(const a of boxes.slice(0,i)){
            const overlaps=a.x+a.dx>b.x&&b.x+b.dx>a.x&&a.y+a.dy>b.y&&b.y+b.dy>a.y&&a.z+a.dz>b.z&&b.z+b.dz>a.z;
            expect(overlaps).toBe(false);
          }
        }
      }
    });
  }
  it("uses spare floor space to avoid a tall column without adding a vehicle",()=>{
    const [a,b]=order(99,250)[0].lines;
    const light={...a.product,length:1490,width:990,quantity:8,weight:10};
    const heavy={...b.product,length:1490,width:990,quantity:6,height:1500,weight:40};
    const input=[light,heavy].flatMap((product,k)=>Array.from({length:product.quantity},(_,i)=>({
      id:k*100+i,stop:1,sets:0,cartons:1,lines:[{product,units:1}]
    })));
    const result=stackedCover(input,container,10,2,99);
    expect(result?.loads).toHaveLength(2);
    const boxes=result!.loads.flatMap(l=>l.boxes);
    expect(boxes).toHaveLength(14);
    expect(boxes.filter(b=>!b.z)).toHaveLength(8);
    expect(Math.max(...boxes.map(b=>b.layer))).toBeLessThanOrEqual(5);
  });
  it("does not bypass a zero or known top load, forbidden stacking, mixed layers or stops",()=>{
    for(const patch of [{maxTopLoadKg:0},{maxTopLoadKg:900},{stackable:false},{bottomOnly:true},{maxStackLayers:1},{protectionGap:12}]){
      const input=order(2);
      Object.assign(input[0].lines[0].product,patch);
      expect(stackedCover(input,container,10,2,2)).toBeUndefined();
    }
    const mixed=order(2);mixed[1].stop=1;
    expect(stackedCover(mixed,container,10,2,2)).toBeUndefined();
  });
  it("returns control to the ordinary solver on infeasible counts, allowed turns or dimensions",()=>{
    expect(stackedCover(order(2),container,10,1,2)).toBeUndefined();
    expect(stackedCover(order(2),{...container,maxWeight:200},10,2,2)).toBeUndefined();
    expect(stackedCover(order(2),{...container,doorHeight:400},10,2,2)).toBeUndefined();
    const fixed=order(2);
    fixed[0].lines[0].product.rotationPolicy="fixed";
    fixed[0].lines[0].product.allowedOrientations=["WLH"];
    expect(stackedCover(fixed,container,10,2,2)).toBeUndefined();
    expect(stackedCover([],container,10,2,2)).toBeUndefined();
  });
});
