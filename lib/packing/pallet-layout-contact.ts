type Rect={x:number;y:number;dx:number;dy:number};
export type ContactCarton=Rect&{id:string;z:number;dz:number;weight:number};
const eps=1e-5;
type Area={x0:number;x1:number;y0:number;y1:number};
function overlap(a:Rect,b:Rect):Area|undefined{
 const x0=Math.max(a.x,b.x),y0=Math.max(a.y,b.y),x1=Math.min(a.x+a.dx,b.x+b.dx),y1=Math.min(a.y+a.dy,b.y+b.dy);
 return x1-x0>eps&&y1-y0>eps?{x0,x1,y0,y1}:undefined;
}
function union(rows:Area[]){
 const xs=[...new Set(rows.flatMap(a=>[a.x0,a.x1]))].sort((a,b)=>a-b);let area=0;
 for(let i=1;i<xs.length;i++){
  let end=-Infinity,height=0;
  for(const r of rows.filter(r=>r.x0<xs[i]&&r.x1>xs[i-1]).sort((a,b)=>a.y0-b.y0)){
   height+=Math.max(0,r.y1-Math.max(r.y0,end));end=Math.max(end,r.y1);
  }area+=(xs[i]-xs[i-1])*height;
 }return area;
}
const corners=(b:Rect)=>[[b.x,b.y],[b.x+b.dx,b.y],[b.x,b.y+b.dy],[b.x+b.dx,b.y+b.dy]];
export function inspectPalletCartonContact(rows:ContactCarton[],deck:Rect,deckZ:number){
 if(!rows.length||rows.length>400)return null;
 const top=Math.max(...rows.map(b=>b.z+b.dz)), outside=rows.filter(b=>b.x<deck.x-eps||b.y<deck.y-eps||b.x+b.dx>deck.x+deck.dx+eps||b.y+b.dy>deck.y+deck.dy+eps);
 const atTop=rows.filter(b=>Math.abs(b.z+b.dz-top)<=eps).flatMap(b=>overlap(b,deck)??[]);
 const summary=rows.filter(b=>b.z>deckZ+eps).map(upper=>{
  const supporters=rows.flatMap(lower=>{
   if(Math.abs(lower.z+lower.dz-upper.z)>eps)return [];
   const r=overlap(upper,lower);return r?[{lower,r}]:[];
  });
  const aligned=corners(upper).filter(([x,y])=>supporters.some(({lower})=>corners(lower).some(([a,b])=>Math.abs(a-x)<=.001&&Math.abs(b-y)<=.001))).length;
  return {id:upper.id,aligned,area:Math.min(1,union(supporters.map(s=>s.r))/(upper.dx*upper.dy)),sameBox:supporters.length===1,
   heavier:supporters.some(({lower})=>upper.weight>lower.weight)};
 });
 return {outside:outside.length,upper:summary.length,column:summary.filter(r=>r.aligned===4&&r.sameBox&&r.area>=1-eps).length,
  offset:summary.filter(r=>r.aligned<4||!r.sameBox||r.area<1-eps).length,heavier:summary.filter(r=>r.heavier).length,
  topCoverage:Math.min(1,union(atTop)/(deck.dx*deck.dy)),summary};
}
