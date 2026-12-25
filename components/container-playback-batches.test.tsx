import {describe,it,expect} from "vitest";
import * as THREE from "three";
import {cargoRenderBatches,cargoRenderBatchKey,updateCargoInstances} from "./container-scene";
import type {PlacedBox} from "../lib/packing/types";

const box=(id:string,x:number,extra:Partial<PlacedBox>={}):PlacedBox=>({
  id,productId:"P",sku:"Q",name:"carton",color:"#abc123",x,y:0,z:0,dx:1,dy:1,dz:1,weight:1,orientation:"LWH",layer:1,...extra,
});

describe("stable cargo playback batches",()=>{
  it("distinguishes a loaded pallet and a carton even for identical SKU, dimensions and heat color",()=>{
    const a=box("pallet",0,{dx:1200,dy:800,dz:1050}),b={...a,id:"carton",x:1200};
    const ids=new Set([a.id]),heat=new Map([a,b].map(x=>[x.id,"#aaccee"]));
    const normal=cargoRenderBatches([a,b],{},heat);
    expect(normal.size).toBe(1);
    expect([...normal.values()][0].baseHeight).toBeUndefined();
    const plan=cargoRenderBatches([a,b],{},heat,ids);
    expect(plan.size).toBe(2);
    expect(plan.get(cargoRenderBatchKey(a,"#aaccee",ids))).toMatchObject({
      sku:a.sku,capacity:1,example:a,cargoType:"pallet",baseHeight:144,handlingPallet:true,heatTint:true,
    });
    expect(plan.get(cargoRenderBatchKey(b,"#aaccee",ids))?.baseHeight).toBeUndefined();
    const proxy=cargoRenderBatches([a,b],{},heat,ids,true);
    expect(proxy.get(cargoRenderBatchKey(a,"#aaccee",ids))?.baseHeight).toBe(0);
  });
  it("honours the local height axis, a measured base, and very thin handling units",()=>{
    const a=box("pallet",0,{dx:72,dy:1200,dz:900,orientation:"HLW"});
    const render=(palletBaseHeight?:number)=>[...cargoRenderBatches([a],{P:{cargoType:"pallet",palletBaseHeight}},undefined,new Set([a.id])).values()][0];
    expect(render(30.5).baseHeight).toBe(30.5);
    for(const h of [undefined,NaN,999,0]){
      expect(render(h).baseHeight).toBeGreaterThan(0);
      expect(render(h).baseHeight).toBeLessThan(a.dx);
    }
  });
  it("separates same color heat paints, rotations and differing physical sizes while reserving full count",()=>{
    const a=box("a",0),b=box("b",2),hot=box("hot",4),turned=box("axis",6,{orientation:"WLH"}),long=box("long",8,{dx:2});
    const groups=cargoRenderBatches([a,b,hot,turned,long],{},new Map([["hot","#abc123"]]));
    expect(groups.size).toBe(4);
    expect(groups.get(cargoRenderBatchKey(a))?.capacity).toBe(2);
    expect(groups.get(cargoRenderBatchKey(hot,"#abc123"))?.heatTint).toBe(true);
    expect(groups.get(cargoRenderBatchKey(turned))?.example).toBe(turned);
    expect(groups.get(cargoRenderBatchKey(long))?.capacity).toBe(1);
  });
  it("does not raycast hidden slots, reuses populated matrices, and shares exact label positions",()=>{
    const geo=new THREE.BoxGeometry(),mat=new THREE.MeshBasicMaterial(),mesh=new THREE.InstancedMesh(geo,mat,3),label=new THREE.InstancedMesh(geo,mat,3);
    const a=box("a",0),b=box("b",10),c=box("c",20),offset=new THREE.Vector3(),transform=new THREE.Object3D();
    const m=new THREE.Matrix4(),n=new THREE.Matrix4();
    try{
      let cache=updateCargoInstances(mesh,label,[a,b,c],1,offset,0,transform,null);
      expect(mesh.count).toBe(3);expect(label.count).toBe(3);
      const visibleVersion=mesh.instanceMatrix.version;
      const checkHit=(x:number)=>new THREE.Raycaster(new THREE.Vector3(x+.5,.5,-2),new THREE.Vector3(0,0,1)).intersectObject(mesh).map(hit=>hit.instanceId);
      expect(checkHit(20)).toContain(2);
      cache=updateCargoInstances(mesh,label,[a],1,offset,0,transform,cache);
      expect(mesh.count).toBe(1);expect(label.count).toBe(1);expect(checkHit(20)).toEqual([]);expect(checkHit(0)).toContain(0);
      cache=updateCargoInstances(mesh,label,[],1,offset,0,transform,cache);
      expect(mesh.count).toBe(0);expect(checkHit(0)).toEqual([]);
      cache=updateCargoInstances(mesh,label,[a,b,c],1,offset,0,transform,cache);
      expect(mesh.instanceMatrix.version).toBe(visibleVersion);
      expect(checkHit(20)).toContain(2);
      const moved={...c,x:30};
      updateCargoInstances(mesh,label,[moved],1,offset,0,transform,cache);
      expect(mesh.instanceMatrix.version).toBeGreaterThan(visibleVersion);
      expect(checkHit(30)).toContain(0);expect(checkHit(20)).toEqual([]);
      mesh.getMatrixAt(0,m);label.getMatrixAt(0,n);
      expect(m.elements).toEqual(n.elements);
      expect(new THREE.Vector3().setFromMatrixPosition(m).x).toBe(30.5);
    }finally{mesh.dispose();label.dispose();mat.dispose();geo.dispose();}
  });
});
