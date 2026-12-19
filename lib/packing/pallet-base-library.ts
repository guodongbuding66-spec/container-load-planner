import type { PackagingPart, PackagingSpec } from "./packaging";

export type PalletBaseModel = {
  id:string; label:readonly [string,string]; family:"europe"|"north-america"|"plastic";
  size:readonly [number,number,number]; tare?:number; tareBasis?:"upper"; material:PackagingSpec["material"];
  source:string; basis:"drawing"|"reference"; note:readonly [string,string];
};
const epal="https://www.epal-pallets.org/eu-en/load-carriers/";
export const PALLET_BASE_LIBRARY:readonly PalletBaseModel[]=[
 {id:"epal-1",label:["EPAL 1 欧标木托","EPAL 1 Euro wooden pallet"],family:"europe",size:[1200,800,144],tare:25,material:"wood",source:epal+"epal-euro-pallet/",basis:"drawing",note:["5 面板、3 横梁、3 底板、9 木墩。","Five deck boards, three bearers, three bottom boards, nine blocks."]},
 {id:"epal-2",label:["EPAL 2 工业木托","EPAL 2 industrial wooden pallet"],family:"europe",size:[1200,1000,162],tare:35,material:"wood",source:epal+"epal-2-pallet",basis:"reference",note:["17 块板、9 木墩；带周边底板。","17 boards and nine blocks with perimeter base."]},
 {id:"epal-3",label:["EPAL 3 木托","EPAL 3 wooden pallet"],family:"europe",size:[1000,1200,144],tare:30,material:"wood",source:epal+"epal-3-pallet/",basis:"reference",note:["13 块板、9 木墩；不是把 EPAL 2 转向。","13 boards and nine blocks; not a rotated EPAL 2."]},
 {id:"epal-6",label:["EPAL 6 半托","EPAL 6 half pallet"],family:"europe",size:[800,600,144],tare:9.5,material:"wood",source:epal+"epal-6-half-pallet",basis:"reference",note:["13 块板、9 木墩；与 EPAL 7 底座不同。","13 boards and nine blocks; different underside from EPAL 7."]},
 {id:"epal-7",label:["EPAL 7 钢角件半托","EPAL 7 half pallet with steel brackets"],family:"europe",size:[800,600,163],tare:9.5,material:"wood",source:epal+"epal-7-half-pallet",basis:"reference",note:["13 块木板、3 个墩及 6 件钢角件。","13 boards, three blocks and six steel angle brackets."]},
 {id:"peco-full",label:["PECO 北美 48×40 木托","PECO North America 48×40 wood block"],family:"north-america",size:[1219.2,1016,141.224],tare:30.85,tareBasis:"upper",material:"wood",source:"https://www.pecopallet.com/specifications/",basis:"reference",note:["原始英寸换算，周边式底座；不套用其他品牌载荷。","Converted from original inch dimensions; perimeter base, model-specific ratings only."]},
 {id:"peco-half",label:["PECO 北美 48×20 半托","PECO North America 48×20 half pallet"],family:"north-america",size:[1219.2,508,141.224],tare:12.7,material:"wood",source:"https://www.pecopallet.com/specifications/",basis:"reference",note:["窄幅半托，与 48×40 的底板和墩不同。","Narrow half pallet; distinct bottom boards and blocks from 48×40."]},
 {id:"craemer-tc3",label:["TC3 三梁塑料托 · 87035843","TC3 three-runner plastic · 87035843"],family:"plastic",size:[1200,1000,160],tare:24,material:"plastic",source:"https://www.craemer.com/en/datasheet/1113?language=en",basis:"reference",note:["闭合托面与三条底梁；不是木托改色。","Closed deck and three runners; not recoloured timber."]},
];
export const palletBaseModel=(id?:string)=>PALLET_BASE_LIBRARY.find(p=>p.id===id);
export function activePalletBase(id:string|undefined,l:number,w:number,h:number){
 const p=palletBaseModel(id);return p&&p.size.every((n,i)=>Math.abs([l,w,h][i]-n)<1e-5)?p:undefined;
}
function positions(span:number,widths:number[],joinEnds=false){
 const gap=(span-widths.reduce((s,w)=>s+w,0))/(widths.length-(joinEnds?3:1));
 let at=0;return widths.map((w,i)=>{const p=at;at+=w+(joinEnds&&(i===0||i===widths.length-2)?0:gap);return p;});
}
export function drawPalletBase(m:PalletBaseModel):PackagingPart[]{
 const [l,w,h]=m.size;const out:PackagingPart[]=[];
 const put=(x:number,y:number,z:number,dx:number,dy:number,dz:number,kind:PackagingPart["kind"]="board",finish?:PackagingSpec["material"])=>out.push({x,y,z,dx,dy,dz,kind,...(finish?{finish}:{}),...(kind==="board"&&z+dz===h?{bearingRole:"deck" as const}:{})});
 const across=(widths:number[],z:number,t:number)=>positions(w,widths).forEach((y,i)=>put(0,y,z,l,widths[i],t));
 const along=(widths:number[],z:number,t:number,joinEnds=false)=>positions(l,widths,joinEnds).forEach((x,i)=>put(x,0,z,widths[i],w,t));
 if(m.id==="epal-1"){
  across([100,145,100],0,22);
  for(const x of [0,527.5,1055])for(const [i,y] of [0,327.5,700].entries())put(x,y,22,145,i===1?145:100,78,"block");
  along([145,145,145],100,22);across([145,100,145,100,145],122,22);
 }else if(m.id==="craemer-tc3"){
  for(const [y,dy] of [[0,145],[425,150],[855,145]]){
   put(0,y,0,l,dy,20);for(const [x,dx] of [[0,210],[525,150],[990,210]])put(x,y,20,dx,dy,100,"block");
  }put(0,0,120,l,w,40);
 }else if(m.id.startsWith("peco")){
  const half=m.id==="peco-half",t=17.4752,k=half?88.9:139.7;
  const bh=h-3*t;
  put(0,0,0,k,w,t);put(l-k,0,0,k,w,t);
  for(const y of (half?[0,w-k]:[0,(w-k)/2,w-k]))put(k,y,0,l-2*k,k,t);
  for(const [j,y] of [0,(w-k)/2,w-k].entries()){
   if(half){if(j!==1){for(const x of [0,l-139.7])put(x,y,t,139.7,k,bh,"block");put((l-k)/2,y,t,k,k,bh,"block");}}
   else {put(0,y,t,190.5,k,bh,"block");put((l-95.25)/2,y,t,95.25,k,bh,"block");put(l-190.5,y,t,190.5,k,bh,"block");}
   if(!half||j!==1)put(0,y,h-2*t,l,k,t);
  }
  along(half?[139.7,...Array(7).fill(88.9),139.7]:[139.7,139.7,88.9,88.9,88.9,88.9,88.9,139.7,139.7],h-t,t,!half);
 }else{
  const e2=m.id==="epal-2",e3=m.id==="epal-3",e7=m.id==="epal-7";
  const bottom=e7?21:e2?25:22,bearer=e7?21:e2?25:22,top=e7?21:e2?17:22;
  const runner=e2?98:e3?145:m.id==="epal-6"?78:80,wide=e2?160:e3?145:m.id==="epal-6"?78:e7?98:100,bh=h-bottom-bearer-top;
  const bx=[0,(l-wide)/2,l-wide], by=[0,(w-runner)/2,w-runner];
  if(e2){
   put(0,0,0,98,w,bottom);put(l-98,0,0,98,w,bottom);
   for(const y of by)put((l-1000)/2,y,0,1000,runner,bottom);
  }else along([wide,wide,wide],0,bottom);
  if(e7){
   for(const x of bx){
    put(x+(wide-63)/2,(w-63)/2,bottom,63,63,bh,"block","plastic");
    out[out.length-1].visualShape="cylinder";
    for(const outer of [true,false]){
     // Projected C-bracket, with seams between non-overlapping 3 mm solids.
     const sx=x+(wide-69.5)/2,y=outer?0:w-44;
     put(sx,outer?0:w-3,bottom+3,69.5,3,bh-6,"block","steel");
     put(sx,y,bottom,69.5,44,3,"block","steel");
     put(sx,y,bottom+bh-3,69.5,44,3,"block","steel");
    }
   }
  }else if(e2){
   [0,(l-95)/2,l-160].forEach((x,i)=>[0,(w-95)/2,w-95].forEach(y=>put(x,y,bottom,i===1?95:160,95,bh,"block")));
  }else for(const x of bx)for(const y of by)put(x,y,bottom,wide,runner,bh,"block");
  across(e7?[98,78,98]:[runner,runner,runner],bottom+bh,bearer);
  along(e2?[112,135,112,112,112,112,112,135,112]:e3?[145,100,100,145,100,100,145]:Array(7).fill(e7?(800-6*42)/7:100),h-top,top,e2||e3);
 }
 return out;
}
