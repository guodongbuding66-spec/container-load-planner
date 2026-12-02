import type { PackingRequest, ProductInput } from "./types";

export type StressCase = {id:string; family:"exact-grid"|"mixed"|"kit"|"restricted"; request:PackingRequest; exactCount?:number};
/** Independent deterministic direct-carton corpus. Exact grids have a proven volume/payload/order upper bound. */
export function stressCase(index:number, seed=20261201):StressCase {
  if(!Number.isSafeInteger(index)||index<0||index>1_000_000||!Number.isSafeInteger(seed))throw Error("Invalid stress case index or seed");
  let state=(seed^Math.imul(index+1,0x9e3779b9))>>>0;
  const n=(lo:number,hi:number)=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return lo+Math.floor(state/4294967296*(hi-lo+1));};
  const id=`stress-${seed}-${index}`;
  const product=(i:number,l:number,w:number,h:number,q:number,extra:Partial<ProductInput>={}):ProductInput=>({id:`p${i}`,sku:`SKU${i}`,name:`Carton ${i}`,length:l,width:w,height:h,quantity:q,weight:n(3,20),priority:50,color:"#2563eb",rotationPolicy:"any",stackable:true,maxStackLayers:0,...extra});
  const L=n(5,10)*100,W=n(4,8)*100,H=n(3,6)*100;
  const container={id:"synthetic",name:"Synthetic test enclosure",length:L,width:W,height:H,doorWidth:W,doorHeight:H,maxWeight:2000};
  const request:PackingRequest={container,products:[],mode:"mixed",workflow:"direct",strategy:"maximum",clearance:0};
  if(index%4===0){
    const side=n(45,105),x=n(2,5),y=n(2,4),z=n(2,4),weight=n(2,12),capacity=x*y*z;
    Object.assign(container,{length:side*x,width:side*y,height:side*z,doorWidth:side*y,doorHeight:side*z,maxWeight:weight*n(1,capacity+5)});
    const qty=n(1,capacity+10);request.products=[product(1,side,side,side,qty,{weight,rotationPolicy:"fixed"})];
    return {id,family:"exact-grid",request,exactCount:Math.min(qty,capacity,Math.floor(container.maxWeight/weight))};
  }
  if(index%4===1){request.products=Array.from({length:n(2,4)},(_,i)=>product(i,n(90,270),n(70,220),n(60,180),n(5,16)));return {id,family:"mixed",request};}
  if(index%4===2){const q=n(5,24);request.products=[product(0,n(140,240),n(100,180),n(80,170),q,{setCode:"KIT",unitsPerSet:1}),product(1,n(80,160),n(70,130),n(50,100),q*2,{setCode:"KIT",unitsPerSet:2})];return {id,family:"kit",request};}
  request.products=[product(0,n(100,230),n(90,180),n(80,160),n(8,20),{rotationPolicy:"upright",maxTopLoadKg:n(15,70)}),product(1,n(90,210),n(70,150),n(60,140),n(5,20),{rotationPolicy:"fixed",stackable:false,maxTopLoadKg:0})];
  container.maxWeight=n(100,500);
  return {id,family:"restricted",request};
}
