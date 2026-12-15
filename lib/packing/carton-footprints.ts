import {contactArea} from "./bearing";
import type {PlacedBox} from "./types";

// Only used in the plain, rectangular direct-carton review. Percentages
// use the entire upper footprint, including any unsupported area.
export function cartonFootprints(rows:readonly PlacedBox[]) {
  const byTop=new Map<number,number[]>();
  rows.forEach((b,i)=>{
    const key=Math.round((b.z+b.dz)*10000);
    const group=byTop.get(key)??[];
    group.push(i);
    byTop.set(key,group);
  });
  const contacts=rows.map(box=>{
    if(box.z===0)return [];
    const key=Math.round(box.z*10000);
    return [key-1,key,key+1].flatMap(k=>byTop.get(k)??[]).flatMap(i=>{
      const a=rows[i];
      if(Math.abs(a.z+a.dz-box.z)>=.0001)return [];
      const area=contactArea(a,box);
      return area>0?[{index:i,percent:100*area/(box.dx*box.dy)}]:[];
    }).sort((a,b)=>a.percent-b.percent||a.index-b.index);
  });
  const bridges=contacts.flatMap((c,i)=>c.length>1?[i]:[])
    .sort((a,b)=>contacts[a][0].percent-contacts[b][0].percent||a-b);
  return {contacts,bridges};
}

export function footprintLabel(n:number){
  if(n>0&&n<.01)return "<0.01%";
  if(n<100&&n>=99.995)return ">99.99%";
  return Number(n.toFixed(2))+"%";
}
