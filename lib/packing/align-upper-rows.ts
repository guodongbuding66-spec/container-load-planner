import { bearingLoads, contactArea } from "./bearing";
import type { PlacedBox, ProductInput } from "./types";
import { scanTransportGaps, type TransportGapReport } from "./transport-gaps";

type Space = { length:number; width:number; height:number };
type Move = Map<number, number>;
type Band = { x:number; end:number; bottom:number; left:number; right:number; moves:Move[] };
const top = (b:PlacedBox) => b.z + b.dz;
const epsilon = 1e-5;

// Reflect just the extra layers above a common shelf. Carry smaller caps with
// them, but never split an overhanging carton or change its permitted orientation.
function bandsFor(boxes:PlacedBox[]) {
  const rows = new Map<string,Map<number,PlacedBox>>();
  for(const b of boxes){
    const key=JSON.stringify([b.x,b.dx,b.dy,b.productId,b.orientation]);
    const row=rows.get(key) ?? new Map<number,PlacedBox>();
    if(!row.has(b.y)||top(row.get(b.y)!)<top(b))row.set(b.y,b);
    rows.set(key,row);
  }
  const bands:Band[]=[];
  for(const row of rows.values()){
    if(row.size<2||row.size>16)continue;
    const stacks=[...row.values()].sort((a,b)=>a.y-b.y);
    const {x,dx,dy}=stacks[0],end=x+dx;
    if(stacks.some((b,i)=>b.y!==stacks[0].y+i*dy))continue;
    const bottom=Math.min(...boxes.filter(b=>b.x===x&&b.dx===dx&&b.productId===stacks[0].productId).map(b=>b.z));
    const band:Band={x,end,bottom,left:stacks[0].y,right:stacks.at(-1)!.y+dy,moves:[]};
    for(let n=stacks.length;n>=2;n--)for(const start of new Set([0,stacks.length-n])){
      const part=stacks.slice(start,start+n);
      if(top(part[0])===top(part.at(-1)!))continue;
      const low=Math.min(...part.map(top)),left=part[0].y,right=part.at(-1)!.y+dy;
      const change:Move=new Map();
      for(const [i,b] of boxes.entries()){
        if(top(b)<=low||b.x>=end||b.x+b.dx<=x||b.y>=right||b.y+b.dy<=left)continue;
        if(b.x<x||b.x+b.dx>end||b.y<left||b.y+b.dy>right||b.z<low){change.clear();break;}
        const y=left+right-b.y-b.dy;
        if(y!==b.y)change.set(i,y);
      }
      if(change.size)band.moves.push(change);
    }
    bands.push(band);
  }
  return bands.sort((a,b)=>a.x-b.x);
}

function supports(boxes:PlacedBox[]){
  const levels=new Map<number,PlacedBox[]>();
  for(const b of boxes){
    const list=levels.get(top(b))??[];
    list.push(b);
    levels.set(top(b),list);
  }
  return boxes.map(b=>{
    if(b.z===0)return 0;
    let n=0,area=0;
    for(const a of levels.get(b.z)??[]){
      const overlap=contactArea(a,b);
      if(overlap>0){area+=overlap;n++;}
    }
    return area===b.dx*b.dy?n:Infinity;
  });
}
function peaks(boxes:PlacedBox[],products:ProductInput[]){
  const result=new Map<string,number>(),loads=bearingLoads(boxes,products);
  for(const b of boxes)result.set(b.productId,Math.max(result.get(b.productId)??0,loads.get(b.id)??0));
  return result;
}
const apply=(boxes:PlacedBox[],move:Move)=>boxes.map((b,i)=>({...b,y:move.get(i)??b.y}));

export function alignUpperRows(source:PlacedBox[],space:Space,products:ProductInput[],
  profile:(boxes:PlacedBox[],s:Space)=>TransportGapReport|undefined,doorInset=0,rightInset=doorInset){
  if(source.length<4||source.length>650||source.some(b=>b.locked||b.nestedDepth||b.supportOnly||
    ![b.x,b.y,b.z,b.dx,b.dy,b.dz].every(Number.isInteger))||
    products.some(p=>p.longSupport||p.nestingDeltaHeightMm||p.protectionGap||p.solidModel))return;
  const initial=profile(source,space);
  if(!initial?.complete||initial.largestInternalMm||!initial.largestEndMm)return;
  const bands=bandsFor(source);
  const active=bands.filter(r=>r.moves.length);
  if(!active.length)return;
  const before=supports(source);
  if(before.includes(Infinity))return;
  const limits=peaks(source,products);
  const offset=(a:PlacedBox[])=>a.reduce((v,b)=>v+b.weight*(b.y+b.dy/2-space.width/2),0);
  const original=Math.abs(offset(source));
  let best=initial,answer:PlacedBox[]|undefined,budget=96;
  const admissible=(a:PlacedBox[])=>{
    if(a.some((b,i)=>b.y!==source[i].y&&(b.y<doorInset||b.y+b.dy>space.width-rightInset)))return false;
    if(supports(a).some((v,i)=>v>before[i]))return false;
    for(const [id,value] of peaks(a,products))if(value>limits.get(id)!+epsilon)return false;
    return true;
  };
  // Consecutive identical rows must translate together to avoid opening a slit.
  const lanes:Band[]=[];
  for(const r of bands){
    const last=lanes.at(-1);
    if(last&&last.end===r.x&&last.left===r.left&&last.right===r.right&&last.bottom===r.bottom)
      last.end=r.end;
    else lanes.push({...r});
  }
  // Use a few small whole-row translations to recover transverse balance.
  // Upper bands must remain wholly supported and have no new contact dependencies.
  function rebalance(boxes:PlacedBox[],limit:TransportGapReport){
    let work=boxes;
    for(const r of lanes){
      const moment=offset(work);
      if(Math.abs(moment)<=original+epsilon)break;
      const ids:number[]=[];
      let mass=0;
      for(const [i,b] of work.entries()){
        if(b.x>=r.x&&b.x+b.dx<=r.end&&b.z>=r.bottom&&b.y>=r.left&&b.y+b.dy<=r.right){
          ids.push(i);mass+=b.weight;
        }
      }
      if(!mass)continue;
      const room=moment<0?space.width-r.right:r.left;
      const ideal=Math.round(Math.abs(moment)/mass);
      const steps=[ideal,Math.floor(room/2/10)*10,Math.floor(room/40)*10,Math.floor(room/2),Math.floor(room/4),10,5];
      for(const step of new Set(steps)){
        if(step<=0||step>room||step>=2*Math.abs(moment)/mass)continue;
        if(--budget<0)return;
        const next=apply(work,new Map(ids.map(i=>[i,work[i].y-Math.sign(moment)*step])));
        const g=profile(next,space);
        if(!g?.complete||g.largestInternalMm||g.largestSideMm>initial!.largestSideMm||
          g.largestEndMm!==limit.largestEndMm||g.longestEndAreaMm2>limit.longestEndAreaMm2||
          g.longEndAreaMm2>limit.longEndAreaMm2||!admissible(next))continue;
        work=next;
        break;
      }
    }
    return Math.abs(offset(work))<=original+epsilon?work:undefined;
  }
  const floor=scanTransportGaps(source,space,0);
  if(!floor.complete)return;
  function consider(move:Move){
    if(--budget<0)return;
    const trial=apply(source,move);
    const g=profile(trial,space);
    if(!g?.complete||g.largestInternalMm||g.largestSideMm>initial!.largestSideMm||
      g.largestEndMm>best.largestEndMm||g.longEndAreaMm2>initial!.longEndAreaMm2||
      (g.largestEndMm===best.largestEndMm&&g.longestEndAreaMm2>=best.longestEndAreaMm2))return;
    const next=rebalance(trial,g);
    if(!next||!admissible(next))return;
    const full=scanTransportGaps(next,space,0);
    if(!full.complete||full.largestInternalMm||full.floorEndMm>floor.floorEndMm||
       full.floorSideMm>floor.floorSideMm||full.affectedCartons>floor.affectedCartons||
       full.openPatchSideMm>floor.openPatchSideMm+epsilon||full.openPatchEndMm>floor.openPatchEndMm+epsilon)return;
    best=full;
    answer=next;
  }
  // A single row may leave an internal gap. Evaluate adjacent bands together
  // before rejecting a whole family of simultaneous changes.
  function visit(start:number,remaining:number,move:Move){
    if(budget<=0)return;
    if(!remaining){consider(move);return;}
    const row=active[start];
    if(!row)return;
    for(const change of row.moves){
      if(budget<=0)return;
      if([...change.keys()].some(i=>move.has(i)))continue;
      visit(start+1,remaining-1,new Map([...move,...change]));
    }
  }
  for(const size of [3,2,1])for(let i=0;i<=active.length-size&&budget>0;i++)visit(i,size,new Map());
  return answer;
}
