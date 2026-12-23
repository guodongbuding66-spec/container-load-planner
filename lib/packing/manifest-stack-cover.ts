import type { Bundle, RawLoad, Trial } from "./manifest-search";
import type { ContainerSpec, PlacedBox, ProductInput } from "./types";
import { floorCover } from "./manifest-cover";

type Stack = { product:ProductInput; count:number };
type Block = { bundles:Bundle[]; stacks:Stack[]; area:number };

/** Keep all kit reservations intact. Equal-sized rows may share a deck
 * pattern but only units from the same source row can form a stack. */
function reserve(bundles:Bundle[],height:number,tierLimit:number):Block {
  const need=new Map<string,Stack>();
  for(const b of bundles)for(const {product:p,units} of b.lines){
    const current=need.get(p.id);
    if(current)current.count+=units;
    else need.set(p.id,{product:p,count:units});
  }
  let area=0;
  const stacks:Stack[]=[];
  for(const {product,count} of need.values()){
    const capacity=Math.min(tierLimit,product.maxStackLayers,Math.floor(height/product.height));
    const columns=Math.ceil(count/capacity);
    // Share an odd remainder across equal footprints to avoid a lone tall pile.
    for(let i=0;i<columns;i++){
      stacks.push({product,count:Math.floor(count/columns)+Number(i<count%columns)});
      area+=product.length*product.width;
    }
  }
  return {bundles,stacks,area};
}

function groupReservations(bundles:Bundle[],height:number,capacity:number,tierLimit:number){
  const families=new Map<string,Bundle[]>();
  for(const b of bundles){
    const key=JSON.stringify([b.kit,b.lines.map(l=>[l.product.id,l.units])]);
    const list=families.get(key)??[];
    list.push(b);families.set(key,list);
  }
  const blocks:Block[]=[];
  // Split repeated runs into as many independently assignable reservations
  // as possible without increasing the number of required floor positions.
  for(const run of families.values()){
    const options=run.map((_,i)=>reserve(run.slice(0,i+1),height,tierLimit));
    let start=0;
    while(start<run.length){
      const n=run.length-start;
      let size=1;
      while(size<n&&options[size-1].area+options[n-size-1].area>options[n-1].area+1e-6)size++;
      const block=reserve(run.slice(start,start+size),height,tierLimit);
      if(block.area>capacity)return;
      blocks.push(block);start+=size;
    }
  }
  // Two distinct complete kits sometimes use the same loose source row.
  // Combine them only if the result frees at least one whole stack.
  for(let i=0;i<blocks.length;i++){
    const kit=blocks[i].bundles[0].kit;
    if(!kit)continue;
    for(let j=i+1;j<blocks.length;j++){
      if(blocks[j].bundles[0].kit!==kit)continue;
      const merged=reserve([...blocks[i].bundles,...blocks[j].bundles],height,tierLimit);
      if(merged.area<=capacity&&merged.stacks.length<blocks[i].stacks.length+blocks[j].stacks.length){
        blocks[i]=merged;blocks.splice(j--,1);
      }
    }
  }
  return blocks;
}

function pack(blocks:Block[],c:ContainerSpec,g:number,target:number,space:number){
  const byId=new Map<string,Stack>();
  // Inflate the deck, the doorway and each footprint by the same amount.
  // This reserves the requested clearance between neighbouring stacks only.
  const expanded={...c,length:c.length+space,width:c.width+space,doorWidth:c.doorWidth+space};
  const virtual=blocks.map(({stacks,bundles},id)=>({
    id,stop:bundles[0].stop,cartons:bundles.reduce((s,b)=>s+b.cartons,0),sets:0,
    lines:stacks.map(stack=>{
      const p=stack.product,key="stack-"+byId.size;
      byId.set(key,stack);
      return {units:1,product:{...p,id:key,length:p.length+space,width:p.width+space,
        quantity:1,height:p.height*stack.count,weight:p.weight*stack.count}};
    })
  }));
  const cover=floorCover(virtual,expanded,g,target,false,true);
  if(!cover)return;
  const loads:RawLoad[]=[];
  for(const raw of cover.loads){
    const boxes:PlacedBox[]=[];
    let area=0,mx=0,my=0,mass=0;
    for(const slot of raw.boxes){
      const stack=byId.get(slot.productId);
      if(!stack)return;
      byId.delete(slot.productId);
      const p=stack.product;
      const dx=slot.orientation==="LWH"?p.length:p.width,dy=slot.orientation==="LWH"?p.width:p.length;
      const weight=p.weight*stack.count;
      area+=dx*dy;mass+=weight;
      mx+=weight*(slot.x+dx/2);my+=weight*(slot.y+dy/2);
      for(let i=0;i<stack.count;i++){
        boxes.push({id:"tier-"+loads.length+"-"+boxes.length,productId:p.id,sku:p.sku,name:p.name,color:p.color,
          weight:p.weight,orientation:slot.orientation,layer:i+1,x:slot.x,y:slot.y,z:i*p.height,dx,dy,dz:p.height});
      }
    }
    if(!mass||mass>c.maxWeight||boxes.length>240)return;
    if(Math.max(Math.abs(mx/mass/(c.length-2*g)-.5),Math.abs(my/mass/(c.width-2*g)-.5))>.1)return;
    boxes.sort((a,b)=>a.x-b.x||a.y-b.y||a.z-b.z);
    loads.push({boxes,bundles:raw.bundles.flatMap(b=>blocks[b.id].bundles),container:c,area});
  }
  if(byId.size)return;
  return {loads,unplaced:[],moved:0};
}

/** Optional space estimate for explicitly permitted, unrated stacking.
 * It is never used for rated, mixed-stop, or non-stackable cargo. A caller
 * must still replay every child placement and report the unverified rating. */
export function stackedCover(bundles:Bundle[],c:ContainerSpec,g:number,maxBins:number,layers:2|99):Trial|undefined {
  const length=c.length-2*g,width=Math.min(c.width,c.doorWidth)-2*g,height=Math.min(c.height,c.doorHeight)-g;
  if(!bundles.length||bundles.length>120||new Set(bundles.map(b=>b.stop)).size!==1||
      !(length>0&&width>0&&height>0&&g>=0&&maxBins>0&&c.maxWeight>0))return;
  let units=0,mass=0;
  for(const b of bundles){
    if(!b.lines.length)return;
    for(const {product:p,units:n} of b.lines){
      if(!p.stackable||p.bottomOnly||p.maxTopLoadKg!==undefined||p.maxStackLayers!==layers||
          !Number.isSafeInteger(n)||n<1||!(p.height>0&&p.height<=height&&p.length>0&&p.width>0&&p.weight>0)||
          p.protectionGap||p.nestingDeltaHeightMm||p.solidModel)return;
      units+=n;mass+=n*p.weight;
    }
  }
  if(units>600)return;
  const blocks=groupReservations(bundles,height,length*width,layers);
  if(!blocks)return;
  const area=blocks.reduce((sum,b)=>sum+b.area,0);
  const target=Math.max(Math.ceil(area/(length*width)),Math.ceil(mass/c.maxWeight),Math.ceil(units/240));
  if(target<2||target>maxBins)return;
  const space=area/(length*width*target)<.92?Math.min(g,width*.005):0;
  // A door-height ceiling is not a request for the tallest possible columns.
  // Try one shallower profile, allowing one additional tier for odd kit
  // quantities. Keep the original fleet size, clearances and fallback.
  if(layers===99){
    const peak=Math.max(...blocks.flatMap(b=>b.stacks.map(s=>s.count)));
    if(peak>4){
      const lower=groupReservations(bundles,height,length*width,Math.ceil(peak/2)+1);
      if(lower&&lower.reduce((sum,b)=>sum+b.area,0)<=target*length*width){
        const shallower=pack(lower,c,g,target,space);
        if(shallower)return shallower;
      }
    }
  }
  return pack(blocks,c,g,target,space);
}
