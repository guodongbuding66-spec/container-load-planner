import {add,cross,dot,sub,type V3} from "./solid-math";
import {xyz,type Edge,type Triangle} from "./studio-surface-model";
import type {StudioPoint} from "./studio-types";

type Bounds={lo:V3;hi:V3};
type Entry=Bounds & {index:number};
type Node=Bounds & ({leaves:Entry[]}|{left:Node;right:Node});
type Feature=StudioPoint|Edge|Triangle;
const trees=new WeakMap<Feature[],Node>();

// Geometry owns immutable world-space arrays. A move or a rotation produces
// a fresh array and invalidates its index, including when the item is reused.
function tree(items:Feature[]){
  const cached=trees.get(items);
  if(cached)return cached;
  function bounds():Bounds{return {lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity]};}
  function extend({lo,hi}:Bounds,a:V3,b=a){
    for(let i=0;i<3;i++){
      lo[i]=Math.min(lo[i],a[i]);hi[i]=Math.max(hi[i],b[i]);
    }
  }
  function split(entries:Entry[]):Node{
    const box=bounds();
    for(const entry of entries)extend(box,entry.lo,entry.hi);
    if(entries.length<=12)return {...box,leaves:entries};
    const spans=sub(box.hi,box.lo),axis=spans.indexOf(Math.max(...spans));
    const mid=entries.length>>1;
    entries.sort((a,b)=>a.lo[axis]+a.hi[axis]-b.lo[axis]-b.hi[axis]);
    return {...box,left:split(entries.slice(0,mid)),right:split(entries.slice(mid))};
  }
  const root=split(items.map((item,index)=>{
    const box=bounds();
    if(Array.isArray(item))for(const p of item)extend(box,xyz(p));
    else extend(box,xyz(item));
    return {...box,index};
  }));
  trees.set(items,root);
  return root;
}

export function nearby<T extends Feature>(items:T[],accept:(lo:V3,hi:V3)=>boolean){
  if(items.length<64)return items;
  const indices:number[]=[];
  function collect(node:Node){
    if(!accept(node.lo,node.hi))return;
    if("leaves" in node){
      for(const leaf of node.leaves)if(accept(leaf.lo,leaf.hi))indices.push(leaf.index);
    }else{collect(node.left);collect(node.right);}
  }
  collect(tree(items));
  // Keep the model's tie-break order when several features are equidistant.
  return indices.sort((a,b)=>a-b).map(i=>items[i]);
}

const tolerance=1e-6;
function separated(a:Triangle,b:Triangle,gap:number,delta:V3,horizontal:boolean){
  const p=a.map(xyz),q=b.map(v=>add(xyz(v),delta));
  const edges=(t:V3[])=>[sub(t[1],t[0]),sub(t[2],t[1]),sub(t[0],t[2])];
  const u=edges(p),v=edges(q);
  const n=cross(u[0],u[1]),m=cross(v[0],v[1]);
  function axis(w:V3){
    const length=Math.hypot(...w);
    if(!(length>1e-12))return false;
    const clearance=gap*(horizontal?Math.hypot(w[0],w[1]):length)+tolerance*length;
    const a=dot(p[0],w),b=dot(p[1],w),c=dot(p[2],w);
    const d=dot(q[0],w),e=dot(q[1],w),f=dot(q[2],w);
    return Math.max(a,b,c)+clearance<Math.min(d,e,f)||Math.max(d,e,f)+clearance<Math.min(a,b,c);
  }
  if(axis(n)||axis(m))return true;
  for(const x of u){
    // In-plane axes are essential for disjoint coplanar triangles.
    if(axis(cross(n,x)))return true;
    for(const y of v)if(axis(cross(x,y)))return true;
  }
  return v.some(y=>axis(cross(m,y)));
}

// Only certify strict separation. Coincident edges or a budget overrun do
// not prove free space. The caller still has to test containment both ways.
export function separatedShells(a:Triangle[],b:Triangle[],gap:number,delta:V3=[0,0,0],horizontal=true){
  let budget=150000;
  function apart(x:Bounds,y:Bounds){
    for(let i=0;i<3;i++){
      const d=tolerance+(horizontal&&i===2?0:gap);
      if(x.hi[i]+d<y.lo[i]+delta[i]||y.hi[i]+delta[i]+d<x.lo[i])return true;
    }
    return false;
  }
  function visit(x:Node,y:Node):boolean{
    if(--budget<0)return false;
    if(apart(x,y))return true;
    if("left" in x)return visit(x.left,y)&&visit(x.right,y);
    if("left" in y)return visit(x,y.left)&&visit(x,y.right);
    for(const p of x.leaves)for(const q of y.leaves){
      if(apart(p,q))continue;
      if(--budget<0||!separated(a[p.index],b[q.index],gap,delta,horizontal))return false;
    }
    return true;
  }
  return !!a.length&&!!b.length&&visit(tree(a),tree(b));
}

export function outsideShellBounds(triangles:Triangle[],p:V3){
  const {lo,hi}=tree(triangles);
  return lo.some((n,i)=>p[i]<n-tolerance||p[i]>hi[i]+tolerance);
}
