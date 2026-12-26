import {bodyContactArea,cargoBodyParts,orientationAxes,validOrientationSigns} from "./cargo-body";
import type {ShapeFields} from "./cargo-shape";
import {worldModelCells} from "./model-body";
import {studioWorldPointToLocal,validStudioRotation,type RotationBody} from "./studio-rotation";
import {forward,hasPose,poseAxes,poseKey,studioWorldVectorToLocal} from "./rotation-math";
import {add,boxCell,cellBounds,convexOverlap,cross,dot,mul,planesOf,sub,type Plane,type SolidCell,type V3} from "./solid-math";
import type {SolidModel} from "./solid-model";
import type {OrientationCode} from "./types";
import {geometry,studioModel,xyz,type Geometry} from "./studio-surface-model";
import {nearby,outsideShellBounds,separatedShells} from "./studio-surface-index";

const eps=1e-6;
const dims=(b:RotationBody):V3=>[b.dx,b.dy,b.dz];
const centerOf=(b:RotationBody)=>add(xyz(b),mul(dims(b),.5));
type Radial={axis:V3;center:V3;radius:number;inner:number;half:number};
function radial(b:RotationBody,model?:SolidModel):Radial|undefined{
  const part=model?.parts.length===1?model.parts[0]:undefined;
  if(!part||!(part.kind==="tube"||part.kind==="cylinder")||part.tiltDegrees?.some(n=>n!==0))return;
  const local=part.orientation.indexOf(part.axis);
  const axis=orientationAxes((b.orientation??"LWH")as OrientationCode,b.orientationSigns).findIndex(v=>v.original===local);
  const size=b.unrotated??dims(b),a=size[(axis+1)%3],c=size[(axis+2)%3];
  if(axis<0||Math.abs(a-c)>eps)return;
  const radius=a/2,inner=part.kind==="tube"?part.dimensions.innerDiameter*radius/part.dimensions.diameter:0;
  if(!(inner>=0&&inner<radius))throw Error("Invalid bore");
  return {axis:poseAxes(b)[axis],center:centerOf(b),radius,inner,half:size[axis]/2};
}
// Parallelism is a condition on the two actual world axes. After a tilt,
// overlapping world bounds do not imply that the finite lengths overlap.
function radialClash(a:Radial,b:Radial,gap:number,horizontal:boolean){
  if(Math.hypot(...cross(a.axis,b.axis))>1e-12)return;
  const offset=sub(a.center,b.center),axial=dot(offset,a.axis);
  const axialGap=horizontal?gap*Math.hypot(a.axis[0],a.axis[1]):gap;
  if(Math.abs(axial)>=a.half+b.half+axialGap-eps)return false;
  if(horizontal&&gap>0){
    const [x,y,z]=a.axis,h=Math.hypot(x,y);
    if(h>1e-12){
      // Resolve a horizontal shift along/across the projected axis. The
      // axial overlap clips the allowed disk to a strip. At each station
      // its near radial bound is convex and its far bound is concave
      // (squared distances), so both extrema follow monotone derivatives.
      const u=(offset[0]*x+offset[1]*y)*z/h-offset[2]*h;
      const v=Math.abs(offset[1]*x-offset[0]*y)/h;
      const half=a.half+b.half;
      const left=Math.max(-gap,(-half-axial)/h),right=Math.min(gap,(half-axial)/h);
      function extremum(outer:boolean){
        let low=left,high=right;
        const span=(t:number)=>Math.sqrt(Math.max(0,(gap-t)*(gap+t)));
        for(let i=0;i<52;i++){
          const t=(low+high)/2,s=span(t);
          const gradient=z*(u+z*t)*s+(outer?-(v+s):Math.max(0,v-s))*t;
          if(outer?gradient>0:gradient<0)low=t;
          else high=t;
        }
        const t=(low+high)/2,s=span(t);
        return Math.hypot(u+z*t,outer?v+s:Math.max(0,v-s));
      }
      if(extremum(false)>=a.radius+b.radius-eps)return false;
      const threshold=Math.max(a.inner-b.radius,b.inner-a.radius);
      return threshold<0||extremum(true)>threshold+eps;
    }
  }
  const distance=Math.hypot(...sub(offset,mul(a.axis,axial)));
  return distance<a.radius+b.radius+gap-eps&&distance+a.radius+gap>b.inner+eps&&distance+b.radius+gap>a.inner+eps;
}
function radialBox(a:Radial,b:RotationBody,gap:number,horizontal:boolean){
  const direction=studioWorldVectorToLocal(b,a.axis);
  const axis=direction.findIndex((_,i)=>Math.hypot(direction[(i+1)%3],direction[(i+2)%3])<=1e-12);
  if(axis<0)return;
  const center=studioWorldPointToLocal(b,a.center),size=b.unrotated??dims(b);
  const axialGap=horizontal?gap*Math.hypot(a.axis[0],a.axis[1]):gap;
  if(center[axis]-a.half>=size[axis]+axialGap-eps||center[axis]+a.half<=eps-axialGap)return false;
  const basis=poseAxes(b);
  const vertical=basis.findIndex(v=>Math.hypot(v[0],v[1])<1e-12);
  const lateral=horizontal&&gap&&vertical>=0&&vertical!==axis?3-vertical-axis:-1;
  const endGap=Math.max(0,center[axis]-a.half-size[axis],-center[axis]-a.half);
  const extra=lateral<0?0:Math.sqrt(Math.max(0,(gap-endGap)*(gap+endGap)));
  let near=0,far=0;
  for(let i=0;i<3;i++)if(i!==axis){
    const l=-center[i],r=l+size[i],d=i===lateral?extra:0;
    near+=Math.max(l-d,-r-d,0)**2;far+=(Math.max(-l,r)+d)**2;
  }
  const margin=lateral<0?gap:0;
  return Math.sqrt(near)<a.radius+margin-eps&&Math.sqrt(far)+margin>a.inner+eps;
}
const ellipsoid=(m?:SolidModel)=>m?.parts.length===1&&m.parts[0].kind==="ellipsoid"&&!m.parts[0].tiltDegrees?.some(n=>n!==0);
function spherical(size:V3){return Math.max(...size)-Math.min(...size)<=eps;}
function ellipsoidBox(a:RotationBody,b:RotationBody,gap:number,horizontal:boolean){
  const size=a.unrotated??dims(a);
  if(!spherical(size)&&(gap||hasPose(a)||hasPose(b)))return;
  const center=studioWorldPointToLocal(b,centerOf(a)),hi=b.unrotated??dims(b);
  const distances=center.map((n,i)=>Math.max(0,-n,n-hi[i]));
  if(horizontal&&gap){
    const vertical=poseAxes(b).findIndex(v=>Math.hypot(v[0],v[1])<1e-12);
    if(vertical>=0){
      const flat=Math.hypot(distances[(vertical+1)%3],distances[(vertical+2)%3]);
      return Math.hypot(Math.max(0,flat-gap),distances[vertical])<size[0]/2-eps;
    }
  }
  return distances.reduce((d,n,i)=>d+(n/(size[i]*.5+gap))**2,0)<1-1e-12;
}
function validBody(b:RotationBody){
  const code=b.orientation??"LWH";
  return validStudioRotation(b)&&dims(b).every(n=>Number.isFinite(n)&&n>0)&&xyz(b).every(Number.isFinite)&&
    ["LWH","WLH","WHL","LHW","HLW","HWL"].includes(code)&&validOrientationSigns(code,b.orientationSigns);
}
function cells(b:RotationBody,p:ShapeFields,model?:SolidModel):SolidCell[]{
  if(!hasPose(b))return model?worldModelCells(b,{solidModel:model}):cargoBodyParts(b,p).map(v=>boxCell(v.x,v.y,v.z,v.dx,v.dy,v.dz));
  const [dx,dy,dz]=b.unrotated!;
  const local={x:0,y:0,z:0,dx,dy,dz,orientation:b.orientation,orientationSigns:b.orientationSigns};
  const basis=poseAxes(b),origin=centerOf(b),localCenter=mul(b.unrotated!,.5);
  return cells(local,p,model).map(c=>({...c,vertices:c.vertices.map(v=>add(origin,forward(basis,sub(v,localCenter))))}));
}

// Pointer motion replaces the item on every frame. Keep the CAD shell and
// its indexes at a fixed origin, translating only the other body's query.
// Bound the number of cached rotations per model during interactive turns.
const shells=new WeakMap<SolidModel,Map<string,Geometry>>();
function shell(b:RotationBody,model?:SolidModel){
  if(model?.parts.length!==1||model.parts[0].kind!=="mesh"||!model.parts[0].mesh?.closed||model.parts[0].mesh.proxyOnly)return;
  const key=[...dims(b),b.orientation,b.orientationSigns?.join(),poseKey(b),b.unrotated?.join()].join("/");
  const bucket=shells.get(model)??new Map<string,Geometry>();
  const hit=bucket.get(key);
  if(hit)return hit;
  const result=geometry({...b,x:0,y:0,z:0},{solidModel:model});
  if(!result)return;
  if(bucket.size>=3)bucket.delete(bucket.keys().next().value!);
  bucket.set(key,result);shells.set(model,bucket);
  return result;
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

type Budget={remaining:number};

// Signed ray crossings and the solid angle give the same winding on a
// closed oriented shell. Skip grazing rays and boundary hits rather than
// double-counting triangle seams. Try three axes before integrating.
function rayWinding(s:Geometry,p:V3,k:number,budget:Budget){
  const i=(k+1)%3,j=(k+2)%3;
  const candidates=nearby(s.triangles,(lo,hi)=>hi[k]>=p[k]-eps&&
    lo[i]<=p[i]+eps&&hi[i]>=p[i]-eps&&lo[j]<=p[j]+eps&&hi[j]>=p[j]-eps);
  budget.remaining-=candidates.length;
  if(budget.remaining<0)return true;
  let winding=0;
  for(const t of candidates){
    const [a,b,c]=t.map(xyz),u=sub(b,a),v=sub(c,a),w=sub(p,a);
    const det=u[i]*v[j]-u[j]*v[i];
    const tol=eps*(Math.hypot(u[i],u[j])+Math.hypot(v[i],v[j]));
    if(Math.abs(det)<=tol)return;
    const x=(w[i]*v[j]-w[j]*v[i])/det,y=(u[i]*w[j]-u[j]*w[i])/det;
    const edge=Math.min(x,y,1-x-y)*Math.abs(det);
    if(edge < -tol)continue;
    if(edge<=tol)return;
    const d=u[k]*x+v[k]*y-w[k];
    if(Math.abs(d)<eps)return true;
    if(d>0)winding+=Math.sign(det);
  }
  return winding!==0;
}
function withinMesh(s:Geometry,witness:V3,budget:Budget={remaining:200000}){
  if(outsideShellBounds(s.triangles,witness))return false;
  if(s.triangles.length>=64)for(let k=0;k<3;k++){
    const result=rayWinding(s,witness,k,budget);
    if(result!==undefined)return result;
  }
  budget.remaining-=s.triangles.length;
  if(budget.remaining<0)return true;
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

function meshAgainstCells(s:Geometry,others:SolidCell[],gap:number,origin:V3,horizontal:boolean){
  // A closed surface excludes a convex cell iff the surface misses the
  // interior and an interior witness lies outside. The proxy is retained
  // when the model is open, over budget, or topologically inconsistent.
  if(!s.certified)return true;
  // Count actual BVH candidates, not the Cartesian product. Large CAD
  // bores can contain another many-cell part with few nearby triangles.
  const budget={remaining:200000};
  for(const other of others){
    const cell={...other,vertices:other.vertices.map(v=>sub(v,origin))};
    const {min,max}=cellBounds(cell);
    const planes=planesOf(cell).map(({normal,offset})=>({normal,offset:offset-eps+(cell.padding??0)+gap*(horizontal?Math.hypot(normal[0],normal[1]):1)}));
    if(planes.length<4)return true;
    const close=(lo:V3,hi:V3)=>!min.some((n,i)=>{
      const d=horizontal&&i===2?0:gap;
      return hi[i]+d<=n+eps||lo[i]>=max[i]+d-eps;
    });
    for(const t of nearby(s.triangles,close)){
      if(--budget.remaining<0)return true;
      const v=t.map(xyz);
      if(min.some((n,i)=>{
        const d=horizontal&&i===2?0:gap;
        return Math.max(v[0][i],v[1][i],v[2][i])+d<=n+eps||Math.min(v[0][i],v[1][i],v[2][i])>=max[i]+d-eps;
      }))continue;
      if(clips(v,planes))return true;
    }
    if(withinMesh(s,mul(cell.vertices.reduce(add,[0,0,0]),1/cell.vertices.length),budget))return true;
  }
  return false;
}

// Placement gap is horizontal; a product protection gap is a separate 3D
// constraint, except where the normal solver recognizes bearing contact.
export function surfaceClash(a:RotationBody,b:RotationBody,pa:ShapeFields={},pb:ShapeFields={},gap=0){
  const protection=Math.max(pa.protectionGap??0,pb.protectionGap??0);
  const d=Math.max(protection,gap);
  if(!Number.isFinite(d)||gap<0||protection<0||!validBody(a)||!validBody(b))return true;
  if(a.x+a.dx+d<=b.x+eps||b.x+b.dx+d<=a.x+eps||
    a.y+a.dy+d<=b.y+eps||b.y+b.dy+d<=a.y+eps||
    a.z+a.dz+protection<=b.z+eps||b.z+b.dz+protection<=a.z+eps)return false;
  try{
    const rotated=hasPose(a)||hasPose(b),ma=studioModel(pa),mb=studioModel(pb);
    const bearing=protection>0&&(bodyContactArea(a,b,pa,pb)>eps||bodyContactArea(b,a,pb,pa)>eps);
    const clearance=bearing?0:protection;
    const overlapZ=a.z+a.dz>b.z+eps&&b.z+b.dz>a.z+eps;
    if(!overlapZ&&!clearance)return false;
    if(!ma&&!mb&&!rotated&&overlapZ)return true;
    const ra=radial(a,ma),rb=radial(b,mb);
    const ea=ellipsoid(ma),eb=ellipsoid(mb);
    const test=(gap:number,horizontal:boolean)=>{
      if(ra&&rb)return radialClash(ra,rb,gap,horizontal);
      if(ra&&!mb)return radialBox(ra,b,gap,horizontal);
      if(rb&&!ma)return radialBox(rb,a,gap,horizontal);
      if(ea&&!mb)return ellipsoidBox(a,b,gap,horizontal);
      if(eb&&!ma)return ellipsoidBox(b,a,gap,horizontal);
      if(ea&&eb){
        const u=a.unrotated??dims(a),v=b.unrotated??dims(b),size=add(u,v);
        const balls=spherical(u)&&spherical(v);
        if(balls||!rotated&&!gap&&u.every((n,i)=>Math.abs(n*v[0]-u[0]*v[i])<eps)){
          const delta=sub(centerOf(a),centerOf(b));
          if(balls&&horizontal&&gap)
            return Math.hypot(Math.max(0,Math.hypot(delta[0],delta[1])-gap),delta[2])<size[0]/2-eps;
          return delta.reduce((d,x,i)=>d+(x/(size[i]*.5+gap))**2,0)<1-1e-12;
        }
      }
    };
    // For curved primitives the closed form is used only when their
    // relative axes permit it. Otherwise retain the conservative solids.
    const physical=clearance?test(clearance,false):false;
    const aisle=overlapZ?test(gap,true):false;
    if(physical||aisle)return true;
    if(physical===false&&aisle===false)return false;
    const ac=cells(a,pa,ma),bc=cells(b,pb,mb);
    if(!ac.length||!bc.length)return true;
    function meshTest(gap:number,horizontal:boolean){
      if(!ac.some(x=>bc.some(y=>convexOverlap(x,y,gap,horizontal))))return false;
      const ga=shell(a,ma),gb=shell(b,mb);
      // Interlocking concave imports can intersect *both* convex proxies
      // without touching one another. A connected closed shell with no
      // crossing must lie entirely inside or entirely outside the other one.
      if(ga?.certified&&gb?.certified){
        const delta=sub(xyz(b),xyz(a));
        if(separatedShells(ga.triangles,gb.triangles,gap,delta,horizontal)){
          return withinMesh(ga,add(xyz(gb.triangles[0][0]),delta))||withinMesh(gb,sub(xyz(ga.triangles[0][0]),delta));
        }
      }
      if(ga?.certified&&!meshAgainstCells(ga,bc,gap,xyz(a),horizontal))return false;
      if(gb?.certified&&!meshAgainstCells(gb,ac,gap,xyz(b),horizontal))return false;
      return true;
    }
    if(physical===undefined&&meshTest(clearance,false))return true;
    // A larger isotropic clearance already includes the horizontal aisle.
    return aisle===undefined&&(physical!==undefined||gap>clearance)&&meshTest(gap,true);
  }catch{
    // Malformed templates and unsupported imported geometry must not turn
    // an envelope collision into free space.
    return true;
  }
}
