import type {PackingResult,PlacedBox} from "./types";
import {forkReplay, forkStep, type SiteOptions} from "./manifest-site";
import {fieldPath} from "./manifest-site-field";

const EPS=1e-7;
export function forkSummary(p:PackingResult,order:string[],machine:SiteOptions){
  const rows=(["load","unload"] as const).flatMap(d=>forkReplay(p,order,d,machine));
  const count=(flag:"sweep"|"corridor"|"wall"|"tip"|"capacity"|"short"|"span")=>
    rows.filter(row=>row.issues.includes(flag)).length;
  return {
    moves:rows.length, flagged:rows.filter(row=>row.issues.length).length,
    corridor:count("corridor"),sweep:count("sweep"),wall:count("wall"),tip:count("tip"),
    capacity:count("capacity"),short:count("short"),span:count("span"),
    shiftMax:rows.reduce((m,r)=>Math.max(m,Math.abs(r.shift)),0),
    shiftTotal:rows.reduce((m,r)=>m+Math.abs(r.shift),0),
    sideMin:rows.reduce((m,r)=>Math.min(m,r.side),Infinity),
    deficit:rows.reduce((sum,r)=>sum+Math.max(0,-r.side),0),
    alerts:rows.reduce((sum,r)=>sum+r.issues.length,0),
  };
}
export type ForkSummary=ReturnType<typeof forkSummary>;

// A unit may require other units to be removed before it. Geometry and
// supports are hard precedence constraints. Vehicle conflicts are preference
// edges: a cycle stays visible as a failed replay, never as a clearance.
export function travelOrder(p:PackingResult, order:string[], machine:SiteOptions, locked:number){
  const boxes=p.placements;
  if(boxes.length>240)return;
  const ids=new Set(machine.palletIds);
  const stops=boxes.map(b=>p.delivery?.[b.productId]?.stop||Infinity);
  const hard=boxes.map(()=>[] as number[]);
  const soft=boxes.map(()=>[] as number[]);
  const byId=new Map(boxes.map((b,i)=>[b.id,i]));
  for(const [i,b] of boxes.entries()){
    for(const [j,a] of boxes.entries()){
      if(i===j || a.y+a.dy<=b.y+EPS || b.y+b.dy<=a.y+EPS)continue;
      const above=a.x+a.dx>b.x+EPS&&b.x+b.dx>a.x+EPS&&a.z>=b.z+b.dz-EPS;
      const front=a.x>=b.x+b.dx-EPS&&a.z+a.dz>b.z+EPS&&b.z+b.dz>a.z+EPS;
      if(above||front)hard[i].push(j);
    }
    if(machine.all||ids.has(b.productId)){
      soft[i]=forkStep(p,b,0,boxes.filter(a=>a!==b),machine.forklift).blocking.map(id=>byId.get(id)!);
    }
  }
  const index=order.map(id=>byId.get(id)!);
  const schedule=(loading:boolean)=>{
    const live=new Set(index);
    const actions:number[]=[];
    while(live.size>(loading?locked:0)){
      let chosen=-1,least=Infinity;
      // The loaded prefix remains in place throughout the suffix trial.
      const first=loading?0:Math.min(...Array.from(live,i=>stops[i]));
      for(const i of live){
        if((loading?i<locked:stops[i]!==first)||hard[i].some(j=>live.has(j)))continue;
        let hits=0;
        for(const j of soft[i])if(live.has(j))hits++;
        if(hits<least){chosen=i;least=hits;}
        if(!hits)break;
      }
      if(chosen<0)return;
      live.delete(chosen);
      actions.push(chosen);
    }
    return actions;
  };
  const removal=schedule(false),reverse=locked||stops.some(v=>v!==stops[0])?schedule(true):removal?.slice();
  if(!removal||!reverse)return;
  const placements=[...boxes.slice(0,locked),...reverse.reverse().map(i=>boxes[i])];
  const unload=removal.map(i=>boxes[i].id);
  if(!fieldPath({...p,placements},unload))return;
  return {placements,unload};
}

export type LaneColumn={base:PlacedBox;stack:PlacedBox[];fixed:boolean;pad:number};

// Retain each stack and its longitudinal neighbours. Try to move narrow
// pallets away from the door jambs, propagating changes through a whole
// row. Greedy orders differ because opposite rows can compete for slack.
export function* laneTrials(columns:LaneColumn[],lo:number,hi:number,gap:number,machine:SiteOptions){
  if(columns.length>100)return;
  const {forklift:f}=machine;
  const ids=new Set(machine.palletIds);
  const row=columns.slice().sort((a,b)=>a.base.y-b.base.y);
  const need=row.map(c=>c.fixed||(!machine.all&&!ids.has(c.base.productId))?0:
    Math.max(0,(Math.max(f.truckWidth,f.forkSpan)-c.base.dy)/2));
  const after=row.map(()=>[] as number[]),before=row.map(()=>[] as number[]);
  for(const [i,{base:b}] of row.entries()){
    for(let j=i+1;j<row.length;j++){
      const a=row[j].base;
      if(a.x+a.dx+gap>b.x+EPS&&b.x+b.dx+gap>a.x+EPS){
        after[i].push(j);before[j].push(i);
      }
    }
  }
  const lower=Math.max(lo,Math.min(...row.map(c=>c.base.y)));
  const upper=Math.min(hi,Math.max(...row.map(c=>c.base.y+c.base.dy)));
  const sequence=row.map((_,i)=>i);
  const inward=sequence.filter(i=>need[i]>0);
  for(const priority of [inward,inward.slice().reverse(),inward.slice().sort((a,b)=>need[a]-need[b])]){
    const min=row.map(c=>c.fixed?c.base.y:lower);
    const max=row.map(c=>c.fixed?c.base.y:upper-c.base.dy);
    const propagate=(low:number[],high:number[])=>{
      for(const i of sequence)for(const j of before[i])low[i]=Math.max(low[i],low[j]+row[j].base.dy+gap);
      for(let i=row.length-1;i>=0;i--)for(const j of after[i])high[i]=Math.min(high[i],high[j]-row[i].base.dy-gap);
      return low.every((v,i)=>v<=high[i]+EPS);
    };
    if(!propagate(min,max))continue;
    // For a forklift with verified side travel, try sharing the spare
    // width across the row instead of leaving one large shift at a wall.
    // Solve for the smallest common stroke using monotone Y constraints.
    if(f.sideShift&&priority===inward){
      let left=0,right=f.sideShift;
      let winner:number[]|undefined;
      for(let k=0;k<14;k++){
        const stroke=k?(left+right)/2:right;
        const low=min.slice(),high=max.slice();
        for(const i of priority){
          low[i]=Math.max(low[i],lo+need[i]-stroke);
          high[i]=Math.min(high[i],hi-row[i].base.dy-need[i]+stroke);
        }
        if(propagate(low,high)){
          right=stroke;
          winner=low.map((v,i)=>(v+high[i])/2);
        }else left=stroke;
      }
      const mid=winner;
      if(mid)yield row.flatMap((col,i)=>col.stack.map(b=>({...b,y:mid[i]+col.pad})));
    }
    for(const i of priority){
      const low=min.slice(),high=max.slice();
      low[i]=Math.max(low[i],lo+need[i]);
      high[i]=Math.min(high[i],hi-row[i].base.dy-need[i]);
      if(propagate(low,high))for(const j of sequence){min[j]=low[j];max[j]=high[j];}
    }
    for(const weight of [0,.5,1]){
      const boxes:PlacedBox[]=[];
      for(const [i,col] of row.entries()){
        const y=col.fixed?col.base.y:min[i]*(1-weight)+max[i]*weight;
        boxes.push(...col.stack.map(b=>({...b,y:y+col.pad})));
      }
      yield boxes;
    }
  }
}

type BeamState={y:number[];violations:number;deficit:number;waste:number;movement:number};

// Longitudinally overlapping columns compete for the same bands across
// the container. Retain a bounded set of alternative band assignments,
// including positions centred on the allowable truck travel envelope.
// This changes neither orientation, container membership nor supports.
export function* laneSearch(columns:LaneColumn[],lo:number,hi:number,gap:number,machine:SiteOptions){
  if(columns.length>60||columns.length<2||columns.some(c=>c.fixed))return;
  const {forklift:f}=machine;
  const ids=new Set(machine.palletIds);
  const truck=Math.max(f.truckWidth,f.forkSpan);
  for(const sign of [1,-1]){
    const start=(b:PlacedBox)=>sign===1?b.x:-b.x-b.dx;
    const row=columns.slice().sort((a,b)=>start(a.base)-start(b.base)||b.base.dy-a.base.dy);
    let beam:BeamState[]=[{y:[],violations:0,deficit:0,waste:0,movement:0}];
    const lower=Math.max(lo,Math.min(...row.map(c=>c.base.y)));
    const upper=Math.min(hi,Math.max(...row.map(c=>c.base.y+c.base.dy)));
    for(const [i,col] of row.entries()){
      const b=col.base,w=b.dy;
      const active:number[]=[];
      for(let j=0;j<i;j++)if(start(row[j].base)+row[j].base.dx+gap>start(b)+EPS)active.push(j);
      const min=lower,max=upper-w;
      const need=machine.all||ids.has(b.productId)?Math.max(0,(truck-w)/2):0;
      const left=lo+need,right=hi-w-need;
      const unique=new Map<string,BeamState>();
      for(const state of beam){
        const occupied=active.slice().sort((j,k)=>state.y[j]-state.y[k]);
        let low=min;
        for(const j of [...occupied,-1]){
          const high=j===-1?max:state.y[j]-w-gap;
          if(low<=high+EPS){
            const choices=new Set([low,high]);
            if(left>low&&left<high)choices.add(left);
            if(right>low&&right<high)choices.add(right);
            for(const at of choices){
              const deficit=Math.max(0,left-at,at-right);
              const violations=state.violations+Number(deficit>EPS);
              const y=[...state.y,at];
              const key=active.map(k=>state.y[k]).join(",")+":"+at;
              const waste=Math.min(high-at,at-low);
              const next={y,violations,deficit:state.deficit+deficit,waste,movement:state.movement+Math.abs(at-b.y)};
              const prev=unique.get(key);
              if(!prev||compare(next,prev)<0)unique.set(key,next);
            }
          }
          if(j!==-1)low=state.y[j]+row[j].base.dy+gap;
        }
      }
      beam=[...unique.values()].sort(compare).slice(0,96);
      if(!beam.length)break;
    }
    for(const state of beam.slice(0,4)){
      yield row.flatMap((col,i)=>col.stack.map(b=>({...b,y:state.y[i]+col.pad})));
    }
  }
}
function compare(a:BeamState,b:BeamState){
  return a.violations-b.violations||a.deficit-b.deficit||a.waste-b.waste||a.movement-b.movement;
}

// Compact the assigned lanes without passing another unit in that lane.
// Physical sizes come from measured, padded columns, never nominal cartons.
export function compactLanes(boxes:PlacedBox[],columns:LaneColumn[],gap:number){
  const coords=new Map(boxes.map(b=>[b.id,b]));
  const left=Math.min(...columns.map(c=>c.base.x));
  const placed:PlacedBox[]=[];
  const result:PlacedBox[]=[];
  for(const c of columns.slice().sort((a,b)=>a.base.x-b.base.x)){
    const b=c.base;
    const y=coords.get(b.id)!.y-c.pad;
    let x=left;
    for(const other of placed){
      if(other.y+other.dy+gap>y+EPS&&other.y<y+b.dy+gap-EPS)
        x=Math.max(x,other.x+other.dx+gap);
    }
    if(c.fixed)x=b.x;
    placed.push({...b,x,y});
    result.push(...c.stack.map(unit=>({...unit,x:x+c.pad,y:y+c.pad})));
  }
  return result;
}

// Try exchanges between adjacent rows. A bounded, deterministic local
// search can recover door space unavailable to a fixed depth assignment.
// Final checks still re-import every shortlisted result into the solver.
export function* deckSearch(columns:LaneColumn[],lo:number,hi:number,gap:number,machine:SiteOptions){
  const n=columns.length;
  if(n<3||n>42||columns.some(c=>c.fixed))return;
  const {forklift:f}=machine;
  const ids=new Set(machine.palletIds);
  const truck=Math.max(f.truckWidth,f.forkSpan);
  const deck=columns.map(({base:b})=>b);
  const xmin=Math.min(...deck.map(b=>b.x)),xmax=Math.max(...deck.map(b=>b.x+b.dx));
  const ymin=Math.min(...deck.map(b=>b.y)),ymax=Math.max(...deck.map(b=>b.y+b.dy));
  const need=deck.map(b=>machine.all||ids.has(b.productId)?Math.max(0,(truck-b.dy)/2):0);
  if(!need.some(Boolean))return;
  const wx=new Float64Array(n),wy=new Float64Array(n);
  let seed=1;
  const pick=(max:number)=>{
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return Math.floor(seed*max/4294967296);
  };
  type Candidate={penalty:number;door:number;loss:number;x:number[];y:number[]};
  const winners:Candidate[]=[];
  const compare=(a:Candidate,b:Candidate)=>a.penalty-b.penalty||b.door-a.door||a.loss-b.loss;
  let best=Infinity,base=deck.map((_,i)=>i);
  for(let round=0;round<1000;round++){
    if(round%125===0){
      best=Infinity;
      const k=(round/125)%4;
      const key=(b:PlacedBox)=>k===0?b.x:k===1?-b.dx*b.dy:k===2?-b.dx:-b.dy;
      base.sort((a,b)=>key(deck[a])-key(deck[b])||deck[a].y-deck[b].y);
    }
    const order=base.slice();
    for(let swap=round%125===0?0:1+pick(3);swap>0;swap--){
      const i=pick(n),j=pick(n);
      [order[i],order[j]]=[order[j],order[i]];
    }
    let end=xmin,penalty=0,loss=0;
    const mirror=round%250>=125;
    for(let k=0;k<n;k++){
      const i=order[k],b=deck[i];
      let x=Infinity,y=0,minimum=Infinity;
      // For a given band, place the column against the skyline. Prefer
      // leaving unoccupied strips along the edge for the loose cartons.
      for(let edge=-3;edge<k;edge++){
        const side=edge===-3?b.y:edge===-2?(mirror?ymax-b.dy:ymin):
          edge===-1?(mirror?hi-b.dy-need[i]:lo+need[i]):
          mirror?wy[order[edge]]-gap-b.dy:wy[order[edge]]+deck[order[edge]].dy+gap;
        if(side<ymin-EPS||side>ymax-b.dy+EPS)continue;
        let depth=xmin;
        for(let j=0;j<k;j++){
          const p=order[j],other=deck[p];
          if(wy[p]+other.dy+gap>side+EPS&&wy[p]<side+b.dy+gap-EPS)
            depth=Math.max(depth,wx[p]+other.dx+gap);
        }
        const missing=Math.max(0,lo+need[i]-side,side+b.dy+need[i]-hi);
        const value=depth+(missing>EPS?Math.min(260,missing*2)*(Math.floor(round/125)%4)/3:0);
        if(value<minimum){minimum=value;x=depth;y=side;}
      }
      wx[i]=x;wy[i]=y;
      end=Math.max(end,x+b.dx);
      const deficit=Math.max(0,lo+need[i]-y,y+b.dy+need[i]-hi);
      if(deficit>EPS)penalty++;
      loss+=deficit;
    }
    const grade=Math.max(end-xmax,0)*20+penalty*300+loss+end*.15;
    if(grade<=best){base=order;best=grade;}
    if(end>xmax+EPS)continue;
    const item={penalty,door:xmax-end,loss,x:Array.from(wx),y:Array.from(wy)};
    if(winners.some(a=>compare(a,item)===0))continue;
    winners.push(item);
    winners.sort(compare);
    if(winners.length>5)winners.pop();
  }
  for(const best of winners)yield columns.flatMap(({stack,pad},i)=>stack.map(b=>({...b,x:best.x[i]+pad,y:best.y[i]+pad})));
}

// Sequence pairs encode one separation direction for every pair of stacks.
// Compact those precedences in X and Y separately. A narrow pallet can move
// to the centre while loose cartons take the edges of a row. Candidate walls
// guide the search only; the full vehicle replay decides which plan wins.
export function* sequenceTrials(columns:LaneColumn[],lo:number,hi:number,gap:number,machine:SiteOptions,
  polish?:{start:number;end:number;preferred:number;refine?:boolean;aisle?:{lower:number;upper:number}}){
  const n=columns.length;
  if(n<3||n>42||columns.some(c=>c.fixed))return;
  const deck=columns.map(c=>c.base),ids=new Set(machine.palletIds);
  const truck=Math.max(machine.forklift.truckWidth,machine.forklift.forkSpan);
  const need=Float64Array.from(deck,b=>machine.all||ids.has(b.productId)?Math.max(0,(truck-b.dy)/2):0);
  if(!need.some(Boolean))return;
  const xmin=polish?.start??Math.min(...deck.map(b=>b.x)),xmax=polish?.end??Math.max(...deck.map(b=>b.x+b.dx));
  const aisle=polish?.aisle;
  const ymin=aisle?.lower??Math.min(...deck.map(b=>b.y)),ymax=aisle?.upper??Math.max(...deck.map(b=>b.y+b.dy));
  const dx=Float64Array.from(deck,b=>b.dx+gap),dy=Float64Array.from(deck,b=>b.dy+gap);
  const length=Float64Array.from(deck,b=>b.dx),width=Float64Array.from(deck,b=>b.dy);
  // For a diagonal pair both axes separate, so the two orders can break
  // ties independently. Partial orders retain the other pairs exactly.
  function order(sign:number){
    const indices=deck.map((_,i)=>i);
    const before=deck.map((b,i)=>indices.filter(j=>{
      if(i===j)return false;
      const a=deck[j],right=b.x+dx[i]<=a.x+EPS;
      const below=a.y+dy[j]<=b.y+EPS,above=b.y+dy[i]<=a.y+EPS;
      return !right&&!(sign===1?above:below);
    }));
    const result:number[]=[],used=new Set<number>();
    indices.sort((i,j)=>deck[i].x-deck[j].x||sign*(deck[i].y-deck[j].y));
    while(result.length<n){
      const next=indices.find(i=>!used.has(i)&&before[i].every(j=>used.has(j)));
      if(next===undefined)return;
      used.add(next);result.push(next);
    }
    return result;
  }
  const pos=order(1),neg=order(-1);
  if(!pos||!neg)return;
  // Stable across repeated trials and worker restarts.
  let seed=polish?2:47;
  const pick=(max:number)=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return Math.floor(seed*max/4294967296);};
  const rank=new Int8Array(n),x=new Float64Array(n),y=new Float64Array(n),limit=new Float64Array(n);
  let p=pos,m=neg,cost=Infinity;
  type Winner={wall:number;depth:number;loss:number;x:number[];y:number[]};
  const winners:Winner[]=[];
  const target=polish?.preferred??xmax;
  const compare=(a:Winner,b:Winner)=>Number(a.depth>target+EPS)-Number(b.depth>target+EPS)||
    a.wall-b.wall||a.depth-b.depth||a.loss-b.loss;
  // Restart with different penalties for temporarily stepping outside the
  // original envelope. No such intermediate state is ever returned.
  // A last, shorter neighbourhood search starts from the accepted layout.
  // Compare low-temperature moves with two wider perturbations using
  // the same seed so a difficult aisle is not stuck at one local optimum.
  const refine=polish?.refine;
  // A final pass may use the original transverse envelope. Penalise
  // missed truck lanes before residual length, keeping all hard margins.
  const temperatures=aisle?[110,70,90]:[40,120,95];
  const penalties=refine?[1,.5,1.5]:polish?[1,3,.5,1.5]:[15,3,120,8,4,35];
  const block=refine?Math.min(11000,Math.floor(6e6/(n*n))):polish?Math.min(15000,Math.floor(12e6/(n*n))):1000;
  const cycle=block*penalties.length;
  for(let round=0;round<cycle*(aisle||polish&&!refine?2:1);round++){
    if(round===cycle)seed=3;
    const reset=round%block===0;
    const stage=Math.floor(round/block)%penalties.length;
    if(refine&&reset)seed=aisle?(round<cycle?25:150)+stage:stage?4:2;
    if(reset){p=pos;m=neg;cost=Infinity;}
    const a=p.slice(),b=m.slice();
    if(!reset){
      const source=pick(2)?a:b;
      const j=pick(n),k=pick(3)?Math.max(0,Math.min(n-1,j+pick(7)-3)):pick(n);
      if(j===k)continue;
      const which=pick(5);
      if(which===0||which===1){
        const other=source===a?b:a,l=other.indexOf(source[j]),r=other.indexOf(source[k]);
        [other[l],other[r]]=[other[r],other[l]];
      }
      if(which===2)source.splice(k,0,...source.splice(j,1));
      else [source[j],source[k]]=[source[k],source[j]];
    }
    for(let k=0;k<n;k++)rank[b[k]]=k;
    // Reversed pairs stack across the width. Propagate the farthest
    // admissible side position backwards before assigning coordinates.
    let excess=0;
    for(let k=n-1;k>=0;k--){
      const i=a[k];
      let top=ymax-width[i];
      for(let h=k+1;h<n;h++){
        const j=a[h];
        if(rank[i]>rank[j])top=Math.min(top,limit[j]-dy[i]);
      }
      excess=Math.max(excess,ymin-top);
      limit[i]=top;
    }
    // Pairs in the same order advance along the container. X compaction
    // and the Y limits both use padded, measured floor footprints.
    let depth=xmin,wall=0,loss=0;
    for(let k=0;k<n;k++){
      const i=a[k];
      let left=xmin,bottom=ymin;
      for(let h=0;h<k;h++){
        const j=a[h];
        if(rank[i]>rank[j])left=Math.max(left,x[j]+dx[j]);
        else bottom=Math.max(bottom,y[j]+dy[j]);
      }
      x[i]=left;
      depth=Math.max(depth,left+length[i]);
      y[i]=Math.max(bottom,Math.min(limit[i],lo+need[i]));
      const miss=Math.max(0,lo+need[i]-y[i],y[i]+width[i]+need[i]-hi);
      if(miss>EPS)wall++;
      loss+=miss;
    }
    const weight=penalties[stage];
    const grade=Math.max(0,depth-xmax)*weight+excess*weight*3+
      (aisle?wall*(round<cycle?200:300)+loss*.5+depth*.04:wall*(polish?50:320)+loss+depth*(polish ? .1 : .28));
    // Cooling allows temporary uphill moves out of local optima. Output
    // still must fit both axes and pass every physical and access check.
    const heat=refine?temperatures[stage]:100;
    const accept=grade<=cost||(polish&&pick(1e6)*1e-6<Math.exp((cost-grade)/(weight*heat*(1-round%block/block)**3+1)));
    if(accept){cost=grade;p=a;m=b;}
    if(excess>EPS||depth>xmax+EPS)continue;
    if(winners.some(s=>s.wall===wall&&s.depth===depth&&s.loss===loss))continue;
    const last=winners[7];
    if(last&&(polish?compare(last,{wall,depth,loss,x:last.x,y:last.y})<=0:
      last.wall<wall||last.wall===wall&&last.depth<depth))continue;
    winners.push({wall,depth,loss,x:Array.from(x),y:Array.from(y)});
    winners.sort(compare);
    if(winners.length>8)winners.pop();
  }
  for(const w of winners)yield columns.flatMap(({stack,pad},i)=>stack.map(b=>({...b,x:w.x[i]+pad,y:w.y[i]+pad})));
}
