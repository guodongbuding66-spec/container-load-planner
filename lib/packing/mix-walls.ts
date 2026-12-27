import {TRANSPORT_GAP_REVIEW_MM, TRANSPORT_WALL_VOID_REVIEW_MM} from "./transport-gaps";
import type {PlacedBox,ProductInput} from "./types";

// An upright column. Columns sharing a level may have different lengths.
// A wall is one transverse course of columns, not an indivisible cargo unit.
export type Stock = ProductInput & {boxes:PlacedBox[]; canTurn:boolean};
type Column = {offset?:number;p:Stock; y:number; z:number; levels:number; layer:number; across:boolean; copies:number};
type Wall = {capOnly?:boolean; columns:Column[]; depth:number; width:number; peak:number; low:number};
type Group = {front:Wall[]; core:Wall[]; tails:Wall[]};
type Room = {reserve?:number; rear?:number; length:number; width:number; height:number; wall:number};
type Budget = ()=>boolean;
type Bridge = {across:Stock; side:Stock; repeats:number; layers:number; width:number};
const EPS=0.0001;
const fit=(span:number,unit:number)=>Math.floor((span+EPS)/unit);
const minSpan=(room:Room)=>room.wall-2*(TRANSPORT_WALL_VOID_REVIEW_MM-10);
const top=(c:Column)=>c.z+c.levels*c.p.height;

function upright(p:Stock,y:number,levels:number,z=0,layer=1):Column {
  return {p,y,levels,z,layer,across:false,copies:1};
}
function cross(p:Stock,copies:number,levels:number,z=0,layer=1):Column {
  return {...upright(p,-p.length/2,levels,z,layer),across:true,copies};
}
function wall(columns:Column[]):Wall {
  const depth=Math.max(...columns.map(c=>c.across?(c.offset??0)+c.p.width*c.copies:c.p.length));
  const peak=Math.max(...columns.map(top));
  const width=Math.max(...columns.filter(c=>c.z===0).map(c=>-2*c.y));
  const low=Math.min(...columns.filter(c=>c.z===0).map(top));
  return {columns,depth,peak,width,low};
}
function face(p:Stock,lanes:number,levels:number,z=0,layer=1) {
  return Array.from({length:lanes},(_,i)=>upright(p,(i-lanes/2)*p.width,levels,z,layer));
}

// A full base supporting an optional final course of shorter cartons.
// Keep the deeper cartons in the middle so the two shoulders are symmetric.
function* decks(long:Stock[],room:Room) {
  for(const base of long) {
    const lanes=fit(room.width,base.width);
    if(lanes<2 || lanes>8 || lanes*base.width<minSpan(room)) continue;
    const levels=fit(base.boxes.length,lanes), z=levels*base.height;
    if(!levels || z>room.height) continue;
    const rest=base.boxes.length%lanes, items=long.filter(s=>s!==base);
    const floor=face(base,lanes,levels);
    if(!rest) yield {deck:wall(floor),items,used:0};
    for(const donor of items) {
      const used=lanes-rest;
      if(donor.length>base.length || donor.width>base.width || donor.boxes.length<used ||
         z+Math.max(donor.height,rest?base.height:0)>room.height)continue;
      const crown=Array.from({length:lanes},(_,i)=>
        i<Math.floor(used/2)||i>=Math.floor(used/2)+rest?donor:base);
      let y=-crown.reduce((sum,p)=>sum+p.width,0)/2;
      const cap=crown.map(p=>{const c=upright(p,y,1,z,levels+1); y+=p.width; return c;});
      yield {deck:wall([...floor,...cap]),items,donor,used};
    }
  }
  yield {deck:undefined,items:long,used:0};
}

// Fans of long cartons face the door broadside. Enumerate a level run plus
// a shorter tail, leaving intact each original box and its kit membership.
function* shoulders(long:Stock[],room:Room,more:Budget,even:boolean):Generator<Group> {
  for(const {deck,items,donor,used} of decks(long,room)){
    if(items.some(p=>!p.canTurn||p.length>room.width)) continue;
    const front:Wall[]=[],tails:Wall[]=[];
    function* extend(i:number,depth:number):Generator<Group>{
      if(depth>room.length||!more()) return;
      if(i===items.length) {
        yield {front:front.slice(),core:deck?[deck]:[],tails:tails.slice()};
        return;
      }
      const p=items[i],n=p.boxes.length-(p===donor?used:0);
      if(!n){yield* extend(i+1,depth);return;}
      const max=fit(room.height,p.height);
      if(!max) return;
      const count=Math.ceil(n/max);
      if(count>24)return;
      for(let k=count;k<=count+1;k++) {
        for(let h=Math.min(max,n);h>=Math.ceil(n/k);h--){
          const full=fit(n,h),left=n%h;
          if(full+Number(!!left)!==k)continue;
          front.push(wall([cross(p,full,h)]));
          if(left)tails.push(wall([cross(p,1,left)]));
          yield* extend(i+1,depth+k*p.width);
          front.pop();
          if(left)tails.pop();
        }
      }
      const low=fit(n,count),high=n%count;
      if(even&&high&&low&&low+1<=max){
        front.push(wall([cross(p,count-high,low)]),wall([cross(p,high,low+1)]));
        yield* extend(i+1,depth+count*p.width);
        front.pop();front.pop();
      }
    }
    yield* extend(0,deck?.depth??0);
  }
}

// A turned run and one lengthwise lane form an equal-height platform for
// the next course. Its usable depth is the shorter of the two lengths.
function* bridges(short:Stock[],room:Room) {
  if(short.length===2)yield {pair:undefined,items:short};
  for(const across of short)for(const side of short){
    if(across===side||!across.canTurn||across.height!==side.height)continue;
    const width=across.length+side.width;
    const repeats=Math.ceil(side.length/across.width),layers=across.boxes.length/repeats;
    if(width>room.width || width<minSpan(room) || !Number.isInteger(layers) || side.boxes.length<layers ||
       repeats*across.width-side.length>=TRANSPORT_GAP_REVIEW_MM) continue;
    const items=short.filter(p=>p!==across&&p!==side);
    if(items.length===2)yield {pair:{across,side,repeats,layers,width},items};
  }
}

function bridgeWall(pair:Bridge,p:Stock,lanes:number,n:number,d:number) {
  const {across,side,repeats,width}=pair;
  const run={...cross(across,repeats,n),y:-width/2};
  return wall([run,upright(side,across.length-width/2,n),...(d?face(p,lanes,d,n*side.height,n+1):[])]);
}

// First fit the short end courses exactly. If paired tiles are available,
// try both even and uneven splits so neighboring wall heights can match.
function* courses(pair:Bridge|undefined,p:Stock,lanes:number,layers:number,room:Room,more:Budget,deep=false) {
  if(!pair) {
    if(!layers){yield [];return;}
    const cap=fit(room.height,p.height);
    if(!cap) return;
    const first=Math.ceil(layers/cap);
    for(let count=first;count<=Math.min(8,first+2,layers);count++)
      yield Array.from({length:count},(_,i)=>wall(face(p,lanes,
        Math.floor(layers/count)+Number(i<layers%count))));
    return;
  }
  if(pair.width<lanes*p.width || p.length>pair.side.length) return;
  const h=pair.side.height;
  if(pair.layers*h+layers*p.height<=room.height)
    yield [bridgeWall(pair,p,lanes,pair.layers,layers)];
  const total=pair.layers*h+layers*p.height;
  if(deep&&total>1.35*room.height&&total<=3*room.height){
    for(let d=0;d<layers;d++){
      const a=Math.floor((layers-d)/2),b=layers-a-d;
      for(let n=0;n<pair.layers;n++){
        if(!more())return;
        const left=pair.layers-n;
        const m=Math.round((left*h+(b-a)*p.height)/(2*h));
        if(m<=0||m>=left||n===0&&d===0)continue;
        const heights=[n*h+d*p.height,m*h+a*p.height,(left-m)*h+b*p.height];
        if(Math.max(...heights)>room.height||Math.max(...heights)-Math.min(...heights)>2*p.height)continue;
        yield [n?bridgeWall(pair,p,lanes,n,d):wall(face(p,lanes,d)),bridgeWall(pair,p,lanes,m,a),bridgeWall(pair,p,lanes,left-m,b)];
      }
    }
  }
  if(total>2*room.height)return;
  for(let n=1;n<pair.layers;n++)for(let d=1;d<layers;d++) {
    if(!more())return;
    const a=n*h+d*p.height, b=(pair.layers-n)*h+(layers-d)*p.height;
    if(a<b || a>room.height)continue;
    yield [bridgeWall(pair,p,lanes,n,d),bridgeWall(pair,p,lanes,pair.layers-n,layers-d)];
  }
}

// Balance the last incomplete batch among lanes. A narrow upper column
// stays entirely over its own base, even when the neighboring tops differ.
function fillers(p:Stock,n:number,mix:Stock[],room:Room,byBase=false,shoulder=false):Wall|undefined {
  const lanes=fit(room.width,p.width);
  if(lanes<2||lanes>8||n<lanes||lanes*p.width<minSpan(room)||
    mix.some(m=>m.length>p.length||m.width>p.width))return;
  const order=[...mix].sort((a,b)=>a.length-b.length || b.width-a.width);
  const entries=Array.from({length:lanes},()=>({q:p,extra:0,n:1,h:p.height}));
  for(const q of order){
    const entry=entries.find(e=>!e.extra)??entries.filter(e=>e.q===q).sort((a,b)=>a.h-b.h)[0];
    if(!entry)return;
    entry.q=q; entry.extra++; entry.h+=q.height;
  }
  for(let i=lanes;i<n;i++){
    const load=(v:typeof entries[number])=>v.h-(shoulder&&v.extra ? .5*v.q.height : 0);
    const e=entries.reduce((a,b)=>byBase?(a.n<b.n?a:b):(load(a)<=load(b)?a:b));
    e.n++;e.h+=p.height;
  }
  entries.sort((a,b)=>a.q.length-b.q.length||a.h-b.h);
  if(entries.some(e=>e.h>room.height))return;
  // Put the shortest footprint at the edge. A split along the centre
  // would otherwise leave a transverse gap at the end of that column.
  const row=[entries.shift()!];
  for(const e of entries)row.splice(Math.ceil(row.length/2),0,e);
  const columns:Column[]=[];
  row.forEach(({q,n,extra},i)=>{
    const y=(i-lanes/2)*p.width;
    columns.push(upright(p,y,n));
    if(extra)columns.push(upright(q,y+(p.width-q.width)*(lanes-i-1)/(lanes-1),extra,n*p.height,n+1));
  });
  return wall(columns);
}


// Fill isolated supplement columns, or keep a level run in front of a
// partly filled run. A final wall can use full layers of a longer carton
// as its base. All higher boxes have to fit on the actual base.
type Surplus = {p:Stock; count:number};
type Courses = {pair?: Bridge; items:Stock[]; base?:Surplus; cap?:Surplus; tier?:Wall};
const lanesFor = (p:Stock,room:Room)=>fit(room.width,p.width);
function* remainders(short:Stock[],room:Room,more:Budget,deep=false,paired=false):Generator<Courses>{
  if(short.length===3){
    for(const p of short){
      const items=short.filter(s=>s!==p);
      if(items.every(s=>s.width<=p.width&&s.length<=p.length))
        yield {items,base:{p,count:p.boxes.length}};
    }
    return;
  }
  if(short.length!==4)return;
  for(const across of short)for(const side of short){
    if(across===side||!across.canTurn||across.height!==side.height)continue;
    const width=across.length+side.width;
    const repeats=Math.ceil(side.length/across.width);
    if(width>room.width||width<minSpan(room)||repeats*across.width-side.length>=TRANSPORT_GAP_REVIEW_MM)continue;
    const items=short.filter(p=>p!==across&&p!==side);
    if(across.length<side.length||across.width<side.width)continue;
    const max=Math.min(fit(across.boxes.length,repeats),side.boxes.length);
    const pitch=lanesFor(across,room);
    if(across.boxes.length+side.boxes.length<=pitch)
      yield {items,base:{p:across,count:across.boxes.length},cap:{p:side,count:side.boxes.length}};
    const np=lanesFor(side,room);
    if(deep&&side.width===across.width&&(across.boxes.length+side.boxes.length)*side.height>pitch*room.height){
      yield {items,base:{p:across,count:across.boxes.length},cap:{p:side,count:side.boxes.length}};
    }
    if(np>=2&&np*side.width>=minSpan(room)&&max*repeats===across.boxes.length){
      const pair={across,side,repeats,layers:max,width};
      const k=side.boxes.length-max;
      for(let i=Math.max(1,Math.ceil(k/np)-fit(room.height,side.height));i<=Math.min(5,fit(k,np)-(deep?0:1));i++){
        if(!more())return;
        yield {items,pair,tier:{...wall(face(side,np,i)),capOnly:true},base:k===i*np?undefined:{p:side,count:k-i*np}};
      }
    }
    if(pitch>=2&&pitch*across.width>=minSpan(room))
    for(let take=1;take<=Math.min(deep?5:3,fit(across.boxes.length,pitch));take++){
      const n=across.boxes.length-pitch*take;
      if(n%repeats||n/repeats>max)continue;
      const layers=n/repeats;
      const tier={...wall(face(across,pitch,take)),capOnly:true};
      const pair=layers?{across,side,repeats,layers,width}:undefined;
      const count=side.boxes.length-layers;
      yield {items,pair,tier,base:count?{p:side,count}:undefined};
    }
    for(let layers=max;layers>=0;layers--){
      if(!more())return;
      const n=across.boxes.length-repeats*layers, m=side.boxes.length-layers;
      if(n<pitch||(n%pitch&&(!deep||m>0&&(!paired||across.width!==side.width)))||n*across.height+m*side.height>pitch*room.height)continue;
      yield {items,base:{p:across,count:n},cap:m?{p:side,count:m}:undefined,
        pair:layers?{across,side,repeats,layers,width}:undefined};
    }
  }
}

// An order may end with one or two extra cartons, too few to cover
// the container width by themselves. Use a mixed floor course and
// build a real, independently supported stack in each lane.
function mixedFooting(base:Surplus,cap:Surplus|undefined,fill:Stock[],room:Room,reverse:boolean) {
  const units=Array<Stock>(base.count).fill(base.p);
  if(cap)units.push(...Array<Stock>(cap.count).fill(cap.p));
  const lanes=lanesFor(base.p,room);
  if(units.length>lanes||lanes<2||lanes>8||units.length+fill.length<lanes)return;
  const rest=[...fill].sort((a,b)=>reverse?b.height-a.height:a.height-b.height);
  const floor=[...units,...rest.splice(0,lanes-units.length)];
  rest.sort((a,b)=>b.width-a.width||b.height-a.height);
  const width=floor.reduce((n,p)=>n+p.width,0);
  if(width<minSpan(room)||width>room.width)return;
  const runs=floor.map(p=>({p,boxes:[p],h:p.height}));
  for(const p of rest){
    const col=runs.filter(r=>{const b=r.boxes[r.boxes.length-1];return b.width>=p.width&&b.length>=p.length;})
      .sort((a,b)=>a.h-b.h)[0];
    if(!col||col.h+p.height>room.height)return;
    col.boxes.push(p);col.h+=p.height;
  }
  runs.sort((a,b)=>b.p.length-a.p.length||a.h-b.h);
  let y=-width/2;
  const columns:Column[]=[];
  for(const [i,r] of runs.entries()){
    let z=0,layer=1;
    for(const b of r.boxes){
      const spread=(room.wall-2*(TRANSPORT_WALL_VOID_REVIEW_MM-30)-b.width)/(lanes-1);
      const target=(i-(lanes-1)/2)*spread-b.width/2;
      columns.push(upright(b,Math.min(y+r.p.width-b.width,Math.max(y,target)),1,z,layer++));
      z+=b.height;
    }
    y+=r.p.width;
  }
  return wall(columns);
}

function surplusWall(base:Surplus,cap:Surplus|undefined,fill:Stock[],room:Room,byBase:boolean) {
  if((base.count<lanesFor(base.p,room)||base.count===lanesFor(base.p,room)&&byBase)&&(!cap||base.count+cap.count<=lanesFor(base.p,room)))return mixedFooting(base,cap,fill,room,byBase);
  if(!cap)return fillers(base.p,base.count,fill,room,byBase);
  const p=base.p,lanes=lanesFor(p,room),levels=base.count/lanes;
  if(!Number.isInteger(levels)||lanes!==lanesFor(cap.p,room)||lanes<2||lanes>8)return;
  const roof=fillers(cap.p,cap.count,fill,{...room,height:room.height-p.height*levels},byBase);
  if(!roof)return;
  return wall([...face(p,lanes,levels),...roof.columns.map(c=>({...c,z:c.z+levels*p.height,layer:c.layer+levels}))]);
}

// Combine full and partly mixed courses. Prefer the fewest mixed seams;
// those are the only places where two different pitches have to meet.
// Columns with the same width and height can exchange their upper
// cartons: the shorter footprint is always on the longer one.
function crown(w:Wall,p:Stock,cap:Surplus):Wall|undefined{
  const bases=w.columns.filter(c=>c.p===p&&c.z===0);
  const extras=w.columns.filter(c=>!bases.includes(c));
  if(cap.p.width!==p.width||cap.p.height!==p.height||cap.p.length>p.length||
    extras.some(c=>c.p.length>cap.p.length)||cap.count>bases.reduce((s,c)=>s+c.levels,0))return;
  const heights=bases.map(c=>c.levels);
  for(let i=0;i<cap.count;i++)heights[heights.indexOf(Math.max(...heights))]--;
  const cols=bases.flatMap((c,i)=>{
    const low=heights[i];
    const high=c.levels-low;
    return [...(low?[{...c,levels:low}]:[]),...(high?[upright(cap.p,c.y,high,low*p.height,low+1)]:[])];
  });
  return wall([...cols,...extras]);
}

function* splitWall(p:Stock,count:number,extras:Stock[],room:Room,more:Budget,upper?:Surplus):Generator<Wall[]>{
  const lanes=lanesFor(p,room),cap=fit(room.height,p.height);
  if(lanes<2||lanes>8||count<lanes*2||count>lanes*cap*2||
     p.height*count+extras.reduce((s,e)=>s+e.height,0)>2*lanes*room.height)return;
  const order=[...extras].sort((a,b)=>b.length-a.length||b.width-a.width);
  for(let t=Math.floor(extras.length/2);t>=0;t--){
    const first=order.slice(0,t),last=order.slice(t);
    for(let i=Math.max(1,fit(count,lanes)-cap);i<=Math.min(cap,fit(count,lanes)-1);i++){
      if(!more())return;
      for(const raised of extras.length?[false,true]:[false]){
      const a=fillers(p,i*lanes,first,room,false,raised);
      if(!a)continue;
      const b=fillers(p,count-i*lanes,last,room,false,raised);
      if(!b)continue;
      if(upper){const lastWall=crown(b,p,upper);if(lastWall)yield [a,lastWall];}else yield [a,b];
      }
    }
  }
}

function* shortCourses(room:Room,more:Budget,specs:Iterable<Courses>,deep=false):Generator<Wall[]> {
  for(const {pair,items,base,cap,tier} of specs)for(const major of items) {
    const minor=items.find(p=>p!==major)!;
    const a=fit(room.width,major.width),b=fit(room.width,minor.width);
    if(a<2||a>8||b<2||b>8||a*major.width<minSpan(room)||b*minor.width<minSpan(room)||
       Math.abs(major.length-minor.length)>=TRANSPORT_GAP_REVIEW_MM||
       (pair&&b*minor.width>pair.width)) continue;
    const surplus=base??(!tier&&pair&&pair.side.boxes.length>pair.layers?{p:pair.side,count:pair.side.boxes.length-pair.layers}:undefined);
    const pitch=surplus?fit(room.width,(cap??surplus).p.width):0;
    const n=major.boxes.length;
    for(let h=Math.min(fit(room.height,major.height),fit(n,a));h>=1;h--) {
      if(!more())return;
      const run=fit(n,h),rem=n%h;
      if(rem>pitch||run<a||run>4*a)continue;
      const whole=fit(run,a),partial=run%a;
      const mixedWidth=partial*major.width;
      const extra=partial?fit(room.width-mixedWidth,minor.width):0;
      if(partial&&(!extra||mixedWidth+extra*minor.width<minSpan(room)))continue;
      const uniform=wall(face(major,a,h));
      const plain=Array<Wall>(whole).fill(uniform);
      for(let k=extra?Math.min(fit(room.height,minor.height),fit(minor.boxes.length,extra)):0;k>=Number(!!extra);k--){
        if(!more())return;
        const delta=k*minor.height-h*major.height;
        if(extra&&Math.abs(delta)>=.9*(delta>0?minor.height:major.height))continue;
        const free=minor.boxes.length-extra*k;
        if(free<0)continue;
        const fixed=plain.slice();
        if(partial){
          const row=Array<Stock>(partial).fill(major);
          row.splice(delta>0?Math.floor(partial/2):partial,0,...Array<Stock>(extra).fill(minor));
          let y=-(mixedWidth+extra*minor.width)/2;
          fixed.push(wall(row.map(p=>{const t=upright(p,y,p===major?h:k);y+=p.width;return t;})));
        }
        const split=deep&&surplus&&(surplus.count+(cap?.count??0))*surplus.p.height>pitch*room.height;
        for(let d=fit(free,b);d>=0 && free-d*b+rem<=pitch*(split?8:3);d--){
          const fill=[...Array<Stock>(rem).fill(major),...Array<Stock>(free-d*b).fill(minor)];
          if(split&&surplus){
            const candidates=[...courses(pair,minor,b,d,room,more,deep)];
            if(candidates.length)for(const pairTails of splitWall(surplus.p,surplus.count+(cap?.count??0),fill,room,more,cap)){
              for(const middles of candidates)
                yield [...fixed,...middles,...pairTails,...(tier?[tier]:[])];
            }
          }
          for(const byBase of (deep&&surplus&&fill.length?[false,true]:[false])){
          const tail=surplus?surplusWall(surplus,cap,fill,room,byBase):undefined;
          if(surplus&&!tail)continue;
          for(const middles of courses(pair,minor,b,d,room,more,deep)){
            yield [...fixed,...middles,...(tail?[tail]:[]),...(tier?[tier]:[])];
            if(deep&&tail&&tail.peak<room.height/2)
              yield [...fixed,...middles,{...tail,capOnly:true},...(tier?[tier]:[])];
          }
          }
        }
      }
    }
  }
}

// Products which already form full rows can stand independently. Keep
// those rows and apply mixed pitches just to the remaining short cargo.
function* combinations(short:Stock[],room:Room,more:Budget,extra:boolean,deep=false) {
  if(extra){yield* shortCourses(room,more,remainders(short,room,more,deep),deep);return;}
  yield* shortCourses(room,more,bridges(short,room),deep);
  const fixed:Wall[]=[],mixed:Stock[]=[];
  for(const p of short){
    const lanes=fit(room.width,p.width);
    const layers=fit(p.boxes.length,lanes);
    const cap=fit(room.height,p.height);
    if(lanes<1||lanes>8||lanes*p.width<minSpan(room)||!cap||
       !layers||lanes*layers!==p.boxes.length||layers>8*cap){
      mixed.push(p);
      continue;
    }
    const count=Math.ceil(layers/cap);
    for(let i=0;i<count;i++)fixed.push(wall(face(p,lanes,
      Math.floor(layers/count)+Number(i<layers%count))));
  }
  if(!mixed.length)yield fixed;
  else if(fixed.length)for(const rest of shortCourses(room,more,bridges(mixed,room)))yield [...fixed,...rest];
}

function levelDepth(w:Wall,width:number){
  let y=-width/2,depth=Infinity,layer=1;
  for(const c of w.columns.filter(v=>top(v)===w.peak).sort((a,b)=>a.y-b.y)){
    if(c.y>y+EPS)break;
    const edge=c.y+(c.across?c.p.length:c.p.width);
    if(edge<=y)continue;
    depth=Math.min(depth,c.across?c.copies*c.p.width:c.p.length);
    layer=Math.max(layer,c.layer+c.levels);
    y=edge;
    if(y>=width/2)return {depth,layer};
  }
  return {depth:0,layer};
}

function* interleave(group:Group,short:Wall[],room:Room,double=false):Generator<Wall[]> {
  const {front,core,tails}=group;
  if(short.at(-1)?.capOnly){
    const tier=short.at(-1)!;
    const base=[...core,...short.slice(0,-1)];
    for(let i=0;i<base.length;i++){
      const w=base[i];
      if(w.capOnly||w.peak+tier.peak>room.height||w.width<tier.width||w.depth<tier.depth)continue;
      const support=levelDepth(w,tier.width);
      if(support.depth<tier.depth)continue;
      const layer=support.layer-1;
      const raised=tier.columns.map(c=>({...c,z:c.z+w.peak,layer:c.layer+layer}));
      const a=base.slice();a[i]=wall([...w.columns,...raised]);
      if(a.some(w=>w.capOnly)){
        const rest=[...a.filter(w=>!w.capOnly),...a.filter(w=>w.capOnly)];
        yield* interleave({...group,core:[]},rest,room,double);
      }else yield* interleave({...group,core:[]},a,room,double);
    }
    return;
  }
  const middle=[...core,...short];
  yield [...front,...middle.sort(byHeight),...tails];
  if(tails.length&&middle.length&&middle[middle.length-1].width<=tails[0].width)
    yield [...front,...middle.slice(0,-1),...tails,middle[middle.length-1]];
  // Place part of a low rear course on a level deck where it fits. Only
  // the overlap of all supporting columns is an available depth.
  for(let j=0;j<tails.length;j++){
    const tail=tails[j].columns[0], p=tail.p;
    for(let i=0;i<middle.length;i++){
      const base=middle[i];
      if(base.peak+p.height>room.height)continue;
      const {depth,layer}=levelDepth(base,p.length);
      if(depth<p.width)continue;
      const take=Math.min(tail.levels,fit(depth,p.width));
      const shifted=middle.slice(),ends=tails.slice();
      shifted[i]=wall([...base.columns,cross(p,take,1,base.peak,layer)]);
      if(take===tail.levels)ends.splice(j,1);
      else ends[j]=wall([{...tail,levels:tail.levels-take}]);
      yield [...front,...shifted.sort(byHeight),...ends];
      if(double&&ends.length&&tails.length>=2){
        for(const other of tails){
          if(other===tails[j]||!ends.includes(other))continue;
          const atom=other.columns[0],q=atom.p;
          for(const [at,supporting] of shifted.entries()){
            if(supporting.peak+q.height>room.height)continue;
            const next=levelDepth(supporting,q.length);
            const lift=Math.min(atom.levels,fit(next.depth,q.width));
            if(!lift)continue;
            const stack=wall([...supporting.columns,cross(q,lift,1,supporting.peak,next.layer)]);
            const after=ends.flatMap(t=>t!==other?[t]:lift===atom.levels?[]:[wall([{...atom,levels:atom.levels-lift}])]);
            yield [...front,...shifted.map((w,k)=>k===at?stack:w).sort(byHeight),...after];
            if(tail.levels>take&&p.height>=q.height&&p.length>=q.length&&supporting.peak+p.height<=room.height){
              const step=levelDepth(supporting,p.length);
              const more=Math.min(tail.levels-take,fit(step.depth-lift*q.width,p.width));
              if(more>0){
                const dual=wall([...supporting.columns,cross(p,more,1,supporting.peak,step.layer),
                  {...cross(q,lift,1,supporting.peak,Math.max(step.layer,next.layer)),offset:more*p.width}]);
                const rest=after.flatMap(t=>t!==ends[j]?[t]:t.columns[0].levels===more?[]:[wall([{...t.columns[0],levels:t.columns[0].levels-more}])]);
                yield [...front,...shifted.map((w,k)=>k===at?dual:w).sort(byHeight),...rest];
              }
            }
          }
        }
      }
      const end=shifted[shifted.length-1];
      if(ends.length&&end.width<=ends[0].width)
        yield [...front,...shifted.slice(0,-1),...ends,end];
    }
  }
}

const byHeight=(a:Wall,b:Wall)=>b.peak-a.peak||b.low-a.low||b.width-a.width;

// A trough between two occupied sections leaves at least a whole course
// open. Reject these on the compressed skyline before expanding any boxes.
// The exact ray, face, access and engineering reviews run on real boxes.
function continuous(walls:Wall[],room:Room) {
  let widest=0,last=0,horizon=0;
  for(const w of walls) {
    if(widest>last+EPS&&w.width>last+EPS)return false;
    last=w.width;widest=Math.max(widest,last);
    // Any top carton completely above all preceding rows presents its
    // full face to the head wall, irrespective of the shorter sides.
    if(horizon&&w.peak>horizon+EPS&&w.columns.some(c=>top(c)-horizon>=c.p.height-EPS))return false;
    horizon=Math.max(horizon,w.peak);
    // A recess at a shorter top carton can expose an entire 300 mm
    // side opening. Look at the doorward strip before expanding it.
    const width=TRANSPORT_WALL_VOID_REVIEW_MM;
    if(w.depth>=width&&w.columns.some(c=>!c.across&&w.depth-c.p.length>=width)){
      let left=0,right=0,highest=0;
      for(const c of w.columns){
        if(c.across||w.depth-c.p.length>=width)continue;
        const h=top(c);
        if(room.wall/2+c.y<width)left=Math.max(left,h);
        if(room.wall/2-c.y-c.p.width<width)right=Math.max(right,h);
        if(c.p.length>=w.depth-EPS)highest=Math.max(highest,h);
      }
      if(highest-Math.min(left,right)>=width) return false;
    }
  }
  const edges=new Set<number>();
  for(const w of walls)for(const c of w.columns){
    edges.add(c.y); edges.add(c.y+(c.across?c.p.length:c.p.width));
  }
  const boundaries=[...edges].sort((a,b)=>a-b);
  for(let i=1;i<boundaries.length;i++){
    const y=(boundaries[i-1]+boundaries[i])/2;
    let max=0,previous=0;
    for(const w of walls) {
      let h=0;
      for(const c of w.columns)
        if(y>=c.y&&y<c.y+(c.across?c.p.length:c.p.width))h=Math.max(h,top(c));
      if(max>previous+EPS&&h>previous+EPS)return false;
      if(max&&Math.abs(y)<TRANSPORT_WALL_VOID_REVIEW_MM/2&&h-max>=TRANSPORT_WALL_VOID_REVIEW_MM)return false;
      previous=h;max=Math.max(max,h);
    }
  }
  return true;
}

function expand(walls:Wall[],room:Room,length:number,centre=false) {
  const placements:PlacedBox[]=[],cursor=new Map<Stock,number>();
  // Leave space at both longitudinal ends. Never centre a short load so
  // far back that an unrestrained head-wall opening is introduced.
  const usable=room.length-length;
  const reserve=room.reserve??10;
  const limit=centre?Math.max(0,TRANSPORT_WALL_VOID_REVIEW_MM-reserve-20):50;
  const rear=Math.max(30,room.rear??0);
  const head=Math.max(0,Math.min(limit,usable/2,usable-rear));
  let start=head;
  for(const w of walls){
    for(const {p,y,z,levels,layer,across,copies,offset=0} of w.columns){
      const dx=across?p.width:p.length,dy=across?p.length:p.width;
      let id=cursor.get(p)??0;
      for(let i=0;i<copies;i++)for(let j=0;j<levels;j++){
        const box=p.boxes[id++];
        if(!box)return [];
        placements.push({...box,x:start+offset+i*dx,y:room.wall/2+y,z:z+j*p.height,dx,dy,dz:p.height,
          orientation:across?"WLH":"LWH",layer:layer+j});
      }
      cursor.set(p,id);
    }
    start+=w.depth;
  }
  let weight=0,moment=0;
  for(const b of placements){
    weight+=b.weight;
    moment+=b.weight*(b.x+b.dx/2);
  }
  if(weight>0&&moment<.4*room.length*weight){
     const shift=Math.min(usable-rear-head,TRANSPORT_WALL_VOID_REVIEW_MM-reserve-20-head,
       Math.ceil(.42*room.length-moment/weight));
     if(shift>0)for(const b of placements)b.x+=shift;
  }
  return placements;
}

// Escalate from regular rows to mixed pitches, then uneven remainders.
// The last two passes differ only in how many rear courses may be lifted.
const phases = [
  { extra:false, deep:false, double:false },
  { extra:true,  deep:false, double:false },
  { extra:false, deep:true,  double:false },
  { extra:true,  deep:true,  double:false },
  { extra:true,  deep:true,  double:true },
];

function wallKey(walls:Wall[], stock:Stock[]) {
  return walls.map(w=>(w.capOnly?"^":"")+w.columns.map(c=>[
    stock.indexOf(c.p), c.across?1:0, c.copies, c.levels, c.y, c.z, c.offset??0,
  ].join(",")).join("/")).join(";");
}

function shortChoices(short:Stock[], stock:Stock[], room:Room, more:Budget, extra:boolean, deep:boolean) {
  const choices:{middle:Wall[]; depth:number}[]=[];
  const signatures=new Set<string>();
  for(const middle of combinations(short,room,more,extra,deep)) {
    if(deep) {
      const signature=wallKey(middle,stock);
      if(signatures.has(signature))continue;
      signatures.add(signature);
    }
    const depth=middle.reduce((sum,w)=>sum+(w.capOnly?0:w.depth),0);
    choices.push({middle,depth});
    if(choices.length>=(deep?6400:480))break;
  }
  return choices;
}

export function* continuousWalls(stock:Stock[],room:Room,allow:()=>boolean):Generator<PlacedBox[]> {
  const span=minSpan(room);
  const filled=(p:Stock)=>fit(room.width,p.width)*p.width;
  const long=stock.filter(p=>p.length>=span)
    .sort((a,b)=>filled(b)-filled(a)||a.length-b.length||a.width-b.width);
  const short=stock.filter(p=>p.length<span).sort((a,b)=>b.height-a.height||a.width-b.width);
  if(long.length>3 || !allow())return;

  const seen=new Set<string>();
  const maxLength=room.length-Math.max(30,room.rear??0,35-(room.reserve??10));
  let shared:{choices:ReturnType<typeof shortChoices>; work:number}|undefined;
  for(const {extra,deep,double} of phases) {
    if(extra&&short.length<3)continue;
    // Charge both inner loop iterations and expanded combinations. Reuse
    // the same short rows without increasing the final pass's search limit.
    const budget=deep?240000:60000;
    let work=0,cancelled=false;
    const more=()=>{
      if(cancelled||++work>budget)return false;
      if(work%64===0)cancelled=!allow();
      return !cancelled;
    };
    if(double&&shared)work=shared.work;
    const choices=double&&shared?shared.choices:shortChoices(short,stock,room,more,extra,deep);
    if(cancelled)return;
    if(extra&&deep&&!double)shared={choices,work};
    if(!choices.length)continue;
    let tests=0;
    runsLoop:for(const runs of shoulders(long,room,more,deep)) {
      runs.front.sort((a,b)=>a.width-b.width);
      runs.tails.sort((a,b)=>b.width-a.width);
      let horizon=0;
      for(const w of runs.front) {
        const cap=w.columns[0];
        if(horizon>0&&w.peak-horizon>=.9*cap.p.height-EPS)continue runsLoop;
        horizon=Math.max(horizon,w.peak);
      }
      const used=[...runs.front,...runs.tails,...runs.core].reduce((sum,w)=>sum+w.depth,0);
      const recoverable=runs.tails.reduce((sum,w)=>double?sum+w.depth:Math.max(sum,w.depth),0);
      for(const {middle,depth} of choices) {
        if(++tests>(deep?26000:10000)||!more())break runsLoop;
        if(used+depth>maxLength+recoverable+EPS)continue;
        for(const walls of interleave(runs,middle,room,double)) {
          if(!more())break runsLoop;
          const length=walls.reduce((sum,w)=>sum+w.depth,0);
          if(length>maxLength+EPS||!continuous(walls,room))continue;
          const key=wallKey(walls,stock);
          if(seen.has(key))continue;
          seen.add(key);
          yield expand(walls,room,length);
        }
      }
    }
    if(cancelled)return;
  }
}

// Look for a common level surface for isolated end cartons. The wider
// carton faces the preceding row. Its neighbour must have support under
// its entire footprint, including the offset occupied by the first carton.
function capTogether(base:Wall,tails:Wall[],room:Room) {
  const caps:Column[]=[];
  let offset=0;
  for(const t of tails){
    if(t.columns.length!==1||t.columns[0].levels!==1)return;
    const p=t.columns[0].p;
    const support=levelDepth(base,p.length);
    if(base.peak+p.height>room.height||offset+p.width>support.depth)return;
    caps.push({...cross(p,1,1,base.peak,support.layer),offset});
    offset+=p.width;
  }
  return wall([...base.columns,...caps]);
}

// Reserve a shorter lane for an odd carton and keep the other lanes level.
// This is an alternative to distributing boxes solely by minimum height.
function* pairedCourses(short:Stock[],room:Room,more:Budget):Generator<Wall[]> {
  const span=minSpan(room);
  const choices=Array.from(remainders(short,room,more,true,true)).reverse();
  for(const {items,base,cap,pair,tier} of choices){
    if(!more())return;
    if(!pair||tier||!base)continue;
    const {across,side,width}=pair;
    if(base.p!==across||side.width!==across.width||cap&&cap.p!==side)continue;
    const lanes=lanesFor(across,room);
    const total=base.count+(cap?.count??0);
    for(const p of items){
      const q=items.find(item=>item!==p)!;
      const a=lanesFor(p,room),b=lanesFor(q,room);
      if(a<2||a>8||b<2||b>8||a*p.width<span||b*q.width<span||
         p.length>side.length||a*p.width>width||q.width>side.width||q.length>side.length||
         p.boxes.length%a||q.boxes.length%b!==1)continue;
      const layers=p.boxes.length/a,other=fit(q.boxes.length,b);
      const n=Math.ceil(layers/fit(room.height,p.height)),m=Math.ceil(other/fit(room.height,q.height));
      if(!n||!m||n>8||m>8||layers%n||other%m||pair.layers%n)continue;
      const bridge=bridgeWall(pair,p,a,pair.layers/n,layers/n);
      if(bridge.peak>room.height)continue;
      const regular=wall(face(q,b,other/m));
      const high=Math.ceil(total/lanes);
      for(let h=high;h<=high+Math.min(4,Math.ceil(q.height/across.height));h++){
        if(!more())return;
        const low=total-(lanes-1)*h;
        if(low<1||low*across.height+q.height>room.height||h*across.height>room.height)continue;
        const row=face(across,lanes,h);
        row[0].levels=low;
        const extra=upright(q,row[0].y+across.width-q.width,1,low*across.height,low+1);
        const tail=wall([...row,extra]);
        const finished=cap?crown(tail,across,cap):tail;
        if(finished)yield [...Array<Wall>(n).fill(bridge),...Array<Wall>(m).fill(regular),finished];
      }
    }
  }
}

// Only tried after the first complete layout leaves a tight end. Keep
// a strict work budget and re-run all audits on every proposed move.
export function* sharedDeckWalls(stock:Stock[],room:Room,allow:Budget):Generator<PlacedBox[]> {
  const span=minSpan(room);
  const long=stock.filter(p=>p.length>=span).sort((a,b)=>a.length-b.length||a.width-b.width);
  const short=stock.filter(p=>p.length<span);
  if(long.length>3||(room.reserve??10)>TRANSPORT_WALL_VOID_REVIEW_MM-50)return;
  let tries=0;
  const more=()=>++tries<=4096&&allow();
  for(const {front,core,tails} of shoulders(long,room,more,false)){
    if(!more())return;
    if(!core.length||tails.length<2)continue;
    front.sort((a,b)=>a.width-b.width);
    const deck=capTogether(core[0],tails.sort((a,b)=>b.width-a.width),room);
    if(!deck)continue;
    for(const courses of pairedCourses(short,room,more)){
      if(!more())return;
      const tail=courses.pop()!;
      const order=[...front,...[deck,...courses].sort(byHeight),tail];
      const length=order.reduce((sum,w)=>sum+w.depth,0);
      if(length+Math.max(60,room.rear??0)>room.length||!continuous(order,room))continue;
      yield expand(order,room,length,true);
    }
  }
}
