import { alignUpperRows } from "./align-upper-rows";
import { bearingLoads } from "./bearing";
import type { PlacedBox, ProductInput } from "./types";
import { scanTransportGaps } from "./transport-gaps";

type Face = { dx:number; dy:number; dz:number; label:string };
type Stack = { product:ProductInput; face:Face; limit:number; count:number; x:number; y:number };
type Row = { span:number; depth:number; stacks:Stack[] };
type Options = {
  space:{length:number;width:number;height:number};
  products:ProductInput[];
  doorInset:number;
  rightInset?:number;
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
    const key=layout.rows.map(r=>r.stacks.map(s=>[s.product.id,s.face.dx,s.count].join(":")).join(",")).join("/");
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
      for(const widen of [false,true]){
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
          if(widen){
            if(!extendBase(placed,ordered,space))continue;
          }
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
        const footprint=boxes.reduce((sum,b)=>sum+(b.z===0?b.dx*b.dy:0),0);
        proposals.push({boxes,score:lowest+space.length*space.width-footprint});
      }
    }
  }
  const candidates = proposals.sort((a,b)=>a.score-b.score).map(p=>p.boxes);
  if (candidates.length) {
    const refined = refineUpper(candidates[0], space);
    if (refined) candidates.unshift(refined);
    const exchanged = exchangeTops(candidates[0], space, options.products);
    if (exchanged) candidates.unshift(exchanged);
    const aligned = alignUpperRows(candidates[0], space, options.products, upperProfile, options.doorInset, options.rightInset);
    if (aligned) candidates.unshift(aligned);
  }
  return candidates;
}

// A wider first course may support several adjacent strips. This only edits
// private candidate blocks. Coordinates are relative to the usable interior.
// Reuse cartons from a single uniform strip and leave every other row intact.
function extendBase(placed:Block[],ordered:Row[],space:Options['space']){
  const r=ordered[0],n=r.stacks.length,first=r.stacks[0];
  if(r.stacks.some(b=>b.product!==first.product||b.x!==0)||first.product.bottomOnly||r.span+first.face.dy>space.width)return false;
  const columns=Math.floor(space.width/first.face.dy);
  let count=1;
  while(count<ordered.length&&ordered[count].depth<=r.depth&&ordered[count].depth>=.95*r.depth&&ordered[count].span<=columns*first.face.dy)count++;
  const remaining=first.product.quantity-columns*count;
  if(count<2||remaining<n||!first.product.stackable)return false;
  const source=placed.filter(b=>b.product===first.product);
  if(source.length!==n||source.some((b,i)=>b!==placed[i]||b.z!==0||b.face!==first.face))return false;
  const width=columns*first.face.dy;
  const length=ordered.slice(0,count).reduce((a,b)=>a+b.depth,0);
  const shift=count*r.depth-length;
  const start=placed[0].x;
  if(shift>2*start)return false;
  const lifted=placed.filter(b=>b.x<start+length);
  if(lifted.some(b=>b.product.bottomOnly)||placed.filter(b=>b.z===0).length-lifted.filter(b=>b.z===0).length+count*columns>64)return false;
  let j=0;
  for(const b of placed){
    const lift=b.x<start+length;
    if(b.product===first.product)b.count=Math.floor(remaining/n)+Number(j++<remaining%n);
    if(lift){
      b.z+=first.face.dz;
      if(b.z+b.count*b.face.dz>space.height)return false;
    }
    b.x+=shift/2;
  }
  // If the short end has a continuous level shelf, try moving surplus top
  // cartons there before materializing boxes. The full validator checks each move.
  const shelf = placed.slice(0,n);
  const low = Math.min(...shelf.map(s=>s.count));
  const flat = shelf.filter(s=>s.count===low);
  const z = (low+1)*first.face.dz;
  let y = flat[0].y;
  const end=y+flat.length*first.face.dy;
  const targets=lifted.filter(s=>s.z===first.face.dz&&s.product!==first.product&&s.count>1&&s.face.dx<=r.depth&&
    !lifted.some(t=>t.z>s.z&&t.x<s.x+s.face.dx&&s.x<t.x+t.face.dx&&t.y<s.y+s.face.dy&&s.y<t.y+t.face.dy))
    .sort((a,b)=>b.count*b.face.dz-a.count*a.face.dz);
  const ceiling=Math.max(...placed.filter(s=>s.z===0).map(s=>s.count*s.face.dz),0);
  for(const s of targets){
    if(s.z+s.count*s.face.dz<=ceiling||z+s.face.dz>=s.z+s.count*s.face.dz||y+s.face.dy>end)continue;
    placed.push({...s,x:shelf[0].x+r.depth-s.face.dx,y,z,count:1});
    s.count--;
    y+=s.face.dy;
  }
  for(let i=0;i<count;i++)for(let k=0;k<columns;k++)placed.push({...first,x:start-shift/2+i*r.depth,y:(space.width-width)/2+k*first.face.dy,z:0,count:1});
  return true;
}

// Refine just the leading complete candidate. Move only exposed top cartons
// onto one fully covering face. Keep the original proposal for validation fallback.
function refineUpper(source: PlacedBox[], space: Options["space"]) {
  if (source.length < 4 || source.length > 650) return;
  const work = source.map(b => ({ ...b }));
  const top = (b: PlacedBox) => b.z + b.dz;
  const overlaps = (a: PlacedBox, b: PlacedBox) =>
    a.x < b.x+b.dx && b.x < a.x+a.dx && a.y < b.y+b.dy && b.y < a.y+a.dy;
  const profile = () => upperProfile(work, space);
  const first = profile();
  if (!first?.complete || first.largestInternalMm) return;
  let current = first;
  const ceiling = Math.max(...work.map(top));
  let budget = 64;
  let changed = false;
  for (let pass = 0; pass < 5 && budget > 0; pass++) {
    const free = work.filter(b => !work.some(a => a.z >= top(b) && overlaps(a,b)));
    const bridges = new Set(free.filter(b => b.z > 0 &&
      work.filter(a => top(a) === b.z && overlaps(a,b)).length > 1));
    const donors = free.filter(b => b.z > 0)
      .sort((a,b) => Number(bridges.has(b))-Number(bridges.has(a)) || b.dz-a.dz || top(b)-top(a));
    const bases = free.sort((a,b) => top(a)-top(b));
    let accepted = false;
    search: for (const b of donors) {
      for (const base of bases) {
        if (base === b || b.dx > base.dx || b.dy > base.dy) continue;
        const z = top(base);
        const merge = bridges.has(b) && base.productId === b.productId &&
          base.z === b.z && base.dx === b.dx && base.dy === b.dy;
        if (!merge && z >= b.z) continue;
        if (merge && z+b.dz > ceiling) continue;
        const mate = !merge && donors.find(a => a !== b && a !== base &&
          a.productId === b.productId && a.z === b.z && a.dx === b.dx &&
          a.dy === b.dy && a.dz === b.dz && z+b.dz < a.z);
        const batches = mate ? [[b,mate],[b]] : [[b]];
        for (const batch of batches) {
          const previous = batch.map(a => ({x:a.x,y:a.y,z:a.z}));
          for (const x of new Set([base.x,base.x+base.dx-b.dx])) {
            for (const y of new Set([base.y,base.y+base.dy-b.dy])) {
              if (--budget < 0) break search;
              batch.forEach((a,i) => Object.assign(a,{x,y,z:z+i*b.dz}));
              const next = profile();
              if (next?.complete && !next.largestInternalMm &&
                  next.largestSideMm <= current.largestSideMm &&
                  next.largestEndMm <= current.largestEndMm) {
                current = next;
                accepted = changed = true;
                break search;
              }
              batch.forEach((a,i) => Object.assign(a,previous[i]));
            }
          }
        }
      }
    }
    if (!accepted) break;
  }
  const moment = (boxes: PlacedBox[]) => boxes.reduce((sum,b) => sum + b.weight*b.z, 0);
  if (changed && moment(work) <= moment(source)) return work;
}

// Merge flush vertical runs only for horizontal gap tests. Bearing and
// identity checks always see individual cartons in the regular validator.
function upperProfile(work: PlacedBox[], space: Options["space"]) {
  const top = (b: PlacedBox) => b.z + b.dz;
  const runs = new Map<string, PlacedBox>();
  const solids: PlacedBox[] = [];
  for (const b of [...work].sort((a,b) => a.z-b.z)) {
    const key = [b.x,b.y,b.dx,b.dy].join("/");
    const last = runs.get(key);
    if (last && top(last) === b.z) last.dz += b.dz;
    else {
      const prism = {...b};
      runs.set(key, prism);
      solids.push(prism);
    }
  }
  if (solids.length > 80) return;
  return scanTransportGaps(solids, space, 0);
}

// A small cap may block a second matching carton from using a low stack.
// Move the cap home and lower the donor together, never accepting a half move.
function exchangeTops(source: PlacedBox[], space: Options["space"], products: ProductInput[]) {
  if (source.length > 650 || source.length < 4) return;
  const initial = upperProfile(source, space);
  if (!initial?.complete || initial.largestInternalMm || !initial.largestEndMm) return;
  const top = (b: PlacedBox) => b.z+b.dz;
  const overlaps = (a: PlacedBox, b: PlacedBox) =>
    a.x < b.x+b.dx && b.x < a.x+a.dx && a.y < b.y+b.dy && b.y < a.y+a.dy;
  const same = (a: PlacedBox, b: PlacedBox) =>
    a.productId === b.productId && a.orientation === b.orientation &&
    a.dx === b.dx && a.dy === b.dy && a.dz === b.dz;
  const free = source.filter(b => !source.some(a => a.z >= top(b) && overlaps(a,b)));
  const peak = Math.max(...source.map(top));
  const load = (boxes:PlacedBox[]) => Math.max(0,...bearingLoads(boxes,products).values());
  let limit: number | undefined;
  let best = initial;
  let choice: PlacedBox[] | undefined;
  let budget = 48;
  for (const cap of free) {
    if (!cap.z) continue;
    const base = source.find(a => top(a)===cap.z && a.productId!==cap.productId &&
      a.x<=cap.x && a.y<=cap.y && a.x+a.dx>=cap.x+cap.dx && a.y+a.dy>=cap.y+cap.dy);
    if (!base || source.some(a => a!==cap && a.z>=cap.z && overlaps(a,base))) continue;
    const targets = free.filter(t => same(cap,t) && top(t)+cap.dz<=peak);
    const donors = free.filter(d => same(base,d) && d.z>cap.z);
    for (const donor of donors) for (const target of targets) {
      if (cap.weight*(top(target)-cap.z) > donor.weight*(donor.z-cap.z)) continue;
      if (--budget < 0) return choice;
      const trial = source.map(b => b===cap ? {...b,x:target.x,y:target.y,z:top(target)} :
        b===donor ? {...b,x:base.x,y:base.y,z:cap.z} : {...b});
      const next = upperProfile(trial,space);
      if (!next?.complete || next.largestInternalMm || next.largestSideMm>initial.largestSideMm ||
          next.largestEndMm>best.largestEndMm ||
          (next.largestEndMm===best.largestEndMm && next.longestEndAreaMm2>=best.longestEndAreaMm2)) continue;
      limit ??= load(source);
      if (load(trial)>limit+1e-5) continue;
      best = next;
      choice = trial;
    }
  }
  return choice;
}
