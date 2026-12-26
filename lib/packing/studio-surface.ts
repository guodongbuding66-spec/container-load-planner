import type {ShapeFields} from "./cargo-shape";
import type {RotationBody} from "./studio-rotation";
import type {StudioPoint as Point} from "./studio-types";
import {add,cross,dot,mul,norm,sub,type V3} from "./solid-math";
import {geometry,point,xyz,type Ring,type StudioSurface} from "./studio-surface-model";
import {nearby} from "./studio-surface-index";

export {surfaceClash} from "./studio-surface-collision";
export type {StudioSurface} from "./studio-surface-model";

export type SurfaceFeature="vertex"|"edge"|"mid"|"center"|"face"|"curve"|"hole";
export type SurfaceHit={target:Point;kind:SurfaceFeature;distance:number};
export type SurfaceQuery={
  mode:"2D"|"2.5D"|"3D";
  normal:"x"|"y"|"z";
  features:readonly string[];
  radius:number;
  plane?:number;
};

function resolved(b:RotationBody,p?:ShapeFields){
  try{return geometry(b,p);}catch{return;}
}

export function studioSurface(b:RotationBody,p?:ShapeFields):StudioSurface|undefined{
  return resolved(b,p);
}

const eps=1e-7;
const tau=Math.PI*2;
const sq=(x:V3)=>dot(x,x);
const evaluate=(r:Ring,t:number)=>add(r.c,add(mul(r.u,Math.cos(t)),mul(r.v,Math.sin(t))));
const clamp=(n:number)=>Math.min(1,Math.max(0,n));

function angles(u:number,v:number,offset:number){
  const length=Math.hypot(u,v);
  if(length<eps)return [];
  const k=offset/length;
  if(Math.abs(k)>1+eps)return [];
  const t=Math.atan2(v,u),d=Math.acos(Math.max(-1,Math.min(1,k)));
  return [(t+d+tau)%tau,(t-d+tau)%tau];
}

// Rotated or recessed bores need not lie on the enclosing box. A visible
// centre is selectable even when the ray passes through air; an intervening
// physical surface sets the depth limit in world units.
export function nearestHoleAlongRay(b:RotationBody,p:ShapeFields|undefined,origin:Point,direction:Point,query:SurfaceQuery,maxDepth=Infinity){
  const d=xyz(direction),length=Math.hypot(...d);
  if(!query.features.includes("hole")||!(query.radius>=0)||!(length>eps)||!Number.isFinite(length)||!(maxDepth>=0))return;
  const g=resolved(b,p);
  if(!g||!g.centers.length&&!g.bores.length)return;
  const start=xyz(origin),unit=mul(d,1/length);
  const normal={x:0,y:1,z:2}[query.normal],plane=query.mode==="2D"?query.plane:undefined;
  const depth=(v:V3)=>dot(sub(v,start),unit);
  const radial=(v:V3)=>sub(sub(v,start),mul(unit,depth(v)));
  let best:{target:Point;depth:number}|undefined;
  let closest=Infinity;
  function offer(v:V3|undefined){
    if(!v||plane!==undefined&&Math.abs(v[normal]-plane)>eps)return;
    const t=depth(v);
    if(!Number.isFinite(t)||t<0||t>maxDepth+eps)return;
    const distance=Math.hypot(...radial(v));
    if(distance>query.radius+eps||distance>closest+eps||best&&distance>=closest-eps&&t>=best.depth-eps)return;
    const target=point(v);
    if(query.mode!=="3D"&&query.plane!==undefined)target[query.normal]=query.plane;
    closest=distance;best={target,depth:t};
  }
  // Traverse only boxes intersected by the finite ray expanded by the
  // pick tolerance. The exact radial distance is checked by offer().
  const visible=(lo:V3,hi:V3)=>{
    if(plane!==undefined&&(lo[normal]>plane+eps||hi[normal]<plane-eps))return false;
    let from=0,to=maxDepth+eps;
    for(let i=0;i<3;i++){
      const a=lo[i]-start[i]-query.radius-eps,b=hi[i]-start[i]+query.radius+eps;
      if(unit[i]===0){
        if(a>0||b<0)return false;
      }else{
        const t=a/unit[i],u=b/unit[i];
        from=Math.max(from,Math.min(t,u));
        to=Math.min(to,Math.max(t,u));
        if(from>to)return false;
      }
    }
    return true;
  };
  for(const center of nearby(g.centers,visible))offer(xyz(center));

  // Probe the actual finite lip rather than a point on the bounding box.
  // Clip every candidate against the first visible surface before choosing
  // the closest feature in screen space. This also handles a recessed bore.
  for(const [a,q]of nearby(g.bores,visible)){
    const u=xyz(a),v=xyz(q),edge=sub(v,u);
    if(plane!==undefined&&Math.abs(edge[normal])>eps){
      const t=(plane-u[normal])/edge[normal];
      if(t>=0&&t<=1)offer(add(u,mul(edge,t)));
      continue;
    }
    const t0=depth(u),step=dot(edge,unit);
    let lo=0,hi=1;
    if(Math.abs(step)>eps){
      const from=-t0/step,to=(maxDepth-t0)/step;
      lo=Math.max(0,Math.min(from,to));hi=Math.min(1,Math.max(from,to));
      if(lo>hi)continue;
    }
    const r=radial(u),s=sub(edge,mul(unit,step));
    const t=sq(s)>1e-18?-dot(r,s)/sq(s):step<0?hi:lo;
    offer(add(u,mul(edge,Math.max(lo,Math.min(t,hi)))));
  }
  for(const {ring:r,hole}of g.rims){
    if(!hole)continue;
    if(plane!==undefined&&Math.hypot(r.u[normal],r.v[normal])>=eps){
      for(const t of angles(r.u[normal],r.v[normal],plane-r.c[normal]))offer(evaluate(r,t));
      continue;
    }
    const u=dot(r.u,unit),v=dot(r.v,unit),center=depth(r.c);
    const marks=[0,tau,...angles(u,v,-center)];
    if(Number.isFinite(maxDepth))marks.push(...angles(u,v,maxDepth-center));
    marks.sort((a,b)=>a-b);
    for(const t of marks)offer(evaluate(r,t));
    for(let i=1;i<marks.length;i++){
      const lo=marks[i-1],hi=marks[i];
      if(hi-lo<eps)continue;
      const t=depth(evaluate(r,(lo+hi)/2));
      if(t>=0&&t<=maxDepth+eps)offer(closestParameter(t=>evaluate(r,t),v=>sq(radial(v)),lo,hi));
    }
  }
  return best;
}

// Refine every local minimum, not just the first minimum near the pointer.
// This handles eccentric, projected and tilted elliptical rims. A finite
// clipping boundary is added separately when slicing with a 2D work plane.
function closestParameter(sample:(t:number)=>V3|undefined,distance:(v:V3)=>number,lo=0,hi=tau){
  const count=24,step=(hi-lo)/count;
  let best:V3|undefined,min=Infinity;
  function at(t:number){
    const v=sample(t);
    if(!v)return Infinity;
    const value=distance(v);
    if(value<min){min=value;best=v;}
    return value;
  }
  const coarse=Array.from({length:count+1},(_,i)=>at(lo+i*step));
  for(let i=0;i<=count;i++){
    if(!Number.isFinite(coarse[i])||coarse[i]>coarse[i-1]||coarse[i]>coarse[i+1])continue;
    if(i>0&&coarse[i]===coarse[i-1])continue;
    let a=lo+Math.max(0,i-1)*step,b=lo+Math.min(count,i+1)*step;
    const ratio=.6180339887498949;
    let u=b-(b-a)*ratio,v=a+(b-a)*ratio,du=at(u),dv=at(v);
    for(let j=0;j<56;j++){
      if(du<=dv){b=v;v=u;dv=du;u=b-(b-a)*ratio;du=at(u);}
      else {a=u;u=v;du=dv;v=a+(b-a)*ratio;dv=at(v);}
    }
  }
  return best;
}

export function nearestSurface(b:RotationBody,p:ShapeFields|undefined,hand:Point,query:SurfaceQuery):SurfaceHit|undefined{
  const {radius,normal:axis}=query;
  // A near edge of a large moving group does not imply that its chosen
  // anchor is close enough to snap to this target.
  for(const k of ["x","y","z"]as const){
    if(k===axis&&query.mode!=="3D")continue;
    const end=b[k]+(k==="x"?b.dx:k==="y"?b.dy:b.dz);
    if(hand[k]<b[k]-radius-eps||hand[k]>end+radius+eps)return;
  }
  const g=resolved(b,p);
  if(!g||!(query.radius>=0)||!query.features.length)return;
  const features=new Set(query.features);
  const plane=query.plane??hand[query.normal],normal={x:0,y:1,z:2}[query.normal];
  const slicing=query.mode==="2D",project=query.mode==="2.5D";
  const flatten=(v:V3):V3=>{
    if(!project)return v;
    const w:V3=[...v];w[normal]=plane;return w;
  };
  const h=flatten(xyz(hand));
  if(slicing)h[normal]=plane;
  function visible(lo:V3,hi:V3){
    for(let i=0;i<3;i++){
      if(project&&i===normal)continue;
      const extent=slicing&&i===normal?eps:radius+eps;
      if(lo[i]>h[i]+extent||hi[i]<h[i]-extent)return false;
    }
    return true;
  }
  const dist=(v:V3)=>sq(sub(flatten(v),h));
  let best:SurfaceHit|undefined;
  function offer(v:V3|undefined,kind:SurfaceFeature){
    if(!v||slicing&&Math.abs(v[normal]-plane)>eps)return;
    const distance=Math.sqrt(dist(v));
    if(!Number.isFinite(distance)||distance>query.radius+eps||best&&best.distance<=distance+eps)return;
    const target=point(flatten(v));
    if(slicing)target[query.normal]=plane;
    best={target,distance,kind};
  }
  function segment(a:V3,b:V3){
    if(slicing&&(Math.abs(a[normal]-plane)>eps||Math.abs(b[normal]-plane)>eps)){
      if(Math.abs(b[normal]-a[normal])<eps)return;
      const t=(plane-a[normal])/(b[normal]-a[normal]);
      if(t<0||t>1)return;
      return add(a,mul(sub(b,a),t));
    }
    const u=flatten(a),v=sub(flatten(b),u);
    return add(a,mul(sub(b,a),clamp(dot(sub(h,u),v)/(sq(v)||1))));
  }
  function triangle(a:V3,b:V3,c:V3,kind:SurfaceFeature){
    const r=(best?.distance??query.radius)+eps;
    for(let i=0;i<3;i++){
      if(project&&i===normal)continue;
      const limit=slicing&&i===normal?eps:r;
      const m=slicing&&i===normal?plane:h[i];
      if(Math.min(a[i],b[i],c[i])>m+limit||Math.max(a[i],b[i],c[i])<m-limit)return;
    }
    if(slicing&&[a,b,c].some(v=>Math.abs(v[normal]-plane)>eps)){
      const cut=[segment(a,b),segment(b,c),segment(c,a)].filter((v):v is V3=>!!v);
      for(let i=0;i<cut.length;i++)offer(segment(cut[i],cut[(i+1)%cut.length]),kind);
      return;
    }
    const o=flatten(a),u=sub(flatten(b),o),v=sub(flatten(c),o);
    const n=cross(u,v),den=sq(n);
    if(den>1e-20){
      const d=sub(h,o),x=dot(cross(d,v),n)/den,y=dot(cross(u,d),n)/den;
      if(x>=0&&y>=0&&x+y<=1){offer(add(o,add(mul(u,x),mul(v,y))),kind);return;}
    }
    offer(segment(a,b),kind);offer(segment(a,c),kind);offer(segment(b,c),kind);
  }
  const roots=(r:Ring)=>angles(r.u[normal],r.v[normal],plane-r.c[normal]);
  function rim(r:Ring){
    if(slicing&&Math.hypot(r.u[normal],r.v[normal])>=eps){
      const candidates=roots(r).map(t=>evaluate(r,t));
      return candidates.sort((a,b)=>dist(a)-dist(b))[0];
    }
    if(slicing&&Math.abs(r.c[normal]-plane)>eps)return;
    // Circular rings have a closed-form nearest parameter even when tilted.
    const u=flatten(add(r.c,r.u)),v=flatten(add(r.c,r.v)),c=flatten(r.c);
    const du=sub(u,c),dv=sub(v,c);
    if(Math.abs(sq(du)-sq(dv))<=eps&&Math.abs(dot(du,dv))<=eps)
      return evaluate(r,Math.atan2(dot(sub(h,c),dv),dot(sub(h,c),du)));
    return closestParameter(t=>evaluate(r,t),dist);
  }
  function band(a:Ring,b:Ring,kind:SurfaceFeature){
    const sample=(t:number)=>segment(evaluate(a,t),evaluate(b,t));
    if(slicing){
      const marks=[0,...roots(a),...roots(b),tau].sort((x,y)=>x-y);
      for(const t of marks)offer(sample(t),kind);
      for(let i=1;i<marks.length;i++){
        const lo=marks[i-1],hi=marks[i];
        if(hi-lo>eps&&sample((lo+hi)/2))offer(closestParameter(sample,dist,lo,hi),kind);
      }
    }else offer(closestParameter(sample,dist),kind);
  }
  function clippedCurve(sample:(t:number)=>V3|undefined,marks:number[],kind:SurfaceFeature){
    marks.sort((a,b)=>a-b);
    for(const t of marks)offer(sample(t),kind);
    for(let i=1;i<marks.length;i++){
      const lo=marks[i-1],hi=marks[i];
      if(hi>lo&&sample((lo+hi)/2))offer(closestParameter(sample,dist,lo,hi),kind);
    }
  }
  if(features.has("hole")){
    for(const center of nearby(g.centers,visible))offer(xyz(center),"hole");
    for(const [a,q]of nearby(g.bores,visible))offer(segment(xyz(a),xyz(q)),"hole");
  }
  if(features.has("center")){
    for(const {ring}of g.caps)offer(ring.c,"center");
    offer([b.x+b.dx/2,b.y+b.dy/2,b.z+b.dz/2],"center");
  }
  if(features.has("vertex"))for(const v of nearby(g.vertices,visible))offer(xyz(v),"vertex");
  if(features.has("mid")||features.has("edge")){
    const edges=nearby(g.edges,visible);
    if(features.has("mid"))for(const [a,q]of edges)offer(mul(add(xyz(a),xyz(q)),.5),"mid");
    if(features.has("edge"))for(const [a,q]of edges)offer(segment(xyz(a),xyz(q)),"edge");
  }
  for(const {ring,hole}of g.rims){
    if(hole&&features.has("hole"))offer(rim(ring),"hole");
    else if(features.has("edge"))offer(rim(ring),"edge");
  }
  const face=features.has("face"),curve=features.has("curve");
  if(!face&&!curve)return best;
  const kind=curve?"curve":"face";
  if(g.walls.length||g.rounds.length||g.bend){
    for(const [a,q]of g.walls)band(a,q,kind);
    if(face)for(const {ring,inner}of g.caps)
      band(ring,{c:ring.c,u:mul(ring.u,inner),v:mul(ring.v,inner)},"face");
    if(g.bend){
      const bend=g.bend;
      for(const scale of bend.inner>0?[1,bend.inner]:[1]){
        const sample=(t:number)=>{
          const radius=add(mul(bend.u,Math.cos(t)),mul(bend.w,Math.sin(t)));
          return rim({c:add(bend.c,mul(radius,bend.ratio)),u:mul(radius,scale),v:mul(bend.v,scale)});
        };
        if(!slicing){offer(closestParameter(sample,dist,0,bend.angle),kind);continue;}
        // A swept ring meets the section while (d - R*r)^2 <= s^2*(r^2 + v^2),
        // where r is the radial vector's component along the section normal.
        // Include both tangency stations, even for a cut narrower than one sample.
        const d=plane-bend.c[normal],v=bend.v[normal],R=bend.ratio,k=R*R-scale*scale;
        const delta=scale*Math.sqrt(d*d+k*v*v);
        const radii=k>1e-12?[(d*R-delta)/k,(d*R+delta)/k]:d?[(d*d-scale*scale*v*v)/(2*d*R)]:[];
        const marks=radii.flatMap(r=>angles(bend.u[normal],bend.w[normal],r)).filter(t=>t<bend.angle);
        clippedCurve(sample,[0,...marks,bend.angle],kind);
      }
    }
    for(const round of g.rounds){
      const {c,u,v,w,half}=round;
      // A planar section of an oriented ellipsoid is an ellipse. Intersect
      // the unit sphere in parameter space before transforming the section,
      // including near tangency where a latitude scan can miss the entire cut.
      if(slicing){
        const row:V3=[u[normal],v[normal],w[normal]],n=norm(row);
        const offset=(plane-c[normal])/Math.hypot(...row);
        if(Math.abs(offset)>1+1e-10)continue;
        const scale=Math.sqrt(Math.max(0,1-offset**2));
        const basis=norm(cross(n,Math.abs(n[0])<.8?[1,0,0]:[0,1,0]));
        const world=([x,y,z]:V3)=>add(mul(u,x),add(mul(v,y),mul(w,z)));
        const origin=mul(n,offset),a=mul(basis,scale),b=mul(cross(n,basis),scale);
        const section={c:add(c,world(origin)),u:world(a),v:world(b)};
        if(!half)offer(rim(section),kind);
        else{
          const sample=(t:number)=>half*(origin[2]+a[2]*Math.cos(t)+b[2]*Math.sin(t))>=-1e-12?evaluate(section,t):undefined;
          clippedCurve(sample,[0,...angles(a[2],b[2],-origin[2]),tau],kind);
        }
        continue;
      }
      if(query.mode==="3D"&&Math.abs(sq(u)-sq(v))<eps&&Math.abs(sq(v)-sq(w))<eps&&
        Math.max(Math.abs(dot(u,v)),Math.abs(dot(v,w)),Math.abs(dot(u,w)))<eps){
        const delta=sub(h,c);
        if(half&&dot(w,delta)*half<0)offer(rim(round),kind);
        else offer(add(c,sq(delta)?mul(norm(delta),Math.sqrt(sq(u))):u),kind);
        continue;
      }
      const lo=round.half===1?0:-Math.PI/2,hi=round.half===-1?0:Math.PI/2;
      const latitude=(angle:number):Ring=>({
        c:add(round.c,mul(round.w,Math.sin(angle))),
        u:mul(round.u,Math.cos(angle)),v:mul(round.v,Math.cos(angle))
      });
      offer(closestParameter(t=>rim(latitude(t)),dist,lo,hi),kind);
    }
  }else{
    // For imported meshes, custom sections and compound models the
    // tessellated surface is authoritative for picking, not a fitted primitive.
    const curvedMesh=g.mesh||g.caps.length>0;
    if(face||curve&&curvedMesh)for(const [a,q,c]of nearby(g.triangles,visible))triangle(xyz(a),xyz(q),xyz(c),curvedMesh?kind:"face");
  }
  return best;
}
