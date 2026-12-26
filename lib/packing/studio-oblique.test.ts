import {describe,expect,it} from "vitest";
import {defaultSolidModel} from "./solid-model";
import {origin,restingDelta,snapDrag,translated,validPlacement,type SnapSettings,type StudioRules} from "./studio-geometry";
import {normalizedYaw,rotationDeck,rotateStudioBy,studioLocalPointToWorld,validStudioRotation} from "./studio-rotation";
import type {StudioItem} from "./studio-types";

const sample:Extract<StudioItem,{kind:"box"}>={
  kind:"box",id:"a",productId:"a",sku:"A",color:"#123456",name:"A",layer:1,weight:3,staged:false,
  x:500,y:600,z:0,dx:400,dy:100,dz:80,orientation:"LWH"
};
const rules:StudioRules={size:{x:2400,y:2400,z:1300},guard:true,gap:12.5,obstacles:[]};
const settings:SnapSettings={mode:"2.5D",view:"xy",features:["face","vertex","grid"],lock:"all",radius:15,grid:50};
const center=(a:StudioItem)=>({x:a.x+a.dx/2,y:a.y+a.dy/2,z:a.z+a.dz/2});
function pair(angle:number,gap:number){
  return rotateStudioBy([sample,{...sample,id:"b",y:sample.y+sample.dy+gap}],angle);
}

describe("oblique placement in the bay and within a deck",()=>{
  it("normalizes an almost full turn and preserves legal dimensions",()=>{
    expect(normalizedYaw(359.9999999999)).toBe(0);
    expect(normalizedYaw(-359.9999999999)).toBe(0);
    expect(validStudioRotation(rotateStudioBy([sample],359.9999999999)[0])).toBe(true);
    expect(validPlacement([{...sample,dx:-10}],[],rules)).toBe(false);
    expect(validPlacement([{...sample,dz:NaN}],[],rules)).toBe(false);
  });
  it("holds the base centre steady when turning a single asymmetrically loaded pallet",()=>{
    const deck:StudioItem={kind:"pallet",id:"p",group:"g",staged:false,presetId:"studio",name:"P",
      x:300,y:300,z:0,dx:1200,dy:800,dz:100,orientation:"LWH",weight:15,maxLoad:500};
    const carton={...sample,group:"g",palletIds:["p"],z:100};
    const [diagonal]=rotateStudioBy([carton],37.125);
    for(const selection of [[diagonal,deck],[deck,diagonal]]){
      const base=rotationDeck(selection);
      expect(base).toBe(deck);
      const moved=rotateStudioBy(selection,25-(base?.yawDeg??0));
      expect(moved.find(i=>i.kind==="pallet")?.yawDeg).toBe(25);
      expect(moved.find(i=>i.kind==="box")?.yawDeg).toBe(62.125);
    }
    const [p,q]=rotateStudioBy([deck,carton],31.25);
    expect(center(p)).toEqual(center(deck));
    const [x,y]=studioLocalPointToWorld(p,[center(carton).x-deck.x,center(carton).y-deck.y,100]);
    expect(center(q).x).toBeCloseTo(x,9);
    expect(center(q).y).toBeCloseTo(y,9);
    expect(validPlacement([p,q],[],rules)).toBe(true);
  });
  it("keeps oblique contacts intact when translating a rigid group",()=>{
    for(const angle of [3.7,11.123,25,37.9,57,89.501,107,171.001,292]){
      const items=pair(angle,rules.gap);
      expect(validPlacement(items,[],rules)).toBe(true);
      const moved=translated(items,{x:124.23,y:112.111,z:0},false);
      expect(validPlacement(moved,[],rules)).toBe(true);
      expect(validPlacement(moved,[],{...rules,gap:rules.gap+.0001})).toBe(false);
    }
  });
  it("snaps along a true rotated face normal with the exact requested gap",()=>{
    for(const angle of [22.123,37.9,45,116,246.99,359.5]){
      const [a,b]=pair(angle,6);
      const result=snapDrag([b],[a],origin,center(b),rules,settings);
      const rad=angle*Math.PI/180;
      expect(result.kind).toBe("face");
      expect(result.delta.x).toBeCloseTo(-6.5*Math.sin(rad),7);
      expect(result.delta.y).toBeCloseTo(6.5*Math.cos(rad),7);
      expect(result.delta.z).toBe(0);
      const moved=translated([b],result.delta,false);
      expect(validPlacement(moved,[a],rules)).toBe(true);
      expect(validPlacement(moved,[a],{...rules,gap:12.501})).toBe(false);
    }
  });
  it("respects the axis lock without introducing a slanted clearance error",()=>{
    const [a,b]=pair(45,6);
    const snap=snapDrag([b],[a],origin,center(b),rules,{...settings,lock:"x"});
    expect(snap.delta.y).toBe(0);
    expect(snap.delta.x).toBeCloseTo(-6.5*Math.SQRT2,7);
    expect(validPlacement(translated([b],snap.delta,false),[a],rules)).toBe(true);
  });
  it("snaps onto a rotated support without adding horizontal clearance as height",()=>{
    const [a]=pair(37.9,6);
    const b={...a,id:"b",z:a.dz+7};
    const snap=snapDrag([b],[a],origin,center(b),rules,{...settings,mode:"3D",lock:"z",features:["face"]});
    expect(snap.delta).toEqual({x:0,y:0,z:-7});
    expect(validPlacement(translated([b],snap.delta,false),[a],rules)).toBe(true);
  });
  it("uses a hollow moving shape when descending or checking an exclusion volume",()=>{
    const tube={...sample,dx:400,dy:400};
    const pin={...sample,id:"pin",productId:"pin",x:tube.x+180,y:tube.y+180,dx:40,dy:40};
    const options={...rules,obstacles:[pin],shapes:new Map([["a",{solidModel:defaultSolidModel("tube",[400,400,80])}]])};
    expect(validPlacement([tube],[],options)).toBe(true);
    expect(restingDelta([{...tube,z:500}],[],options).z).toBe(-500);
    expect(validPlacement([{...tube,x:tube.x+120}],[],options)).toBe(false);
  });
});
