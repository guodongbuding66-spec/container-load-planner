import type {ContainerSpec, PlacedBox, ProductInput} from "./types";
import {stackLimit} from "./manifest-search";
import type {Bundle, RawLoad, Trial} from "./manifest-search";

export type Shape={index:number;dx:number;dy:number;area:number;priority:number;orientation:"WLH"|"LWH"};
type Slot={shape:Shape;x:number;y:number};
export type Block={pool:Bundle[];parts:number[];area:number;weight:number};
type Pattern={counts:number[];area:number;slots:Slot[];rank:number};

function sequence(){
  let state=27449;
  return ()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
}

// Index only horizontal geometry. Reservations, quantities, weights and line
// identities are taken from the actual stock when a full cover is materialised.
function inventory(bundles:Bundle[],length:number,width:number,height:number) {
  const groups=new Map<string,Block>(), shapes:Shape[][]=[];
  const ids=new Map<string,number>(), byId=new Map<string,number>();
  for(const b of bundles){
    const parts:number[]=[];
    let area=0,weight=0;
    for(const {product:p,units} of b.lines){
      if(p.height>height||units+parts.length>120)return;
      const orientations=(["LWH","WLH"] as const).filter(o=>
        (o==="LWH"||p.rotationPolicy!=="fixed"&&p.length<width*.97)&&(!p.allowedOrientations||p.allowedOrientations.includes(o))&&
        (o==="LWH"?p.length<=length&&p.width<=width:p.width<=length&&p.length<=width));
      if(!orientations.length)return;
      const key=[p.length,p.width,...orientations].join("/");
      const index=ids.get(key)??ids.size;
      if(!ids.has(key)){
        ids.set(key,index);
        shapes.push(orientations.map(orientation=>({index,orientation,area:p.length*p.width,priority:0,
          dx:orientation==="LWH"?p.length:p.width,dy:orientation==="LWH"?p.width:p.length})));
      }
      byId.set(p.id,index);
      for(let i=0;i<units;i++)parts.push(index);
      area+=p.length*p.width*units;weight+=p.weight*units;
    }
    const key=parts.sort((a,b)=>a-b).join(",");
    const group=groups.get(key);
    if(group){
      group.pool.push(b);
      group.weight+=(weight-group.weight)/group.pool.length;
    }else groups.set(key,{pool:[b],parts,area,weight});
  }
  const blocks=[...groups.values()].sort((a,b)=>b.area-a.area);
  return {blocks,shapes,byId};
}

// Fill the shallowest open strip, merging equal-length neighbours. A cavity
// may only be skipped if the entire unusable patch fits the remaining waste.
export function stripSearch(shapes:Shape[][],length:number,width:number,random:()=>number,shuffle=false){
  const need=new Int32Array(shapes.length),left=new Int32Array(shapes.length);
  const start=new Float64Array(243),end=new Float64Array(243);
  const xs=new Float64Array(240),ys=new Float64Array(240);
  const candidates:Shape[]=[],used:Shape[]=[];
  return (blocks:Block[],counts:number[],area:number,rounds:number)=>{
    let total=0;
    need.fill(0);candidates.length=0;
    for(let i=0;i<blocks.length;i++)if(counts[i])for(const k of blocks[i].parts){
      need[k]+=counts[i];total+=counts[i];
    }
    if(total>240)return;
    for(let i=0;i<need.length;i++)if(need[i])for(const shape of shapes[i])candidates.push(shape);
    for(let r=0;r<rounds;r++){
      left.set(need);
      let size=1,waste=length*width-area,n=0;
      start[0]=end[0]=0;start[1]=width;
      const bias=r<2?.28+r*.22:random()*2.6,wide=r<2?.6+r*.4:random()*1.6;
      const depth=r===0?.2:random()*.62,noise=r<2?0:random()*1.5;
      const match=r<2?.3:random()*1.4,seal=r<2?2:random()*4,penalty=r===0?.5:random()*1.8;
      // In a mass-balancing pass, square-root area and per-placement jitter
      // keep the largest, heaviest units from always filling the nose.
      for(const s of candidates)s.priority=shuffle?
        Math.sqrt(s.area)*.00025+s.dy*.00015+s.dx*.00012+random()*.9:
        bias*s.area*1e-6+wide*s.dy*.001+depth*s.dx*.001+noise*random();
      while(n<total&&waste>=-1e-5){
        let k=0;
        for(let j=1;j<size;j++)if(end[j]<end[k])k=j;
        const x=end[k],w=start[k+1]-start[k];
        const lo=k?end[k-1]-x:Infinity,hi=k+1<size?end[k+1]-x:Infinity;
        let chosen:Shape|undefined,right=false,best=-Infinity;
        for(const s of candidates){
          if(!left[s.index]||s.dy>w||s.dx+x>length)continue;
          const room=w-s.dy,rest=length-x-s.dx;
          const l=lo===s.dx?1:lo===Infinity?.35:Math.min(.6,60/(Math.abs(lo-s.dx)+80));
          const h=hi===s.dx?1:hi===Infinity?.35:Math.min(.6,60/(Math.abs(hi-s.dx)+80));
          const rank=shuffle?
            s.priority+random()*.95+(!room?.55:0)+Math.max(l,h)*.34+(rest<80?.24:0)
              -(room>0&&room<140?.3:0)-(rest>0&&rest<670?.24:0):
            s.priority+(!room?seal:0)+match*(!room?l+h:Math.max(l,h))+
            (rest<50?1:rest<100?.3:0)+noise*random()*.4-
            penalty*((room>0&&room<100?.5:0)+(room>0&&room<420?.35:0)+(rest>30&&rest<600?.25:0));
          if(rank>best){chosen=s;best=rank;right=h>l||h===l&&random()<.5;}
        }
        if(!chosen){
          const cut=Math.min(lo,hi);
          if(!Number.isFinite(cut))break;
          waste-=w*cut;end[k]+=cut;
        }else{
          left[chosen.index]--;xs[n]=x;ys[n]=right?start[k+1]-chosen.dy:start[k];used[n++]=chosen;
          if(chosen.dy<w){
            for(let j=size;j>k;j--){start[j+1]=start[j];end[j+1]=end[j];}
            size++;
            end[k+1]=x;start[k+1]=start[k]+(right?w-chosen.dy:chosen.dy);
          }
          end[k+(right&&chosen.dy<w?1:0)]+=chosen.dx;
        }
        for(let j=Math.min(size-1,k+2);j>=Math.max(1,k);j--)if(end[j]===end[j-1]){
          for(let t=j;t<size;t++){end[t]=end[t+1];start[t]=start[t+1];}
          size--;
        }
      }
      if(n===total)return Array.from({length:n},(_,j)=>({x:xs[j],y:ys[j],shape:used[j]}));
    }
  };
}

// Fractional pattern costs for a small set of stock classes. The working
// basis has at most one row per class. Prices only prune this optional search,
// never replace the integer stock check or certify infeasibility.
function prices(patterns:Pattern[],req:number[]){
  const m=req.length;
  const rows=req.map((_,i)=>Float64Array.from(req,(_,j)=>+(i===j)));
  const cost=req.map(()=>1000),value=new Float64Array(m),amount=new Float64Array(m);
  const pivot=new Float64Array(m);
  for(let iteration=0;iteration<100;iteration++){
    value.fill(0);
    for(let i=0;i<m;i++)for(let j=0;j<m;j++)value[j]+=cost[i]*rows[i][j];
    let max=1,enter:Pattern|undefined;
    for(const p of patterns){
      let v=0;
      for(let j=0;j<m;j++)v+=p.counts[j]*value[j];
      if(v>max+1e-9){max=v;enter=p;}
    }
    if(!enter||iteration===99){
      if(max>1)for(let j=0;j<m;j++)value[j]/=max;
      return value;
    }
    let bound=Infinity,leave=-1;
    for(let i=0;i<m;i++){
      let a=0,b=0;
      for(let j=0;j<m;j++){
        a+=rows[i][j]*req[j];
        b+=rows[i][j]*enter.counts[j];
      }
      amount[i]=Math.max(0,a);pivot[i]=b;
      if(b>1e-9&&amount[i]/b<bound){bound=amount[i]/b;leave=i;}
    }
    if(leave<0)return;
    for(let j=0;j<m;j++)rows[leave][j]/=pivot[leave];
    cost[leave]=1;
    for(let i=0;i<m;i++)if(i!==leave)for(let j=0;j<m;j++)rows[i][j]-=pivot[i]*rows[leave][j];
  }
}

function matchStock(patterns:Pattern[],req:number[],bins:number,random:()=>number){
  if(!patterns.length)return;
  const price=prices(patterns,req);
  if(!price)return;
  const cost=(v:number[])=>v.reduce((n,q,i)=>n+q*price[i],0);
  const gap=bins-cost(req)+1e-6;
  if(gap<0)return;
  const ranked=patterns.map(p=>({p,loss:Math.max(0,1-cost(p.counts))})).filter(e=>e.loss<=gap)
    .sort((a,b)=>a.loss-b.loss||a.p.rank-b.p.rank);
  const lookup=new Map(ranked.map(e=>[e.p.counts.join(","),e.p]));
  const lists=req.map((_,i)=>ranked.filter(e=>e.p.counts[i]));
  if(lists.some(l=>!l.length))return;
  const order=req.map((_,i)=>i).sort((a,b)=>lists[a].length-lists[b].length);
  const left=req.slice(),chosen:Pattern[]=[];
  let budget=2500000;
  const previous=new Set<string>();
  function visit(n:number,remaining:number):boolean{
    const key=left.join(",");
    if(n===1){
      const last=lookup.get(key);
      if(last)chosen.push(last);
      return !!last;
    }
    if(previous.has(n+":"+key))return false;
    const idx=order.find(i=>left[i]);
    if(idx===undefined)return false;
    const list=lists[idx];
    const start=Math.floor(random()*Math.min(3,list.length));
    loop:for(let t=0;t<list.length;t++){
      if(--budget<0)return false;
      const {p,loss}=list[(t+start)%list.length];
      if(loss>remaining){
        if(t+start>=list.length||!start)break;
        t=list.length-start-1;
        continue;
      }
      for(let j=0;j<left.length;j++)if(p.counts[j]>left[j])continue loop;
      for(let j=0;j<left.length;j++)left[j]-=p.counts[j];
      chosen.push(p);
      if(visit(n-1,remaining-loss))return true;
      chosen.pop();
      for(let j=0;j<left.length;j++)left[j]+=p.counts[j];
    }
    if(previous.size<30000)previous.add(n+":"+key);
    return false;
  }
  if(visit(bins,gap))return chosen;
}


function offsets(boxes:PlacedBox[],c:ContainerSpec,g:number){
  const l=c.length-2*g,w=c.width-2*g;
  const margin=Math.max(0,(c.width-c.doorWidth)/2);
  let mass=0,x=0,y=0,hiX=0,hiY=0;
  for(const b of boxes){
    mass+=b.weight;x+=b.weight*(b.x+b.dx/2);y+=b.weight*(b.y+b.dy/2);
    hiX=Math.max(hiX,b.x+b.dx);hiY=Math.max(hiY,b.y+b.dy);
  }
  const tx=Math.min(l-hiX,Math.max(0,Math.round(l/2-x/mass)));
  const ty=Math.min(w-margin-hiY,Math.max(margin,Math.round(w/2-y/mass)));
  return {tx,ty,loss:Math.max(Math.abs((x/mass+tx)/l-.5),Math.abs((y/mass+ty)/w-.5)),
    original:Math.max(Math.abs(x/mass/l-.5),Math.abs(y/mass/w-.5))};
}

// With explicit loose stacking permission, keep pallets on the floor. Rebuild
// each reserved load using whole columns, giving side room priority over
// a marginally better centroid. Expanded rectangles reserve the space between
// columns only. Exported dimensions are always the real physical dimensions.
function refit(load:RawLoad,g:number,loose:boolean,random:()=>number,lightGap?:number,turnLoose=false):RawLoad|undefined{
  const c=load.container,units=new Map<string,PlacedBox[]>(),products=new Map<string,ProductInput>();
  for(const b of load.bundles)for(const {product} of b.lines)products.set(product.id,product);
  for(const b of load.boxes){
    const rows=units.get(b.productId)??[];
    rows.push(b);units.set(b.productId,rows);
  }
  const columns:PlacedBox[][]=[];
  for(const [id,items] of units){
    const p=products.get(id)!;
    const height=loose&&p.cargoType!=="pallet"?Math.min(2,stackLimit(p,c,g)):1;
    for(let i=0;i<items.length;i+=height)columns.push(items.slice(i,i+height));
  }
  const sets=new Map<string,PlacedBox[][]>();
  for(const col of columns){
    const key=col[0].productId+":"+col.length;
    const a=sets.get(key)??[];
    a.push(col);sets.set(key,a);
  }
  const groups=[...sets.values()];
  const auto=lightGap!==undefined;
  let best=load,loss=auto?offsets(load.boxes,c,g).original:loose?Infinity:offsets(load.boxes,c,g).loss;
  if(!loose&&loss<.06)return load;
  for(const clearance of loose?[lightGap??40]:[0]){
    const border=loose?clearance/2:0;
    const L=c.length-2*(g+border)+clearance,W=Math.min(c.width,c.doorWidth)-2*(g+border)+clearance;
    const shapes:Shape[][]=[],counts:number[]=[],blocks:Block[]=[];
    let area=0,physical=0;
    for(const [index,a] of groups.entries()){
      const p=products.get(a[0][0].productId)!;
      const dx=p.length+clearance,dy=p.width+clearance;
      const list:Shape[]=[];
      if(!p.allowedOrientations||p.allowedOrientations.includes("LWH"))
        list.push({index,dx,dy,area:dx*dy,priority:0,orientation:"LWH"});
      if((!loose||turnLoose&&canTurnLoose(p))&&p.length<W*.97&&p.rotationPolicy!=="fixed"&&(!p.allowedOrientations||p.allowedOrientations.includes("WLH")))
        list.push({index,dx:dy,dy:dx,area:dx*dy,priority:0,orientation:"WLH"});
      shapes.push(list);counts.push(a.length);
      blocks.push({pool:[],parts:[index],area:dx*dy,weight:p.weight});
      area+=dx*dy*a.length;physical+=p.length*p.width*a.length;
    }
    if(area>L*W)continue;
    const pack=stripSearch(shapes,L,W,random,auto);
    const limit=Math.max(5,Math.floor(18000/columns.length));
    let winner:RawLoad|undefined,min=.09999;
    for(let it=0;it<limit;it++){
      const slots=pack(blocks,counts,area,6);
      if(!slots)continue;
      const boxes:PlacedBox[]=[],cursor=counts.slice();
      for(const {x,y,shape:{index,dx,dy,orientation}} of slots){
        const col=groups[index][--cursor[index]];
        for(const [layer,box] of col.entries()){
          boxes.push({...box,orientation,x,y,dx:dx-clearance,dy:dy-clearance,z:layer*box.dz,layer:layer+1});
        }
      }
      const fit=offsets(boxes,c,g+border);
      if(fit.loss<min){
        min=fit.loss;
        for(const b of boxes){b.x+=fit.tx+border;b.y+=fit.ty+border;}
        boxes.sort((a,b)=>a.x-b.x||a.y-b.y||a.z-b.z);
        winner={...load,boxes,area:physical};
        if(min<.018)break;
      }
    }
    if(winner&&(loose&&!auto||min<loss)){best=winner;loss=min;break;}
  }
  return loss<=.1?best:undefined;
}

function materialise(groups:Block[],byId:Map<string,number>,patterns:Pattern[],c:ContainerSpec,g:number):Trial|undefined{
  const cursors=groups.map(()=>0);
  const loads:RawLoad[]=[];
  const width=Math.min(c.width,c.doorWidth)-2*g,length=c.length-2*g;
  const margin=(c.width-Math.min(c.width,c.doorWidth))/2;
  for(const {slots,counts,area} of patterns){
    const stock=new Map<number,ProductInput[]>(),bundles:Bundle[]=[];
    for(let i=0;i<groups.length;i++)for(let j=0;j<counts[i];j++){
      const bundle=groups[i].pool[cursors[i]++];
      if(!bundle)return;
      bundles.push(bundle);
      for(const {product,units} of bundle.lines){
        const k=byId.get(product.id)!;
        const q=stock.get(k)??[];
        for(let u=0;u<units;u++)q.push(product);
        stock.set(k,q);
      }
    }
    const boxes:PlacedBox[]=[];
    let mass=0,mx=0,my=0,maxX=0,maxY=0;
    for(const {shape:{index,dx,dy,orientation},x,y} of slots){
      const p=stock.get(index)?.pop();
      if(!p)return;
      mass+=p.weight;mx+=p.weight*(x+dx/2);my+=p.weight*(y+dy/2);
      maxX=Math.max(maxX,x+dx);maxY=Math.max(maxY,y+dy);
      boxes.push({id:"cover-"+loads.length+"-"+boxes.length,productId:p.id,sku:p.sku,name:p.name,color:p.color,
        weight:p.weight,x,y,z:0,dx,dy,dz:p.height,orientation,layer:1});
    }
    if(mass>c.maxWeight||!mass||Array.from(stock.values()).some(v=>v.length))return;
    const moveX=Math.max(0,Math.min(length-maxX,Math.round(length/2-mx/mass)));
    const moveY=margin+Math.max(0,Math.min(width-maxY,Math.round(width/2-my/mass)));
    for(const b of boxes){b.x+=moveX;b.y+=moveY;}
    boxes.sort((a,b)=>a.x-b.x||a.y-b.y);
    loads.push({boxes,bundles,container:c,area});
  }
  if(cursors.some((n,i)=>n!==groups[i].pool.length))return;
  loads.sort((a,b)=>b.area-a.area);
  return {loads,unplaced:[],moved:0};
}

export function canTurnLoose(p:ProductInput) {
  return (p.cargoType??"carton")==="carton"&&p.rotationPolicy!=="fixed"&&
    (!p.allowedOrientations||p.allowedOrientations.includes("WLH"))&&p.length!==p.width;
}

// Keep the actual fitted pattern as a fallback in case a centroid-oriented
// repack fails. A footprint from one reserve line may stand for one pair or a
// single unit. Never distribute an odd quantity by averaging its mass.
function restoreColumns(raw:RawLoad,clearance:number,gap:number,index:number){
  const columns=new Map<string,{p:ProductInput;heights:number[]}>();
  for(const b of raw.bundles)for(const {product:p,units} of b.lines){
    const step=p.cargoType==="pallet"?1:Math.min(2,stackLimit(p,raw.container,clearance));
    const group=columns.get(p.id)??{p,heights:[]};
    for(let j=0;j<units;j+=step)group.heights.push(Math.min(step,units-j));
    columns.set(p.id,group);
  }
  const actual:PlacedBox[]=[];
  let area=0;
  for(const b of raw.boxes){
    const group=columns.get(b.productId),layers=group?.heights.pop();
    if(!group||!layers)return false;
    const p=group.p;
    const turned=b.orientation==="WLH";
    if(turned?!canTurnLoose(p):b.orientation!=="LWH")return false;
    area+=p.length*p.width;
    for(let n=0;n<layers;n++)actual.push({...b,id:"auto-"+index+"-"+actual.length,
      weight:p.weight,x:b.x+gap/2,y:b.y+gap/2,z:n*p.height,layer:n+1,dx:turned?p.width:p.length,dy:turned?p.length:p.width,dz:p.height});
  }
  if(actual.length>240||[...columns.values()].some(v=>v.heights.length))return false;
  raw.boxes=actual;
  raw.area=area;
  return true;
}

/** Near the floor lower bound, enumerate complete deck patterns and cover the
 * order with whole reservations. Failure is inconclusive. The ordinary solver
 * remains available for multiple destinations, mixed layers and large inputs. */
export function floorCover(bundles:Bundle[],c:ContainerSpec,g:number,target:number,loose=false,stackProfiles=false,
  lightGap?:number,turnLoose=false):Trial|undefined{
  if(target<2||target>15||bundles.length>120||new Set(bundles.map(b=>b.stop)).size!==1)return;
  const length=c.length-2*g,width=Math.min(c.doorWidth,c.width)-2*g,cap=length*width;
  const auto=loose&&lightGap!==undefined;
  const reserve=loose?(lightGap??40):0;
  const footprints=loose?bundles.map(b=>({...b,lines:b.lines.map(({product:p,units})=>{
    const tiers=p.cargoType==="pallet"?1:Math.min(2,stackLimit(p,c,g));
    return {units:Math.ceil(units/tiers),product:{...p,length:p.length+reserve,width:p.width+reserve,
      weight:p.weight*units/Math.ceil(units/tiers),rotationPolicy:auto&&turnLoose&&canTurnLoose(p)?p.rotationPolicy:"fixed" as const}};
  })})):bundles;
  const data=inventory(footprints,length,width,Math.min(c.height,c.doorHeight)-g);
  if(!data||data.blocks.length>16||data.shapes.length>40)return;
  const {blocks,shapes,byId}=data;
  const avg=blocks.reduce((s,b)=>s+b.area*b.pool.length,0)/target;
  if(avg>cap||avg<cap*(loose?.65:.78))return;
  const meanMass=blocks.reduce((s,b)=>s+b.weight*b.pool.length,0)/target;
  const lower=Math.max(avg*target-(target-1)*cap,avg-cap*.052);
  const req=blocks.map(b=>b.pool.length),counts=req.map(()=>0);
  const suffix=blocks.map((_,i)=>blocks.slice(i).reduce((s,b)=>s+b.area*b.pool.length,0));
  const patterns:Pattern[]=[],random=sequence(),pack=stripSearch(shapes,length,width,random);
  let visits=340000;
  function generate(i:number,area:number,mass:number){
    if(--visits<=0||area>cap)return;
    if(i===blocks.length){
      if(area<lower)return;
      patterns.push({counts:counts.slice(),area,slots:[],rank:Math.abs(area/avg-1)+
        (auto?.15:.07)*Math.abs(mass/meanMass-1)+random()*(auto?.05:.07)});
      return;
    }
    if(area+suffix[i]<lower)return;
    const b=blocks[i];
    for(let n=0;n<=req[i]&&area+n*b.area<=cap&&visits>0;n++){
      counts[i]=n;generate(i+1,area+n*b.area,mass+n*b.weight);
    }
  }
  generate(0,0,0);
  patterns.sort((a,b)=>a.rank-b.rank);
  const feasible:Pattern[]=[];
  // Small fleets with preassembled stack footprints have few usable
  // patterns. Spend more time on each and probe for a cover early.
  const compact=stackProfiles&&target<=4;
  const end=Math.min(patterns.length,auto?39000:stackProfiles?(compact?5500:9000):loose?22000:66000);
  const first=auto?12000:stackProfiles?(compact?1200:400):loose?1800:15000;
  const second=auto?24000:stackProfiles?3500:loose?6500:36000;
  for(let i=0;i<end;i++){
    const p=patterns[i];
    const slots=pack(blocks,p.counts,p.area,compact?80:loose?5:14);
    if(slots){p.slots=slots;feasible.push(p);}
    if(i===first||i===second||i===end-1){
      // Prefer vehicles close to the fleet mean gross weight. These bands are
      // search preferences only. Every real load must still pass the engine.
      const preferred=auto?feasible.filter(p=>
        Math.abs(p.counts.reduce((s,n,k)=>s+blocks[k].weight*n,0)/meanMass-1)<.13):feasible;
      for(const pool of auto&&i===end-1?[preferred,feasible]:[preferred]){
        let candidates=pool;
        for(let attempt=0;attempt<(auto?4:1);attempt++){
          const cover=matchStock(candidates,req,target,random);
          if(!cover)break;
          const assigned=materialise(blocks,byId,cover,c,g);
          if(!assigned)break;
          const loads:RawLoad[]=[];
          for(const [index,raw] of assigned.loads.entries()){
            if(loose){
              raw.bundles=raw.bundles.map(b=>bundles.find(item=>item.id===b.id)!);
              if(auto){
                if(!restoreColumns(raw,g,reserve,index))break;
              }else{
                raw.boxes=[];
                for(const b of raw.bundles)for(const {product:p,units} of b.lines)for(let j=0;j<units;j++){
                  raw.boxes.push({id:"loose-"+index+"-"+raw.boxes.length,productId:p.id,sku:p.sku,name:p.name,color:p.color,
                    weight:p.weight,x:0,y:0,z:0,dx:p.length,dy:p.width,dz:p.height,orientation:"LWH",layer:1});
                }
              }
            }
            const next=refit(raw,g,loose,random,lightGap,turnLoose);
            if(!next)break;
            loads.push(next);
          }
          if(loads.length===target)return {...assigned,loads:loads.sort((a,b)=>b.area-a.area)};
          if(!auto)break;
          // A poor centroid in one load should invalidate that pattern alone.
          const rejected=assigned.loads[loads.length].bundles;
          const bad=cover.find(p=>p.counts.every((n,k)=>
            n===rejected.filter(b=>blocks[k].pool.some(t=>b.id===t.id)).length));
          if(!bad)break;
          candidates=candidates.filter(p=>p!==bad);
        }
      }
    }
  }
}
