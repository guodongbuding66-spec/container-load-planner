import {act} from "react";
import {createRoot,extend,_roots} from "@react-three/fiber";
import * as THREE from "three";
import {expect,it,vi} from "vitest";
import {PalletStructures,EmbeddedPalletStructures} from "./scene-details";
import {DEFAULT_PACKAGING,placedPackagingParts} from "../lib/packing/packaging";
import type {PlacedBox,PlacedPallet} from "../lib/packing/types";
function packagingMeshes(scene:THREE.Scene){
  const meshes:THREE.InstancedMesh[]=[];
  scene.traverse(node=>{if(node instanceof THREE.InstancedMesh&&node.name==="packaging-structure")meshes.push(node);});
  return meshes;
}
function dimensions(mesh:THREE.InstancedMesh){
  mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox!.getSize(new THREE.Vector3());
}
it("mounts the physical enclosure, saved material and opacity and resolves a picked component to its complete unit",async()=>{
  extend({Group:THREE.Group,InstancedMesh:THREE.InstancedMesh,BoxGeometry:THREE.BoxGeometry,MeshStandardMaterial:THREE.MeshStandardMaterial});
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  const canvas={style:{}} as HTMLCanvasElement,gl={domElement:canvas,render(){},setPixelRatio(){},getPixelRatio(){return 1;},setSize(){}} as unknown as THREE.WebGLRenderer;
  const root=createRoot(canvas);await root.configure({gl,frameloop:"never",size:{width:600,height:400,top:0,left:0}});
  const pallet:PlacedPallet={id:"unit",presetId:"custom",name:"Crate",x:250,y:100,z:0,dx:800,dy:1000,dz:100,orientation:"WLH",weight:40,maxLoad:500,enclosureHeight:550,packaging:{...DEFAULT_PACKAGING,material:"steel",color:"#4488aa",enclosure:"panel",wallThickness:50,opacity:.35}};
  const picked=vi.fn(),parts=placedPackagingParts(pallet);
  try{
    await act(async()=>root.render(<PalletStructures pallets={[pallet]} scale={.001} offset={new THREE.Vector3()} onSelect={picked}/>));
    const meshes=packagingMeshes(_roots.get(canvas)!.store.getState().scene);
    expect(meshes.reduce((n,mesh)=>n+mesh.count,0)).toBe(parts.length);
    const lid=parts.find(p=>p.kind==="lid")!;
    const mesh=meshes.find(m=>dimensions(m).toArray().every((value,axis)=>Math.abs(value-[lid.dx,lid.dz,lid.dy][axis])<.001))!;
    expect(mesh).toBeDefined();
    const [material]=mesh.material as THREE.MeshStandardMaterial[];
    expect(material.opacity).toBe(.35);
    expect(material.transparent).toBe(true);
    expect(material.depthWrite).toBe(false);
    expect(material.metalness).toBeGreaterThan(.5);
    expect(material.normalMap).not.toBeNull();
    expect(material.roughnessMap).not.toBeNull();
    const matrix=new THREE.Matrix4(),position=new THREE.Vector3(),size=new THREE.Vector3();
    const i=0;
    mesh.getMatrixAt(i,matrix);
    matrix.decompose(position,new THREE.Quaternion(),size);
    expect((position.y+dimensions(mesh).y*size.y/2)/.001).toBeCloseTo(550,3);
    const handler=mesh as unknown as {__r3f:{handlers:{onClick:(e:unknown)=>void}}};
    handler.__r3f.handlers.onClick({delta:0,instanceId:i,point:new THREE.Vector3(),shiftKey:false,stopPropagation(){}});expect(picked).toHaveBeenCalledWith(pallet);
  }finally{await act(async()=>root.unmount());_roots.delete(canvas);vi.unstubAllGlobals();}
});
it("renders the attached support at its physical position after a half turn",async()=>{
  extend({Group:THREE.Group,InstancedMesh:THREE.InstancedMesh,BoxGeometry:THREE.BoxGeometry,MeshStandardMaterial:THREE.MeshStandardMaterial});vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  const canvas={style:{}} as HTMLCanvasElement,gl={domElement:canvas,render(){},setPixelRatio(){},getPixelRatio(){return 1;},setSize(){}} as unknown as THREE.WebGLRenderer,root=createRoot(canvas);await root.configure({gl,frameloop:"never",size:{width:600,height:400,top:0,left:0}});
  const pallet:PlacedPallet={id:"unit",presetId:"custom",name:"Support",x:250,y:100,z:0,dx:1000,dy:800,dz:100,orientation:"LWH",quarterTurns:2,weight:15,maxLoad:500,packaging:{...DEFAULT_PACKAGING,base:"solid",material:"steel",deckSupports:[{id:"s",name:"S",x:100,y:50,dx:200,dy:100,dz:50,weightKg:10,maxLoadKg:100,source:"QA",revision:"43"}]}};
  try{
    await act(async()=>root.render(<PalletStructures pallets={[pallet]} scale={.001} offset={new THREE.Vector3()}/>));
    const meshes=packagingMeshes(_roots.get(canvas)!.store.getState().scene);
    expect(meshes.reduce((n,mesh)=>n+mesh.count,0)).toBe(2);
    const mesh=meshes.find(m=>Math.abs(dimensions(m).y-50)<.001)!;
    const matrix=new THREE.Matrix4(),position=new THREE.Vector3(),scale=new THREE.Vector3();
    mesh.getMatrixAt(0,matrix);matrix.decompose(position,new THREE.Quaternion(),scale);
    const size=dimensions(mesh).multiply(scale);
    expect(position.x).toBeCloseTo(1.05);expect(position.y).toBeCloseTo(.125);expect(position.z).toBeCloseTo(.8);
    expect(size.x).toBeCloseTo(.2);expect(size.y).toBeCloseTo(.05);expect(size.z).toBeCloseTo(.1);
  }finally{await act(async()=>root.unmount());_roots.delete(canvas);vi.unstubAllGlobals();}
});

// Production renderer integration: requires installed React / Three / Vitest.
it("retains packaging geometry during playback and picks an inverted embedded pallet by its source carton",async()=>{
  extend({Group:THREE.Group,InstancedMesh:THREE.InstancedMesh,BoxGeometry:THREE.BoxGeometry,MeshStandardMaterial:THREE.MeshStandardMaterial});
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  const canvas={style:{}} as HTMLCanvasElement,gl={domElement:canvas,render(){},setPixelRatio(){},getPixelRatio(){return 1;},setSize(){}} as unknown as THREE.WebGLRenderer,root=createRoot(canvas);await root.configure({gl,frameloop:"never",size:{width:600,height:400,top:0,left:0}});
  const box:PlacedBox={id:"a",sku:"A",name:"A",productId:"a",color:"#ffffff",x:0,y:0,z:0,dx:1200,dy:800,dz:950,orientation:"LWH",orientationSigns:[1,-1,-1],weight:100,layer:1};
  const picked=vi.fn(),offset=new THREE.Vector3(),acceptPoint=(point:[number,number,number])=>point[2]>=806;
  const render=(boxes:PlacedBox[])=>root.render(<EmbeddedPalletStructures entries={boxes.map(box=>({box,baseHeight:144}))} scale={.001} offset={offset} onSelect={picked} acceptPoint={acceptPoint}/>);
  try{
    await act(async()=>render([box]));
    const first=packagingMeshes(_roots.get(canvas)!.store.getState().scene);
    expect(first.reduce((n,m)=>n+m.count,0)).toBe(20);
    const geometry=first[0].geometry;
    const matrix=new THREE.Matrix4(),position=new THREE.Vector3();first[0].getMatrixAt(0,matrix);position.setFromMatrixPosition(matrix);expect(position.y).toBeGreaterThan(.806);
    await act(async()=>render([box,{...box,id:"b",x:1200}]));
    const second=packagingMeshes(_roots.get(canvas)!.store.getState().scene);
    expect(second.reduce((n,m)=>n+m.count,0)).toBe(40);expect(second.some(m=>m.geometry===geometry)).toBe(true);
    const mesh=second.find(m=>m.geometry===geometry)!;
    const handler=mesh as unknown as {__r3f:{handlers:{onClick:(e:unknown)=>void}}};
    handler.__r3f.handlers.onClick({delta:0,instanceId:0,point:new THREE.Vector3(0,.7,0),shiftKey:false,stopPropagation(){}});expect(picked).not.toHaveBeenCalled();
    handler.__r3f.handlers.onClick({delta:0,instanceId:0,point:new THREE.Vector3(0,.9,0),shiftKey:true,stopPropagation(){}});expect(picked).toHaveBeenCalledWith(box,[0,0,900],true);
  }finally{await act(async()=>root.unmount());_roots.delete(canvas);vi.unstubAllGlobals();}
});

it("keeps the exact 20 wooden parts, all deck/underside members and open fork paths on reduced mobile WebGL",async()=>{
  extend({Group:THREE.Group,InstancedMesh:THREE.InstancedMesh,BoxGeometry:THREE.BoxGeometry,MeshStandardMaterial:THREE.MeshStandardMaterial});
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
  const canvas={style:{}} as HTMLCanvasElement,gl={domElement:canvas,render(){},setPixelRatio(){},getPixelRatio(){return 1;},setSize(){}} as unknown as THREE.WebGLRenderer;
  const root=createRoot(canvas);await root.configure({gl,frameloop:"never",size:{width:390,height:310,top:0,left:0}});
  const pallet:PlacedPallet={id:"wood-unit",presetId:"eur-1200-800",name:"EUR",x:0,y:0,z:0,dx:1200,dy:800,dz:144,orientation:"LWH",weight:25,maxLoad:1000,packaging:DEFAULT_PACKAGING};
  const parts=placedPackagingParts(pallet),original=JSON.stringify(pallet),offset=new THREE.Vector3();
  try{
    await act(async()=>root.render(<PalletStructures pallets={[pallet]} scale={.001} offset={offset} reduced onSelect={()=>{}}/>));
    const scene=_roots.get(canvas)!.store.getState().scene, meshes=packagingMeshes(scene);
    expect(meshes.reduce((n,m)=>n+m.count,0)).toBe(parts.length);
    expect(parts).toHaveLength(20);
    expect(parts.filter(p=>p.kind==="block")).toHaveLength(9);
    expect(parts.filter(p=>p.kind==="board"&&p.z===0)).toHaveLength(3);
    expect(parts.filter(p=>p.kind==="board"&&p.z+p.dz===144)).toHaveLength(5);
    expect(meshes.every(m=>Array.isArray(m.material)&&m.material[0] instanceof THREE.MeshStandardMaterial&&m.material[0].map&&m.material[0].normalMap&&m.geometry.hasAttribute("timberPhase")&&!m.castShadow)).toBe(true);
    const box=new THREE.Box3().setFromObject(scene,true);
    expect(box.min.x).toBeCloseTo(0,5);expect(box.min.y).toBeCloseTo(0,5);expect(box.min.z).toBeCloseTo(0,5);
    expect(box.max.x).toBeCloseTo(1.2,5);expect(box.max.y).toBeCloseTo(.144,5);expect(box.max.z).toBeCloseTo(.8,5);
    scene.updateMatrixWorld(true);
    // Verify both parallel fork pockets at real mid-height, and a block row as the negative control.
    for(const y of [.23,.57,.07]){
      const hit=new THREE.Raycaster(new THREE.Vector3(-.25,.064,y),new THREE.Vector3(1,0,0)).intersectObjects(meshes);
      expect(hit.length>0).toEqual(y===.07);
    }
    expect(JSON.stringify(pallet)).toBe(original);
  }finally{await act(async()=>root.unmount());_roots.delete(canvas);vi.unstubAllGlobals();}
});
