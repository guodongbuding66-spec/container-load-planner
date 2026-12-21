/**
 * Straight, upright rectangular cartons only. Counts/margins use the shortest
 * decimal representation of each input, never a positive fitting tolerance.
 * The two-block layout is a constructive lower bound; it is not arbitrary
 * 2-D packing and says nothing about carton strength or transport securing.
 */
const ZERO=BigInt(0), ONE=BigInt(1), TWO=BigInt(2), TEN=BigInt(10), EDGE=BigInt(64), DIVISOR=BigInt(65), ENUM_LIMIT=BigInt(256);

type Decimal = { n: bigint; e: number };
function decimal(value: number): Decimal {
  const [m, exponent = "0"] = value.toString().toLowerCase().split("e");
  const [i, f = ""] = m.split(".");
  return {n: BigInt(i + f), e: Number(exponent) - f.length};
}
function grid(values: number[]) {
  const parts = values.map(decimal);
  const e = Math.min(...parts.map(p => p.e));
  return {e, ticks: parts.map(p => p.n * TEN ** BigInt(p.e - e))};
}
const positive = (n: number) => Number.isFinite(n) && n > 0;
const nonnegative = (n: number) => Number.isFinite(n) && n >= 0;
export function quickFloorRatio(limit: number, unit: number) {
  if (!nonnegative(limit) || !positive(unit)) return 0;
  const {ticks:[l,u]} = grid([limit,unit]);
  return Number(l/u);
}
export function quickLayersAvailable(limit: number, base: number, cartonHeight: number) {
  if (!nonnegative(limit) || !nonnegative(base) || !positive(cartonHeight) || limit <= base) return 0;
  const {ticks:[l,b,h]} = grid([limit,base,cartonHeight]);
  return Number((l-b)/h);
}
export type QuickLayerBlock = {x:number;y:number;dx:number;dy:number;cols:number;rows:number};
export type QuickPalletLayout = {count:number;exactCount:string;safeCount:boolean;groups:QuickLayerBlock[]};
export function quickPalletLayer(pl:number,pw:number,l:number,w:number):QuickPalletLayout {
  if (![pl,pw,l,w].every(positive)) return {count:0,exactCount:"0",safeCount:true,groups:[]};
  const {ticks:[P,Q,L,W],e} = grid([pl,pw,l,w]);
  const mm = (t:bigint) => Number(t.toString() + "e" + e);
  let best = -ONE;
  let groups:QuickLayerBlock[] = [];
  // Each candidate is two adjacent full strips. Preserve initial homogeneous
  // best on ties; no materialized boxes and no iteration proportional to stock.
  const scan = (vertical:boolean,turned:boolean) => {
    const extent = vertical?P:Q, span = vertical?Q:P;
    const a = (vertical!==turned)?L:W, b = (vertical!==turned)?W:L;
    const max = extent/a, rA = span/b, rB = span/a;
    const tryAt = (i:bigint) => {
      const off = i*a, j = (extent-off)/b;
      const n = i*rA + j*rB;
      if(n<=best)return;
      best=n;
      const block=(start:bigint, d:bigint, h:bigint, c:bigint, r:bigint):QuickLayerBlock => vertical?
       {x:mm(start),y:0,dx:mm(d),dy:mm(h),cols:Number(c),rows:Number(r)}:
       {x:0,y:mm(start),dx:mm(h),dy:mm(d),cols:Number(r),rows:Number(c)};
      groups=[];
      if(i>ZERO && rA>ZERO)groups.push(block(ZERO,a,b,i,rA));
      if(j>ZERO && rB>ZERO)groups.push(block(off,b,a,j,rB));
    };
    tryAt(max);tryAt(ZERO);
    if(a===b || !rA || !rB || max<TWO)return;
    // Exhaust every cut for ordinary orders; sample edge and interior cuts
    // for extreme manual dimensions. Both unsplit alternatives remain eligible.
    if(max<=ENUM_LIMIT) {for(let i=ONE;i<max;i++)tryAt(i);}
    else {for(let i=ONE;i<=EDGE;i++){tryAt(i);tryAt(max-i);tryAt(max*i/DIVISOR);}}
  };
  scan(true,false);if(L!==W){scan(true,true);scan(false,false);scan(false,true);}
  return {count:Number(best),exactCount:best.toString(),safeCount:best<=BigInt(Number.MAX_SAFE_INTEGER),groups};
}
