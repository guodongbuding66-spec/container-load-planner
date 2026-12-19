import { scaledPayloadMasses } from "./payload-capacity";
import type { OrientationCode, PlacedBox, ProductInput } from "./types";
import type { Exact2DItemSpec } from "./multi-sku-exact-2d";

type RectChoice = { i: number; x: number; y: number; mask: bigint; size: number;
  o: { dx: number; dy: number; dz: number; label: OrientationCode } };
type MakePlacement = (
  product: ProductInput, index: number, point: {x:number;y:number;z:number},
  orientation: RectChoice["o"], layer: number
) => PlacedBox;
const ZERO = BigInt(0), ONE = BigInt(1);
const SCALE = 1000, EPS = 1e-6;

function gcd(x: number, y: number): number {
  while (y) [x, y] = [y, x % y];
  return x;
}
function gridValue(n: number): number | undefined {
  const v = Math.round(n * SCALE);
  return Number.isSafeInteger(v) && v > 0 && Math.abs(v / SCALE - n) <= Math.max(Number.EPSILON, Math.abs(n) * Number.EPSILON * 4) ? v : undefined;
}

/**
 * Extra candidate finder for small, commensurate rectangular floor plans.
 * Branch on the first unused cell, including the deliberate-empty choice.
 * Unlike growth from a previously placed rectangle, this can build pinwheels.
 * Bounded in cells, nodes and wall time; no general 3D optimality claim.
 */
export function compactLattice2d(
  length: number, width: number, maxWeight: number, specs: Exact2DItemSpec[],
  make: MakePlacement, scorePlan: (b: PlacedBox[]) => number,
  validate: (b: PlacedBox[]) => boolean,
): PlacedBox[] | undefined {
  const items = [...specs].sort((a,b)=>a.product.id < b.product.id ? -1 : a.product.id > b.product.id ? 1 : 0);
  const quantity = items.reduce((n,s)=>n+s.qty,0);
  if (items.length < 2 || items.length > 5 || quantity > 16 ||
      items.some(s=>s.orients.some(o=>Math.abs(o.dz-s.product.height) >= EPS))) return;
  let sx = 0, sy = 0;
  for(const s of items) for(const o of s.orients) {
    const x=gridValue(o.dx), y=gridValue(o.dy);
    if(!x || !y) return;
    sx=gcd(sx,x); sy=gcd(sy,y);
  }
  if(!sx||!sy) return;
  const L=Math.floor((length+EPS)*SCALE/sx), W=Math.floor((width+EPS)*SCALE/sy),
    cells=L*W;
  if(!Number.isSafeInteger(cells)||cells<1||cells>36) return;

  const at: RectChoice[][] = Array.from({length:cells},()=>[]);
  const unitScore = items.map(s=>scorePlan([make(s.product,0,{x:0,y:0,z:0},s.orients[0],1)]));
  if(unitScore.some(x=>!Number.isFinite(x)||x<=0)) return;
  let minSize=Infinity;
  const bit=(x:number)=>ONE<<BigInt(x);
  for (const [i,s] of items.entries()) for(const o of s.orients){
    const l=Math.round(o.dx*SCALE/sx),w=Math.round(o.dy*SCALE/sy);
    minSize=Math.min(minSize,l*w);
    for(let y=0;y+w<=W;y++)for(let x=0;x+l<=L;x++){
      let mask=ZERO;
      for(let yy=y;yy<y+w;yy++)for(let xx=x;xx<x+l;xx++)mask|=bit(yy*L+xx);
      at[y*L+x].push({i,x:x*sx/SCALE,y:y*sy/SCALE,mask,size:l*w,o});
    }
  }
  for(const choices of at) choices.sort((a,b)=>unitScore[b.i]-unitScore[a.i] || a.size-b.size || a.i-b.i);
  // Compare kg exactly at each branch: five 19.46 kg cartons fit 97.3 kg,
  // but not a payload even one decimal increment below that limit.
  const masses = scaledPayloadMasses([maxWeight, ...items.map(s=>s.product.weight)]);
  if (!masses) return;
  const [capacity, ...unitMass] = masses;
  const deadline=performance.now()+18;
  const highest=Math.max(...unitScore), left=items.map(s=>s.qty), seen=new Set<string>();
  const placed:RectChoice[]=[];
  let best:RectChoice[]=[];let bestScore=0,bestArea=0,states=0;
  function search(covered:bigint, coveredCount:number, first:number, amount:bigint, score:number, area:number){
    if (score>bestScore || (score===bestScore&&area>bestArea)) {
      best=placed.slice(); bestScore=score; bestArea=area;
    }
    if (states>=25000 || ((states&127)===0 && performance.now()>deadline)) return;
    states++;
    if(coveredCount===cells || score+Math.floor((cells-coveredCount)/minSize)*highest<bestScore)return;
    while(covered&bit(first))first++;
    // Covered includes intentionally skipped cells. Same mask and inventory
    // imply identical remaining decisions; score/area follow from inventory.
    const key=covered.toString(36)+":"+left.join(",");
    if(seen.has(key))return;
    seen.add(key);
    for(const rect of at[first]){
      const i=rect.i,mass=unitMass[i];
      if(!left[i] || (covered&rect.mask) || amount+mass>capacity)continue;
      left[i]--; placed.push(rect);
      search(covered|rect.mask,coveredCount+rect.size,first+1,amount+mass,score+unitScore[i],area+rect.size);
      placed.pop(); left[i]++;
    }
    search(covered|bit(first),coveredCount+1,first+1,amount,score,area);
  }
  search(ZERO,0,0,ZERO,0,0);
  if(!best.length)return;
  const output=best.map((r,k)=>make(items[r.i].product,k,{x:r.x,y:r.y,z:0},r.o,1));
  return validate(output) ? output : undefined;
}
