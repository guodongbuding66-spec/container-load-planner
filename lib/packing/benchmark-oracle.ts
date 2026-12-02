import type { PackingRequest, PackingResult, ProductInput, PlacedBox } from "./types";

export interface OracleCheckResult {
  collisions: number;
  oobCount: number;
  floatingCount: number;
  weightOverLimit: boolean;
  conservationErrors: number;
  kitIntegrityErrors: number;
  passed: boolean;
}

/** Index by top height and sorted X intervals; query only possible contacts. */
export function makeSupportLookup<T extends {x:number;y:number;dx:number;dy:number;topZ:number}>(faces: readonly T[], tolerance: number) {
  if(!Number.isFinite(tolerance)||tolerance<=0)throw Error("Invalid contact tolerance");
  const bins = new Map<number,{faces:T[];maxDx:number}>();
  for (const face of faces) {
    if (![face.x,face.y,face.dx,face.dy,face.topZ].every(Number.isFinite) || face.dx<=0 || face.dy<=0) continue;
    const key=Math.floor(face.topZ/tolerance);
    const bucket=bins.get(key);
    if(bucket){bucket.faces.push(face);bucket.maxDx=Math.max(bucket.maxDx,face.dx);}else bins.set(key,{faces:[face],maxDx:face.dx});
  }
  for(const b of bins.values())b.faces.sort((a,b)=>a.x-b.x);
  return (z:number,x?:number,dx?:number): T[] => {
    const key=Math.floor(z/tolerance),out:T[]=[];
    const useX=x!==undefined&&dx!==undefined;
    for(const k of [key-1,key,key+1]){
      const bin=bins.get(k);if(!bin)continue;
      const {faces,maxDx}=bin;
      let start=0;
      if(useX){
        // Any possible overlap starts no farther left than x - largest face width.
        let hi=faces.length;
        while(start<hi){const mid=(start+hi)>>>1;if(faces[mid].x+maxDx<=x)start=mid+1;else hi=mid;}
      }
      for(let i=start;i<faces.length;i++){
        const f=faces[i];if(useX&&f.x>=x+dx)break;
        if(Math.abs(f.topZ-z)<=tolerance&&(!useX||f.x+f.dx>x))out.push(f);
      }
    }
    return out;
  };
}

/** All-pair AABB intersection count with an exact X-axis broad phase. */
export function countAabbCollisions(boxes: readonly PlacedBox[], eps=0.5): number {
  const sorted=boxes.filter(b=>[b.x,b.y,b.z,b.dx,b.dy,b.dz].every(Number.isFinite)&&b.dx>0&&b.dy>0&&b.dz>0).sort((a,b)=>a.x-b.x);
  let collisions=0;
  for(let i=0;i<sorted.length;i++){
    const a=sorted[i];
    for(let j=i+1;j<sorted.length;j++){
      const b=sorted[j];
      if(a.x+a.dx-b.x<=eps)break;
      const ox=Math.min(a.x+a.dx,b.x+b.dx)-Math.max(a.x,b.x);
      const oy=Math.min(a.y+a.dy,b.y+b.dy)-Math.max(a.y,b.y);
      const oz=Math.min(a.z+a.dz,b.z+b.dz)-Math.max(a.z,b.z);
      if(ox>eps&&oy>eps&&oz>eps)collisions++;
    }
  }
  return collisions;
}

/**
 * Independent zero-trust 3D physical & mathematical oracle:
 * verifies AABB non-overlap, strict container boundary containment,
 * gravity bottom-support, payload limit, quantity conservation, and kit atomicity.
 */
export function verifyPackingOracle(
  result: Pick<PackingResult, "container" | "placements" | "pallets" | "summaries"> & { metrics: Pick<PackingResult["metrics"], "grossWeight"> },
  request: PackingRequest,
): OracleCheckResult {
  const EPS = 0.5;
  const boxes = result.placements;
  // Coordinates use the usable interior origin, not the outer container wall.
  // Never trust a result-supplied container or payload limit.
  const c=request.container;
  const gap=request.clearance;
  if(!c || ![c.length,c.width,c.height,c.maxWeight,gap,c.rearDoorClearanceMm??0].every(Number.isFinite) || gap<0 || (c.rearDoorClearanceMm??0)<0 || c.maxWeight<0) throw Error("Invalid benchmark container");
  const cL = c.length-2*gap-(c.loadingAccess==="open"?0:c.rearDoorClearanceMm??0);
  const cW = c.width-2*gap;
  const cH = c.height-gap;
  const maxW = c.maxWeight;
  if(cL<=0||cW<=0||cH<=0)throw Error("Invalid benchmark usable interior");

  const collisions = countAabbCollisions(boxes,EPS);
  let oobCount = 0;
  let floatingCount = 0;
  let totalCargoWeight = 0;
  let sourceCargoWeight = 0;
  const products=new Map(request.products.map(p=>[p.id,p]));

  for (const b of boxes) {
    totalCargoWeight += b.weight;
    sourceCargoWeight += products.get(b.productId)?.weight ?? b.weight;
    if (
      ![b.x,b.y,b.z,b.dx,b.dy,b.dz,b.weight].every(Number.isFinite) || b.dx<=0 || b.dy<=0 || b.dz<=0 || b.weight<0 ||
      b.x < -EPS ||
      b.y < -EPS ||
      b.z < -EPS ||
      b.x + b.dx > cL + EPS ||
      b.y + b.dy > cW + EPS ||
      b.z + b.dz > cH + EPS
    ) {
      oobCount++;
    }
  }

  const faces = [
    ...boxes.map(b=>({x:b.x,y:b.y,dx:b.dx,dy:b.dy,topZ:b.z+b.dz,box:b})),
    ...(result.pallets??[]).map(p=>({x:p.x,y:p.y,dx:p.dx,dy:p.dy,topZ:p.z+p.dz,box:null})),
  ];
  const lookup=makeSupportLookup(faces,EPS);
  for (const a of boxes) {
    if (a.z <= EPS) continue;
    let supportedArea=0;
    for(const b of lookup(a.z,a.x,a.dx)){
      if(b.box===a)continue;
      const ox=Math.max(0,Math.min(a.x+a.dx,b.x+b.dx)-Math.max(a.x,b.x));
      const oy=Math.max(0,Math.min(a.y+a.dy,b.y+b.dy)-Math.max(a.y,b.y));
      supportedArea+=ox*oy;
    }
    const baseArea=a.dx*a.dy;
    if(baseArea>0&&supportedArea/baseArea<0.25)floatingCount++;
  }

  const grossWeight = Math.max(totalCargoWeight, sourceCargoWeight, result.metrics.grossWeight ?? 0);
  const weightOverLimit = !Number.isFinite(grossWeight) || grossWeight > maxW + 0.1;

  // Quantity conservation check
  let conservationErrors = 0;
  const placedByProduct = new Map<string, number>();
  const summaries=new Map(result.summaries.map(s=>[s.productId,s]));
  const ids=new Set<string>();
  conservationErrors+=request.products.length-products.size+result.summaries.length-summaries.size;
  for(const id of summaries.keys())if(!products.has(id))conservationErrors++;
  for (const b of boxes) {
    if(!products.has(b.productId)||typeof b.id!=="string"||!b.id.trim()||ids.has(b.id)||b.supportOnly)conservationErrors++;
    ids.add(b.id);
    placedByProduct.set(b.productId, (placedByProduct.get(b.productId) ?? 0) + 1);
  }
  for (const p of request.products) {
    const placed = placedByProduct.get(p.id) ?? 0;
    const summary = summaries.get(p.id);
    if (!summary || summary.loaded !== placed || placed > p.quantity) {
      conservationErrors++;
    }
  }

  // Kit atomicity check
  let kitIntegrityErrors = 0;
  const kits = new Map<string, ProductInput[]>();
  for (const p of request.products) {
    const code = p.setCode?.trim();
    if (code) kits.set(code, [...(kits.get(code) ?? []), p]);
  }
  for (const [, members] of kits) {
    const ratios = members.map((m) => (placedByProduct.get(m.id) ?? 0) / (m.unitsPerSet ?? 1));
    if (!ratios.every((r) => Number.isInteger(r) && r === ratios[0])) {
      kitIntegrityErrors++;
    }
  }

  return {
    collisions,
    oobCount,
    floatingCount,
    weightOverLimit,
    conservationErrors,
    kitIntegrityErrors,
    passed:
      collisions === 0 &&
      oobCount === 0 &&
      floatingCount === 0 &&
      !weightOverLimit &&
      conservationErrors === 0 &&
      kitIntegrityErrors === 0,
  };
}
