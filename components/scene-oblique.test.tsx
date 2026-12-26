import {describe,expect,it} from "vitest";
import * as THREE from "three";
import {renderToStaticMarkup} from "react-dom/server";
import {cargoRenderBatches,updateCargoInstances} from "./container-scene";
import {LoadingSceneFallback,topViewFootprints} from "./loading-scene-fallback";
import {TransportAppearanceProvider} from "./transport-appearance";
import {rotateStudioBy,studioLocalPointToWorld} from "../lib/packing/studio-rotation";
import {sceneCrateParts,sceneCargoGeometry} from "../lib/packing/scene-pose";
import {physicalSize} from "../lib/packing/pose-frame";
import {packagingRenderBatches} from "../lib/packing/packaging-render-batches";
import {packagingWireframeGeometry} from "../lib/packing/packaging-wireframe";
import {projectionBoxes,shapePolygons} from "../lib/packing/plan-projection";
import {polygonArea} from "../lib/packing/solid-math";
import {defaultSolidModel} from "../lib/packing/solid-model";
import type {StudioItem} from "../lib/packing/studio-types";
import type {PackingResult,PlacedBox,PlacedPallet} from "../lib/packing/types";

const sample:PlacedBox={id:"box",productId:"a",sku:"A",name:"Cargo",color:"#307b89",weight:10,orientation:"LWH",
  x:560,y:720,z:100,dx:440,dy:120,dz:210,layer:1};
const yaw=(angle:number)=>rotateStudioBy([{...sample,kind:"box",staged:false}],angle)[0] as PlacedBox;
const deck:Extract<StudioItem,{kind:"pallet"}>={kind:"pallet",presetId:"studio",staged:false,id:"p",orientation:"LWH",name:"P",
  weight:30,maxLoad:500,x:300,y:450,z:0,dx:1200,dy:800,dz:144};

describe("official result rendering for arbitrary angles",()=>{
  it("uses the same physical sizes for every yaw, including labels, and resets the reused object",()=>{
    const a=yaw(37.5),b={...sample,id:"b",x:1600};
    expect(cargoRenderBatches([a,b],{}).size).toBe(1);
    const g=new THREE.BoxGeometry(),mat=new THREE.MeshBasicMaterial();
    const mesh=new THREE.InstancedMesh(g,mat,2),label=new THREE.InstancedMesh(g,mat,2);
    const m=new THREE.Matrix4(),n=new THREE.Matrix4(),offset=new THREE.Vector3(-1,.42,2);
    try{
      updateCargoInstances(mesh,label,[a,b],.001,offset,0,new THREE.Object3D(),null);
      for(const [index,box] of [a,b].entries()){
        mesh.getMatrixAt(index,m);label.getMatrixAt(index,n);
        expect(m.elements).toEqual(n.elements);
        const v=new THREE.Vector3(.5,.5,-.5).applyMatrix4(m).sub(offset).multiplyScalar(1000);
        const [x,y,z]=studioLocalPointToWorld(box,[440,0,210]);
        expect(v.x).toBeCloseTo(x,3);expect(v.z).toBeCloseTo(y,3);expect(v.y).toBeCloseTo(z,3);
      }
      const ray=(x:number,y:number)=>new THREE.Raycaster(new THREE.Vector3(x*.001,2,y*.001).add(offset),
        new THREE.Vector3(0,-1,0)).intersectObject(mesh);
      expect(ray(a.x+5,a.y+a.dy-5)).toHaveLength(0);
      expect(ray(a.x+a.dx/2,a.y+a.dy/2)[0].instanceId).toBe(0);
    }finally{mesh.dispose();label.dispose();mat.dispose();g.dispose();}
  });
  it("keeps the same board geometry and physical edges across 3D, wireframe and plan projections",()=>{
    const p=rotateStudioBy([deck],28.125)[0] as PlacedPallet;
    const plain=sceneCrateParts(deck,false),boards=sceneCrateParts(p,false),rows=projectionBoxes([p],[]);
    expect(boards.length).toBeGreaterThan(1);
    expect(boards).toHaveLength(plain.length);
    expect(rows).toHaveLength(plain.length);
    expect([...packagingRenderBatches(boards).keys()]).toEqual([...packagingRenderBatches(plain).keys()]);
    const wire=packagingWireframeGeometry(boards,1,new THREE.Vector3());
    try{
      const positions=wire.getAttribute("position");
      for(const [i,b] of plain.entries()){
        const [x,y,z]=studioLocalPointToWorld(p,[b.x-deck.x,b.y-deck.y,b.z]);
        expect(physicalSize(boards[i])).toEqual([b.dx,b.dy,b.dz]);
        expect(positions.getX(i*24)).toBeCloseTo(x,3);
        expect(positions.getY(i*24)).toBeCloseTo(z,3);
        expect(positions.getZ(i*24)).toBeCloseTo(y,3);
        const polygon=shapePolygons(rows[i],"top",{})[0];
        expect(polygonArea(polygon)).toBeCloseTo(b.dx*b.dy,5);
        expect(polygon.some(([u,v])=>Math.hypot(x-u,y-v)<1e-5)).toBe(true);
      }
    }finally{wire.dispose();}
  });
  it("respects the prebuilt deck height and true cargo volume after rotation",()=>{
    const {body,parts}=sceneCargoGeometry(yaw(52),65);
    expect(physicalSize(body)).toEqual([440,120,145]);
    expect(body.z).toBe(165);
    expect(parts.length).toBeGreaterThan(0);
    expect(parts.every(b=>b.yawDeg===52&&b.z+b.dz<=165.00001)).toBe(true);
  });
  it("projects curved elevations from the actual rotated mesh rather than stretching the old view",()=>{
    const b=yaw(45),details={a:{cargoShape:"cylinder" as const,solidModel:defaultSolidModel("cylinder",[440,120,210])}};
    expect(polygonArea(shapePolygons(b,"top",{})[0])).toBeCloseTo(440*120,6);
    for(const view of ["door","side"] as const){
      const x=shapePolygons(b,view,details).flat().map(p=>p[0]);
      const span=Math.max(...x)-Math.min(...x);
      expect(span).toBeGreaterThan(300);expect(span).toBeLessThan(330);
    }
  });
  it("keeps opposed equal-bound rotations distinct in the non-WebGL viewer",()=>{
    const a=yaw(45),b={...a,id:"b",yawDeg:315,z:310};
    const visible=new Set(["a"]);
    expect(topViewFootprints([a,b],visible,2)).toHaveLength(2);
    const plan={workflow:"direct",clearance:0,placements:[a,b],pallets:[],
      container:{length:2000,width:2000,height:1800}} as unknown as PackingResult;
    const html=renderToStaticMarkup(<TransportAppearanceProvider><LoadingSceneFallback result={plan}
      visibleProducts={visible} visibleCount={2} selected={null} onSelect={()=>{}}/></TransportAppearanceProvider>);
    expect(html).toContain("rotate(45 ");
    expect(html).toContain("rotate(315 ");
  });
});
