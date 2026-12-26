import type {V3} from "./solid-math";

export type Angles={rollDeg?:number;pitchDeg?:number;yawDeg?:number};
export type SpinAxis="x"|"y"|"z";
export type Basis=[V3,V3,V3]; // columns of Rz Ry Rx, in packing axes
export const hasTilt=(b:Angles)=>!!(b.rollDeg||b.pitchDeg);
export const hasPose=(b:Angles)=>!!b.yawDeg||hasTilt(b);
export const angleKey={x:"rollDeg",y:"pitchDeg",z:"yawDeg"} as const;
export function normalizedYaw(degrees:number){
  if(!Number.isFinite(degrees))throw Error("invalid");
  const cycle=360e9,ticks=Math.round((degrees%360)*1e9);
  return ((ticks+cycle)%cycle)/1e9;
}
function trig(degrees=0){
  const r=degrees*Math.PI/180;
  const clean=(n:number)=>Math.abs(n)<1e-14?0:n;
  return [clean(Math.cos(r)),clean(Math.sin(r))];
}
export function poseAxes(b:Angles):Basis{
  const [a,s]=trig(b.rollDeg),[c,t]=trig(b.pitchDeg),[d,u]=trig(b.yawDeg);
  return [[d*c,u*c,-t],[d*t*s-u*a,u*t*s+d*a,c*s],[d*t*a+u*s,u*t*a-d*s,c*a]];
}
export function forward([a,b,c]:Basis,[x,y,z]:V3):V3{
  return [x*a[0]+y*b[0]+z*c[0],x*a[1]+y*b[1]+z*c[1],x*a[2]+y*b[2]+z*c[2]];
}
export function inverse([a,b,c]:Basis,[x,y,z]:V3):V3{
  const dot=([i,j,k]:V3)=>i*x+j*y+k*z;
  return [dot(a),dot(b),dot(c)];
}
export function fromAxes([u,v,w]:Basis):Angles{
  const cosY=Math.hypot(u[0],u[1]);
  const deg=(n:number)=>normalizedYaw(n*180/Math.PI)||undefined;
  return {rollDeg:cosY<1e-12?undefined:deg(Math.atan2(v[2],w[2])),pitchDeg:deg(Math.atan2(-u[2],cosY)),
    yawDeg:deg(cosY<1e-12?Math.atan2(-v[0],v[1]):Math.atan2(u[1],u[0]))};
}
export function rotatedBounds([w,h,l]:V3,b:Angles){
  const [u,v,t]=poseAxes(b);
  const extent=(k:number)=>Math.abs(u[k])*w+Math.abs(v[k])*h+Math.abs(t[k])*l;
  return {dx:extent(0),dy:extent(1),dz:extent(2)};
}
export function studioLocalVectorToWorld(b:Angles,p:V3){return forward(poseAxes(b),p);}
export function studioWorldVectorToLocal(b:Angles,p:V3){return inverse(poseAxes(b),p);}
export function unsupportedTilt(b:Angles){
  return hasTilt(b)&&poseAxes(b).every(v=>Math.hypot(v[0],v[1])>1e-10);
}
export function poseKey(b:Angles){return [b.rollDeg??0,b.pitchDeg??0,b.yawDeg??0].join("/");}
export function poseLabel(b:Angles){
  return hasTilt(b)?"Rx "+(b.rollDeg??0)+"° · Ry "+(b.pitchDeg??0)+"° · Rz "+(b.yawDeg??0)+"°":(b.yawDeg??0)+"°";
}
