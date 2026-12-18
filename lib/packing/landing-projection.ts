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
 // Stable far-to-near centre ordering; this is an illustration, not geometry validation.
 const depth=(b:T)=>-(78/354)*(b.x+b.dx/2)/l+(b.y+b.dy/2)/w+((26+30*78/354)/102)*(b.z+b.dz/2)/h;
 return [...boxes].sort((a,b)=>depth(a)-depth(b)||a.id.localeCompare(b.id,"en"));
}
