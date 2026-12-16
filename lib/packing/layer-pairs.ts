import {contactArea} from "./bearing";
import type {PlacedBox} from "./types";

type Point=Pick<PlacedBox,"x"|"y"|"z">;
export type Transfer={box:PlacedBox;to:Point};
const top=(b:PlacedBox)=>b.z+b.dz;
export function relocate(boxes:PlacedBox[],steps:Transfer[]){
  const targets=new Map(steps.map(t=>[t.box.id,t.to]));
  return boxes.map(b=>{
    const to=targets.get(b.id);
    return to?{...b,x:to.x,y:to.y,z:to.z}:b;
  });
}

// Move an intact two-carton cap sideways to a neighbouring shelf. Inspect
// the full footprint, including shelves made up of several smaller cartons.
export function adjacentPairs(rows:PlacedBox[],focus:string,used:Set<string>,ceiling:number,width:number){
  const face=rows.find(b=>b.id===focus);
  if(!face)return [];
  const high=rows.filter(b=>b.x===face.x&&b.y===face.y&&b.dx===face.dx&&b.dy===face.dy)
    .sort((a,b)=>top(b)-top(a))[0];
  if(!high||high.locked||used.has(high.id))return [];
  const low=rows.find(b=>b.x===high.x&&b.y===high.y&&b.dx===high.dx&&b.dy===high.dy&&
    top(b)===high.z&&b.z>0&&!b.locked&&!used.has(b.id));
  if(!low)return [];
  const fixed=rows.filter(b=>b!==low&&b!==high);
  if(fixed.some(t=>t.z>=high.z&&contactArea(t,high)>0))return [];
  const out:Transfer[][]=[];
  for(const y of [low.y-low.dy,low.y+low.dy]){
    if(y<0||y+low.dy>width)continue;
    const site={...low,y};
    const under=fixed.filter(t=>contactArea(site,t)>0);
    const z=Math.max(0,...under.map(top));
    if(!z||z+low.dz+high.dz>ceiling)continue;
    const support=under.filter(t=>top(t)===z).reduce((s,t)=>s+contactArea(t,site),0);
    if(Math.abs(support-low.dx*low.dy)>1e-5)continue;
    out.push([{box:low,to:{x:low.x,y,z}},{box:high,to:{x:high.x,y,z:z+low.dz}}]);
  }
  return out;
}
