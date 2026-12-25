import {describe,it,expect} from "vitest";
import * as THREE from "three";
import {studioPieces,studioHit,studioLandmark} from "./studio-viewport";
import {landmarkDelta,validPlacement,snapDrag,restingDelta,type SnapSettings} from "../lib/packing/studio-geometry";
import {defaultSolidModel} from "../lib/packing/solid-model";
import type {StudioItem,StudioViewportProps} from "../lib/packing/studio-types";
import type {ShapeFields} from "../lib/packing/cargo-shape";

function item(id:string,x:number,y:number,z:number,d:number):StudioItem{
  return {kind:"box",id,productId:id,sku:id,name:id,dx:d,dy:d,dz:400,x,y,z,layer:1,color:"#327bb0",weight:10,orientation:"LWH",staged:false};
}
const pipe=item("tube",100,100,0,600);
const plug=item("cylinder",900,300,0,200);
const shapes=new Map<string,ShapeFields>([
  ["tube",{cargoShape:"tube",solidModel:defaultSolidModel("tube",[600,600,400])}],
  ["cylinder",{cargoShape:"cylinder",solidModel:defaultSolidModel("cylinder",[200,200,400])}],
]);
const items=[pipe,plug];
const size={x:12012,y:2330,z:2690},rules={shapes,size,gap:0,guard:true,obstacles:[]};
const pieces=studioPieces(items,shapes);
const ray=(x:number,y=400)=>new THREE.Ray(new THREE.Vector3(x,y,2000),new THREE.Vector3(0,0,-1));
const idle=()=>{};
const props:StudioViewportProps={shapes,size,items,view:"xy",selected:["cylinder"],grid:100,focusKey:0,resetKey:0,onDrag:idle,onSelect:idle,preview:null};
const settings:SnapSettings={mode:"3D",view:"xy",features:["center","hole","face"],lock:"all",radius:25,grid:50};
describe("solid picking in the workbench",()=>{
  it("shares meshes without aliasing positions; the bore does not absorb a click",()=>{
    const rear={...plug,z:-500,x:300,id:"copy"};
    const copy=studioPieces([...items,rear],shapes);
    expect(copy[1].triangles).toBe(copy[2].triangles);
    expect(studioHit(ray(400),pieces)).toBeUndefined();
    expect(studioHit(ray(400),copy)?.item.id).toBe("copy");
    expect(studioHit(ray(640),pieces)?.item.id).toBe("tube");
    expect(studioHit(ray(115,115),pieces)).toBeUndefined();
  });
  it("uses the cap centre and hole centre as paired 3D anchors",()=>{
    const capture={settings,onPoint:idle};
    const start=studioLandmark(ray(1007),pieces,props,capture)!;
    expect(start.kind).toBe("center");
    expect(start.at).toEqual({x:1000,y:400,z:400});
    const end=studioLandmark(ray(406),pieces,props,{...capture,from:start.at})!;
    expect(end.kind).toBe("hole");
    expect(end.at).toEqual({x:400,y:400,z:400});
    expect(landmarkDelta(start.at,end.at,settings)).toEqual({x:-600,y:0,z:0});
  });
  it("holds depth in projected mode and respects a locked axis",()=>{
    const a={x:.125,y:0,z:200},b={x:33,y:90,z:25};
    expect(landmarkDelta(a,b,{...settings,mode:"2.5D"})).toEqual({x:32.875,y:90,z:0});
    expect(landmarkDelta(a,b,{...settings,lock:"z"})).toEqual({x:0,y:0,z:-175});
  });
  it("snaps to a hole, keeps the clearance and rejects a wall intersection",()=>{
    const snap=snapDrag([plug],[pipe],{x:-596,y:4,z:0},{x:1000,y:400,z:400},rules,settings);
    expect(snap.kind).toBe("hole");
    expect(snap.delta).toEqual({x:-600,y:0,z:0});
    expect(validPlacement([{...plug,x:300}],[pipe],{...rules,gap:50})).toBe(true);
    expect(validPlacement([{...plug,x:300.01}],[pipe],{...rules,gap:50})).toBe(false);
    expect(validPlacement([{...plug,x:351}],[pipe],rules)).toBe(false);
    expect(restingDelta([{...plug,x:300,z:530}],[pipe],rules).z).toBe(-530);
    expect(restingDelta([{...plug,x:390,z:530}],[pipe],rules).z).toBe(-130);
  });
});
