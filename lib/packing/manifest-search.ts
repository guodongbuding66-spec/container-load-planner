import type {ContainerSpec,PlacedBox,ProductInput} from "./types";

export type Demand={product:ProductInput;units:number};
export type Bundle={id:number;lines:Demand[];stop:number;cartons:number;kit?:string;sets:number};
type Strip={left:number;right:number;end:number};
type Bin={
  lanes:Strip[]; weight:number; boxes:PlacedBox[]; tops:Map<string,PlacedBox>;
  bundles:Bundle[]; placedArea:number;
};
export type RawLoad={bundles:Bundle[];boxes:PlacedBox[];container:ContainerSpec;area:number};
export type Trial={loads:RawLoad[];unplaced:Bundle[];moved:number};
const area=(p:ProductInput)=>p.length*p.width;
const scores=[
  area,
  (p:ProductInput)=>Math.max(p.length,p.width),
  (p:ProductInput)=>p.height*area(p),
  (p:ProductInput)=>Math.min(p.length,p.width),
  (p:ProductInput)=>p.weight,
  (p:ProductInput)=>p.cargoType==="pallet"?area(p)+1e10:area(p)
];

export function stackLimit(p:ProductInput & {declaredStacking?:boolean},c:ContainerSpec,gap:number){
  if(p.declaredStacking&&p.stackable&&!p.bottomOnly&&p.maxTopLoadKg===undefined&&p.weight>0){
    return Math.max(1,Math.min(p.maxStackLayers,Math.floor((Math.min(c.height,c.doorHeight)-gap)/p.height)));
  }
  if(!p.stackable||p.bottomOnly||!p.maxTopLoadKg||p.maxStackLayers<=1||p.weight<=0)return 1;
  const supported=p.maxTopLoadKg/p.weight;
  return Math.max(1,Math.min(p.maxStackLayers,Math.floor((Math.min(c.height,c.doorHeight)-gap)/p.height),
    Math.floor(supported+Number.EPSILON*supported)+1));
}

// Each lane grows only toward the doors. A stack always contains the same
// physical unit from the same row, with full contact and no rotation change.
function place(bin:Bin,p:ProductInput,c:ContainerSpec,g:number,pass:number,index:number){
  const length=c.length-2*g,width=Math.min(c.width,c.doorWidth)-2*g,left=(c.width-Math.min(c.width,c.doorWidth))/2;
  if(p.height>Math.min(c.height,c.doorHeight)-g||bin.weight+p.weight>c.maxWeight||bin.boxes.length>=240)return false;
  const base={id:"m-"+index+"-"+bin.boxes.length,sku:p.sku,name:p.name,color:p.color,productId:p.id,
    weight:p.weight,dz:p.height};
  const top=bin.tops.get(p.id);
  if(top&&top.layer<stackLimit(p,c,g)){
    const b={...top,...base,z:top.z+top.dz,layer:top.layer+1};
    bin.boxes.push(b);bin.tops.set(p.id,b);bin.weight+=p.weight;
    return true;
  }
  let best:{x:number;y:number;dx:number;dy:number;orientation:string;rank:number}|undefined;
  for(const orientation of ["LWH","WLH"]){
    const [dx,dy]=orientation==="LWH"?[p.length,p.width]:[p.width,p.length];
    if(dx>length||dy>width)continue;
    if(p.allowedOrientations&&!p.allowedOrientations.some(o=>o===orientation))continue;
    if(p.rotationPolicy==="fixed"&&orientation!=="LWH")continue;
    const starts=new Set(bin.lanes.flatMap(r=>[r.left,r.right-dy]));
    for(const y of starts){
      if(y<0||y+dy>width)continue;
      const active=bin.lanes.filter(r=>r.left<y+dy&&r.right>y);
      const x=Math.max(...active.map(r=>r.end));
      if(x+dx>length)continue;
      const lost=active.reduce((a,r)=>a+(x-r.end)*(Math.min(r.right,y+dy)-Math.max(r.left,y)),0);
      const near=Math.min(...active.map(r=>r.left)),far=Math.max(...active.map(r=>r.right));
      const gap=far-near-dy;
      const style=Math.floor(pass/scores.length)%4;
      const rank=x+lost/dy*(style===2?4:2)+dx*[.15,0,.45,.1][style]+y*.0001+
        (style===3&&gap>0&&gap<260?gap*2:0);
      if(!best||rank<best.rank)best={x,y,dx,dy,orientation,rank};
    }
  }
  if(!best)return false;
  const {x,y,dx,dy,orientation}=best;
  const b={...base,x,y:y+left,z:0,dx,dy,orientation,layer:1};
  bin.boxes.push(b);bin.tops.set(p.id,b);bin.weight+=p.weight;bin.placedArea+=dx*dy;
  bin.lanes=bin.lanes.flatMap(r=>{
    if(r.right<=y||r.left>=y+dy)return [r];
    const keep:Strip[]=[];
    if(r.left<y)keep.push({...r,right:y});
    if(r.right>y+dy)keep.push({...r,left:y+dy});
    return keep;
  });
  bin.lanes.push({left:y,right:y+dy,end:x+dx});
  return true;
}

function centre(bin:Bin,c:ContainerSpec,g:number){
  for(const axis of ["x","y"] as const){
    const size=axis==="x"?"dx":"dy",min=axis==="x"?0:Math.max(0,(c.width-c.doorWidth)/2);
    const span=(axis==="x"?c.length:Math.min(c.doorWidth,c.width))-2*g;
    const hi=Math.max(...bin.boxes.map(p=>p[axis]+p[size]));
    const low=Math.min(...bin.boxes.map(p=>p[axis]));
    const moment=bin.boxes.reduce((s,p)=>s+p.weight*(p[axis]+p[size]/2),0)/bin.weight;
    const move=Math.min(min+span-hi,Math.max(min-low,Math.round(min+span/2-moment)));
    for(const p of bin.boxes)p[axis]+=move;
  }
}

// All members of a kit are reserved in one transaction. A failed reservation
// rolls back the occupied strips, stacks, payload and every physical unit.
function packOne(input:Bundle[],c:ContainerSpec,g:number,pass:number,index:number,requireAll=false,transverse=0):RawLoad|undefined{
  const score=scores[pass%scores.length];
  const value=(b:Bundle)=>b.lines.reduce((n,l)=>n+score(l.product)*(pass%2?l.units:1),0);
  const sorted=[...input].sort((a,b)=>(b.stop||1000)-(a.stop||1000)||value(b)-value(a)||a.id-b.id);
  const bin:Bin={lanes:[{left:0,right:Math.min(c.doorWidth,c.width)-2*g,end:0}],weight:0,boxes:[],tops:new Map(),bundles:[],placedArea:0};
  let lastFailure:string|undefined;
  // Repack the full reserved subset in physical order, even if large
  // components of a kit no longer sit immediately beside its small parts.
  const sequence=requireAll?sorted.flatMap(b=>b.lines.map(line=>({...b,lines:[line]})))
    .sort((a,b)=>(b.stop||1000)-(a.stop||1000)||score(b.lines[0].product)-score(a.lines[0].product)):sorted;
  if(requireAll&&transverse){
    // Try a compact transverse row before the dense cargo at the same stop.
    // Narrow the allowed orientation on a local copy for this trial alone.
    const front:Bundle[]=[];
    const eligible=sequence.filter(b=>crosswise(b.lines[0].product,c,g))
      .sort((a,b)=>b.lines[0].product.width-a.lines[0].product.width);
    for(const b of eligible){
      if(!transverse)break;
      const line=b.lines[0],units=Math.min(transverse,line.units);
      const product:ProductInput={...line.product,allowedOrientations:["WLH"]};
      front.push({...b,lines:[{product,units}]});
      b.lines=[{...line,units:line.units-units}];
      transverse-=units;
    }
    sequence.unshift(...front);
    sequence.sort((a,b)=>(b.stop||1000)-(a.stop||1000));
  }else if(requireAll&&pass>=48&&sequence.length>1){
    // Mix individual handling units within each stop. Reservations have already
    // been fixed, so this cannot move part of a kit to a different vehicle.
    const units=sequence.flatMap(b=>Array.from({length:b.lines[0].units},()=>({...b,lines:[{...b.lines[0],units:1}]})));
    let seed=pass*31+index;
    for(let i=units.length-1;i>0;i--){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const other=seed%(i+1);
      [units[i],units[other]]=[units[other],units[i]];
    }
    sequence.splice(0,sequence.length,...units);
    sequence.sort((a,b)=>(b.stop||1000)-(a.stop||1000));
  }else if(requireAll&&pass>=24&&sequence.length>1){
    // Vary which load starts at the nose, without disturbing stop priority.
    const shift=1+(Math.floor((pass-24)/6)%(sequence.length-1));
    sequence.push(...sequence.splice(0,shift));
    sequence.sort((a,b)=>(b.stop||1000)-(a.stop||1000));
  }
  for(const bundle of sequence){
    if(requireAll&&!bundle.lines[0].units)continue;
    if(bin.boxes.length===240){if(requireAll)return;break;}
    const single=bundle.lines.length===1&&bundle.lines[0].units===1;
    if(!requireAll&&single&&lastFailure===bundle.lines[0].product.id)continue;
    const lines=single?bundle.lines:[...bundle.lines].sort((a,b)=>score(b.product)-score(a.product));
    const n=bin.boxes.length;
    const snapshot=single?undefined:{lanes:bin.lanes,tops:new Map(bin.tops),weight:bin.weight,placedArea:bin.placedArea};
    let ok=true;
    outer: for(const {product,units} of lines){
      for(let k=0;k<units;k++){
        if(!place(bin,product,c,g,pass,index)){ok=false;break outer;}
      }
    }
    if(ok){bin.bundles.push(bundle);lastFailure=undefined;}
    else{
      if(requireAll)return;
      if(snapshot){Object.assign(bin,snapshot);bin.boxes.length=n;}
      lastFailure=single?lines[0].product.id:undefined;
    }
  }
  if(!bin.boxes.length)return;
  centre(bin,c,g);
  return {bundles:requireAll?input:bin.bundles,boxes:bin.boxes,container:c,area:bin.placedArea};
}

function crosswise(p:ProductInput,c:ContainerSpec,g:number){
  const width=Math.min(c.width,c.doorWidth)-2*g;
  return p.length>=.94*width&&p.length<=width&&p.width<.22*width&&stackLimit(p,c,g)===1&&
    p.rotationPolicy!=="fixed"&&(!p.allowedOrientations||p.allowedOrientations.includes("WLH"));
}

function groupedBin(input:Bundle[],c:ContainerSpec,g:number,pass:number,index:number,priorityMap?:Map<Bundle,number>){
  const score=scores[pass%scores.length];
  const capacity=(c.length-g*2)*(Math.min(c.width,c.doorWidth)-g*2);
  const estimate=(b:Bundle)=>b.lines.reduce((v,l)=>v+l.units*area(l.product)/stackLimit(l.product,c,g),0);
  // With a hard fleet cap the longest or heaviest pallet need not carry the
  // most cartons. Rank whole kits per unit of deck space, then actually fit
  // their members in stop order. Fractions here are a lower bound only.
  const priority=pass>=24;
  const weight=(b:Bundle)=>priority?b.cartons/estimate(b):b.lines.reduce((v,l)=>v+l.units*score(l.product),0);
  const order=priorityMap??new Map(input.map(b=>[b,weight(b)]));
  const ordered=input.slice().sort((a,b)=>order.get(b)!-order.get(a)!);
  let used=0;
  let selected:RawLoad|undefined;
  const failed=new Set<string>();
  for(const bundle of ordered){
    const add=estimate(bundle);
    if(add+used>capacity)continue;
    const signature=JSON.stringify([bundle.stop,bundle.lines.map(l=>[l.product.id,l.units])]);
    if(failed.has(signature))continue;
    const rows=[...(selected?.bundles??[]),bundle];
    const next:RawLoad|undefined=packOne(rows,c,g,pass%24,index,true);
    if(next){selected=next;used+=add;failed.clear();}
    else failed.add(signature);
  }
  return selected;
}

export function trial(input:Bundle[],container:ContainerSpec,g:number,pass:number,limit:number):Trial{
  let rest=input;
  const loads:RawLoad[]=[];
  while(rest.length&&loads.length<limit){
    const load=pass>=24 ? groupedBin(rest,container,g,pass-24,loads.length+1) :
      packOne(rest,container,g,pass,loads.length+1);
    if(!load)break;
    loads.push(load);
    const used=new Set(load.bundles);
    rest=rest.filter(b=>!used.has(b));
  }
  return {loads,unplaced:rest,moved:0};
}

/** If an otherwise empty vehicle failed to admit a complete kit, try its
 * individual handling units in a different order. The admission remains
 * atomic. Retain the original bundle quantities and any stop constraints. */
export function recoverKits(source:Trial,c:ContainerSpec,g:number,limit:number):Trial{
  if(!source.unplaced.length||source.loads.length>=limit)return source;
  const loads=source.loads.slice(),unplaced:Bundle[]=[];
  let budget=256;
  for(const b of source.unplaced){
    let load:RawLoad|undefined;
    const units=b.lines.reduce((sum,line)=>sum+line.units,0);
    if(units>=2&&units<=240&&loads.length<limit){
      for(let pass=48;pass<144&&budget>0&&!load;pass++,budget--)
        load=packOne([b],c,g,pass,loads.length+1,true);
    }
    if(load)loads.push(load);
    else unplaced.push(b);
  }
  return {...source,loads,unplaced};
}

function repackAll(bundles:Bundle[],c:ContainerSpec,g:number,index:number){
  if(bundles.reduce((s,b)=>s+b.lines.reduce((n,l)=>n+l.units,0),0)>240)return;
  for(const pass of [0,1,3,4,7,14,18]){
    const found=packOne(bundles,c,g,pass,index,true);
    if(found)return found;
  }
}

/** Compare complete physical layouts at each dispatch, so an awkward set
 * need not become the last vehicle's problem. The shuffle varies admission
 * priority only. Physical placement always honours the delivery sequence. */
export function denseTrial(input:Bundle[],c:ContainerSpec,g:number,limit:number,small?:ContainerSpec):Trial{
  const capacity=(c.length-2*g)*(Math.min(c.width,c.doorWidth)-2*g);
  const info=new Map(input.map(b=>{
    const deck=b.lines.reduce((v,l)=>v+l.units*area(l.product)/stackLimit(l.product,c,g),0);
    const volume=b.lines.reduce((v,l)=>v+l.units*area(l.product)*l.product.height,0);
    const mass=b.lines.reduce((v,l)=>v+l.units*l.product.weight,0);
    const length=Math.max(...b.lines.map(l=>l.product.length));
    return [b,[deck,volume,mass,length,deck*(b.kit?1:7),deck*(b.kit?1:3),deck,deck]];
  }));
  const deck=(b:Bundle)=>info.get(b)![0];
  let seed=123;
  const random=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  let rest=input;
  const loads:RawLoad[]=[];
  while(rest.length&&loads.length<limit){
    const index=loads.length+1;
    let best:RawLoad|undefined,bestScore=0;
    const needed=rest.reduce((n,b)=>n+deck(b),0);
    if(needed<=capacity){
      best=small?repackAll(rest,small,g,index):undefined;
      best??=repackAll(rest,c,g,index);
    }
    if(!best)for(let pass=0;pass<18;pass++){
      const draw=(pass*7)%40;
      const priority=new Map(rest.map(b=>[b,info.get(b)![draw%8]*(draw<8?1:random()+.3)]));
      const fitted=groupedBin(rest,c,g,pass,index,priority);
      if(!fitted)continue;
      const awkward=fitted.bundles.some(b=>deck(b)>.7*capacity);
      const rank=fitted.area+(awkward ? .3*capacity : 0);
      if(rank>bestScore){best=fitted;bestScore=rank;}
      if(best?.bundles.length===rest.length)break;
    }
    if(!best)break;
    loads.push(best);
    const used=new Set(best.bundles);
    rest=rest.filter(b=>!used.has(b));
  }
  return {loads,unplaced:rest,moved:0};
}

/** Try actual relocations and rebuild both affected bins. No accounting-only
 * subtraction and no splitting of a bundle to make the last vehicle vanish. */
export function compactTail(source:Trial,g:number,small?:ContainerSpec):Trial{
  const loads=source.loads.slice();
  let moved=0,budget=45;
  while(loads.length>1&&budget>0){
    const i=loads.length-1,tail=loads[i];
    if(tail.bundles.length>80)break;
    const rest=tail.bundles.slice();
    const previous=loads.slice(0,i);
    const order=previous.map((l,k)=>({k,area:l.area})).sort((a,b)=>a.area-b.area);
    for(const item of tail.bundles){
      if(!budget)break;
      for(const {k} of order){
        if(!budget)break;
        budget--;
        const full=repackAll([...previous[k].bundles,item],previous[k].container,g,k+1);
        if(!full)continue;
        previous[k]=full;rest.splice(rest.indexOf(item),1);break;
      }
    }
    // A partial move is worthwhile if it unlocks a smaller vehicle. Rebuild
    // the residual load and commit the entire change as a single transaction.
    if(rest.length){
      if(small&&small.id!==tail.container.id&&!source.unplaced.length&&rest.length!==tail.bundles.length){
        const fitted=repackAll(rest,small,g,i+1);
        if(fitted){
          moved+=tail.boxes.length-fitted.boxes.length;
          loads.splice(0,loads.length,...previous,fitted);
        }
      }
      break;
    }
    moved+=tail.boxes.length;
    loads.splice(0,loads.length,...previous);
  }
  if(small&&loads.length&&!source.unplaced.length){
    const i=loads.length-1;
    const fitted=repackAll(loads[i].bundles,small,g,i+1);
    if(fitted)loads[i]=fitted;
  }
  return {loads,unplaced:source.unplaced,moved};
}

function exchangeGroups(bundles:Bundle[]){
  const seen=new Set<string>();
  const groups:Bundle[][]=[];
  const signatures=bundles.map(b=>JSON.stringify([b.stop,b.lines.map(l=>[l.product.id,l.units])]));
  for(const [i,b] of bundles.entries()){
    for(let j=i;j<bundles.length;j++){
      const key=i===j?signatures[i]:JSON.stringify([signatures[i],signatures[j]].sort());
      if(seen.has(key))continue;
      seen.add(key);
      groups.push(i===j?[b]:[b,bundles[j]]);
    }
  }
  return groups;
}

// With a hard dispatch cap a small reservation can strand useful floor space.
// Exchange at most one onboard group for up to two waiting groups, accepting
// only fully repacked gains with no loss of complete sets or carton count.
export function refillPartial(source:Trial,g:number):Trial{
  let rest=source.unplaced,budget=64;
  const loads=source.loads.slice();
  for(const [index,load] of loads.entries()){
    if(!budget||!rest.length)break;
    const c=load.container,capacity=(c.length-2*g)*(Math.min(c.width,c.doorWidth)-2*g);
    const groups=exchangeGroups(rest).map(add=>({add,
      cartons:add.reduce((s,b)=>s+b.cartons,0),sets:add.reduce((s,b)=>s+b.sets,0)}));
    const unique=new Map(load.bundles.map(b=>[JSON.stringify(b.lines.map(l=>[l.product.id,l.units])),b]));
    const choices:{remove?:Bundle;add:Bundle[];gain:number;kits:number}[]=[];
    const areaNeeded=(b:Bundle)=>b.lines.reduce((n,l)=>n+area(l.product)*l.units/stackLimit(l.product,c,g),0);
    for(const remove of [undefined,...unique.values()]){
      const used=load.bundles.reduce((n,b)=>n+(b===remove?0:areaNeeded(b)),0);
      for(const {add,cartons,sets} of groups){
        const gain=cartons-(remove?.cartons??0),kits=sets-(remove?.sets??0);
        if(gain<0||kits<0||(!gain&&!kits))continue;
        if(add.reduce((n,b)=>n+areaNeeded(b),used)>capacity)continue;
        choices.push({remove,add,gain,kits});
      }
    }
    choices.sort((a,b)=>b.gain-a.gain||b.kits-a.kits);
    for(const {remove,add} of choices){
      if(!budget)break;
      budget--;
      const fitted=repackAll(load.bundles.filter(b=>b!==remove).concat(add),c,g,index+1);
      if(!fitted)continue;
      loads[index]=fitted;
      rest=rest.filter(b=>!add.includes(b)).concat(remove?[remove]:[]);
      break;
    }
  }
  return {...source,loads,unplaced:rest};
}

/** Swap at most two complete reservations each way. A floor full of thin
 * parts can have poor volume fill. Keep the weakest floor and the tail's
 * floor coverage, and improve the weaker of the two volume utilizations. */
export function improveTail(source:Trial,g:number):Trial{
  const last=source.loads.length-1,tail=source.loads[last];
  if(source.unplaced.length||last<1||last>15||tail.bundles.length>24)return source;
  const capacity=(c:ContainerSpec)=>(c.length-2*g)*(c.width-2*g);
  const height=(c:ContainerSpec)=>c.height-g;
  const volume=(rows:Bundle[])=>rows.reduce((s,b)=>s+b.lines.reduce((v,l)=>
    v+l.units*area(l.product)*l.product.height,0),0);
  const fill=(load:RawLoad)=>load.area/capacity(load.container);
  const minFill=Math.min(...source.loads.map(fill));
  const oldVolume=volume(tail.bundles)/(capacity(tail.container)*height(tail.container));
  const groups=exchangeGroups(tail.bundles);
  const swaps:{i:number;from:Bundle[];to:Bundle[];score:number}[]=[];
  const replace=(items:Bundle[],from:Bundle[],to:Bundle[])=>items.filter(b=>!from.includes(b)).concat(to);
  const deck=(rows:Bundle[],c:ContainerSpec)=>{
    const counts=new Map<ProductInput,number>();
    for(const b of rows)for(const {product,units} of b.lines)counts.set(product,(counts.get(product)??0)+units);
    let n=0;
    for(const [p,units] of counts)n+=area(p)*Math.ceil(units/stackLimit(p,c,g));
    return n/capacity(c);
  };
  for(let i=0;i<last;i++){
    const load=source.loads[i];
    if(load.bundles.length>24)continue;
    const donor=volume(load.bundles),receiver=volume(tail.bundles);
    const donorCapacity=capacity(load.container)*height(load.container);
    const tailCapacity=capacity(tail.container)*height(tail.container);
    if(donor/donorCapacity<=oldVolume)continue;
    for(const from of exchangeGroups(load.bundles))for(const to of groups){
      const change=volume(from)-volume(to);
      if(change<=0)continue;
      const score=Math.min((donor-change)/donorCapacity,(receiver+change)/tailCapacity);
      if(score<=oldVolume)continue;
      const f=deck(replace(tail.bundles,to,from),tail.container);
      if(f<fill(tail)||f>1)continue;
      const d=deck(replace(load.bundles,from,to),load.container);
      if(d<minFill||d>1)continue;
      swaps.push({i,from,to,score});
    }
  }
  swaps.sort((a,b)=>b.score-a.score);
  for(const {i,from,to} of swaps.slice(0,80)){
    const load=source.loads[i];
    const received=repackAll(replace(tail.bundles,to,from),tail.container,g,last+1);
    if(!received||fill(received)<fill(tail))continue;
    const sent=repackAll(replace(load.bundles,from,to),load.container,g,i+1);
    if(!sent||fill(sent)<minFill)continue;
    const loads=source.loads.slice();
    loads[last]=received;loads[i]=sent;
    const moved=from.concat(to).reduce((n,b)=>n+b.lines.reduce((s,l)=>s+l.units,0),0);
    return {...source,loads,moved:source.moved+moved};
  }
  return source;
}

// A full-width row near the door can hide several independent lanes behind
// it. Recursively cut only through empty planes. Every resulting rectangle
// can be mirrored without disturbing other cargo or splitting any stack.
function balanceSections(load:RawLoad,penalty:(boxes:PlacedBox[])=>number){
  const stops=new Map(load.bundles.flatMap(b=>b.lines.map(l=>[l.product.id,b.stop||1000] as const)));
  let boxes=load.boxes,score=penalty(boxes);
  const visit=(section:number[])=>{
    if(section.length<2||score<.2)return;
    let cut:number[]|undefined,diff=Infinity;
    const sameStop=section.every(i=>stops.get(boxes[i].productId)===stops.get(boxes[section[0]].productId));
    for(const axis of ["y","x"] as const){
      const size=axis==="x"?"dx":"dy";
      const ordered=section.slice().sort((a,b)=>boxes[a][axis]-boxes[b][axis]);
      let end=-Infinity;
      for(const [j,i] of ordered.entries()){
        const d=Math.abs(section.length-2*j);
        if(j&&d<diff&&boxes[i][axis]>=end){cut=ordered.slice(0,j);diff=d;}
        end=Math.max(end,boxes[i][axis]+boxes[i][size]);
      }
      if(axis==="x"&&!sameStop)continue;
      const low=boxes[ordered[0]][axis];
      const variant=boxes.slice();
      for(const i of section){
        const b=boxes[i];
        variant[i]={...b,[axis]:low+end-b[axis]-b[size]};
      }
      const s=penalty(variant);
      if(s<score){score=s;boxes=variant;}
    }
    if(cut){
      const first=new Set(cut);
      visit(cut);
      visit(section.filter(i=>!first.has(i)));
    }
  };
  visit(boxes.map((_,i)=>i));
  if(boxes===load.boxes)return load;
  boxes.sort((a,b)=>stops.get(b.productId)!-stops.get(a.productId)!||a.x-b.x||a.z-b.z||a.y-b.y);
  return {...load,boxes};
}

// Attempt exchanges of intact stacks across clear cuts and equal footprints.
// A new trajectory must still survive the independent engine and path replay.
export function rebalance(load:RawLoad,g:number,index:number):RawLoad{
  const c=load.container;
  const len=c.length-2*g,w=c.width-2*g;
  const mass=load.boxes.reduce((n,b)=>n+b.weight,0);
  const penalty=(boxes:PlacedBox[])=>{
    const dx=Math.abs(boxes.reduce((n,b)=>n+b.weight*(b.x+b.dx/2),0)/mass/len-.5);
    const dy=Math.abs(boxes.reduce((n,b)=>n+b.weight*(b.y+b.dy/2),0)/mass/w-.5);
    return Math.max(dx,dy)*10+dx+dy;
  };
  let best=balanceSections(load,penalty),score=penalty(best.boxes);
  if(score<=.98)return best;
  const across=load.bundles.reduce((n,b)=>n+b.lines.reduce((k,l)=>k+(crosswise(l.product,c,g)?l.units:0),0),0);
  if(across){
    for(const take of new Set([.5,.25,.75,1].map(v=>Math.ceil(across*v))))for(const pass of [1,3,7,0,19]){
      const next=packOne(load.bundles,c,g,pass,index,true,take);
      if(!next)continue;
      const balanced=balanceSections(next,penalty),s=penalty(balanced.boxes);
      if(s<score){best=balanced;score=s;}
      if(score<=.9)return best;
    }
  }
  const singleStop=new Set(load.bundles.map(b=>b.stop)).size===1;
  for(let pass=-1;pass<(load.boxes.length>80?48:112)&&score>.90;pass++){
    const next=pass<0?load:packOne(load.bundles,c,g,pass,index,true);
    if(!next)continue;
    let boxes=next.boxes;
    for(const axis of ["x","y"] as const){
      if(axis==="x"&&!singleStop)continue;
      const size=axis==="x"?"dx":"dy";
      const low=Math.min(...boxes.map(b=>b[axis]));
      const hi=Math.max(...boxes.map(b=>b[axis]+b[size]));
      let winner=boxes,err=penalty(boxes);
      if(err<.90)break;
      for(const edge of new Set(boxes.map(b=>b[axis]))){
        if(edge===low||boxes.some(b=>b[axis]<edge&&b[axis]+b[size]>edge))continue;
        const variant=boxes.map(b=>({...b,[axis]:b[axis]+(b[axis]<edge?hi-edge:low-edge)}));
        const s=penalty(variant);
        if(s<err){winner=variant;err=s;}
      }
      boxes=winner;
    }
    const adjusted=balanceSections({...next,boxes},penalty);
    const s=penalty(adjusted.boxes);
    if(s<score){best=adjusted;score=s;}
  }
  return best;
}

// A heavy late stop at the nose can be impossible to centre by moving cargo
// within that vehicle. Exchange whole reservations across two real vehicles
// while keeping their stop labels and the weakest fleet floor fill intact.
export function repairBalance(source:Trial,g:number):Trial{
  if(source.loads.length<2||source.loads.length>16)return source;
  const capacity=(c:ContainerSpec)=>(c.length-2*g)*(c.width-2*g);
  const fill=(l:RawLoad)=>l.area/capacity(l.container);
  const minFill=Math.min(...source.loads.map(fill));
  const balanced=(l:RawLoad)=>{
    const total=l.boxes.reduce((n,b)=>n+b.weight,0);
    const x=l.boxes.reduce((n,b)=>n+b.weight*(b.x+b.dx/2),0)/total/(l.container.length-2*g);
    const y=l.boxes.reduce((n,b)=>n+b.weight*(b.y+b.dy/2),0)/total/(l.container.width-2*g);
    return Math.max(Math.abs(x-.5),Math.abs(y-.5))<=.1;
  };
  const signature=(b?:Bundle)=>b?JSON.stringify([b.stop,b.lines.map(l=>[l.product.id,l.units])]):"";
  const unique=(l:RawLoad)=>[...new Map(l.bundles.map(b=>[signature(b),b])).values(),undefined];
  const deck=(b?:Bundle)=>b?.lines.reduce((n,l)=>n+area(l.product)*l.units,0)??0;
  const swap=(l:RawLoad,remove?:Bundle,add?:Bundle)=>l.bundles.filter(b=>b!==remove).concat(add?[add]:[]);
  const loads=source.loads.slice();
  let moved=source.moved,budget=120;
  for(const [i,l] of loads.entries()){
    if(!budget)break;
    if(balanced(l))continue;
    const options:{j:number;a?:Bundle;b?:Bundle;floor:number}[]=[];
    for(const [j,r] of loads.entries()){
      // Whole pallet stacks can change height when a reservation changes.
      // Limit this pass to single-level vehicles with additive footprints.
      if(i===j||l.boxes.some(p=>p.z>0)||r.boxes.some(p=>p.z>0))continue;
      const donors=unique(r);
      for(const a of unique(l))for(const b of donors){
        if(signature(a)===signature(b))continue;
        const delta=deck(b)-deck(a);
        const x=(l.area+delta)/capacity(l.container),y=(r.area-delta)/capacity(r.container);
        const floor=Math.min(x,y);
        if(floor>=minFill&&Math.max(x,y)<=1)options.push({j,a,b,floor});
      }
    }
    options.sort((a,b)=>b.floor-a.floor);
    for(const {j,a,b} of options){
      if(!budget)break;
      budget--;
      const r=loads[j],x=repackAll(swap(l,a,b),l.container,g,i+1);
      if(!x||fill(x)<minFill)continue;
      const y=repackAll(swap(r,b,a),r.container,g,j+1);
      if(!y||fill(y)<minFill)continue;
      const left=rebalance(x,g,i+1);
      if(!balanced(left))continue;
      const right=rebalance(y,g,j+1);
      if(!balanced(right))continue;
      loads[i]=left;loads[j]=right;
      for(const item of [a,b])if(item)moved+=item.lines.reduce((n,l)=>n+l.units,0);
      break;
    }
  }
  return {...source,loads,moved};
}
