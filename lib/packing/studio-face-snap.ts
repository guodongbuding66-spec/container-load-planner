import {clipPolygon,type V2} from "./solid-math";
import {studioLocalVectorToWorld,type RotationBody} from "./studio-rotation";
import type {StudioPoint} from "./studio-types";

type Side={x:number;y:number;half:number};
type Frame={x:number;y:number;axes:Side[]};
export type FaceContact={adjust:StudioPoint;point:StudioPoint;cost:number};
const eps=1e-8;

function frame(b:RotationBody):Frame{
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

/** Rigid translation between two boxes at their requested pose. Each horizontal
 * face normal is solved on the unlocked axes, then checked against the finite
 * edge it would actually contact. Return the real witness on the moving part. */
export function nearestBoxContact(a:RotationBody,b:RotationBody,gap:number,radius:number,
  enabled:(k:"x"|"y"|"z")=>boolean,projectZ:boolean):FaceContact|undefined{
  const v=b.z+b.dz-a.z,w=b.z-a.z-a.dz;
  const side=(enabled("x")||enabled("y"))&&(projectZ||v>eps&&w<-eps);
  const dz=Math.abs(v)<Math.abs(w)?v:w;
  const vertical=enabled("z")&&Math.abs(dz)<=radius+eps;
  if(!side&&!vertical)return;
  const p=frame(a),q=frame(b);
  let overlap=true,best:FaceContact|undefined;
  for(const {x,y} of [...p.axes,...q.axes]){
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
