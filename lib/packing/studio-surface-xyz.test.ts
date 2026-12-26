import {describe,expect,it} from "vitest";
import {defaultSolidModel,parseSolidModel} from "./solid-model";
import {importCargoModel} from "./model-import";
import {origin,snapDrag,translated,validPlacement} from "./studio-geometry";
import type {StudioItem} from "./studio-types";
import {add,boxCell,cross,mul,norm,sub,type V3} from "./solid-math";
import {nearestHoleAlongRay,nearestSurface,surfaceClash,type SurfaceQuery} from "./studio-surface";
import {geometry,point,xyz} from "./studio-surface-model";
import {nearestBoxContact} from "./studio-face-snap";
import type {RotationBody} from "./studio-rotation";
import type {Angles} from "./rotation-math";

const pose={rollDeg:33.275,pitchDeg:72.425,yawDeg:254.91};
const cases:Angles[]=[pose,{rollDeg:90},{pitchDeg:36.75},{rollDeg:271,pitchDeg:90,yawDeg:33.75}];
const cube={x:0,y:0,z:0,dx:100,dy:100,dz:100};
const query=(feature:string,radius=.001):SurfaceQuery=>({mode:"3D",normal:"z",features:[feature],radius});
const close=(actual:V3,target:V3)=>expect(Math.hypot(...sub(actual,target))).toBeLessThan(1e-7);
const all=()=>true;

// Oracle uses three explicit rotations about the origin, without using
// the runtime's basis or AABB routines. Rotate the complete assembly.
function turn([x,y,z]:V3,{rollDeg=0,pitchDeg=0,yawDeg=0}:Angles):V3{
  for(const [i,degrees] of [rollDeg,pitchDeg,yawDeg].entries()){
    const t=degrees*Math.PI/180,c=Math.cos(t),s=Math.sin(t);
    if(i===0)[y,z]=[y*c-z*s,y*s+z*c];
    if(i===1)[z,x]=[z*c-x*s,z*s+x*c];
    if(i===2)[x,y]=[x*c-y*s,x*s+y*c];
  }
  return [x,y,z];
}
function rotated(body:RotationBody,r:Angles=pose):RotationBody{
  const {x,y,z,dx,dy,dz}=body;
  const vertices=boxCell(x,y,z,dx,dy,dz).vertices.map(p=>turn(p,r));
  const lo=[0,1,2].map(i=>Math.min(...vertices.map(v=>v[i])));
  const hi=[0,1,2].map(i=>Math.max(...vertices.map(v=>v[i])));
  return {...body,...r,x:lo[0],y:lo[1],z:lo[2],dx:hi[0]-lo[0],dy:hi[1]-lo[1],dz:hi[2]-lo[2],unrotated:[dx,dy,dz]};
}

function importedRing(n=64){
  const vertices:V3[]=[],triangles:number[][]=[];
  const quad=(a:number,b:number,c:number,d:number)=>triangles.push([a,b,c],[a,c,d]);
  for(const z of [0,100])for(const r of [50,25])for(let i=0;i<n;i++){
    const t=2*Math.PI*i/n;
    vertices.push([50+r*Math.cos(t),50+r*Math.sin(t),z]);
  }
  for(let i=0;i<n;i++){
    const j=(i+1)%n;
    quad(i,j,j+2*n,i+2*n);quad(i+n,i+3*n,j+3*n,j+n);
    quad(i,i+n,j+n,j);quad(i+2*n,j+2*n,j+3*n,i+3*n);
  }
  const m=defaultSolidModel("mesh");
  m.parts[0].mesh={vertices,triangles,filename:"ring.stl",closed:true,proxy:boxCell(0,0,0,100,100,100)};
  return {solidModel:parseSolidModel(m)!};
}

describe("XYZ surface picking and clearance",()=>{
  it("preserves vertices, edge midpoints, faces and planar sections of the rotated part",()=>{
    for(const r of cases){
      const b=rotated({...cube,x:1100,y:-548,z:200,dy:26,dz:45},r);
      for(const [feature,p] of [["vertex",[1200,-522,245]],["mid",[1150,-548,245]],["face",[1182,-530,245]]] as const){
        const v=turn([...p],r),q=query(feature);
        close(xyz(nearestSurface(b,undefined,point(v),q)!.target),v);
        close(xyz(nearestSurface(b,undefined,point(v),{...q,mode:"2D",plane:v[2]})!.target),v);
      }
    }
  });

  it("selects tilted bore centres and the actual finite lip, clipping hidden and out-of-plane hits",()=>{
    const shape=importedRing(),tube={solidModel:defaultSolidModel("tube",[100,100,100])};
    for(const r of cases){
      const b=rotated(cube,r),g=geometry(b,shape)!;
      expect(g.certified).toBe(true);
      expect(g.centers).toHaveLength(2);
      expect(g.bores).toHaveLength(128);
      for(const target of [shape,tube]){
        const q=query("hole"),direction=point(turn([0,0,-3],r));
        const eye=point(turn([50,50,300],r)),center=turn([50,50,100],r);
        const hit=nearestHoleAlongRay(b,target,eye,direction,q,200)!;
        expect(hit.depth).toBeCloseTo(200,7);
        close(xyz(hit.target),center);
        expect(nearestHoleAlongRay(b,target,eye,direction,q,199.99)).toBeUndefined();
        expect(nearestHoleAlongRay(b,target,eye,direction,{...q,mode:"2D",plane:center[2]+5},200)).toBeUndefined();
        const t=Math.PI/64,rad=target===shape?25*Math.cos(t):25;
        const x=50+rad*Math.cos(t),y=50+rad*Math.sin(t);
        const lip=nearestHoleAlongRay(b,target,point(turn([x,y,300],r)),direction,q,200)!;
        close(xyz(lip.target),turn([x,y,100],r));
      }
    }
  });

  it("imports and reloads the OBJ mesh, keeping its transformed edges, curved facets and aperture",async()=>{
    const raw=importedRing(32).solidModel.parts[0].mesh!;
    const obj=[...raw.vertices.map(v=>"v "+v.join(" ")),...raw.triangles.map(f=>"f "+f.map(n=>n+1).join(" "))].join("\n");
    const result=await importCargoModel([new File([obj],"ring.obj")],{unit:"mm",up:"Z",separate:false,targetTriangles:1000});
    const shape={solidModel:parseSolidModel(JSON.parse(JSON.stringify(result.model)))!};
    const [a,b,c]=raw.triangles[0].map(i=>turn(raw.vertices[i],pose));
    const center=mul(add(a,add(b,c)),1/3),edge=mul(add(a,b),.5);
    const n=norm(cross(sub(b,a),sub(c,a)));
    const body=rotated(cube);
    for(const [name,target] of [["vertex",a],["edge",edge],["curve",center],["face",center]] as const){
      const hand=name==="curve"?add(target,mul(n,.005)):target;
      close(xyz(nearestSurface(body,shape,point(hand),query(name,.01))!.target),target);
    }
    const variant=rotated({...cube,dx:146,dy:77,dz:188},cases[3]);
    for(const [item,q] of [[body,turn([50,50,100],pose)],[variant,turn([73,38.5,188],cases[3])],[body,turn([50,50,100],pose)]] as const){
      close(xyz(nearestSurface({...item},shape,point(q),query("hole"))!.target),q);
    }
    expect(surfaceClash(body,rotated({x:47,y:47,z:15,dx:6,dy:6,dz:80}),shape)).toBe(false);
  });

  it("keeps a dense closed hole open but detects grazing and fully enclosed solids",()=>{
    const b=rotated(cube),shape=importedRing(1024);
    const pin=rotated({x:40,y:40,z:20,dx:20,dy:20,dz:60});
    const smallTube={solidModel:defaultSolidModel("tube",[20,20,60])};
    expect(surfaceClash(b,pin,shape,smallTube,2)).toBe(false);
    expect(surfaceClash(pin,b,smallTube,shape,2)).toBe(false);
    const block={x:46,y:46,z:44,dx:8,dy:8,dz:12};
    expect(surfaceClash(b,rotated(block),shape,{protectionGap:5})).toBe(false);
    expect(surfaceClash(b,rotated(block),shape,{protectionGap:22})).toBe(true);
    expect(surfaceClash(b,rotated({...block,x:67}),shape)).toBe(true);
    expect(surfaceClash(b,rotated({...block,x:83}),shape)).toBe(true);
    const open=importedRing();
    open.solidModel.parts[0].mesh!.closed=false;
    expect(geometry(b,open)!.centers).toHaveLength(0);
    expect(surfaceClash(b,rotated(block),open)).toBe(true);
  });

  it("never reuses a shell with the same extents but opposite pitch",()=>{
    const shape=importedRing();
    const r={pitchDeg:330},b=rotated({...cube,x:-50,y:-50,z:-50},r);
    const p=point(turn([0,0,-32],r)),pin={x:p.x-1,y:p.y-1,z:p.z-1,dx:2,dy:2,dz:2};
    expect(surfaceClash(b,pin,shape)).toBe(false);
    expect(surfaceClash({...b,pitchDeg:30},pin,shape)).toBe(true);
    expect(surfaceClash(b,pin,shape)).toBe(false);
  });

  it("keeps parallel cylindrical axes exact through arbitrary rotations and at axial ends",()=>{
    const tube={solidModel:defaultSolidModel("tube",[100,100,100])};
    const rod={solidModel:defaultSolidModel("cylinder",[40,40,100])};
    for(const r of cases){
      const b=rotated(cube,r),part={...cube,x:30,y:30,dx:40,dy:40};
      const pin=rotated(part,r);
      expect(surfaceClash(b,pin,tube,rod,5)).toBe(false);
      expect(surfaceClash(pin,b,rod,tube,5.001)).toBe(true);
      expect(surfaceClash(b,rotated({...part,x:35},r),tube,rod)).toBe(false);
      expect(surfaceClash(b,rotated({...part,x:35.001},r),tube,rod)).toBe(true);
      expect(surfaceClash(b,rotated({...part,x:57,z:100},r),tube,rod)).toBe(false);
    }
  });

  it("spends a horizontal gap once around a tilted tube, including the axial end",()=>{
    const tube={solidModel:defaultSolidModel("tube",[100,100,100])};
    const rod={solidModel:defaultSolidModel("cylinder",[40,40,100])};
    const part={...cube,x:30,y:34,dx:40,dy:40};
    for(const [rollDeg,threshold] of [[90,3],[60,2]]){
      const r={rollDeg},a=rotated(cube,r),b=rotated(part,r);
      expect(surfaceClash(a,b,tube,rod,threshold)).toBe(false);
      expect(surfaceClash(a,b,tube,rod,threshold+.001)).toBe(true);
    }
    const r={rollDeg:90},a=rotated(cube,r);
    const box=rotated({x:37,y:69,z:10,dx:26,dy:1,dz:60},r);
    expect(surfaceClash(a,box,tube,{},2)).toBe(false);
    expect(surfaceClash(a,box,tube,{},2.001)).toBe(true);
    const other=rotated({...cube,x:104,z:103},r);
    expect(surfaceClash(a,other,tube,tube,5)).toBe(false);
    expect(surfaceClash(a,other,tube,tube,5.001)).toBe(true);
  });

  it("distinguishes horizontal clearance from all-direction protection",()=>{
    const r={rollDeg:60},a=rotated({...cube,dz:8},r),b=rotated({...cube,dz:8,z:8+5*Math.sqrt(3)},r);
    expect(surfaceClash(a,b,{}, {},10)).toBe(false);
    expect(surfaceClash(a,b,{}, {},10.001)).toBe(true);
    expect(surfaceClash(a,b,{protectionGap:10})).toBe(true);
    const sphere={solidModel:defaultSolidModel("ellipsoid",[100,100,100])};
    const ball=rotated({...cube,x:-50,y:-50,z:-50}),other={...cube,x:20,y:-50,z:30};
    expect(surfaceClash(ball,other,sphere,sphere,10)).toBe(false);
    expect(surfaceClash(ball,other,sphere,sphere,10.01)).toBe(true);
  });
});

describe("finite contact between tilted boxes",()=>{
  it("places the witness on the real moving face and enforces the lock and the radius",()=>{
    const fixed=rotated(cube),moving=rotated({...cube,x:102});
    const normal=turn([1,0,0],pose);
    const q=nearestBoxContact(moving,fixed,0,2,all,false)!;
    close(xyz(q.adjust),mul(normal,-2));
    close(xyz(q.point),turn([100,50,50],pose));
    expect(nearestBoxContact(moving,fixed,0,1.99,all,false)).toBeUndefined();
    const lock=nearestBoxContact(moving,fixed,0,3,k=>k==="z",false)!;
    close(xyz(lock.adjust),[0,0,-2/normal[2]]);
    expect(nearestBoxContact(moving,fixed,0,3,k=>k==="x",false)).toBeUndefined();
    expect(nearestBoxContact(moving,rotated({...cube,y:105}),0,3,all,false)).toBeUndefined();
  });

  it("resolves horizontal gaps against oblique surfaces without automatic vertical padding",()=>{
    const r={rollDeg:60},fixed=rotated({...cube,dz:8},r),moving=rotated({...cube,dz:8,z:15},r);
    const q=nearestBoxContact(moving,fixed,10,4,all,false)!;
    close(xyz(q.adjust),turn([0,0,5*Math.sqrt(3)-7],r));
    const moved={...moving,...point(add(xyz(moving),xyz(q.adjust)))};
    expect(surfaceClash(moved,fixed,{}, {},10)).toBe(false);
    expect(surfaceClash(moved,fixed,{}, {},10.001)).toBe(true);
    const protectedHit=nearestBoxContact(moving,fixed,10,4,all,false,10)!;
    close(xyz(protectedHit.adjust),turn([0,0,3],r));
  });

  it("clips a vertex and a line to a finite target even with only one unlocked axis",()=>{
    const plate={x:-500,y:-500,z:-20,dx:1000,dy:1000,dz:20};
    for(const r of [pose,{rollDeg:48}]){
      const raw=rotated(cube,r),a={...raw,z:1};
      const q=nearestBoxContact(a,plate,0,2,k=>k==="z",false)!;
      close(xyz(q.adjust),[0,0,-1]);
      expect(q.point.z).toBeCloseTo(0,8);
      const back=nearestBoxContact(plate,a,0,2,k=>k==="z",false)!;
      close(xyz(back.adjust),[0,0,1]);
      close(xyz(back.point),add(xyz(q.point),[0,0,1]));
      const outside={...plate,y:q.point.y+12,dy:15};
      expect(nearestBoxContact(a,outside,0,2,k=>k==="z",false)).toBeUndefined();
    }
  });

  it("matches an independent oracle for 72 rigid assemblies including near-singular poses",()=>{
    const shape=importedRing(32);
    for(let i=0;i<72;i++){
      const r={rollDeg:(i*73.19+.001)%360,pitchDeg:i%6?(i*83.33+2)%360:89.999999,yawDeg:(i*63.61+18)%360};
      const a=rotated(cube,r),b=rotated({...cube,x:101},r);
      const q=nearestBoxContact(b,a,0,1.01,all,false)!;
      close(xyz(q.adjust),turn([-1,0,0],r));
      close(xyz(q.point),turn([100,50,50],r));
      expect(surfaceClash(a,b)).toBe(false);
      expect(surfaceClash(a,rotated({...cube,x:99.999},r))).toBe(true);
      const pin={x:49,y:49,z:47,dx:2,dy:2,dz:6};
      expect(surfaceClash(a,rotated(pin,r),shape)).toBe(false);
      expect(surfaceClash(a,rotated({...pin,x:86},r),shape)).toBe(true);
      const start=point(turn([50,50,250],r)),dir=point(turn([0,0,-5],r));
      const hit=nearestHoleAlongRay(a,shape,start,dir,query("hole"),150);
      close(xyz(hit!.target),turn([50,50,100],r));
    }
  });
  it("uses the same finite face in the workbench and permits true flat bearing after a quarter turn",()=>{
    const item=(b:RotationBody,id:string):StudioItem=>({...b,...point(add(xyz(b),[700,450,600])),
      kind:"box",id,productId:id,sku:id,color:"#123456",name:id,layer:1,weight:3,staged:false,orientation:"LWH"});
    const fixed=item(rotated(cube),"a"),moving=item(rotated({...cube,x:102}),"b");
    const rules={size:{x:1500,y:1500,z:1500},guard:true,gap:0,obstacles:[]};
    const snap=snapDrag([moving],[fixed],origin,moving,rules,{view:"xy",mode:"3D",lock:"z",features:["face"],radius:3,grid:10});
    expect(snap.kind).toBe("face");
    close(xyz(snap.delta),[0,0,-2/turn([1,0,0],pose)[2]]);
    expect(validPlacement(translated([moving],snap.delta,false),[fixed],rules)).toBe(true);
    const upright=rotated(cube,{rollDeg:90}),upper={...upright,z:upright.z+upright.dz+2};
    const bearing=nearestBoxContact(upper,upright,10,3,all,false,10)!;
    close(xyz(bearing.adjust),[0,0,-2]);
    expect(surfaceClash({...upper,z:upper.z-2},upright,{protectionGap:10})).toBe(false);
  });
  it("projects the true six-sided footprint in 2.5D without inventing a 3D overlap",()=>{
    const b=rotated(cube),plate={x:b.x+b.dx+2,y:b.y-200,z:b.z+900,dx:20,dy:500,dz:10};
    expect(nearestBoxContact(b,plate,0,3,k=>k!=="z",false)).toBeUndefined();
    close(xyz(nearestBoxContact(b,plate,0,3,k=>k!=="z",true)!.adjust),[2,0,0]);
  });
});
