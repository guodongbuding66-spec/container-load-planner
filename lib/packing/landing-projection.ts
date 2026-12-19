// Geometry for the homepage's fixed, non-WebGL projection only.
// The projection null vector points toward smaller X, larger Y and larger Z;
// the visible carton faces are therefore min-X, max-Y and max-Z, not max-X.
type Box={id:string;color:string;x:number;y:number;z:number;dx:number;dy:number;dz:number};
type Dims=readonly [number,number,number];
export const demoPoint=([l,w,h]:Dims,x:number,y:number,z:number):[number,number]=>[54+354*x/l+78*y/w,172-30*x/l+26*y/w-102*z/h];
const tint=(color:string,factor:number)=>{
 const n=Number.parseInt(/^#[a-f0-9]{6}$/i.test(color)?color.slice(1):"0f766e",16);
 return "#"+[n>>>16,(n>>>8)&255,n&255].map(v=>Math.round(v*factor).toString(16).padStart(2,"0")).join("");
};
export function demoBoxFaces(b:Box,dims:Dims){
 const {x,y,z,dx,dy,dz}=b;
 const p=(xx:number,yy:number,zz:number)=>demoPoint(dims,xx,yy,zz);
 const low0=p(x,y,z),low2=p(x+dx,y+dy,z),low3=p(x,y+dy,z);
 const t0=p(x,y,z+dz),t1=p(x+dx,y,z+dz),t2=p(x+dx,y+dy,z+dz),t3=p(x,y+dy,z+dz);
 const points=(q:readonly [number,number][])=>q.map(a=>a.join(",")).join(" ");
 return {faces:[
  {kind:"end-min-x",points:points([low0,low3,t3,t0]),fill:tint(b.color,.72)},
  {kind:"side-max-y",points:points([low3,low2,t2,t3]),fill:tint(b.color,.86)},
  {kind:"top-max-z",points:points([t0,t1,t2,t3]),fill:tint(b.color,1)},
 ],labelMatrix:[t1[0]-t0[0],t1[1]-t0[1],t3[0]-t0[0],t3[1]-t0[1],t0[0],t0[1]].join(" ")};
}
export function orderDemoBoxes<T extends Box>(boxes:readonly T[],[l,w,h]:Dims){
 // Orthographic camera points from the boxes toward -X, +Y and +Z.
 // A separating world axis proves which box an overlapping screen ray
 // reaches first. Centre positions alone do not prove occlusion for boxes
 // of different sizes; in the mixed-carton example they paint distant
 // carton's faces over a nearer carton even though the solver did not collide.
 const depth=(b:T)=>-(78/354)*(b.x+b.dx/2)/l+(b.y+b.dy/2)/w+((26+30*78/354)/102)*(b.z+b.dz/2)/h;
 const ranked=[...boxes].sort((a,b)=>depth(a)-depth(b)||a.id.localeCompare(b.id,"en"));
 const E=1e-8;
 // The footprint is a convex hexagon, the sum of three screen-space axes.
 // SAT only needs the three edge normals (each normalized world axis has
 // a fixed screen vector). Projecting intervals avoids generating polygons.
 const normals = [[30,354],[-26,78],[1,0]];
 const coefficients = normals.map(([u,v])=>[354*u-30*v,78*u+26*v,-102*v]);
 const bounds = ranked.map(b=>{
   const low=[b.x/l,b.y/w,b.z/h], size=[b.dx/l,b.dy/w,b.dz/h];
   const high=low.map((q,k)=>q+size[k]);
   const intervals=coefficients.map(c=>{
     let min=0,max=0;for(let k=0;k<3;k++){const v=low[k]*c[k],d=size[k]*c[k];min+=v+Math.min(d,0);max+=v+Math.max(d,0);}
     return {min,max};
   });
   return {low,high,intervals};
 });
 const towards=[-1,1,1];
 const successors=ranked.map(()=>[] as number[]), incoming=new Uint32Array(ranked.length);
 for(let i=0;i<ranked.length;i++)for(let j=i+1;j<ranked.length;j++){
   const a=bounds[i],b=bounds[j];
   // Shadows which only touch need no painter dependency.
   if(a.intervals.some((p,k)=>p.max<=b.intervals[k].min+E||b.intervals[k].max<=p.min+E))continue;
   let near=0, conflicting=false;
   for(let k=0;k<3;k++){
     const relation=a.high[k]<=b.low[k]+E?towards[k]:b.high[k]<=a.low[k]+E?-towards[k]:0;
     if(near&&relation&&relation!==near){conflicting=true;break;}
     near ||= relation;
   }
   // The published, prevalidated demonstration data have disjoint solids.
   // Keep stable input priority for indeterminate/intersecting added data.
   if(conflicting||!near)continue;
   const farther=near>0?i:j,closer=farther===i?j:i;
   successors[farther].push(closer);incoming[closer]++;
 }
 const sorted:T[]=[], done=new Uint8Array(ranked.length);
 for(let step=0;step<ranked.length;step++){
   let index=-1;
   for(let i=0;i<ranked.length;i++)if(!done[i]&&incoming[i]===0){index=i;break;}
   // Whole-object painter cycles are possible for arbitrary 3D geometry;
   // retain deterministic fallback without rewriting any solved placement.
   if(index<0)break;
   sorted.push(ranked[index]);done[index]=1;
   for(const next of successors[index])incoming[next]--;
 }
 if(sorted.length<ranked.length) for(let i=0;i<ranked.length;i++)if(!done[i])sorted.push(ranked[i]);
 return sorted;
}
