import {describe,it,expect} from "vitest";
import {alignMixDoor} from "./mix-door";
import {packLoadingWorkflow} from "./pack-loading";
import {restorePackingSnapshot} from "./engine";
import {auditAccess} from "./access";
import {CONTAINER_PRESETS,SAMPLE_PRODUCTS} from "./presets";
import {DEFAULT_PALLET_BUILD} from "./loading-workflow";
import type {PackingRequest} from "./types";

const base:PackingRequest={
  container:{...CONTAINER_PRESETS[0],doorWidth:2240},mode:"mixed",workflow:"direct",strategy:"practical",clearance:10,
  products:[{...SAMPLE_PRODUCTS[0],id:"carton",quantity:3,length:900,width:700,height:500,weight:50,rotationPolicy:"fixed"}],
  delivery:{carton:{customer:"A",destination:"B",stop:2}},
};

describe("door alignment for consolidation",()=>{
  it("shifts complete rows into the doorway without changing totals, delivery or source coordinates",()=>{
    const first=packLoadingWorkflow(base);
    const min=Math.min(...first.placements.map(b=>b.y));
    const againstWall=restorePackingSnapshot(base,{...first,delivery:base.delivery,placements:first.placements.map(b=>({...b,y:b.y-min}))});
    expect(auditAccess(againstWall).issues.some(i=>i.reason==="door")).toBe(true);
    const next=alignMixDoor(base,againstWall);
    expect(auditAccess(next).valid).toBe(true);
    expect(next.delivery).toEqual(base.delivery);
    expect(next.metrics.grossWeight).toBe(againstWall.metrics.grossWeight);
    expect(Math.min(...againstWall.placements.map(b=>b.y))).toBe(0);
    expect(next.placements.map(b=>[b.productId,b.x,b.z])).toEqual(againstWall.placements.map(b=>[b.productId,b.x,b.z]));
    expect(alignMixDoor(base,next)).toBe(next);
    const locked={...againstWall,placements:againstWall.placements.map(b=>({...b,locked:true}))};
    expect(alignMixDoor(base,locked)).toBe(locked);
  });
  it("re-packs a high stack below the door without changing vehicle capacity or quantities",()=>{
    const request:PackingRequest={...base,container:{...base.container,doorHeight:850}};
    const first=packLoadingWorkflow(request);
    const stack=restorePackingSnapshot(request,{...first,placements:first.placements.map((b,i)=>({...b,
      x:0,y:100,z:i*500,layer:i+1,dx:900,dy:700,dz:500,orientation:"LWH"}))});
    expect(auditAccess(stack).valid).toBe(false);
    expect(alignMixDoor(request,stack,()=>false)).toBe(stack);
    const changed=alignMixDoor(request,stack);
    expect(changed).not.toBe(stack);
    expect(auditAccess(changed).valid).toBe(true);
    expect(changed.container).toEqual(request.container);
    expect(changed.metrics.effectiveVolume).toBe(stack.metrics.effectiveVolume);
    expect(changed.placements).toHaveLength(stack.placements.length);
    expect(changed.placements.every(b=>b.z+b.dz<=840)).toBe(true);
  });
  it("moves deck and contents together, without inventing stops",()=>{
    const request:PackingRequest={...base,workflow:"palletized",delivery:undefined,palletBuild:DEFAULT_PALLET_BUILD};
    const first=packLoadingWorkflow(request);
    const min=Math.min(...first.pallets!.map(p=>p.y));
    const wall=restorePackingSnapshot(request,{...first,pallets:first.pallets!.map(p=>({...p,y:p.y-min})),
      placements:first.placements.map(p=>({...p,y:p.y-min}))});
    const shifted=alignMixDoor(request,wall);
    expect(shifted).not.toBe(wall);
    expect(auditAccess(shifted)).toMatchObject({valid:true,complete:false});
    expect(shifted.pallets![0].y-wall.pallets![0].y).toBe(shifted.placements[0].y-wall.placements[0].y);
  });
});
