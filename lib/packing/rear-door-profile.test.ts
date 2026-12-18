import {expect,it} from "vitest";
import {profileRearDoor} from "./rear-door-profile";

const box=(x:number,y:number,z:number,dx:number,dy:number,dz:number)=>({x,y,z,dx,dy,dz});

it("does not call an equal whole-width high-layer step a same-height recess",()=>{
  const r=profileRearDoor([box(0,0,0,1000,600,400),box(0,0,400,380,600,400)],1200,300);
  expect(r).toMatchObject({complete:true,bands:[
    {z0:0,z1:400,cargoRearX:1000,clearRearMm:200},
    {z0:400,z1:800,cargoRearX:380,clearRearMm:820},
  ],largestRelativeRecessMm:0,largestContinuousRelativeRecessMm:0,broadRelativeMm:0,floorRelativeMm:0});
});

it("does not erase a real continuous notch at the same height",()=>{
  const r=profileRearDoor([box(0,0,0,1000,200,400),box(0,200,0,380,400,400)],1200,300);
  expect(r).toMatchObject({complete:true,largestContinuousRelativeRecessMm:620,witness:{y0:200,y1:600,z0:0,z1:400}});
});

it("joins real adjacent cells across layers but not their disjoint gaps",()=>{
  const r=profileRearDoor([
    box(0,0,0,1000,150,200),box(0,450,200,1000,150,200),
    box(0,150,0,700,150,200),box(0,300,0,650,150,200),box(0,450,0,750,150,200),
    box(0,0,200,750,150,200),box(0,150,200,680,150,200),box(0,300,200,690,150,200),
  ],1200,300);
  expect(r).toMatchObject({complete:true,largestRelativeRecessMm:350,largestContinuousRelativeRecessMm:300,
    witness:{y0:150,y1:450,z0:0,z1:400}});
});

it("reports limits as incomplete instead of implying zero recess",()=>{
  expect(profileRearDoor(Array.from({length:500},(_,i)=>box(0,i*2,i*2,10,1,1)),100,300)).toEqual({complete:false});
});

it("keeps the broad-area and floor metrics distinct from the 300 mm aperture",()=>{
  const narrow=[box(0,0,0,300,240,170),box(0,240,0,700,100,170)];
  expect(profileRearDoor(narrow,1200,300)).toMatchObject({largestContinuousRelativeRecessMm:0,
    broadRelativeMm:400,floorRelativeMm:400});
  const guarded=[box(0,0,0,300,600,400),box(300,0,0,400,100,400),box(300,500,0,400,100,400)];
  expect(profileRearDoor(guarded,1200,300)).toMatchObject({largestContinuousRelativeRecessMm:400,
    broadRelativeMm:0,floorRelativeMm:0});
});

it("requires 90% of the same original face at depth, not one deep strip above a different step",()=>{
  const front=box(0,0,0,500,270,310);
  const deepFor=(height:number)=>box(0,270,310-height,1000,150,height);
  expect(profileRearDoor([front,deepFor(278)],1200,300)).toMatchObject({broadRelativeMm:0,floorRelativeMm:0,
    largestContinuousRelativeRecessMm:0,largestRelativeRecessMm:500});
  expect(profileRearDoor([front,deepFor(279)],1200,300)).toMatchObject({broadRelativeMm:500,floorRelativeMm:0,
    largestContinuousRelativeRecessMm:0});
});
