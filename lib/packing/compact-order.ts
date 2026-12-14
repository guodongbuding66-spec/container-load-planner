import type { PlacedBox, ProductInput } from "./types";
import { scanTransportGaps } from "./transport-gaps";

type Face = { dx:number; dy:number; dz:number; label:string };
type Stack = { product:ProductInput; face:Face; limit:number; count:number; x:number; y:number };
type Row = { span:number; depth:number; stacks:Stack[] };
type Options = {
  space:{length:number;width:number;height:number};
  products:ProductInput[];
  faces:(p:ProductInput)=>Face[];
  layers:(p:ProductInput,f:Face,n:number)=>number;
  make:(p:ProductInput,index:number,point:{x:number;y:number;z:number},face:Face,layer:number)=>PlacedBox;
};

// Build complete rows across the usable width. Never break a kit to fill a residual slot.
// This is a bounded alternative to item-by-item search, not a capacity bound.
function rowsFor({space,products,faces,layers}:Options, height:number) {
  const groups = new Map<number, Stack[]>();
  let size=0;
  for(const product of products) {
    const face=faces(product).find(f=>f.dx<=space.length && f.dy<=space.width && f.dz<=height);
    if(!face)return;
    const limit=layers(product,face,Math.floor(height/face.dz));
    if(!limit)return;
    const n=Math.ceil(product.quantity/limit);
    if((size+=n)>64)return;
    const stacks=groups.get(face.dx)??[];
    for(let i=0;i<n;i++) stacks.push({product,face,limit,count:0,x:0,y:0});
    groups.set(face.dx,stacks);
  }
  const rows:Row[]=[];
  for(const [depth,group] of groups) {
    group.sort((a,b)=>b.face.dy-a.face.dy);
    while(group.length){
      const row:Row={depth,span:0,stacks:[]};
      const add=(i:number)=>{
        const [stack]=group.splice(i,1);
        stack.y=row.span;
        row.span+=stack.face.dy;
        row.stacks.push(stack);
      };
      add(0);
      for(let i=group.length-1;i>=0;i--) if(row.span+group[i].face.dy<=space.width)add(i);
      rows.push(row);
    }
  }
  // Turn an incomplete strip through 90° only when permitted, then fit it alongside
  // another partial row. Hold the same vertical axis and keep each stack intact.
  for(const row of [...rows].sort((a,b)=>a.span-b.span)){
    if(!rows.includes(row)||row.stacks.some(s=>s.x!==0||s.face.dx!==row.depth))continue;
    const turns=row.stacks.map(s=>faces(s.product).find(f=>f.dx===s.face.dy&&f.dy===s.face.dx&&f.dz===s.face.dz));
    if(turns.some(t=>!t))continue;
    const partner=rows.filter(r=>r!==row&&r.span+row.depth<=space.width&&Math.abs(r.depth-row.span)<=r.depth*.1)
      .sort((a,b)=>b.span-a.span)[0];
    if(!partner)continue;
    row.stacks.forEach((s,i)=>{
      partner.stacks.push({...s,x:s.y,y:partner.span,face:turns[i]!});
    });
    partner.span+=row.depth;
    partner.depth=Math.max(partner.depth,row.span);
    rows.splice(rows.indexOf(row),1);
  }
  const length=rows.reduce((n,r)=>n+r.depth,0);
  if(length>space.length||rows.length>12)return;
  // Balance identical stacks across rows. Put surplus layers against the taller
  // neighbour, and prefer keeping the short, mixed-depth end row low.
  for(const p of products){
    const byRow=rows.map(r=>r.stacks.filter(s=>s.product===p)).filter(a=>a.length);
    const same=byRow.flat();
    let remaining=p.quantity;
    const end=same.filter(s=>s.face.dx<rows.find(r=>r.stacks.includes(s))!.depth);
    const regular=same.filter(s=>!end.includes(s));
    if(end.length&&regular.length&&regular[0].limit*regular.length+end.length<=remaining){
      for(const s of regular){s.count=s.limit;remaining-=s.count;}
    }
    const active=byRow.map(group=>group.filter(s=>!s.count));
    const count=Math.max(...active.map(g=>g.length));
    const sequence=Array.from({length:count},(_,i)=>active.flatMap(g=>g[i]?[g[i]]:[])).flat();
    for(let i=0;i<remaining;i++)sequence[i%sequence.length].count++;
  }
  return {rows,length};
}

type Block = Stack & {z:number};
// Where two similar carton sizes share a row pitch, try a continuous base under the
// smaller cartons. The normal bearing, layer and contact validator still has veto.
function levelPair(rows:Row[], blocks:Map<Row,Block[]>) {
  const uniform=(r:Row)=>r.stacks.every(s=>s.product===r.stacks[0].product&&s.x===0);
  for(const base of rows.filter(uniform)){
    const n=base.stacks.length;
    const b=base.stacks[0];
    if(n<2||b.product.bottomOnly||base.stacks.some(s=>s.count<2))continue;
    for(const upper of rows.filter(uniform)){
      const u=upper.stacks[0];
      if(n!==upper.stacks.length||u.product===b.product||u.product.bottomOnly||
        u.face.dx>b.face.dx||u.face.dy>b.face.dy||upper.depth<base.depth*.95||upper.span<base.span*.95)continue;
      const low=Math.min(...upper.stacks.map(s=>s.count));
      const spare=upper.stacks.reduce((sum,s)=>sum+s.count-low,0);
      const total=base.stacks.reduce((sum,s)=>sum+s.count,0)-n;
      if(total%n+spare!==n||total<n)continue;
      const inside=Math.floor((n-spare)/2);
      const x=(base.depth-upper.depth)/2;
      const foundation:Block[]=[], mixed:Block[]=[];
      for(let i=0;i<n;i++){
        const s=base.stacks[i];
        foundation.push({...s,z:0,count:1},{...upper.stacks[i],x,z:b.face.dz,
          y:(base.span-upper.span)/2+i*u.face.dy,count:low});
        const short=i<Math.floor(spare/2)||i>=Math.floor(spare/2)+n-spare;
        const count=Math.floor(total/n)+(short?0:1);
        mixed.push({...s,z:0,count});
        if(short)mixed.push({...u,x,y:s.y+(i<inside?b.face.dy-u.face.dy:0),count:1,z:count*b.face.dz});
      }
      upper.depth=base.depth;
      upper.span=base.span;
      blocks.set(upper,foundation);
      blocks.set(base,mixed);
      return;
    }
  }
}

export function compactOrderCandidates(options:Options):PlacedBox[][] {
  const {space,make}=options;
  const proposals:{boxes:PlacedBox[];score:number}[]=[];
  const seen=new Set<string>();
  for(const ratio of [.84,.9,.78,1]){
    const layout=rowsFor(options,space.height*ratio);
    if(!layout)continue;
    const key=layout.rows.map(r=>r.stacks.map(s=>s.count).join(",")).join("/");
    if(seen.has(key))continue;
    seen.add(key);
    for(const level of [false,true]){
      const rows=layout.rows.map(r=>({...r}));
      const blocks=new Map<Row,Block[]>(rows.map(r=>[r,r.stacks.map(s=>({...s,z:0}))]));
      if(level){
        levelPair(rows,blocks);
        if(!rows.some(r=>blocks.get(r)!.length>r.stacks.length))continue;
      }
      const length=rows.reduce((sum,r)=>sum+r.depth,0);
      if(length>space.length)continue;
      const peak=(r:Row)=>Math.max(...blocks.get(r)!.map(s=>s.z+s.count*s.face.dz));
      if(rows.some(r=>peak(r)>space.height))continue;
      rows.sort((a,b)=>b.span-a.span||peak(b)-peak(a));
      // Grow outwards from the widest row. Evaluate only compressed vertical
      // prisms here. Rebuild all individual cartons before accepting a layout.
      let winner:Block[]=[];
      let lowest=Infinity;
      const variants=Math.min(128,2**Math.max(0,rows.length-2));
      for(let mask=0;mask<variants;mask++){
        const ordered=[rows[0]];
        for(let j=1;j<rows.length;j++){
          if(j>1&&(mask&(1<<(j-2))))ordered.unshift(rows[j]);else ordered.push(rows[j]);
        }
        let x=(space.length-length)/2;
        const placed=ordered.flatMap(r=>{
          const result=blocks.get(r)!.map(s=>({...s,x:x+s.x,y:s.y+(space.width-r.span)/2}));
          x+=r.depth;
          return result;
        });
        const gaps=scanTransportGaps(placed.map((s,i)=>({id:String(i),sku:s.product.sku,
          x:s.x,y:s.y,z:s.z,dx:s.face.dx,dy:s.face.dy,dz:s.count*s.face.dz})),space,0,{internalOnly:true});
        const score=gaps.largestInternalMm*space.width*space.height+gaps.internalExposedAreaMm2+
          Math.abs(peak(ordered[0])-peak(ordered.at(-1)!));
        if(gaps.complete&&score<lowest){winner=placed;lowest=score;}
      }
      if(!winner.length)continue;
      const boxes:PlacedBox[]=[];
      for(const s of winner)for(let j=0;j<s.count;j++){
        boxes.push(make(s.product,boxes.length,{x:s.x,y:s.y,z:s.z+j*s.face.dz},s.face,j+1));
      }
      proposals.push({boxes,score:lowest});
    }
  }
  return proposals.sort((a,b)=>a.score-b.score).map(p=>p.boxes);
}
