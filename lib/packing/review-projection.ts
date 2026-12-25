/**
 * Orthographic 3D rendering for the multi-container inspector. The same depth
 * buffer performs occlusion and picking, including on browsers without WebGL.
 * Coordinates, including door offsets, originate in the selected load (mm).
 */
export type ReviewSolid = {
  x:number; y:number; z:number; dx:number; dy:number; dz:number;
  color:string; unit:number; kind:"unit"|"pallet"|"deck"|"fixed";
};
export type ReviewCamera = {
  yaw:number; tilt:number; zoom:number; panX:number; panY:number;
};
export type ReviewVolume = {length:number;width:number;height:number;doorHeight:number;doorWidth:number};
type Point = [number,number,number];
export const initialCamera:ReviewCamera = {yaw:.52,tilt:.49,zoom:1,panX:0,panY:0};
export const cameraPresets={
  three:initialCamera,
  top:{...initialCamera,yaw:0,tilt:Math.PI/2},
  door:{...initialCamera,yaw:Math.PI/2,tilt:0},
  side:{...initialCamera,yaw:0,tilt:0}
};

export function projection(c:ReviewVolume,width:number,height:number,eye:ReviewCamera){
  const {length:l,width:w,height:h}=c;
  const a=Math.cos(eye.yaw),b=Math.sin(eye.yaw),s=Math.sin(eye.tilt),t=Math.cos(eye.tilt);
  const sx=Math.abs(a)*l+Math.abs(b)*w;
  const sy=(Math.abs(b)*l+Math.abs(a)*w)*s+t*h;
  const scale=eye.zoom*.9*Math.min(width/sx,height/sy);
  const project=(x:number,y:number,z:number):Point=>{
    const u=x-l/2,v=y-w/2,k=z-h/2,d=b*u+a*v;
    return [width*(.5+eye.panX)+(a*u-b*v)*scale,
      height*(.5+eye.panY)+(d*s-t*k)*scale, (d*t+k*s)*scale];
  };
  return {project,normal:[b*t,a*t,s],scale};
}
const rgb=(value:string)=>{
  const n=/^#[0-9a-f]{6}$/i.test(value)?parseInt(value.slice(1),16):0x42868c;
  return [n>>16,(n>>8)&255,n&255];
};
export function renderReview(pixels:Uint8ClampedArray,width:number,height:number,
  view:ReturnType<typeof projection>,solids:readonly ReviewSolid[],gap:number,
  focus:number,risks:ReadonlySet<number>){
  const depth=new Float32Array(width*height).fill(-Infinity);
  const hit=new Int32Array(width*height).fill(-1);
  const {project,normal}=view;
  // A projected cuboid face is a parallelogram. Inverting its two vectors
  // gives an exact depth and face-local coordinates at every covered pixel.
  function face(o:Point,p:Point,q:Point,axis:number,solid:ReviewSolid,color:number[]){
    const ux=p[0]-o[0],uy=p[1]-o[1],uz=p[2]-o[2];
    const vx=q[0]-o[0],vy=q[1]-o[1],vz=q[2]-o[2],det=ux*vy-uy*vx;
    if(Math.abs(det)<.01)return;
    const x0=Math.max(0,Math.floor(o[0]+Math.min(0,ux)+Math.min(0,vx)));
    const x1=Math.min(width,Math.ceil(o[0]+Math.max(0,ux)+Math.max(0,vx)));
    const y0=Math.max(0,Math.floor(o[1]+Math.min(0,uy)+Math.min(0,vy)));
    const y1=Math.min(height,Math.ceil(o[1]+Math.max(0,uy)+Math.max(0,vy)));
    const du=vy/det,dv=-uy/det;
    const eu=Math.min(.07,.9*Math.hypot(vx,vy)/Math.abs(det));
    const ev=Math.min(.07,.9*Math.hypot(ux,uy)/Math.abs(det));
    const focused=focus>=0&&solid.unit===focus;
    const dim=focus>=0&&!focused;
    const light=axis===2?1.12:axis===0?.76:.94;
    const base=solid.kind==="pallet"&&axis!==2?Math.min(.12,110/solid.dz):0;
    const deck=solid.kind==="deck";
    const [red,green,blue]=color;
    for(let y=y0;y<y1;y++){
      let u=(x0+.5-o[0])*du-(y+.5-o[1])*vx/det;
      let v=(x0+.5-o[0])*dv+(y+.5-o[1])*ux/det;
      for(let x=x0;x<x1;x++,u+=du,v+=dv){
        if(u<0||u>1||v<0||v>1)continue;
        const z=o[2]+u*uz+v*vz,i=y*width+x;
        if(z<depth[i])continue;
        depth[i]=z;hit[i]=solid.unit;
        const trim=u<eu||v<ev||u>1-eu||v>1-ev;
        const timber=deck||v<base;
        const band=solid.kind==="pallet"&&!timber&&Math.abs(Math.abs(u-.5)-.29)<.014;
        const shade=trim?(focused?.38:.61):band?.74:light;
        const overlay=dim?.22:0;
        const index=4*i;
        pixels[index]=(timber?188:red)*shade*(1-overlay)+238*overlay;
        pixels[index+1]=(timber?142:green)*shade*(1-overlay)+244*overlay;
        pixels[index+2]=(timber?92:blue)*shade*(1-overlay)+246*overlay;
        pixels[index+3]=255;
      }
    }
  }
  for(const item of solids){
    const {x,y,z,dx,dy,dz,unit}=item;
    const at=(u:number,v:number,k:number)=>project(x+gap+u*dx,y+gap+v*dy,z+k*dz);
    const a=Number(normal[0]>0),b=Number(normal[1]>0);
    const color=rgb(focus>=0&&unit===focus?"#ffbf42":risks.has(unit)?"#cc482f":item.color);
    if(Math.abs(normal[0])>1e-7)face(at(a,0,0),at(a,1,0),at(a,0,1),0,item,color);
    if(Math.abs(normal[1])>1e-7)face(at(0,b,0),at(1,b,0),at(0,b,1),1,item,color);
    if(normal[2]>1e-7)face(at(0,0,1),at(1,0,1),at(0,1,1),2,item,color);
  }
  return hit;
}
