import { describe, expect, it } from "vitest";
import { setupDualShoulder, type Inputs, type Shape } from "./dual-shoulder-geometry";
import { rankShoulderProjection } from "./dual-shoulder-search";

const makeBox=(length:number,width:number,height:number,quantity:number)=>({length,width,height,quantity});
const model:Inputs={
  length:12240,width:2360,height:2690,doorWidth:2340,doorHeight:2600,clearance:10,
  products:[
    makeBox(1760,540,140,46), makeBox(1210,555,290,50), makeBox(1900,390,195,45),
    makeBox(1260,550,240,49), makeBox(1840,550,175,46), makeBox(1260,660,105,52),
    makeBox(1540,660,105,32),
  ],
};
const pattern=(boxes:Shape[],order:number[])=>boxes.map(b=>[order[b.t],b.x,b.y,b.z,b.dx,b.dy,b.dz].join(",")).sort();

describe("derived dual-shoulder candidates",()=>{
  it("derives the same rectangles from an invented order even when its rows are reversed",()=>{
    const ctx=setupDualShoulder(model)!;
    expect(ctx).toBeTruthy();
    const boxes=ctx.build(ctx.seed())!;
    expect(boxes).toBeTruthy();
    expect(model.products.map((_,i)=>boxes.filter(b=>b.t===i).length)).toEqual(model.products.map(p=>p.quantity));
    const order=model.products.map((_,i)=>i).reverse();
    const reverse=setupDualShoulder({...model,products:order.map(i=>model.products[i])})!;
    expect(reverse).toBeTruthy();
    const rev=reverse.build(reverse.seed())!;
    expect(pattern(rev,order)).toEqual(pattern(boxes,model.products.map((_,i)=>i)));
    const overlap=(a:Shape,b:Shape)=>a.x<b.x+b.dx&&b.x<a.x+a.dx&&a.y<b.y+b.dy&&b.y<a.y+a.dy&&a.z<b.z+b.dz&&b.z<a.z+a.dz;
    expect(boxes.some((a,i)=>boxes.slice(i+1).some(b=>overlap(a,b)))).toBe(false);
  });

  it("declines disallowed reorientation, incompatible dimensions and non-rear access",()=>{
    const fixed=model.products.map((p,i)=>i===6?{...p,rotationPolicy:"fixed" as const}:p);
    expect(setupDualShoulder({...model,products:fixed})).toBeNull();
    expect(setupDualShoulder({...model,width:2000,doorWidth:1990})).toBeNull();
    expect(setupDualShoulder({...model,loadingAccess:"open"})).toBeNull();
  });

  it("keeps internal holes distinct from terminal space in the heuristic",()=>{
    const frame={left:0,right:100,head:0,door:500};
    const a={t:0,x:0,y:0,z:0,dx:100,dy:100,dz:100};
    expect(rankShoulderProjection([a,{...a,x:100}],frame).internal).toBe(0);
    expect(rankShoulderProjection([a,{...a,x:155}],frame).internal).toBe(55);
  });
});
