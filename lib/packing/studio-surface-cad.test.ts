import {describe,expect,it} from "vitest";
import {buildSolidModel,defaultSolidModel,parseSolidModel} from "./solid-model";
import {add,boxCell,cross,mul,norm,sub,type V3} from "./solid-math";
import {nearestHoleAlongRay,nearestSurface,studioSurface,surfaceClash,type SurfaceQuery} from "./studio-surface";
import {geometry,point,xyz} from "./studio-surface-model";
import {separatedShells} from "./studio-surface-index";
import {studioLocalPointToWorld,studioWorldPointToLocal,type RotationBody} from "./studio-rotation";
import {importCargoModel} from "./model-import";

const query=(feature:string,radius=.02):SurfaceQuery=>({mode:"3D",normal:"z",features:[feature],radius});
const cube={x:0,y:0,z:0,dx:100,dy:100,dz:100};
const ring={...cube,z:40,dz:20};
const link={...cube,x:40,dx:20,y:50,orientation:"HLW"};
// Rotate the entire arrangement about the world origin independently of
// Studio's centroid transform and compare the actual vertices afterwards.
function turn([x,y,z]:V3,degrees:number):V3{
  const t=degrees*Math.PI/180;
  return [x*Math.cos(t)-y*Math.sin(t),x*Math.sin(t)+y*Math.cos(t),z];
}
function yaw(item:RotationBody,degrees:number):RotationBody{
  const corners=[0,item.dx].flatMap(dx=>[0,item.dy].map(dy=>turn([item.x+dx,item.y+dy,item.z],degrees)));
  const x=Math.min(...corners.map(p=>p[0])),y=Math.min(...corners.map(p=>p[1]));
  const dx=Math.max(...corners.map(p=>p[0]))-x,dy=Math.max(...corners.map(p=>p[1]))-y;
  return {...item,x,y,dx,dy,yawDeg:degrees,unrotated:[item.dx,item.dy,item.dz]};
}
function imported(vertices:V3[],triangles:number[][],height:number){
  const m=defaultSolidModel("mesh");
  m.parts[0].mesh={vertices,triangles,filename:"part.stl",closed:true,proxy:boxCell(0,0,0,100,100,height)};
  return {solidModel:parseSolidModel(m)!};
}
function torus(around=48,section=12){
  const vertices:V3[]=[],triangles:number[][]=[];
  for(let i=0;i<around;i++)for(let j=0;j<section;j++){
    const u=2*Math.PI*i/around,v=2*Math.PI*j/section,r=40+10*Math.cos(v);
    vertices.push([50+r*Math.cos(u),50+r*Math.sin(u),10+10*Math.sin(v)]);
    const a=i*section,b=(i+1)%around*section,k=(j+1)%section;
    triangles.push([a+j,b+j,b+k],[a+j,b+k,a+k]);
  }
  return imported(vertices,triangles,20);
}
const model=torus();
const close=(actual:V3,target:V3)=>expect(Math.hypot(...sub(actual,target))).toBeLessThan(1e-7);

describe("angled picking and collision",()=>{
  it("preserves box vertices, centre, sides and the inverse transform at arbitrary angles",()=>{
    const part={...cube,x:91.75,y:-30,dy:20,dz:40};
    for(const angle of [.001,30,46.201,90,143,180.001,249,270,359.98]){
      const b=yaw(part,angle);
      const corner=turn([part.x+100,part.y+20,40],angle);
      close(studioLocalPointToWorld(b,[100,20,40]),corner);
      close(studioWorldPointToLocal(b,corner),[100,20,40]);
      close(xyz(nearestSurface(b,undefined,point(corner),query("vertex"))!.target),corner);
      const mid=turn([part.x+50,part.y,40],angle);
      close(xyz(nearestSurface(b,undefined,point(mid),query("mid"))!.target),mid);
      expect(studioSurface(b)?.edges).toHaveLength(12);
    }
  });
  it("honours exact gaps between parallel diagonal boxes and protects nearby loads",()=>{
    const a=yaw({...cube,dy:8},37.9);
    const b=yaw({...cube,dy:8,y:13},37.9);
    expect(surfaceClash(a,b)).toBe(false);
    expect(surfaceClash(a,b,{}, {},5)).toBe(false);
    expect(surfaceClash(a,b,{}, {},5.001)).toBe(true);
    expect(surfaceClash(b,a,{protectionGap:5.001})).toBe(true);
    expect(surfaceClash(a,{...a,z:100},{protectionGap:5})).toBe(false);
    expect(surfaceClash(a,{...b,z:100},{protectionGap:5.001})).toBe(true);
    expect(surfaceClash({...a,dx:1},b)).toBe(true);
  });
  it("retains a real cylindrical opening under yaw, including clearance for a rotated rod",()=>{
    const tube={solidModel:defaultSolidModel("tube",[100,100,100])};
    const rod={solidModel:defaultSolidModel("cylinder",[40,40,100])};
    const a=yaw(cube,31),b=yaw({...cube,x:30,y:30,dx:40,dy:40},31);
    expect(surfaceClash(a,b,tube,rod,5)).toBe(false);
    expect(surfaceClash(a,b,tube,rod,5.001)).toBe(true);
    const center=turn([50,50,100],31);
    close(xyz(nearestSurface(a,tube,point(center),query("hole"))!.target),center);
  });
  it("picks a recessed side bore along a ray but never through a nearer physical obstruction",()=>{
    const tube={solidModel:defaultSolidModel("tube",[100,100,100])};
    tube.solidModel.parts[0].axis="L";
    const b=yaw(cube,36.8),center=turn([0,50,50],36.8);
    const eye=point(turn([-300,50,50],36.8)),dir=point(turn([3,0,0],36.8));
    const hit=nearestHoleAlongRay(b,tube,eye,dir,query("hole"));
    close(xyz(hit!.target),center);
    expect(hit?.depth).toBeCloseTo(300,7);
    expect(nearestHoleAlongRay(b,tube,eye,dir,query("hole"),299)).toBeUndefined();
    expect(nearestHoleAlongRay(b,tube,{...eye,z:51},dir,query("hole"))).toBeUndefined();
    const planar={...query("hole"),plane:0};
    expect(nearestHoleAlongRay(b,tube,eye,dir,{...planar,mode:"2D"})).toBeUndefined();
    expect(nearestHoleAlongRay(b,tube,eye,dir,{...planar,mode:"2.5D"})?.target.z).toBe(0);
  });
  it("finds near-tangent work-plane cuts on tilted outer/inner bends and capsule ends",()=>{
    for(const kind of ["bend","capsule"] as const){
      const m=defaultSolidModel(kind,[100,100,200]);
      m.parts[0].tiltDegrees=[0,17.4,0];
      const {size:[dx,dy,dz],minimum:[x,y,z]}=buildSolidModel(m);
      const b={x,y,z,dx,dy,dz},angle=17.4*Math.PI/180;
      const centers:V3[]=kind==="bend"?[[120,0,0],[120,0,0]]:[
        [50*Math.cos(angle)+150*Math.sin(angle),50,150*Math.cos(angle)-50*Math.sin(angle)]
      ];
      for(const [i,center] of centers.entries()){
        const radius=i?25:50;
        const delta=radius-.00001;
        const target=add(center,[delta,Math.sqrt(radius*radius-delta*delta),0]);
        const hit=nearestSurface(b,{solidModel:m},point(target),{...query("curve",.001),mode:"2D",normal:"x"});
        expect(hit?.distance).toBeCloseTo(0,6);
      }
    }
  });
});

describe("CAD surface narrow phase",()=>{
  it("round-trips a Wavefront OBJ through the importer and reserves the full hull after decimation",async()=>{
    const mesh=torus(20,8).solidModel.parts[0].mesh!;
    const obj=[...mesh.vertices.map(v=>"v "+v.join(" ")),...mesh.triangles.map(f=>"f "+f.map(n=>n+1).join(" "))].join("\n");
    const file=new File([obj],"ring.obj");
    const load=async(targetTriangles:number)=>{
      const result=await importCargoModel([file],{unit:"mm",up:"Z",separate:false,targetTriangles});
      return {solidModel:parseSolidModel(JSON.parse(JSON.stringify(result.model)))!};
    };
    const full=await load(2000),simplified=await load(128);
    const plug=yaw({...cube,x:45,y:45,z:45,dx:10,dy:10,dz:10},27),body=yaw(ring,27);
    expect(geometry(body,full)?.certified).toBe(true);
    expect(surfaceClash(body,plug,full)).toBe(false);
    expect(geometry(body,simplified)?.certified).toBe(false);
    expect(simplified.solidModel.parts[0].mesh?.proxyOnly).toBe(true);
    expect(surfaceClash(body,plug,simplified)).toBe(true);
  });
  it("resolves a doubly curved mesh at a face interior, edge and actual vertex",()=>{
    const angle=27.9,b=yaw(ring,angle);
    const [a,q,c]=model.solidModel.parts[0].mesh!.triangles[189].map(id=>{
      const p=model.solidModel.parts[0].mesh!.vertices[id];
      return turn(add(p,[0,0,40]),angle);
    });
    const n=norm(cross(sub(q,a),sub(c,a)));
    const face=mul(add(a,add(q,c)),1/3),edge=mul(add(q,c),.5);
    for(const [feature,target] of [["curve",face],["face",face],["edge",edge],["vertex",a]] as const){
      const hand=feature==="curve"?add(target,mul(n,.001)):target;
      close(xyz(nearestSurface(b,model,point(hand),query(feature))!.target),target);
    }
    for(const mode of ["2D","2.5D"] as const){
      const hand=point(add(face,[0,0,777]));
      const hit=nearestSurface(b,model,hand,{...query("curve"),mode,plane:face[2]});
      close(xyz(hit!.target),face);
    }
    const old=studioSurface(b,model);
    b.x+=300;
    expect(studioSurface(b,model)).not.toBe(old);
    expect(nearestSurface(b,model,point(face),query("curve"))).toBeUndefined();
  });
  it("clears interlinked rings despite both proxies crossing and detects real wall penetration",()=>{
    for(const angle of [11,87.1,185]){
      const a=yaw(ring,angle),b=yaw(link,angle);
      expect(geometry(a,model)?.certified).toBe(true);
      expect(surfaceClash(a,b,model,model,5)).toBe(false);
      expect(surfaceClash(b,a,model,model,5)).toBe(false);
      expect(surfaceClash(a,b,model,model,22)).toBe(true);
      expect(surfaceClash(a,yaw({...link,y:72},angle),model,model)).toBe(true);
    }
  });
  it("never clears fully contained material, disconnected shells or an open mesh",()=>{
    const contained={...ring,x:86,y:46,dx:8,dy:8,z:49,dz:2};
    expect(surfaceClash(ring,contained,model,model)).toBe(true);
    expect(surfaceClash(contained,ring,model,model)).toBe(true);
    const open=torus();
    open.solidModel.parts[0].mesh!.triangles.pop();
    expect(geometry(ring,open)?.certified).toBe(false);
    expect(surfaceClash(ring,link,open,model)).toBe(true);
    const tetra=[[0,2,1],[0,1,3],[0,3,2],[1,2,3]];
    const tips=imported([[50,50,50],[50,40,50],[50,50,40],[40,50,50],[50,60,50],[50,50,60],[60,50,50]],
      [...tetra,...tetra.map(f=>f.map(i=>i?i+3:0).reverse())],100);
    expect(geometry(cube,tips)?.certified).toBe(false);
  });
  it("distinguishes coplanar separation, grazing, true intersection and skew triangles",()=>{
    const a:[V3,V3,V3]=[[0,0,0],[8,0,0],[0,8,0]];
    const apart=(b:[V3,V3,V3])=>separatedShells([[point(a[0]),point(a[1]),point(a[2])]],[[point(b[0]),point(b[1]),point(b[2])]],0);
    expect(apart([[8,8,0],[8,2,0],[2,8,0]])).toBe(true);
    expect(apart([[8,8,0],[8,0,0],[0,8,0]])).toBe(false);
    expect(apart([[1,1,-2],[1,1,2],[5,5,0]])).toBe(false);
    expect(apart([[8,8,-1],[8,2,1],[2,8,0]])).toBe(true);
  });
});
