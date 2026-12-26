import {orientationAxes,validOrientationSigns} from "./cargo-body";
import {cargoShapeOf,cylinderAxisOf,type ShapeFields} from "./cargo-shape";
import {buildSolidModel,defaultSolidModel,type SolidModel} from "./solid-model";
import {add,cross,dot,mul,norm,pointInPolygon,sub,type V2,type V3} from "./solid-math";
import {validStudioRotation,type RotationBody} from "./studio-rotation";
import {forward,hasPose,poseAxes,poseKey} from "./rotation-math";
import type {StudioPoint as Point} from "./studio-types";
import type {OrientationCode} from "./types";

export type Triangle=[Point,Point,Point];
export type Edge=[Point,Point];
export type StudioSurface={triangles:Triangle[];edges:Edge[];vertices:Point[]};
export type Ring={c:V3;u:V3;v:V3};
export type Round={c:V3;u:V3;v:V3;w:V3;half:-1|0|1};
export type Bend={c:V3;u:V3;v:V3;w:V3;angle:number;ratio:number;inner:number};
export type Geometry=StudioSurface & {
  mesh:boolean;
  certified:boolean;
  bores:Edge[];
  centers:Point[];
  rims:{ring:Ring;hole:boolean}[];
  caps:{ring:Ring;inner:number}[];
  walls:[Ring,Ring][];
  rounds:Round[];
  bend?:Bend;
};
export const xyz=(v:Point):V3=>[v.x,v.y,v.z];
export const point=([x,y,z]:V3):Point=>({x:x===0?0:x,y:y===0?0:y,z:z===0?0:z});
const synthesized=new WeakMap<ShapeFields,{key:string;model:SolidModel}>();
// Legacy profiles have dimensionless ratios. Match cargoSectionOutline, then
// let the same SolidModel path apply part rotation and envelope scaling.
export function studioModel(p?:ShapeFields){
  if(!p)return;
  if(p.solidModel)return p.solidModel;
  const kind=cargoShapeOf(p);
  if(kind!=="trapezoid"&&kind!=="wedge"&&kind!=="cylinder"&&kind!=="frustum"&&
    kind!=="step"&&kind!=="l-profile"&&kind!=="t-profile"&&kind!=="u-profile")return;
  const key=[kind,cylinderAxisOf(p),p.shapeWallRatio,p.shapeWallHeightRatio,p.shapeTopRatio,p.shapeStepLengthRatio,p.shapeStepHeightRatio].join("/");
  const cached=synthesized.get(p);
  if(cached?.key===key)return cached.model;
  const model=defaultSolidModel(kind,[1000,1000,1000]);
  const part=model.parts[0],d=part.dimensions;
  part.axis=cylinderAxisOf(p);
  d.verticalWall=(p.shapeWallRatio??.25)*1000;
  d.horizontalWall=(p.shapeWallHeightRatio??.25)*1000;
  d.stepLength=(p.shapeStepLengthRatio??.5)*1000;
  d.stepHeight=(p.shapeStepHeightRatio??.5)*1000;
  d.topDiameter=d.topLength=(p.shapeTopRatio??.5)*1000;
  synthesized.set(p,{key,model});
  return model;
}

const cache=new WeakMap<RotationBody,{model:SolidModel;key:string;surface:Geometry}>();
// One local triangle topology per imported part and scale. Rebuilding and
// classifying every coplanar patch on each drag or tilt costs more than
// transforming the mesh. The world points and BVH still belong to the pose.
const topology=new WeakMap<SolidModel,{key:string;surface:Geometry}>();
function transformedShell(source:Geometry,transform:(p:V3)=>V3):Geometry{
  const mapped=new Map<Point,Point>();
  function apply(p:Point){
    const hit=mapped.get(p);
    if(hit)return hit;
    const v=transform(xyz(p));
    if(!v.every(Number.isFinite))throw Error("Invalid vertex");
    const next=point(v);
    mapped.set(p,next);
    return next;
  }
  const edge=([a,b]:Edge):Edge=>[apply(a),apply(b)];
  return {...source,vertices:source.vertices.map(apply),edges:source.edges.map(edge),
    triangles:source.triangles.map(([a,b,c])=>[apply(a),apply(b),apply(c)]),
    centers:source.centers.map(apply),bores:source.bores.map(edge)};
}
const boxModel=defaultSolidModel("box",[100,100,100]);
const edgeKey=(i:number,j:number)=>i<j?i+"/"+j:j+"/"+i;
const curved=new Set(["cylinder","tube","frustum","reel","ellipsoid","capsule","bend"]);
export const innerRing=(r:Ring,k:number):Ring=>({c:r.c,u:mul(r.u,k),v:mul(r.v,k)});

// Recognise interior loops of coplanar mesh patches. Shared triangulation
// diagonals cancel. Do not treat an isolated open boundary as a bore.
function meshLoops(points:Point[],faces:number[][],out:Geometry,patchOf:(index:number)=>number){
  const patches=new Map<number,{n:V3;boundary:Map<string,[number,number]>}>();
  for(const [index,[a,b,c]] of faces.entries()){
    const key=patchOf(index);
    let patch=patches.get(key);
    if(!patch){
      const v=xyz(points[a]),n=norm(cross(sub(xyz(points[b]),v),sub(xyz(points[c]),v)));
      patch={n,boundary:new Map()};
      patches.set(key,patch);
    }
    for(const [i,j]of [[a,b],[b,c],[c,a]]){
      const k=edgeKey(i,j);
      if(!patch.boundary.delete(k))patch.boundary.set(k,[i,j]);
    }
  }
  for(const {n,boundary}of patches.values()){
    if(boundary.size<6)continue;
    const next=new Map(boundary.values());
    if(next.size!==boundary.size)continue;
    const perp=n.map(Math.abs).indexOf(Math.max(...n.map(Math.abs)));
    const project=(p:Point):V2=>xyz(p).filter((_,i)=>i!==perp) as V2;
    while(next.size){
      const start=next.keys().next().value!;
      const ids:number[]=[];
      let current=start;
      while(next.has(current)){
        ids.push(current);
        const dest=next.get(current)!;
        next.delete(current);
        current=dest;
      }
      if(current!==start||ids.length<3)continue;
      // On a planar patch the interior loops have opposite winding.
      let area=0;
      let moment:V3=[0,0,0];
      const origin=xyz(points[start]);
      for(let i=0;i<ids.length;i++){
        const a=xyz(points[ids[i]]),b=xyz(points[ids[(i+1)%ids.length]]);
        const signed=dot(n,cross(sub(a,origin),sub(b,origin)));
        area+=signed;
        moment=add(moment,mul(add(sub(a,origin),sub(b,origin)),signed/3));
      }
      if(area>=-1e-9)continue;
      const loop=ids.map(id=>points[id]);
      const center=point(add(origin,mul(moment,1/area)));
      if(pointInPolygon(project(center),loop.map(project)))out.centers.push(center);
      for(let i=0;i<loop.length;i++)out.bores.push([loop[i],loop[(i+1)%loop.length]]);
    }
  }
}

export function geometry(b:RotationBody,p?:ShapeFields):Geometry|undefined{
  const model=studioModel(p)??(hasPose(b)?boxModel:undefined);
  if(!model)return;
  const code=(b.orientation??"LWH") as OrientationCode;
  if(!["LWH","WLH","WHL","LHW","HLW","HWL"].includes(code)||!validOrientationSigns(code,b.orientationSigns))return;
  const size=b.unrotated??[b.dx,b.dy,b.dz],pos=xyz(b);
  if(!validStudioRotation(b)||!size.every(n=>Number.isFinite(n)&&n>0)||!pos.every(Number.isFinite))return;
  const key=[...size,...pos,b.dx,b.dy,b.dz,poseKey(b),code,b.orientationSigns?.join()].join("/");
  const old=cache.get(b);
  if(old?.key===key&&old.model===model)return old.surface;
  const axes=orientationAxes(code,b.orientationSigns);
  // Compile the rigid transform once per body, not once per mesh vertex.
  const basis=hasPose(b)?poseAxes(b):undefined,localCenter=mul(size,.5);
  const center=add(pos,mul([b.dx,b.dy,b.dz],.5));
  const world=(v:V3)=>{
    const local=axes.map((a,i)=>size[i]*(a.negative?1-v[a.original]:v[a.original])) as V3;
    return basis?add(center,forward(basis,sub(local,localCenter))):add(pos,local);
  };
  const dir=(v:V3)=>{
    const local=axes.map((a,i)=>size[i]*(a.negative?-1:1)*v[a.original]) as V3;
    return basis?forward(basis,local):local;
  };
  const single=model.parts.length===1?model.parts[0]:undefined;
  if(single?.kind==="mesh"&&(basis||pos.some(n=>n!==0))){
    const id=[...size,code,b.orientationSigns?.join()].join("/");
    let local=topology.get(model);
    if(local?.key!==id){
      const [dx,dy,dz]=size;
      const surface=geometry({x:0,y:0,z:0,dx,dy,dz,orientation:code,orientationSigns:b.orientationSigns},{solidModel:model});
      if(!surface)return;
      local={key:id,surface};
      topology.set(model,local);
    }
    const surface=transformedShell(local.surface,basis?v=>add(center,forward(basis,sub(v,localCenter))):v=>add(pos,v));
    cache.set(b,{key,model,surface});
    return surface;
  }
  const built=buildSolidModel(model);
  const mesh=model.parts.some(p=>p.kind==="mesh");
  const out:Geometry={mesh,triangles:[],vertices:[],edges:[],bores:[],centers:[],rims:[],caps:[],walls:[],rounds:[],certified:!!single?.mesh?.closed&&!single.mesh.proxyOnly};
  const index=new Map<string,number>(),points:Point[]=[];
  const polygons=new Map<string,number[]|null>();
  // Work from display geometry, never from the imported convex collision proxy.
  for(const cell of built.display){
    const local=cell.vertices.map(v=>{
      const k=mesh?v.join("/"):v.map(x=>Math.round(x*1e10)).join("/");
      const old=index.get(k);
      if(old!==undefined)return old;
      const q=point(world(v));
      if(!xyz(q).every(Number.isFinite))throw Error("Invalid vertex");
      index.set(k,points.length);points.push(q);
      return points.length-1;
    });
    for(const f of cell.faces){
      const ids=Array.from(new Set(f.map(i=>local[i])));
      if(ids.length<3){out.certified=false;continue;}
      const k=ids.slice().sort((a,b)=>a-b).join("/");
      if(polygons.has(k)){
        out.certified=false;
        // Adjacent extruded cells share interior faces. Never delete a
        // repeated imported triangle from the visible surface.
        if(!mesh)polygons.set(k,null);
      }else polygons.set(k,ids);
    }
  }
  const edges=new Map<string,{i:number;j:number;n:V3;flat:boolean;count:number;balance:number;face:number}>();
  const faces:number[][]=[];
  // Join closed faces by shared edges. Vertex connectivity alone incorrectly
  // joins two independent shells whose tips happen to touch at one vertex.
  const components=out.certified?Array.from({length:polygons.size},(_,i)=>i):undefined;
  // Adjacent faces define planar patches. Hashing world-plane offsets
  // breaks a bore into fragments after a long move or a three-axis tilt.
  const patches=components?.slice();
  const root=(i:number,parents=components)=>{
    while(parents&&parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i];}
    return i;
  };
  let face=0;
  for(const ids of polygons.values()){
    if(!ids)continue;
    const origin=xyz(points[ids[0]]);
    let normal:V3|undefined;
    for(let i=1;i+1<ids.length;i++){
      const a=points[ids[i]],q=points[ids[i+1]],v=cross(sub(xyz(a),origin),sub(xyz(q),origin));
      if(Math.hypot(...v)<1e-12){out.certified=false;continue;}
      normal??=norm(v);
      out.triangles.push([points[ids[0]],a,q]);
      if(mesh)faces.push([ids[0],ids[i],ids[i+1]]);
    }
    if(!normal)continue;
    for(let k=0;k<ids.length;k++){
      const i=ids[k],j=ids[(k+1)%ids.length],id=edgeKey(i,j);
      const edge=edges.get(id)??{i,j,n:normal,flat:true,count:0,balance:0,face};
      if(components)components[root(edge.face)]=root(face);
      if(patches&&edge.count===1&&dot(edge.n,normal)>0&&Math.hypot(...cross(edge.n,normal))<1e-7){
        patches[root(edge.face,patches)]=root(face,patches);
      }
      edge.count++;edge.balance+=i<j?1:-1;
      if(Math.abs(dot(edge.n,normal))<1-1e-10)edge.flat=false;
      edges.set(id,edge);
    }
    face++;
  }
  if(!out.triangles.length)return;
  const featureVertices=new Set<Point>();
  const smooth=single&&curved.has(single.kind);
  for(const edge of edges.values()){
    if(edge.count!==2||edge.balance!==0)out.certified=false;
    if(edge.count>1&&edge.flat)continue;
    if(smooth&&edge.count===2)continue;
    out.edges.push([points[edge.i],points[edge.j]]);
    featureVertices.add(points[edge.i]);featureVertices.add(points[edge.j]);
  }
  out.vertices=Array.from(featureVertices);
  // A single shell is required for the winding test. Nested shells with
  // uncertain orientation may otherwise cancel and hide a containment.
  if(components&&components.some((_,i)=>root(i)!==root(0)))out.certified=false;
  // Open, decimated or disconnected boundaries are not certified through
  // holes. Surface, edge and vertex picks still use the original triangles.
  if(mesh&&out.certified)meshLoops(points,faces,out,i=>root(i,patches));
  const caps=built.caps.map(v=>({ring:{c:world(v.center),u:dir(v.u),v:dir(v.v)},inner:v.inner}));
  if(single?.kind==="bend"){
    // Reconstruct the radial frame from the transformed first cap and
    // the next station on the sweep. This preserves tilted/calibrated bends.
    const angle=single.dimensions.angle*Math.PI/180;
    const step=angle/Math.max(6,Math.ceil(single.dimensions.angle/7.5));
    const ratio=2*single.dimensions.radius/single.dimensions.diameter;
    const {u,v}=caps[0].ring;
    const c=sub(caps[0].ring.c,mul(u,ratio));
    const outer=world(built.display[0].vertices[4]);
    const w=mul(sub(mul(sub(outer,c),1/(ratio+1)),mul(u,Math.cos(step))),1/Math.sin(step));
    out.bend={c,u,v,w,ratio,angle,inner:caps[0].inner};
  }
  for(const [i,cap]of caps.entries()){
    if(out.bend&&out.bend.angle>=Math.PI*2-1e-10)continue;
    // The inner faces of reel flanges stop at the drum wall.
    if(single?.kind==="reel"&&i>=4)continue;
    const flange=single?.kind==="reel"&&(i===1||i===2);
    const inner=flange?single.dimensions.coreDiameter/single.dimensions.diameter:cap.inner;
    out.caps.push({...cap,inner});
    out.rims.push({ring:cap.ring,hole:false});
    if(inner>0){
      out.rims.push({ring:innerRing(cap.ring,inner),hole:!flange});
      if(!flange)out.centers.push(point(cap.ring.c));
    }
  }
  if(single&&["cylinder","tube","frustum","reel"].includes(single.kind)){
    const first=caps[0].ring,last=caps[single.kind==="reel"?3:1]?.ring;
    if(single.kind==="reel")out.walls.push([first,caps[1].ring],[caps[4].ring,caps[5].ring],[caps[2].ring,caps[3].ring]);
    else if(last)out.walls.push([first,last]);
    else{
      const peak=point(world(built.display[0].vertices.at(-1)!));
      out.vertices.push(peak);out.walls.push([first,{c:xyz(peak),u:[0,0,0],v:[0,0,0]}]);
    }
    if(caps[0].inner&&last)out.walls.push([innerRing(first,caps[0].inner),innerRing(last,caps[0].inner)]);
  }
  if(single&&(single.kind==="ellipsoid"||single.kind==="capsule")){
    // The display rings already include every tilt, axis swap and calibration.
    const v=built.display[0].vertices.map(world),extra=single.kind==="capsule"&&single.dimensions.straight>0;
    function equator(i:number):Ring{
      const c=mul(add(v[i],v[i+16]),.5);
      return {c,u:sub(v[i],c),v:sub(v[i+8],c)};
    }
    const bottom=equator(16*32),top=extra?equator(17*32):bottom;
    const w=sub(bottom.c,v[0]);
    out.vertices.push(point(sub(bottom.c,w)),point(add(top.c,w)));
    for(const ring of extra?[bottom,top]:[bottom])for(const v of [ring.u,ring.v]){
      out.vertices.push(point(add(ring.c,v)),point(sub(ring.c,v)));
    }
    if(extra){
      out.rounds.push({...bottom,w,half:-1},{...top,w,half:1});
      out.walls.push([bottom,top]);
    }else out.rounds.push({...bottom,w,half:0});
  }
  // Rim quadrants are stable feature points, not arbitrary tessellation seams.
  if(smooth)for(const {ring}of out.rims)for(const v of [ring.u,ring.v]){
    out.vertices.push(point(add(ring.c,v)),point(sub(ring.c,v)));
  }
  cache.set(b,{key,model,surface:out});
  return out;
}
