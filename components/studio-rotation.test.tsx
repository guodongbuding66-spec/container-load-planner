import {describe,it,expect} from "vitest";
import * as THREE from "three";
import {movedBetweenZones,studioHit,studioLandmark,studioPieces} from "./studio-viewport";
import {rotateStudioBy,studioLocalPointToWorld,studioLocalVectorToWorld} from "../lib/packing/studio-rotation";
import {defaultSolidModel} from "../lib/packing/solid-model";
import type {StudioItem,StudioViewportProps} from "../lib/packing/studio-types";
import type {ShapeFields} from "../lib/packing/cargo-shape";

const plain:StudioItem={kind:"box",id:"one",productId:"cargo",sku:"S",name:"S",x:100,y:100,z:0,
  dx:600,dy:200,dz:150,layer:1,color:"#327bb0",weight:10,orientation:"LWH",staged:false};
const box=rotateStudioBy([plain],34.567)[0];
const ray=(x:number,y:number)=>new THREE.Ray(new THREE.Vector3(x,y,1000),new THREE.Vector3(0,0,-1));
const idle=()=>{};
const props:StudioViewportProps={items:[box],size:{x:4000,y:2000,z:2500},view:"xy",selected:[],grid:100,focusKey:0,resetKey:0,onDrag:idle,onSelect:idle,preview:null};

describe("picking after a precise turn",()=>{
  it("does not select invisible AABB corners, and snaps either endpoint of an angle reference",()=>{
    const pieces=studioPieces([box]);
    expect(studioHit(ray(box.x+1,box.y+1),pieces)).toBeUndefined();
    const [x,y]=studioLocalPointToWorld(box,[2,2,0]);
    const [x2,y2]=studioLocalPointToWorld(box,[598,2,0]);
    const capture:NonNullable<StudioViewportProps["capture"]>={angle:true,onPoint:idle,
      settings:{mode:"3D",view:"xy",features:["vertex","edge","face"],radius:10,grid:50,lock:"all"}};
    const start=studioLandmark(ray(x,y),pieces,props,capture);
    expect(start?.kind).toBe("vertex");
    const end=studioLandmark(ray(x2,y2),pieces,props,{...capture,from:start!.at});
    expect(end?.kind).toBe("vertex");
    expect(Math.atan2(end!.at.y-start!.at.y,end!.at.x-start!.at.x)*180/Math.PI).toBeCloseTo(34.567,5);
  });
  it("keeps fork pockets open and rotates each pallet board with its owner",()=>{
    const base:StudioItem={kind:"pallet",id:"p",presetId:"wood",name:"wood",x:0,y:0,z:0,
      dx:1200,dy:800,dz:144,weight:10,maxLoad:1000,orientation:"LWH",staged:false};
    const [pallet]=rotateStudioBy([base],31);
    const pieces=studioPieces([pallet]);
    const through=(y:number)=>studioHit(new THREE.Ray(new THREE.Vector3(...studioLocalPointToWorld(pallet,[1500,y,66])),
      new THREE.Vector3(...studioLocalVectorToWorld(pallet,[-1,0,0]))),pieces);
    expect(through(70)?.item).toBe(pallet);
    expect(through(220)).toBeUndefined();
    expect(through(580)).toBeUndefined();
  });
  it("keeps distinct meshes for opposite angles with identical outer dimensions",()=>{
    const shapes=new Map<string,ShapeFields>([["cargo",{cargoShape:"wedge",solidModel:defaultSolidModel("wedge",[600,200,150])}]]);
    const first=rotateStudioBy([plain],45)[0];
    const other=rotateStudioBy([{...plain,id:"two",x:1100}],-45)[0];
    const pieces=studioPieces([first,other],shapes);
    expect(pieces[0].triangles?.length).toBeGreaterThan(0);
    expect(pieces[0].triangles).not.toBe(pieces[1].triangles);
  });
});

it("follows a focused group to the container without following its neighbour or zooming on rotation",()=>{
  const staged={...plain,staged:true};
  const neighbour={...staged,id:"second"};
  const before=[staged,neighbour];
  const after=[box,{...neighbour,y:staged.y}];
  expect(movedBetweenZones(before,after,[plain.id])).toBe(true);
  expect(movedBetweenZones(before,after,[neighbour.id])).toBe(false);
  expect(movedBetweenZones([plain],[box],[plain.id])).toBe(false);
  expect(movedBetweenZones(before,after,[])).toBe(false);
});
