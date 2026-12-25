import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { StudioProjection, studioHit, studioPieces } from "./studio-viewport";
import type { StudioItem, StudioPoint, StudioViewportProps, StudioView } from "../lib/packing/studio-types";

const item:StudioItem={id:"staged",kind:"box",sku:"WG-Q7",name:"Q",x:250,y:-1220,z:0,dx:640,dy:700,dz:280,
  staged:true,productId:"SKU",orientation:"LWH",layer:1,color:"#236699",weight:31};
const idle=()=>{};
function setup(view:StudioView,items:StudioItem[]=[item]):StudioViewportProps {
  return {items,view,size:{x:12030,y:2350,z:2650},selected:[],grid:100,resetKey:0,focusKey:0,
    onDrag:idle,onSelect:idle,preview:null};
}

describe("studio view coordinates",()=>{
  for(const view of ["iso","xy","xz","yz"] as const){
    it(view+" fits both the exterior tray and container at phone and desktop widths",()=>{
      for(const [width,height] of [[320,470],[1440,800]]){
        const cam=new StudioProjection(),props=setup(view);
        cam.fit(props,width,height);
        for(const x of [0,props.size.x])for(const y of [item.y,props.size.y])for(const z of [0,props.size.z]){
          const p={x,y,z},q=cam.project(p),gpu=new THREE.Vector3(x,y,z).project(cam.camera);
          expect(q.x).toBeGreaterThan(0);expect(q.x).toBeLessThan(width);
          expect(q.y).toBeGreaterThan(0);expect(q.y).toBeLessThan(height);
          expect(q.x).toBeCloseTo(width*(1+gpu.x)/2,7);
          expect(q.y).toBeCloseTo(height*(1-gpu.y)/2,7);
        }
      }
    });
    it(view+" recovers drag coordinates on the picked plane and zooms about the cursor",()=>{
      const cam=new StudioProjection();cam.fit(setup(view),1100,740);
      const anchor={x:1250,y:1020,z:160},at=cam.project(anchor);
      for(const zoom of [.25,2,1.25]){
        cam.zoom(at,zoom);
        const recovered=cam.plane(at,anchor);
        for(const k of ["x","y","z"] as const)expect(recovered[k]).toBeCloseTo(anchor[k],6);
      }
      const shifted={x:at.x+45,y:at.y-30};
      const lock=view==="xz"?"y":view==="yz"?"x":"z";
      const next=cam.plane(shifted,anchor);
      expect(next[lock]).toBe(anchor[lock]);
      expect(cam.project(next).x).toBeCloseTo(shifted.x,7);
      expect(cam.project(next).y).toBeCloseTo(shifted.y,7);
      cam.pan(35,-16);
      expect(cam.project(next).x).toBeCloseTo(shifted.x+35,7);
      expect(cam.project(next).y).toBeCloseTo(shifted.y-16,7);
    });
  }

  it("focuses only the chosen group and re-fits the full load without changing source coordinates",()=>{
    const props=setup("xy");props.selected=[item.id];
    const cam=new StudioProjection(),source=JSON.stringify(props);
    cam.fit(props,1200,600);const before=cam.scale;
    cam.fit(props,1200,600,true);expect(cam.scale).toBeLessThan(before/3);
    expect(cam.project({x:570,y:-870,z:0})).toEqual({x:600,y:300});
    cam.fit(props,1200,600);expect(cam.scale).toBe(before);
    expect(JSON.stringify(props)).toBe(source);
  });

  it("hits the actual top layer without reversing the source sequence for a 1200-piece load",()=>{
    const many=Array.from({length:1200},(_,i)=>({...item,staged:false,id:String(i),x:i%20*600,
      y:Math.floor(i%100/20)*440,z:Math.floor(i/100)*190,dx:600,dy:440,dz:190}));
    const pieces=studioPieces(many),cam=new StudioProjection();
    cam.fit(setup("xy",many),1400,750);
    const ray=cam.ray(cam.project({x:330,y:210,z:0}));
    expect(studioHit(ray,pieces)?.item).toBe(many[1100]);
    expect(studioHit(ray,pieces)?.at.z).toBeCloseTo(2280);
    expect(many[0].id).toBe("0");
  });
  it("picks a real board and leaves both pallet fork pockets clear",()=>{
    const pallet:StudioItem={kind:"pallet",id:"p",presetId:"wood",name:"wood",x:0,y:0,z:0,
      dx:1200,dy:800,dz:144,weight:10,maxLoad:1000,orientation:"LWH",staged:false};
    const pieces=studioPieces([pallet]),cam=new StudioProjection();
    cam.fit(setup("yz",[pallet]),1100,760);
    const hit=(p:StudioPoint)=>studioHit(cam.ray(cam.project(p)),pieces);
    expect(hit({x:1200,y:70,z:66})?.item).toBe(pallet);
    expect(hit({x:1200,y:220,z:66})).toBeUndefined();
    expect(hit({x:1200,y:580,z:66})).toBeUndefined();
  });
});

it("drags in depth even on an end-on orthographic view",()=>{
  const view=new StudioProjection();
  view.fit(setup("xy"),900,700);
  expect(view.constrained("z",45,-10)).toEqual({x:0,y:0,z:10*view.scale});
  view.fit(setup("xz"),900,700);
  expect(view.constrained("z",45,-10).z).toBeCloseTo(10*view.scale);
  expect(view.constrained("x",45,-10).x).toBeCloseTo(45*view.scale);
});
