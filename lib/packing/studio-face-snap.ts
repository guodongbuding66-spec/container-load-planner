import {add,clipPolygon,dot,mul,polygonArea,sub,type V2,type V3} from "./solid-math";
import {studioLocalVectorToWorld,type RotationBody} from "./studio-rotation";
import {hasTilt,poseAxes} from "./rotation-math";
import type {StudioPoint} from "./studio-types";

type Side={x:number;y:number;half:number};
type Frame={x:number;y:number;axes:Side[]};
export type FaceContact={adjust:StudioPoint;point:StudioPoint;cost:number};
const eps=1e-8;

function frame(b:RotationBody):Frame{
  if(hasTilt(b)){
    const {center:[x,y],axes,half}=box(b);
    return {x,y,axes:axes.map(([u,v],i)=>({x:u,y:v,half:half[i]}))};
  }
  const [x,y]=studioLocalVectorToWorld(b,[1,0,0]);
  const [w,h]=b.unrotated??[b.dx,b.dy];
  return {x:b.x+b.dx/2,y:b.y+b.dy/2,axes:[{x,y,half:w/2},{x:-y,y:x,half:h/2}]};
}
function corners({x,y,axes:[u,v]}:Frame):V2[]{
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>
    [x+i*u.x*u.half+j*v.x*v.half,y+i*u.y*u.half+j*v.y*v.half]);
}

// Project the support feature facing a normal. For a non-parallel face
// only its leading vertex touches, not the entire projected silhouette.
function support(b:Frame,nx:number,ny:number,sign:number){
  let reach=0,centre=-b.x*ny+b.y*nx,half=0;
  for(const {x,y,half:r} of b.axes){
    const dot=x*nx+y*ny;
    reach+=r*Math.abs(dot);
    if(Math.abs(dot)<1e-12)half+=r;
    else centre+=sign*r*Math.sign(dot)*(y*nx-x*ny);
  }
  return {reach,min:centre-half,max:centre+half};
}

type Box={center:V3;axes:V3[];half:V3};
const point=([x,y,z]:V3)=>({x:x||0,y:y||0,z:z||0});
const box=(b:RotationBody):Box=>({center:[b.x+b.dx/2,b.y+b.dy/2,b.z+b.dz/2],axes:poseAxes(b),
  half:mul(b.unrotated??[b.dx,b.dy,b.dz],.5)});

// Support of an oriented box on a plane is a single vertex, an edge, or
// a rectangle. Return precisely that feature, in cyclic order.
function leading(body:Box,n:V3){
  const spans:V3[]=[];
  let center=body.center;
  for(let i=0;i<3;i++){
    const u=body.axes[i],s=dot(u,n),h=body.half[i];
    if(Math.abs(s)<1e-12)spans.push(mul(u,h));
    else center=add(center,mul(u,s>0?h:-h));
  }
  const [u,v]=spans;
  if(!u)return [center];
  const a=sub(center,u),b=add(center,u);
  return v?[sub(a,v),sub(b,v),add(b,v),add(a,v)]:[a,b];
}

// Clip that feature to the actual finite reference face, retaining
// zero-area line/point contacts. Work in world units for tolerances.
function witness(feature:V3[],face:Box,k:number,bearing:boolean){
  for(let j=0;j<3;j++)if(j!==k)for(const sign of [-1,1]){
    const signed=(p:V3)=>dot(sub(p,face.center),face.axes[j])*sign-face.half[j];
    const next:V3[]=[];
    for(let i=0;i<feature.length;i++){
      const a=feature[i],b=feature[(i+1)%feature.length],da=signed(a),db=signed(b);
      if(da<=eps)next.push(a);
      if(da*db<0&&Math.min(Math.abs(da),Math.abs(db))>eps&&(feature.length>2||!i))
        next.push(add(a,mul(sub(b,a),da/(da-db))));
    }
    if(!next.length)return;
    feature=next;
  }
  if(bearing&&polygonArea(feature.map(([x,y])=>[x,y]))<1e-6)return;
  return mul(feature.reduce(add),1/feature.length);
}

function spatialContact(a:RotationBody,b:RotationBody,gap:number,protection:number,radius:number,
  enabled:(k:"x"|"y"|"z")=>boolean):FaceContact|undefined{
  const moving=box(a),fixed=box(b),delta=sub(moving.center,fixed.center);
  let best:FaceContact|undefined;
  for(const ref of [moving,fixed])for(let i=0;i<3;i++){
    const axis=ref.axes[i],n=dot(delta,axis)<0?mul(axis,-1):axis;
    const free:V3=[enabled("x")?n[0]:0,enabled("y")?n[1]:0,enabled("z")?n[2]:0];
    const scale=dot(free,free);
    if(scale<1e-20)continue;
    const fromMoving=ref===fixed;
    const feature=fromMoving?leading(moving,mul(n,-1)):leading(fixed,n);
    const distance=dot(sub(feature[0],ref.center),n)*(fromMoving?1:-1)-ref.half[i];
    // Aisles extend in world XY. An oblique normal sees only the
    // horizontal component, but product clearances are isotropic.
    const h=Math.hypot(n[0],n[1]);
    // Keep a real flat support in contact. Edge and vertex contacts
    // cannot make the product protection gap disappear.
    const bearing=protection>0&&h<1e-12&&feature.length===4;
    const clearance=bearing?0:Math.max(h*gap,protection);
    const shift=mul(free,(clearance-distance)/scale),cost=Math.hypot(...shift);
    if(cost>radius+eps||best&&cost>=best.cost-eps)continue;
    const separation:V3=!bearing&&protection>h*gap?mul(n,protection):
      h>1e-12?mul([n[0],n[1],0],gap/h):[0,0,0];
    const translate=fromMoving?sub(shift,separation):sub(separation,shift);
    const p=witness(feature.map(v=>add(v,translate)),ref,i,bearing);
    if(p)best={cost,adjust:point(shift),point:point(add(p,fromMoving?separation:shift))};
  }
  return best;
}

/** Rigid translation between two boxes at their requested pose. Each candidate
 * face normal is solved on the unlocked axes, then checked against the finite
 * edge it would actually contact. Return the real witness on the moving part. */
export function nearestBoxContact(a:RotationBody,b:RotationBody,gap:number,radius:number,
  enabled:(k:"x"|"y"|"z")=>boolean,projectZ:boolean,protection=0):FaceContact|undefined{
  const tilted=hasTilt(a)||hasTilt(b);
  if(tilted&&(!projectZ||enabled("z")))return spatialContact(a,b,gap,protection,radius,enabled);
  const v=b.z+b.dz-a.z,w=b.z-a.z-a.dz;
  const side=(enabled("x")||enabled("y"))&&(projectZ||v>eps&&w<-eps);
  const dz=Math.abs(v)<Math.abs(w)?v:w;
  const vertical=enabled("z")&&Math.abs(dz)<=radius+eps;
  if(!side&&!vertical)return;
  const p=frame(a),q=frame(b);
  let overlap=true,best:FaceContact|undefined;
  for(const edge of [...p.axes,...q.axes]){
    // In 2.5D an oblique box projects to a zonotope with up to six
    // sides. Each nonzero projected basis vector gives an edge direction.
    const length=Math.hypot(edge.x,edge.y);
    if(length<1e-12)continue;
    const x=tilted?edge.y/length:edge.x,y=tilted?-edge.x/length:edge.y;
    const offset=(p.x-q.x)*x+(p.y-q.y)*y;
    const sign=offset<0?-1:1,nx=sign*x,ny=sign*y;
    const from=support(p,nx,ny,-1),to=support(q,nx,ny,1);
    const penetration=from.reach+to.reach-Math.abs(offset);
    if(penetration<=eps)overlap=false;
    if(!side)continue;
    const u=enabled("x")?nx:0,t=enabled("y")?ny:0;
    const scale=u*u+t*t;
    if(scale<1e-20)continue;
    const k=(penetration+gap)/scale,dx=k*u,dy=k*t,cost=Math.hypot(dx,dy);
    if(cost>radius+eps||best&&cost>=best.cost-eps)continue;
    const shift=dy*nx-dx*ny;
    const lo=Math.max(from.min+shift,to.min),hi=Math.min(from.max+shift,to.max);
    if(lo>hi+eps)continue;
    const along=(lo+hi)/2,reach=q.x*nx+q.y*ny+to.reach+gap;
    const z=projectZ?a.z:(Math.max(a.z,b.z)+Math.min(a.z+a.dz,b.z+b.dz))/2;
    best={cost,adjust:{x:dx,y:dy,z:0},point:{x:reach*nx-along*ny,y:reach*ny+along*nx,z}};
  }
  if(vertical&&overlap&&(!best||Math.abs(dz)<best.cost)){
    const patch=clipPolygon(corners(p),corners(q));
    if(patch.length){
      const point={x:0,y:0,z:dz===v?b.z+b.dz:b.z};
      for(const [x,y] of patch){point.x+=x/patch.length;point.y+=y/patch.length;}
      return {cost:Math.abs(dz),adjust:{x:0,y:0,z:dz},point};
    }
  }
  return best;
}
