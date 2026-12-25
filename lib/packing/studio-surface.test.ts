import {describe,expect,it} from "vitest";
import {defaultSolidModel,parseSolidModel,type ModelKind} from "./solid-model";
import {boxCell,type V3} from "./solid-math";
import type {ShapeFields} from "./cargo-shape";
import {nearestSurface,studioSurface,surfaceClash,type SurfaceQuery} from "./studio-surface";
import {quarterTurnOrientation} from "./cargo-body";

const body={x:0,y:0,z:0,dx:100,dy:100,dz:100,orientation:"LWH"};
const small={x:45,y:45,z:20,dx:10,dy:10,dz:20};
const point=(x:number,y:number,z:number)=>({x,y,z});
const snap=(...features:string[]):SurfaceQuery=>({features,mode:"3D",normal:"z",radius:5});
const model=(kind:ModelKind)=>({solidModel:defaultSolidModel(kind,[100,100,100])});
const tube=model("tube");
const imported=():ShapeFields=>{
  const m=defaultSolidModel("mesh");
  const vertices:V3[]=[],triangles:number[][]=[];
  for(const z of [0,100])for(const a of [0,25]){
    const b=100-a;
    vertices.push([a,a,z],[b,a,z],[b,b,z],[a,b,z]);
  }
  const quad=(a:number,b:number,c:number,d:number)=>triangles.push([a,b,c],[a,c,d]);
  for(let i=0;i<4;i++){
    const j=(i+1)%4;
    quad(i,j,j+8,i+8);quad(i+4,i+12,j+12,j+4);
    quad(i,i+4,j+4,j);quad(i+8,j+8,j+12,i+12);
  }
  m.parts[0].mesh={vertices,triangles,filename:"frame.obj",closed:true,proxy:boxCell(0,0,0,100,100,100)};
  return {cargoShape:"mesh",solidModel:parseSolidModel(m)};
};

describe("shared world surface",()=>{
  it("uses profile edges and hides internal faces and tessellation diagonals",()=>{
    const p:ShapeFields={cargoShape:"l-profile"};
    const s=studioSurface(body,p)!;
    expect(s.vertices).toHaveLength(12);
    expect(s.edges).toHaveLength(18);
    expect(s.triangles).toHaveLength(20);
    expect(nearestSurface(body,p,point(24,0,26),snap("vertex"))?.target).toEqual(point(25,0,25));
    expect(nearestSurface(body,p,point(25,49,26),snap("edge"))?.target).toEqual(point(25,49,25));
    expect(nearestSurface(body,p,point(25,49,26),snap("mid"))?.target).toEqual(point(25,50,25));
    expect(nearestSurface(body,p,point(100,0,100),snap("vertex"))).toBeUndefined();
  });
  it("keeps the signed orientation, world scale and user calibration",()=>{
    const part=model("step");
    part.solidModel.calibration=[2,3,4];
    part.solidModel.parts[0].dimensions.stepLength=30;
    const b={...body,x:10,y:20,z:30,dx:900,dy:400,dz:200,...quarterTurnOrientation(body)};
    const hit=nearestSurface(b,part,point(11,301,130),snap("vertex"));
    expect(hit?.target).toEqual(point(10,300,130));
    b.x=20;
    expect(nearestSurface(b,part,point(11,301,130),snap("vertex"))).toBeUndefined();
  });
  it("uses real sloped triangles for 3D and true sections for 2D",()=>{
    const p:ShapeFields={cargoShape:"wedge"};
    const q=point(60,50,42);
    const v=nearestSurface(body,p,q,snap("face"))!;
    expect(v.target.x).toBeCloseTo(59,8);expect(v.target.z).toBeCloseTo(41,8);
    const u=nearestSurface(body,p,point(49,50,50),{...snap("face"),mode:"2D"});
    expect(u?.target).toEqual(point(50,50,50));
    expect(nearestSurface(body,p,point(1,1,50),{...snap("vertex"),mode:"2D"})).toBeUndefined();
    expect(nearestSurface(body,p,point(1,1,50),{...snap("vertex"),mode:"2.5D"})?.target).toEqual(point(0,0,50));
  });
  it("honours the work plane when the picked 2D point is off plane",()=>{
    const p:ShapeFields={cargoShape:"wedge"};
    const q=point(49,50,95);
    const v=nearestSurface(body,p,q,{...snap("face"),mode:"2D",plane:50});
    expect(v?.target).toEqual(point(50,50,50));
  });
  it("resolves arbitrary angles on the bore, outer cylinder and cap",()=>{
    const angle=.341,at=(radius:number,z:number)=>point(50+radius*Math.cos(angle),50+radius*Math.sin(angle),z);
    for(const [kind,r,z] of [["hole",25,0],["edge",50,100],["curve",50,51],["face",25,12]] as const){
      const v=nearestSurface(body,tube,at(r+.125,z),snap(kind))!;
      expect(v.target.x).toBeCloseTo(at(r,z).x,6);expect(v.target.y).toBeCloseTo(at(r,z).y,6);
      expect(v.target.z).toBeCloseTo(z,6);expect(v.distance).toBeCloseTo(.125,6);
    }
    expect(nearestSurface(body,tube,point(50,51,99),snap("hole"))?.target).toEqual(point(50,50,100));
    expect(nearestSurface(body,tube,point(50,50,0),snap("face"))).toBeUndefined();
    expect(nearestSurface(body,tube,point(50,50,43),{...snap("hole"),mode:"2.5D"})?.target).toEqual(point(50,50,43));
    expect(nearestSurface(body,tube,point(50,50,43),{...snap("hole"),mode:"2D"})).toBeUndefined();
  });
  it("preserves an exact inclined ring and tapered surface",()=>{
    const p=model("tube");p.solidModel.parts[0].tiltDegrees=[0,45,0];
    const hit=nearestSurface(body,p,point(25,50,25),snap("hole"));
    expect(hit?.distance).toBeCloseTo(0,7);
    const q=nearestSurface(body,{cargoShape:"frustum",shapeTopRatio:.5},point(87.5,50,50),snap("curve"));
    expect(q?.distance).toBeCloseTo(0,6);
  });
  it("resolves the true outer and inner curves of a swept pipe",()=>{
    const p=model("bend");
    const {radius,diameter,innerDiameter}=p.solidModel.parts[0].dimensions;
    const angle=.2352,outer=radius+diameter*.5;
    const b={...body,dx:outer,dz:outer};
    for(const r of [diameter/2,innerDiameter/2]){
      const hand=point((radius+r)*Math.cos(angle),diameter/2,(radius+r)*Math.sin(angle));
      expect(nearestSurface(b,p,hand,{...snap("curve"),radius:.0001})?.distance).toBeCloseTo(0,5);
    }
  });
  it("supports coaxial cap-to-hole snaps in both vertical and horizontal views",()=>{
    const cylinder:ShapeFields={cargoShape:"cylinder",shapeAxis:"L"};
    const q={...body,x:0,y:30,z:30,dy:40,dz:40};
    const shell=model("tube");shell.solidModel.parts[0].axis="L";
    for(const x of [0,100]){
      const hand=point(x,51,51);
      const cap=nearestSurface(q,cylinder,hand,snap("center"))!;
      const hole=nearestSurface(body,shell,hand,snap("hole"))!;
      expect(cap.target).toEqual(point(x,50,50));
      expect(cap.target).toEqual(hole.target);
      const rod={...body,x:30,y:30,dx:40,dy:40};
      expect(nearestSurface(rod,{cargoShape:"cylinder"},point(50,50,x),snap("center"))?.target).toEqual(point(50,50,x));
    }
    expect(surfaceClash(q,body,cylinder,shell)).toBe(false);
    expect(surfaceClash(q,body,cylinder,shell,5)).toBe(false);
    expect(surfaceClash(q,body,cylinder,shell,5.001)).toBe(true);
    expect(surfaceClash({...q,z:35.01},body,cylinder,shell)).toBe(true);
  });
  it("handles ellipsoid, capsule and narrow-radius curve picking",()=>{
    const p=point(50+Math.sqrt(3)*25,50,75);
    expect(nearestSurface(body,model("ellipsoid"),p,snap("curve"))?.distance).toBeCloseTo(0,5);
    const cap=model("capsule");cap.solidModel.parts[0].dimensions.straight=100;
    expect(nearestSurface({...body,dz:200},cap,point(75,50+Math.sqrt(3)*25,88),snap("curve"))?.distance).toBeCloseTo(0,6);
    expect(nearestSurface(body,tube,point(99,50,50),{...snap("curve"),radius:.4})).toBeUndefined();
    const ring=model("ellipsoid");
    const at=point(99.999,50.05,50.05);
    const cut=nearestSurface(body,ring,at,{...snap("curve"),normal:"x",mode:"2D"})!;
    expect(cut.target.x).toEqual(99.999);
    expect(Math.hypot(cut.target.y-50,cut.target.z-50)).toBeCloseTo(Math.sqrt(50**2-49.999**2),6);
  });
  it("uses the mesh itself for through-hole edges and centers",()=>{
    const p=imported(),s=studioSurface(body,p)!;
    expect(s.triangles).toHaveLength(32);expect(s.edges).toHaveLength(24);
    expect(nearestSurface(body,p,point(50,50,0),snap("face"))).toBeUndefined();
    expect(nearestSurface(body,p,point(50,50,1),snap("hole"))?.target).toEqual(point(50,50,0));
    expect(nearestSurface(body,p,point(44,24,1),snap("hole"))?.target).toEqual(point(44,25,0));
  });
});

describe("studio interference",()=>{
  it("resolves exact tangency of spheres and rejects a small penetration",()=>{
    const sphere=model("ellipsoid");
    expect(surfaceClash(body,{...body,x:60,y:80},sphere,sphere)).toBe(false);
    expect(surfaceClash(body,{...body,x:59.99,y:80},sphere,sphere)).toBe(true);
    expect(surfaceClash(body,{...small,x:80,y:90,z:50},sphere)).toBe(false);
    expect(surfaceClash(body,{...small,x:80,y:89.99,z:50},sphere)).toBe(true);
  });
  it("uses the recess and the exact requested clearance rather than a bounding box",()=>{
    const p:ShapeFields={cargoShape:"u-profile"};
    const q={...small,z:25};
    expect(surfaceClash(body,q,p,undefined,20)).toBe(false);
    expect(surfaceClash(body,q,p,undefined,20.1)).toBe(true);
    expect(surfaceClash(body,{...q,z:24.999},p)).toBe(true);
    expect(surfaceClash(body,{...small,x:80,z:80},{cargoShape:"wedge"})).toBe(false);
    expect(surfaceClash(body,{...small,x:19,z:80},{cargoShape:"wedge"})).toBe(true);
  });
  it("allows a coaxial pipe in the bore, but refuses wall penetration",()=>{
    const p:ShapeFields={cargoShape:"cylinder"};
    const q={...small,x:30,y:30,dx:40,dy:40};
    expect(surfaceClash(body,q,tube,p,5)).toBe(false);
    expect(surfaceClash(q,body,p,tube,5.001)).toBe(true);
    expect(surfaceClash(body,{...q,x:35.01},tube,p)).toBe(true);
    expect(surfaceClash(body,{...q,x:35.01},{...tube,protectionGap:1},p)).toBe(true);
    expect(surfaceClash(body,small,tube)).toBe(false);
    expect(surfaceClash(body,{...small,x:65},tube)).toBe(true);
    expect(surfaceClash(body,{...small,z:100},tube,undefined,35)).toBe(false);
  });
  it("distinguishes a closed mesh cavity, wall penetration and containment",()=>{
    const p=imported();
    expect(surfaceClash(body,small,p,undefined,20)).toBe(false);
    expect(surfaceClash(body,small,p,undefined,20.1)).toBe(true);
    expect(surfaceClash(body,{...small,x:20},p)).toBe(true);
    expect(surfaceClash(body,{...small,x:4},p)).toBe(true);
    expect(surfaceClash({...small,x:25},body,undefined,p)).toBe(false);
  });
  it("keeps the conservative proxy on open or ambiguous meshes and missing shapes",()=>{
    const p=imported();
    p.solidModel!.parts[0].mesh!.closed=false;
    expect(surfaceClash(body,small,p)).toBe(true);
    expect(surfaceClash(body,small,{cargoShape:"irregular"})).toBe(true);
    expect(studioSurface(body,{cargoShape:"irregular"})).toBeUndefined();
    expect(studioSurface(body,{cargoShape:"box"})).toBeUndefined();
    expect(studioSurface({...body,orientation:"invalid"},tube)).toBeUndefined();
  });
});
