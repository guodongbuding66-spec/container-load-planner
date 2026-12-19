import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {orderDemoBoxes} from "../lib/packing/landing-projection.ts";
const stored=JSON.parse(readFileSync(new URL("../lib/packing/landing-snapshots.json",import.meta.url)));
const dimensions={"compact-grid":[5900,2352,2395],"pallet-crate":[5900,2352,2395],"shed-kit":[12032,2350,2700],"mixed-loose":[12032,2350,2700]};
const productRows=(name)=>{
 const s=stored[name];
 return s.positions.map(([style,x,y,z],i)=>({id:name+"-"+i,...s.styles[style],x,y,z}));
};
/** Independent ray/AABB witness, not the app's projection-overlap test. */
function rayFront(ordered,[l,w,h],u,v){
 const x=(u-54)/354, origin=[x,0,(172-30*x-v)/102], view=[-78/354,1,(26+30*78/354)/102];
 let trueFront,maxDepth=-Infinity,painted;
 for(const b of ordered){
   const lo=[b.x/l,b.y/w,b.z/h], hi=[(b.x+b.dx)/l,(b.y+b.dy)/w,(b.z+b.dz)/h];let enter=-Infinity,exit=Infinity;
   for(let i=0;i<3;i++){
      const t0=(lo[i]-origin[i])/view[i],t1=(hi[i]-origin[i])/view[i];
      enter=Math.max(enter,Math.min(t0,t1));exit=Math.min(exit,Math.max(t0,t1));
   }
   if(exit-enter<1e-7)continue;
   painted=b;
   if(exit>maxDepth){maxDepth=exit;trueFront=b;}
 }
 return {painted,trueFront};
}
test("mixed cartons of different sizes paint the nearer original solved carton last",()=>{
 const rows=productRows("mixed-loose"),dim=dimensions["mixed-loose"],actual=orderDemoBoxes(rows,dim);
 assert.deepEqual(rows.map(b=>b.id),Array.from({length:420},(_,i)=>"mixed-loose-"+i));
 const {painted,trueFront}=rayFront(actual,dim,65.98,76.162);
 assert.equal(trueFront?.id,"mixed-loose-56");assert.equal(painted?.id,trueFront?.id);
});
for(const [name,dim] of Object.entries(dimensions))test(name+" has no occlusion inversions at three playback checkpoints",()=>{
 const rows=productRows(name),axes=["x","y","z"];
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const a=rows[i],b=rows[j];assert(axes.some(k=>a[k]+a["d"+k]<=b[k]+1e-7||b[k]+b["d"+k]<=a[k]+1e-7),name+" stored cartons overlap");
 }
 for(const pc of [34,67,100]){
  const visible=rows.slice(0,Math.round(rows.length*pc/100)),ordered=orderDemoBoxes(visible,dim);
  assert.deepEqual(new Set(ordered),new Set(visible));
  for(let u=54.215;u<486;u+=5.231)for(let v=62.137;v<199;v+=4.886){
   const {painted,trueFront}=rayFront(ordered,dim,u,v);
   assert.equal(painted?.id,trueFront?.id,name+" "+pc+"%, screen ray "+u+","+v);
  }
 }
});
