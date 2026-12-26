import {describe,it,expect} from "vitest";
import {makeArray,rotateBy,validPlacement,snapDrag,restingDelta} from "./studio-geometry";
import {studioPlan,studioItems} from "./studio-plan";
import {studioCopy} from "./studio-copy";
import {SUPPORTED_LANGUAGES} from "./ui-registry";
import {normalizedYaw,referenceYaw,rotateStudioBy,snapYaw,studioLocalPointToWorld,studioWorldPointToLocal,validStudioRotation,orthogonalStudioItem} from "./studio-rotation";
import type {StudioItem} from "./studio-types";
import type {PackingRequest,ProductInput} from "./types";

const product:ProductInput={id:"a",sku:"SKU",name:"A",length:400,width:100,height:200,
  weight:10,quantity:3,priority:50,rotationPolicy:"upright",stackable:true,
  maxStackLayers:2,maxTopLoadKg:20,color:"#255667"};
const request:PackingRequest={mode:"mixed",strategy:"practical",workflow:"direct",clearance:10,
  container:{id:"one",name:"One",length:5000,width:2200,height:2500,doorWidth:2100,doorHeight:2400,maxWeight:1500},
  products:[product]};
const items=studioItems(request);
const a:StudioItem={...items[0],staged:false,x:400,y:400,z:0};
const rules={size:{x:2000,y:2000,z:1200},gap:0,guard:true,obstacles:[]};
const rotated=rotateStudioBy([a],45)[0];
const cx=(b:StudioItem)=>b.x+b.dx/2,cy=(b:StudioItem)=>b.y+b.dy/2;
const distance=(a:StudioItem,b:StudioItem)=>Math.hypot(cx(a)-cx(b),cy(a)-cy(b));

describe("horizontal rotation in the placement studio",()=>{
  it("keeps signed steps, precise bearings and circular wrap",()=>{
    expect(snapYaw(29.99,7.5)).toBe(30);
    expect(snapYaw(-43,15)).toBe(315);
    expect(referenceYaw({x:2,y:4},{x:3,y:3})).toBe(315);
    expect(normalizedYaw(-720.333)).toBe(359.667);
    expect(()=>referenceYaw({x:2,y:3},{x:2,y:3})).toThrow();
    expect(()=>snapYaw(1,0)).toThrow();
    expect(()=>normalizedYaw(Infinity)).toThrow();
  });
  it("round trips local coordinates at arbitrary angles and rejects forged envelopes",()=>{
    for(const angle of [-97.1,15.123456,56.3,89.999,90,180,245,360]){
      const [item]=rotateStudioBy([a],angle);
      const p=studioWorldPointToLocal(item,studioLocalPointToWorld(item,[132.12345,5,99]));
      expect(p[0]).toBeCloseTo(132.12345,8);expect(p[1]).toBeCloseTo(5,8);expect(p[2]).toBe(99);
      expect(validStudioRotation(JSON.parse(JSON.stringify(item)))).toBe(true);
    }
    expect(validStudioRotation({...rotated,dx:100})).toBe(false);
    expect(validStudioRotation({...rotated,yawDeg:NaN})).toBe(false);
    expect(validStudioRotation({...rotated,unrotated:undefined})).toBe(false);
  });
  it("preserves asymmetric rigid assemblies and original dimensions over successive turns",()=>{
    const original=[a,{...a,id:"b",x:1200},{...a,id:"c",x:900,y:700}];
    let result=original;
    for(let k=0;k<24;k++)result=rotateBy(result,15,[product]);
    for(let k=0;k<3;k++){
      const row=result[k];
      expect(row.x).toBeCloseTo(original[k].x,8);
      expect(row.y).toBeCloseTo(original[k].y,8);
      expect(row.dx).toBe(original[k].dx);
      expect(row.yawDeg).toBeUndefined();
    }
    const turned=rotateStudioBy(original,31.89);
    expect(distance(turned[1],turned[2])).toBeCloseTo(distance(original[1],original[2]),9);
    expect(()=>rotateBy([a],50,[{...product,allowedOrientations:["LWH"]}])).toThrow("orientation");
    expect(()=>rotateStudioBy([{...a,locked:true}],45)).toThrow("locked");
  });
  it("uses rotated solids for exclusion zones, descent and clearance",()=>{
    if(a.kind!=="box")throw Error("box");
    const space={...a,id:"b",x:rotated.x+5,y:rotated.y+rotated.dy-50,dx:30,dy:30};
    expect(validPlacement([rotated],[space],rules)).toBe(true);
    expect(validPlacement([rotated],[],{...rules,obstacles:[space]})).toBe(true);
    expect(restingDelta([{...rotated,z:500}],[space],rules).z).toBe(-500);
    expect(validPlacement([rotated],[a],rules)).toBe(false);
    const shift=105*Math.SQRT1_2;
    const neighbor={...rotated,x:rotated.x-shift,y:rotated.y+shift};
    expect(validPlacement([rotated],[neighbor],{...rules,gap:4})).toBe(true);
    expect(validPlacement([rotated],[neighbor],{...rules,gap:6})).toBe(false);
    expect(validPlacement([{...rotated,x:-1}],[],rules)).toBe(false);
  });
  it("magnetizes a real rotated corner and keeps the same yaw in the array",()=>{
    const [x,y,z]=studioLocalPointToWorld(rotated,[400,100,0]);
    const snap=snapDrag([{...a,x:0,y:0}],[rotated],{x:x+4,y:y+3,z},{x:0,y:0,z},rules,
      {mode:"3D",base:"min",view:"xy",features:["vertex"],lock:"all",radius:10,grid:50});
    expect(snap.kind).toBe("vertex");
    expect(snap.target?.x).toBeCloseTo(x,5);expect(snap.target?.y).toBeCloseTo(y,5);
    const copies=makeArray([rotated,...items.slice(1)],[rotated],{x:2,y:1,z:1},{x:20,y:0,z:0},rules,()=>"id");
    expect(copies[0].yawDeg).toBe(45);expect(copies[0].unrotated).toEqual([400,100,200]);
  });
  it("retains oblique angles and canonicalizes cardinal angles at the audited planner boundary",()=>{
    expect(studioPlan(request,[rotated,...items.slice(1)]).placements[0]).toMatchObject({yawDeg:45,unrotated:[400,100,200]});
    for(const angle of [90,180,270]){
      const [turned]=rotateStudioBy([a],angle);
      const plan=studioPlan(request,[turned,...items.slice(1)]);
      expect(plan.validation.valid).toBe(true);
      expect(plan.placements[0]).toMatchObject({dx:turned.dx,dy:turned.dy,orientation:angle===180?"LWH":"WLH"});
      expect(plan.placements[0]).not.toHaveProperty("yawDeg");
      expect(turned.yawDeg).toBe(angle);
    }
    const deck:StudioItem={kind:"pallet",staged:false,presetId:"studio",id:"studio-pallet-A",name:"A",x:100,y:100,z:0,dx:900,dy:700,dz:120,weight:22,maxLoad:800,orientation:"LWH"};
    expect(orthogonalStudioItem(rotateStudioBy([deck],90)[0])).toMatchObject({quarterTurns:3,orientation:"WLH"});
  });
  it("exposes every rotation action and draft limit in the fourteen locales",()=>{
    expect(SUPPORTED_LANGUAGES).toHaveLength(14);
    for(const {code} of SUPPORTED_LANGUAGES){
      const t=studioCopy(code);
      for(const text of [t.yaw,t.yawStep,t.yawApply,t.yawSnap,t.yawLine,t.yawHint,t.oblique,t.orientationBlocked,t.draftExport,t.draftImport]){
        expect(text.trim()).not.toBe("");
        if(!["zh","zh-TW","ja"].includes(code))expect(text).not.toMatch(/[一-鿿]/);
      }
    }
  });
});
