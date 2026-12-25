import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRoot, extend, _roots } from "@react-three/fiber";
import * as THREE from "three";
import { afterEach, expect, it, vi } from "vitest";
import { pack } from "../lib/packing/engine";
import { EMPTY_SECTION } from "../lib/packing/inspection";
import { DEFAULT_VIEW_PREFERENCES } from "../lib/packing/view-preferences";
import { ContainerModel, ContainerScene } from "./container-scene";
import { TransportAppearanceProvider } from "./transport-appearance";
import { updateViewPreferences } from "./view-preferences";

afterEach(()=>{
  vi.unstubAllGlobals();
  updateViewPreferences(DEFAULT_VIEW_PREFERENCES);
});

it("reports visible pallets and loose cartons separately on the full workbench",()=>{
  const result=pack({mode:"mixed",strategy:"maximum",clearance:0,workflow:"direct",
    container:{id:"c",name:"C",length:3000,width:1000,height:1200,doorWidth:1000,doorHeight:1200,maxWeight:2000},
    products:[{id:"p",sku:"MIX",name:"P",length:1200,width:800,height:1050,
      weight:640,quantity:2,color:"#008877",priority:1,rotationPolicy:"fixed",stackable:false,maxStackLayers:1}]});
  const render=(count:number,ids?:ReadonlySet<string>)=>renderToStaticMarkup(
    <TransportAppearanceProvider>
      <ContainerScene result={result} visibleProducts={new Set(["p"])} visibleCount={count}
        handlingPalletIds={ids} cameraView="perspective" projectionMode="perspective"
        onCameraViewChange={()=>{}} onProjectionModeChange={()=>{}}/>
    </TransportAppearanceProvider>);
  expect(result.placements).toHaveLength(2);
  const pallet=new Set([result.placements[0].id]);
  expect(render(2,pallet)).toContain("整托 1 · 散箱 1");
  expect(render(1,pallet)).toContain("整托 1 · 散箱 0");
  expect(render(2)).toContain("选整托");
  expect(render(2)).not.toContain("整托 1 · 散箱 1");
});

it("renders one wrapped SKU and an internal wooden base, while clipping, picking and editing the original unit",async()=>{
  extend({Group:THREE.Group,Mesh:THREE.Mesh,InstancedMesh:THREE.InstancedMesh,BoxGeometry:THREE.BoxGeometry,
    PlaneGeometry:THREE.PlaneGeometry,MeshBasicMaterial:THREE.MeshBasicMaterial,
    MeshStandardMaterial:THREE.MeshStandardMaterial,GridHelper:THREE.GridHelper});
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  const text=vi.fn(),wrap=vi.fn(()=>({addColorStop(){}}));
  const context={
    fillRect(){},strokeRect(){},beginPath(){},moveTo(){},quadraticCurveTo(){},stroke(){},
    fillText:text,measureText:(s:string)=>({width:s.length*11}),createLinearGradient:wrap,
  };
  vi.stubGlobal("document",{createElement:()=>({width:1,height:1,getContext:()=>context})});
  updateViewPreferences({...DEFAULT_VIEW_PREFERENCES,dimensions:false});
  const canvas={style:{}} as HTMLCanvasElement;
  const gl={domElement:canvas,render(){},setPixelRatio(){},getPixelRatio(){return 1;},setSize(){}} as unknown as THREE.WebGLRenderer;
  const root=createRoot(canvas);
  await root.configure({gl,frameloop:"never",size:{width:800,height:400,top:0,left:0}});
  const plan=pack({mode:"mixed",strategy:"practical",clearance:0,workflow:"direct",
    container:{id:"c",name:"C",length:2400,width:800,height:1050,doorWidth:800,doorHeight:1050,maxWeight:2000},
    products:[{id:"p",sku:"WG-QA7",name:"P",cargoType:"pallet",length:1200,width:800,height:1050,
      weight:640,quantity:1,color:"#008877",priority:1,rotationPolicy:"fixed",stackable:false,maxStackLayers:1}]});
  const original=JSON.stringify(plan),unit=plan.placements[0],ids=new Set([unit.id]);
  const pick=vi.fn(),scale=5.6/2400;
  const render=(count=1,section=EMPTY_SECTION,result=plan,handling=true,labels=true)=>root.render(
    <TransportAppearanceProvider>
      <ContainerModel result={result} visibleProducts={new Set(["p"])} visibleCount={count}
        handlingPalletIds={handling?ids:undefined} reducedRendering={false} modelMode="wireframe"
        transparency={65} labels={labels} selected={null} onSelect={pick} section={section}/>
    </TransportAppearanceProvider>);
  const instances=()=>_roots.get(canvas)!.store.getState().scene.getObjectsByProperty("isInstancedMesh",true) as THREE.InstancedMesh[];
  const supports=()=>instances().filter(m=>m.name==="packaging-structure");
  const body=()=>instances().find(m=>m.geometry.name==="cargo-shape:box")!;
  const material=(mesh:THREE.InstancedMesh)=>(mesh.material as THREE.MeshStandardMaterial[])[0];
  const bounds=()=>{
    const box=new THREE.Box3();
    for(const mesh of instances()){
      mesh.computeBoundingBox();
      if(mesh.boundingBox)box.union(mesh.boundingBox);
    }
    return box;
  };
  const click=(mesh:THREE.InstancedMesh,height:number)=>{
    const target=mesh as unknown as {__r3f:{handlers:{onClick:(e:unknown)=>void}}};
    target.__r3f.handlers.onClick({instanceId:0,point:new THREE.Vector3(0,height*scale,0),delta:0,shiftKey:true,stopPropagation(){}});
  };
  try{
    await act(async()=>render(1,EMPTY_SECTION,plan,false));
    const full=bounds();
    expect(supports()).toHaveLength(0);
    text.mockClear();
    await act(async()=>render());
    expect(body().count).toBe(1);
    expect(supports().reduce((n,m)=>n+m.count,0)).toBe(20);
    expect(supports().every(m=>material(m).normalMap)).toBe(true);
    expect(wrap).toHaveBeenCalled();
    expect(new Set(text.mock.calls.map(([line])=>line))).toEqual(new Set([unit.sku]));
    expect(bounds().min.distanceTo(full.min)).toBeLessThan(1e-5);
    expect(bounds().max.distanceTo(full.max)).toBeLessThan(1e-5);
    const matrix=body().instanceMatrix.array.slice();
    await act(async()=>render(1,{...EMPTY_SECTION,axis:"z",percent:45}));
    expect(body().instanceMatrix.array).toEqual(matrix);
    expect(instances().every(m=>material(m).clippingPlanes?.length===1)).toBe(true);
    click(body(),920);
    expect(pick).not.toHaveBeenCalled();
    click(supports()[0],20);
    click(body(),280);
    expect(pick.mock.calls.map(([box])=>box)).toEqual([unit,unit]);
    expect(pick.mock.calls.every(([box,,add])=>box===unit&&add)).toBe(true);
    await act(async()=>render(0));
    expect(supports()).toHaveLength(0);
    expect(body().count).toBe(0);
    text.mockClear();
    await act(async()=>render(1,EMPTY_SECTION,{...plan,placements:[{...unit,x:unit.x+62}]},true,false));
    expect(bounds().min.x-full.min.x).toBeCloseTo(62*scale,5);
    expect(bounds().max.x-full.max.x).toBeCloseTo(62*scale,5);
    expect(text).not.toHaveBeenCalled();
    await act(async()=>updateViewPreferences({collisionProxy:true}));
    expect(supports()).toHaveLength(0);
    expect(material(body()).wireframe).toBe(true);
    expect(bounds().min.y).toBeCloseTo(full.min.y,5);
    expect(bounds().max.y).toBeCloseTo(full.max.y,5);
    expect(JSON.stringify(plan)).toBe(original);
  }finally{
    await act(async()=>root.unmount());
    _roots.delete(canvas);
  }
});
