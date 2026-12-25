import {bodiesOverlap,cargoBodyParts,orientationAxes,validOrientationSigns} from "./cargo-body";
import type {ShapeFields} from "./cargo-shape";
import {worldModelCells,type ModelBody} from "./model-body";
import {add,boxCell,cellBounds,convexOverlap,cross,dot,mul,planesOf,sub,type Plane,type SolidCell,type V3} from "./solid-math";
import type {SolidModel} from "./solid-model";
import type {OrientationCode} from "./types";
import {geometry,studioModel,xyz,type Geometry} from "./studio-surface-model";

const eps=1e-6;
const dims=(b:ModelBody):V3=>[b.dx,b.dy,b.dz];
type Radial={axis:number;center:V3;radius:number;inner:number};
function radial(b:ModelBody,model?:SolidModel):Radial|undefined{
  const part=model?.parts.length===1?model.parts[0]:undefined;
  if(!part||!(part.kind==="tube"||part.kind==="cylinder")||part.tiltDegrees?.some(n=>n!==0))return;
  const local=part.orientation.indexOf(part.axis);
  const axis=orientationAxes((b.orientation??"LWH")as OrientationCode,b.orientationSigns).findIndex(v=>v.original===local);
  const size=dims(b),a=size[(axis+1)%3],c=size[(axis+2)%3];
  if(axis<0||Math.abs(a-c)>eps)return;
  const radius=a/2,inner=part.kind==="tube"?part.dimensions.innerDiameter*radius/part.dimensions.diameter:0;
  if(!(inner>=0&&inner<radius))throw Error("Invalid bore");
  return {axis,center:add(xyz(b),mul(size,.5)),radius,inner};
}
function radialClash(a:Radial,b:Radial,gap:number){
  const i=(a.axis+1)%3,j=(a.axis+2)%3;
  const distance=Math.hypot(a.center[i]-b.center[i],a.center[j]-b.center[j]);
  return distance<a.radius+b.radius+gap-eps&&distance+a.radius+gap>b.inner+eps&&distance+b.radius+gap>a.inner+eps;
}
function radialBox(a:Radial,b:ModelBody,gap:number){
  const pos=xyz(b),size=dims(b);
  let near=0,far=0;
  for(let i=0;i<3;i++)if(i!==a.axis){
    const l=pos[i]-a.center[i],r=l+size[i];
    near+=Math.max(l,-r,0)**2;far+=Math.max(-l,r)**2;
  }
  return Math.sqrt(near)<a.radius+gap-eps&&Math.sqrt(far)+gap>a.inner+eps;
}
const ellipsoid=(m?:SolidModel)=>m?.parts.length===1&&m.parts[0].kind==="ellipsoid"&&!m.parts[0].tiltDegrees?.some(n=>n!==0);
function ellipsoidBox(a:ModelBody,b:ModelBody,gap:number){
  const size=dims(a),center=add(xyz(a),mul(size,.5)),lo=xyz(b),hi=add(lo,dims(b));
  if(gap&&Math.max(...size)-Math.min(...size)>eps)return;
  return center.reduce((d,n,i)=>d+(Math.max(0,lo[i]-n,n-hi[i])/(size[i]*.5+gap))**2,0)<1-1e-12;
}
function validBody(b:ModelBody){
  const code=b.orientation??"LWH";
  return dims(b).every(n=>Number.isFinite(n)&&n>0)&&xyz(b).every(Number.isFinite)&&
    ["LWH","WLH","WHL","LHW","HLW","HWL"].includes(code)&&validOrientationSigns(code,b.orientationSigns);
}
function cells(b:ModelBody,p:ShapeFields,model?:SolidModel):SolidCell[]{
  return model?worldModelCells(b,{solidModel:model}):cargoBodyParts(b,p).map(v=>boxCell(v.x,v.y,v.z,v.dx,v.dy,v.dz));
}

// Intersect a real triangle with the open interior of a convex part. Shared
// support faces may touch. Inflating only the horizontal component of each
// plane keeps stacked loads in physical contact while respecting aisle gaps.
function clips(triangle:V3[],planes:Plane[]){
  let vertices=triangle;
  for(const {normal,offset}of planes){
    const clipped:V3[]=[];
    for(let k=0;k<vertices.length;k++){
      const a=vertices[k],b=vertices[(k+1)%vertices.length];
      const da=dot(normal,a)-offset,db=dot(normal,b)-offset;
      if(da<0)clipped.push(a);
      if((da<0)!==(db<0))clipped.push(add(a,mul(sub(b,a),da/(da-db))));
    }
    if(!clipped.length)return false;
    vertices=clipped;
  }
  return true;
}

function withinMesh(s:Geometry,witness:V3){
  // The solid angle detects complete containment, including a cell inside
  // the material with no edge crossing the mesh. Ambiguity fails closed.
  let sum=0;
  for(const t of s.triangles){
    const [a,b,c]=t.map(v=>sub(xyz(v),witness));
    const i=Math.hypot(...a),j=Math.hypot(...b),k=Math.hypot(...c);
    const det=dot(a,cross(b,c)),den=i*j*k+dot(a,b)*k+dot(a,c)*j+dot(b,c)*i;
    if(Math.min(i,j,k)<eps||!Number.isFinite(det+den))return true;
    sum+=2*Math.atan2(det,den);
  }
  return Math.abs(sum)>1e-5;
}

function meshAgainstCells(s:Geometry,others:SolidCell[],gap:number){
  // A closed surface excludes a convex cell iff the surface misses the
  // interior and an interior witness lies outside. The proxy is retained
  // when the model is open, over budget, or topologically inconsistent.
  if(!s.certified||s.triangles.length*others.length>200000)return true;
  for(const cell of others){
    const {min,max}=cellBounds(cell);
    const planes=planesOf(cell).map(({normal,offset})=>({normal,offset:offset-eps+(cell.padding??0)+gap*Math.hypot(normal[0],normal[1])}));
    if(planes.length<4)return true;
    for(const t of s.triangles){
      const v=t.map(xyz);
      if(min.some((n,i)=>{
        const d=i===2?0:gap;
        return Math.max(v[0][i],v[1][i],v[2][i])+d<=n+eps||Math.min(v[0][i],v[1][i],v[2][i])>=max[i]+d-eps;
      }))continue;
      if(clips(v,planes))return true;
    }
    if(withinMesh(s,mul(cell.vertices.reduce(add,[0,0,0]),1/cell.vertices.length)))return true;
  }
  return false;
}

// Placement gap is horizontal; a product protection gap is a separate 3D
// constraint, except where the normal solver recognizes bearing contact.
export function surfaceClash(a:ModelBody,b:ModelBody,pa:ShapeFields={},pb:ShapeFields={},gap=0){
  const protection=Math.max(pa.protectionGap??0,pb.protectionGap??0);
  const d=Math.max(protection,gap);
  if(!Number.isFinite(d)||gap<0)return true;
  if(a.x+a.dx+d<=b.x+eps||b.x+b.dx+d<=a.x+eps||
    a.y+a.dy+d<=b.y+eps||b.y+b.dy+d<=a.y+eps||
    a.z+a.dz+protection<=b.z+eps||b.z+b.dz+protection<=a.z+eps)return false;
  try{
    if(!validBody(a)||!validBody(b))return true;
    if(protection>0&&bodiesOverlap(a,b,pa,pb))return true;
    if(a.z+a.dz<=b.z+eps||b.z+b.dz<=a.z+eps)return false;
    const ma=studioModel(pa),mb=studioModel(pb);
    if(!ma&&!mb)return true;
    const ra=radial(a,ma),rb=radial(b,mb);
    if(ra&&rb&&ra.axis===rb.axis)return radialClash(ra,rb,gap);
    if(ra&&!mb)return radialBox(ra,b,gap);
    if(rb&&!ma)return radialBox(rb,a,gap);
    const ea=ellipsoid(ma),eb=ellipsoid(mb);
    const ball=ea&&!mb?ellipsoidBox(a,b,gap):eb&&!ma?ellipsoidBox(b,a,gap):undefined;
    if(ball!==undefined)return ball;
    if(ea&&eb){
      const u=dims(a),v=dims(b),size=add(u,v);
      if(u.every((n,i)=>Math.abs(n*v[0]-u[0]*v[i])<eps)&&(!gap||Math.max(...size)-Math.min(...size)<eps)){
        const delta=sub(add(xyz(a),mul(u,.5)),add(xyz(b),mul(v,.5)));
        return delta.reduce((d,x,i)=>d+(x/(size[i]*.5+gap))**2,0)<1-1e-12;
      }
    }
    const ac=cells(a,pa,ma),bc=cells(b,pb,mb);
    if(!ac.length||!bc.length)return true;
    const hits=ac.some(x=>bc.some(y=>{
      if(gap){
        const z=cellBounds(x),w=cellBounds(y);
        if(z.max[2]<=w.min[2]+eps||w.max[2]<=z.min[2]+eps)return false;
      }
      return convexOverlap(x,y,gap);
    }));
    if(!hits)return false;
    const ga=ma?.parts[0]?.kind==="mesh"?geometry(a,pa):undefined;
    const gb=mb?.parts[0]?.kind==="mesh"?geometry(b,pb):undefined;
    if(ga?.certified&&!meshAgainstCells(ga,bc,gap))return false;
    if(gb?.certified&&!meshAgainstCells(gb,ac,gap))return false;
    return true;
  }catch{
    // Malformed templates and unsupported imported geometry must not turn
    // an envelope collision into free space.
    return true;
  }
}
