import {DEFAULT_CARGO_GAP,DEFAULT_LIGHT_LIMIT_KG} from "./manifest-defaults";
import type {ManifestRow,ManifestSheet} from "./business-manifest";
import type {ManifestSettings} from "./manifest-fleet";
import {floorCover,canTurnLoose} from "./manifest-cover";
import {manifestClearances} from "./manifest-clearances";
import {compactTail,denseTrial,rebalance,recoverKits,stackLimit,trial,type Bundle,type RawLoad,type Trial} from "./manifest-search";
import type {ContainerSpec,ProductInput,PackingResult} from "./types";

export type LightPolicy={
  lightLimitKg:number;gap:number;topKg:number;turns:number;onPallets:number;
  layers:Record<number,number>;trials:number;
};

export {DEFAULT_CARGO_GAP,DEFAULT_LIGHT_LIMIT_KG};

function withinMass(weight:number,limit:number){
  // A cached line total divided by its quantity may differ by one ULP.
  return weight<=limit+Number.EPSILON*limit;
}

export function lightRule(row:ManifestRow,s:ManifestSettings,limitKg:number){
  const p=row.product;
  const requested=s.stacking?.[row.row];
  if(requested&&(!Number.isSafeInteger(requested.layers)||requested.layers<1||requested.layers>99||
      !Number.isFinite(requested.topKg)||requested.topKg<0))throw Error("invalid limits");
  const certificates=[p.maxTopLoadKg,p.topLoadByVerticalAxis?.height,requested?.topKg]
    .filter((v):v is number=>v!==undefined);
  if(certificates.some(v=>!Number.isFinite(v)||v<0))throw Error("invalid top load");
  const top=certificates.length?Math.min(...certificates):undefined;
  // A product that was explicitly marked floor-only cannot be lifted by
  // selecting automatic mode. The business worksheet supplies no rating or
  // permission, so its synthetic one-layer defaults are distinguished here.
  const permitsUpper=row.stackingUnspecified||p.stackable&&!p.bottomOnly&&p.maxStackLayers>=2;
  const allowed=!!permitsUpper&&!row.pallets&&(!p.cargoType||p.cargoType==="carton")&&
    p.quantity>1&&p.weight>0&&withinMass(p.weight,limitKg)&&
    (!requested||requested.layers>=2)&&(top===undefined||withinMass(p.weight,top))&&
    (!p.allowedAboveSkus?.length||p.allowedAboveSkus.includes(p.sku))&&
    !p.nestingDeltaHeightMm&&!p.solidModel&&(!p.cargoShape||p.cargoShape==="box");
  return {maxTopLoadKg:top,declaredStacking:allowed&&top===undefined,
    stackable:allowed,bottomOnly:!allowed,maxStackLayers:allowed?2:1};
}

/** Estimate the least upper-unit mass needed to meet the unstacked floor
 * target with working gaps. The 5% packing allowance is a heuristic, never
 * a capacity proof or a load certificate. Only actual row masses are tried. */
export function lightOptions(sheet:ManifestSheet,s:ManifestSettings,c:ContainerSpec){
  const gap=s.cargoGap??DEFAULT_CARGO_GAP,ceiling=s.lightLimitKg??DEFAULT_LIGHT_LIMIT_KG;
  if(!Number.isFinite(gap)||gap<0||gap>500||!Number.isFinite(ceiling)||ceiling<0||ceiling>1e6)
    throw Error("invalid automatic input");
  const length=c.length-2*s.clearance,width=Math.min(c.width,c.doorWidth)-2*s.clearance;
  const cap=length*width;
  if(length<=0||width<=0)throw Error("invalid deck");
  const mass=Math.ceil(sheet.totals.gross/c.maxWeight);
  const volume=Math.ceil(sheet.totals.volume*1e9/(cap*(c.height-s.clearance)));
  let expanded=0,floor=0;
  const savings=new Map<number,number>();
  for(const row of sheet.rows){
    const p=row.product,area=(p.length+gap)*(p.width+gap);
    expanded+=area*p.quantity;
    floor+=p.length*p.width*p.quantity;
    if(2*p.height>Math.min(c.doorHeight,c.height)-s.clearance||!lightRule(row,s,ceiling).stackable)continue;
    const mass=Math.min(ceiling,p.weight);
    savings.set(mass,(savings.get(mass)??0)+area*Math.floor(p.quantity/2));
  }
  const target=Math.min(s.limit,Math.max(1,mass,volume,Math.ceil(floor/cap),Math.ceil(sheet.totals.units/240)));
  const weights=[...savings.keys()].sort((a,b)=>a-b);
  let preferred=0,deck=expanded;
  for(const weight of weights){
    if(deck<=target*cap*.95)break;
    preferred=weight;
    deck-=savings.get(weight)!;
  }
  const max=weights.at(-1)??0;
  return {gap,target,preferred,max,cap,expanded};
}

// Try complete reservations using inflated footprints. Restoring the original
// dimensions, container, inventory and actual row masses precedes all audits.
// Extending the virtual container by one gap avoids charging a gap at a wall.
function spacedTrial(input:Bundle[],container:ContainerSpec,s:ManifestSettings,pass:number|"dense",
  gap:number,small?:ContainerSpec):Trial{
  const inflate=(c:ContainerSpec)=>({...c,length:c.length+gap,width:c.width+gap,doorWidth:c.doorWidth+gap});
  const byId=new Map(input.map(b=>[b.id,b]));
  const work=gap===0?input:input.map(b=>({...b,lines:b.lines.map(({product:p,units})=>
    ({units,product:{...p,length:p.length+gap,width:p.width+gap}}))}));
  const vehicle=inflate(container);
  let result=pass==="dense"
    ?denseTrial(work,vehicle,s.clearance,s.limit,small&&inflate(small))
    :trial(work,vehicle,s.clearance,pass,s.limit);
  if(pass==="dense"||pass>=48)result=recoverKits(result,vehicle,s.clearance,s.limit);
  if(small&&result.loads.length&&!result.unplaced.length&&pass!=="dense"&&pass<2)
    result=compactTail(result,s.clearance,inflate(small));
  // Balance before deflating the virtual envelopes. A later repack using
  // the physical dimensions alone could consume the required working gap.
  const balance=(pass==="dense"||pass>=48)&&!result.unplaced.length;
  const loads=result.loads.map((raw,i)=>{
    const l=balance?rebalance(raw,s.clearance,i+1):raw;
    const boxes=l.boxes.map(b=>({...b,dx:b.dx-gap,dy:b.dy-gap}));
    return {...l,boxes,bundles:l.bundles.map(b=>byId.get(b.id)!),
      container:small&&l.container.id===small.id?small:container,
      area:boxes.reduce((a,b)=>a+(b.z?0:b.dx*b.dy),0)};
  });
  return {loads,unplaced:result.unplaced.map(b=>byId.get(b.id)!),moved:result.moved};
}

/** For a single destination, schedule the most involved vehicles first.
 * Reserve a short, well-filled final job. Do not reorder mixed stops or
 * replace an explicitly smaller tail. Fleet fill is compared independently. */
function dispatch(t:Trial){
  if(t.unplaced.length||t.loads.length<2||new Set(t.loads.map(l=>l.container.id)).size>1||
    new Set(t.loads.flatMap(l=>l.bundles.map(b=>b.stop))).size>1)return t;
  const handling=(l:RawLoad)=>l.boxes.length+l.boxes.filter(b=>b.z>0).length;
  const volume=(l:RawLoad)=>l.boxes.reduce((v,b)=>v+b.dx*b.dy*b.dz,0);
  return {...t,loads:t.loads.slice().sort((a,b)=>handling(b)-handling(a)||a.area-b.area||volume(a)-volume(b))};
}

/** The stock cover reserves whole columns before it knows the shape of each
 * remaining gap. Lower exposed cartons into those gaps without touching any
 * base, changing orientation or shifting a kit to another vehicle. Only used
 * on a common-stop cover. The original remains available for final review. */
function lowerIntoGaps(load:RawLoad,g:number,gap:number):RawLoad{
  const boxes=load.boxes.slice();
  const top=boxes.filter(b=>b.z>0).sort((a,b)=>b.weight-a.weight||b.dx*b.dy-a.dx*a.dy);
  if(!top.length||boxes.length>120)return load;
  const ground=boxes.filter(b=>b.z===0);
  const c=load.container,length=c.length-2*g,width=c.width-2*g;
  const margin=Math.max(0,(c.width-c.doorWidth)/2)+gap/2;
  const mass=boxes.reduce((n,b)=>n+b.weight,0);
  let mx=boxes.reduce((n,b)=>n+b.weight*(b.x+b.dx/2),0);
  let my=boxes.reduce((n,b)=>n+b.weight*(b.y+b.dy/2),0);
  let area=load.area;
  const noRoom=new Set<string>();
  for(const b of top){
    if(noRoom.has(b.productId))continue;
    const xs=new Set([gap/2,...ground.map(a=>a.x+a.dx+gap)]);
    const ys=new Set([margin,...ground.map(a=>a.y+a.dy+gap)]);
    let placed=false,free=false;
    for(const y of ys){
      if(y+b.dy>width-margin)continue;
      for(const x of xs){
        if(x+b.dx>length-gap/2||ground.some(a=>Math.max(x-a.x-a.dx,a.x-x-b.dx,y-a.y-a.dy,a.y-y-b.dy)<gap))continue;
        free=true;
        const nx=mx+(x-b.x)*b.weight,ny=my+(y-b.y)*b.weight;
        if(Math.max(Math.abs(nx/mass/length-.5),Math.abs(ny/mass/width-.5))>.09999)continue;
        const box={...b,x,y,z:0,layer:1};
        boxes[boxes.indexOf(b)]=box;
        ground.push(box);
        mx=nx;my=ny;area+=b.dx*b.dy;placed=true;
        break;
      }
      if(placed)break;
    }
    // Additional bases cannot create space for a previously blocked shape.
    if(!free)noRoom.add(b.productId);
  }
  if(area===load.area)return load;
  boxes.sort((a,b)=>a.x-b.x||a.y-b.y||a.z-b.z);
  return {...load,boxes,area};
}

export function lightTrials(bundles:Bundle[],container:ContainerSpec,s:ManifestSettings,
  gap:number,target:number,small:ContainerSpec|undefined,cover:boolean,progress:(n:number)=>void,draft=false){
  const total=bundles.reduce((v,b)=>v+b.lines.reduce((n,l)=>n+l.units,0),0);
  const choices:Trial[]=[];
  if(cover&&total<=600&&target<=s.limit&&target>=2){
    const floorOnly=!gap&&bundles.every(b=>b.lines.every(l=>!l.product.stackable));
    let full=floorOnly?floorCover(bundles,container,s.clearance,target):
      floorCover(bundles,container,s.clearance,target,true,false,gap);
    // Try another complete-kit cover before reducing an automatic gap.
    // Keep pallet fork entries fixed. Rotate a whole column together, never
    // a single elevated carton. The original orientations take precedence.
    if(!full&&!floorOnly&&bundles.some(b=>b.lines.some(({product:p})=>canTurnLoose(p))))
      full=floorCover(bundles,container,s.clearance,target,true,false,gap,true);
    if(full){
      const loads=full.loads.map(l=>lowerIntoGaps(l,s.clearance,gap));
      if(loads.some((l,i)=>l!==full.loads[i]))choices.push(dispatch({...full,loads}));
      choices.push(dispatch(full));
    }
  }
  progress(60);
  const passes=draft?1:Math.min(12,Math.max(2,Math.floor(6000/total)));
  for(let pass=0;pass<passes;pass++){
    const candidate=spacedTrial(bundles,container,s,pass,gap,draft?undefined:small);
    choices.push(dispatch(candidate));
    progress(60+Math.round(35*(pass+1)/passes));
  }
  // Mixed kits near the deck limit may strand one large indivisible set
  // even when several vehicles are still available. Try admitting bundles
  // by carton density and compare a full repack with the fast candidates.
  if(!draft&&cover&&total<=600&&bundles.length<=120&&target>=2&&
    choices.every(t=>t.unplaced.length||t.loads.length>target)){
    for(const pass of [48,49,51,52,55,62,66,71,"dense"] as const){
      const candidate=spacedTrial(bundles,container,s,pass,gap,small);
      choices.push(dispatch(candidate));
      if(!candidate.unplaced.length&&candidate.loads.length<=target)break;
    }
  }
  return choices;
}

export function lightMetrics(plans:PackingResult[],sheet:ManifestSheet,products:ProductInput[],
  container:ContainerSpec,s:ManifestSettings,lightLimitKg:number,requestedGap:number,trials:number):LightPolicy{
  const palletIds=new Set(sheet.rows.filter(r=>r.pallets||r.product.cargoType==="pallet").map(r=>r.product.id));
  let turns=0,onPallets=0,topKg=0,gap=Infinity;
  for(const plan of plans){
    const clear=manifestClearances(plan);
    topKg=Math.max(topKg,clear.topKg);
    if(clear.spacing!==null)gap=Math.min(gap,clear.spacing);
    for(const b of plan.placements){
      if(b.z>0&&(!withinMass(b.weight,lightLimitKg)||b.layer>2))
        throw Error("illegal upper unit");
      if(b.z>0&&palletIds.has(b.productId))onPallets++;
      if(b.orientation!=="LWH")turns++;
    }
  }
  if(gap+1e-6<requestedGap||onPallets)throw Error("invalid load spacing or stack");
  const layers=Object.fromEntries(sheet.rows.map((r,i)=>[r.row,stackLimit(products[i],container,s.clearance)]));
  return {lightLimitKg,gap:Number.isFinite(gap)?gap:requestedGap,topKg,turns,onPallets,layers,trials};
}
