import { expect, it } from "vitest";
import * as THREE from "three";
import { TRANSPORT_PRESETS } from "./transport-library";
import { createTransportParts, type TransportPart } from "./transport-model";
import { configureTransportMap, createTransportDetailGeometry, transportAsset, transportSurface, transportSurfaceMaterial, transportTileMm } from "./transport-materials";

const sample=(part:Partial<TransportPart>):TransportPart=>({name:"side-wall",shape:"box",role:"body",position:[0,0,0],size:[1200,200,20],...part});

it("distinguishes coated panels, bare hardware, neutral alloys, floor and tires",()=>{
  expect(transportSurface(sample({}),"40hq")).toBe("panel");
  expect(transportSurface(sample({name:"door-lock-rod",role:"frame"}),"40hq")).toBe("zinc");
  expect(transportSurface(sample({name:"floor",role:"floor"}),"20rf")).toBe("alloy");
  expect(transportSurface(sample({name:"floor",role:"floor"}),"20gp")).toBe("floor");
  expect(transportSurface(sample({name:"wheel",role:"tire",shape:"wheel"}),"truck-4.2")).toBe("rubber");
  expect(transportSurface(sample({name:"uld-back",shape:"prism"}),"ake")).toBe("alloy");
  expect(transportAsset("glass")).toBeUndefined();
});

it("treats albedo as sRGB and normal/ORM as linear, packing both roughness and metalness",()=>{
  const color=configureTransportMap(new THREE.Texture(),true);
  const normal=configureTransportMap(new THREE.Texture(),false);
  const orm=configureTransportMap(new THREE.Texture(),false);
  const textures={"painted-steel":{color,normal,orm},"marine-plywood":{color,normal,orm}};
  expect(color.colorSpace).toBe(THREE.SRGBColorSpace);
  expect(normal.colorSpace).toBe(THREE.NoColorSpace);
  expect(orm.colorSpace).toBe(THREE.NoColorSpace);
  expect(color.wrapS).toBe(THREE.RepeatWrapping);
  expect(color.minFilter).toBe(THREE.LinearMipmapLinearFilter);
  expect(transportSurfaceMaterial("panel",textures)).toMatchObject({map:color,normalMap:normal,roughnessMap:orm,metalnessMap:orm});
  expect(transportSurfaceMaterial("cab",textures)).toMatchObject({map:null,normalMap:normal,roughnessMap:orm,metalnessMap:orm});
  expect(transportSurfaceMaterial("floor",textures)).toMatchObject({map:color,metalness:0,metalnessMap:null});
  expect(transportSurfaceMaterial("panel",{},"#123456")).toMatchObject({color:"#123456",map:null,normalMap:null});
});

it("repeats wood at the same physical scale without changing nominal box dimensions",()=>{
  const draw=(length:number)=>createTransportDetailGeometry(sample({size:[length,22,600]}),"floor");
  const [tileU,tileV]=transportTileMm("floor");
  for(const n of [600,1200,11999]){
    const g=draw(n),u=g.getAttribute("uv"),idx=g.getIndex()!;
    const top=g.groups[2]; // +Y, with grain parallel to transport length.
    const face=Array.from({length:top.count},(_,i)=>idx.getX(top.start+i));
    const spread=(coord:"getX"|"getY")=>Math.max(...face.map(i=>u[coord](i)))-Math.min(...face.map(i=>u[coord](i)));
    expect(spread("getX")).toBeCloseTo(n/tileU,5);
    expect(spread("getY")).toBeCloseTo(600/tileV,5);
    g.computeBoundingBox();
    expect(g.boundingBox?.getSize(new THREE.Vector3()).toArray()).toEqual([n,22,600]);
    g.dispose();
  }
});

it("does not stretch wheel treads or omit UVs on cut-angle profiles",()=>{
  const w=createTransportDetailGeometry(sample({role:"tire",shape:"wheel",size:[640,640,180]}),"rubber");
  const x=w.getAttribute("uv").getX.bind(w.getAttribute("uv"));
  expect(Math.max(...Array.from({length:w.getAttribute("uv").count},(_,i)=>x(i)))).toBeCloseTo(Math.PI*640/130,5);
  w.dispose();
  let profiles=0;
  for(const c of TRANSPORT_PRESETS)for(const p of createTransportParts(c)){
    if(!p.profile)continue;
    profiles++;
    const g=createTransportDetailGeometry(p,transportSurface(p,c.id)),uv=g.getAttribute("uv");
    expect(uv.count).toBe(g.getAttribute("position").count);
    expect(Array.from(uv.array).every(Number.isFinite)).toBe(true);
    g.dispose();
  }
  expect(profiles).toBeGreaterThan(0);
});
