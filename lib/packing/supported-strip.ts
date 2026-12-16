import {cargoShapeOf} from "./cargo-shape";
import {getOrientations} from "./engine";
import {requiredSupport} from "./loading-rules";
import {usableCargoLength} from "./site-exclusions";
import type {PackingResult,ProductInput} from "./types";

type Strip = {width:number; need:number; length:number};
export type ClearRun = {x:number;y:number;z:number;span:number;band:number;dx:number;dy:number;dz:number;orientation:string};
type Cell = {x0:number;x1:number;y0:number;y1:number;z:number;top:number};
const sorted = (values:number[]) => [...new Set(values)].sort((a,b)=>a-b);

/** Full-footprint geometry only. Every possible bottom lies on the floor or
 * a top plane. Within one plane, the clear/support mask changes only at box
 * edges. Any successful footprint slides to an edge of its clear rectangle. */
export function inspectSupportedStrip(plan:PackingResult, products:ProductInput[], missing:ProductInput, visit?:(r:ClearRun)=>void) {
  const {container,clearance,placements}=plan;
  if (!plan.validation.valid || plan.workflow!=="direct" || plan.palletization || plan.floorPallets ||
      plan.pallets?.length || plan.dimensionScenario || container.exclusions?.length ||
      !placements.length || placements.length>650 || missing.rotationPolicy==="any" ||
      (missing.minimumSupportRatio ?? plan.loadingRules?.supportByType?.[missing.cargoType??"carton"]
        ?? requiredSupport(missing,plan.strategy))!==1) return;
  const byId=new Map(products.map(p=>[p.id,p]));
  const ordinary=(p?:ProductInput)=>p && cargoShapeOf(p)==="box" && !p.solidModel &&
    !p.protectionGap && !p.longSupport && !p.nestingDeltaHeightMm && (!p.cargoType || p.cargoType==="carton");
  if (!ordinary(missing) || placements.some(b=>b.nestedDepth || !ordinary(byId.get(b.productId)))) return;
  const length=usableCargoLength(container,clearance), width=container.width-2*clearance;
  const height=container.height-clearance, dz=missing.height;
  const faces=getOrientations(missing);
  if (!faces.length || faces.some(f=>f.label!=="LWH" && f.label!=="WLH")) return;
  const strips:Strip[]=faces.map(f=>({width:f.dy,need:f.dx,length:0}));
  const xs=sorted([0,length,...placements.flatMap(b=>[b.x,b.x+b.dx])]);
  const ys=sorted([0,width,...placements.flatMap(b=>[b.y,b.y+b.dy])]);
  const levels=sorted([0,...(missing.bottomOnly?[]:placements.map(b=>b.z+b.dz))]).filter(z=>z+dz<=height);
  if (!levels.length || xs[0]!==0 || ys[0]!==0 || xs.at(-1)!==length || ys.at(-1)!==width ||
      ![...xs,...ys,...levels,height,dz,missing.length,missing.width].every(Number.isInteger) ||
      placements.some(b=>!Number.isInteger(b.z)||!Number.isInteger(b.dz))) return;
  const nx=xs.length-1, ny=ys.length-1;
  // Decline expensive scans entirely. A partial maximum is not a bound.
  if (levels.length*(placements.length+nx*ny*strips.length)>600_000) return;
  const ix=new Map(xs.map((v,i)=>[v,i])), iy=new Map(ys.map((v,i)=>[v,i]));
  const boxes:Cell[]=placements.map(b=>({x0:ix.get(b.x)!,x1:ix.get(b.x+b.dx)!,
    y0:iy.get(b.y)!,y1:iy.get(b.y+b.dy)!,z:b.z,top:b.z+b.dz}));
  const mask=new Uint8Array(nx*ny);
  const paint=(b:Cell,value:number)=>{
    for(let y=b.y0;y<b.y1;y++)mask.fill(value,y*nx+b.x0,y*nx+b.x1);
  };
  let budget=1_200_000;
  for(const z of levels){
    mask.fill(z===0?1:0);
    for(const b of boxes)if(b.top===z)paint(b,1);
    for(const b of boxes)if(b.top>z && b.z<z+dz)paint(b,0);
    for(const [index,strip] of strips.entries()){
      for(let lo=0;lo<ny && ys[lo]+strip.width<=width;lo++){
        let hi=lo+1;
        while(ys[hi]-ys[lo]<strip.width)hi++;
        budget-=nx*(hi-lo);
        if(budget<0)return;
        let start=0;
        // A clear run may cross any number of box edges. End it at the
        // first obstruction or unsupported cell, including a 1 mm slit.
        for(let x=0;x<=nx;x++){
          let blocked=x===nx;
          if(!blocked)for(let y=lo;y<hi;y++)if(!mask[y*nx+x]){blocked=true;break;}
          if(!blocked)continue;
          const span=xs[x]-xs[start];
          strip.length=Math.max(strip.length,span);
          if(visit&&span>=strip.need)visit({x:xs[start],y:ys[lo],z,span,band:ys[hi]-ys[lo],
            dx:strip.need,dy:strip.width,dz,orientation:faces[index].label});
          start=x+1;
        }
      }
    }
  }
  return {sku:missing.sku,planes:levels.length,strips,hasSpace:strips.some(s=>s.length>=s.need)};
}
