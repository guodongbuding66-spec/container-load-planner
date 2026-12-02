export type LabelRect = { x: number; y: number; width: number; height: number };
export function labelsOverlap(a: LabelRect, b: LabelRect, gap = 4) {
  return a.x < b.x + b.width + gap && a.x + a.width + gap > b.x && a.y < b.y + b.height + gap && a.y + a.height + gap > b.y;
}
/** Screen-space placement. An exhausted viewport returns null, never an overlapping label.
 * Scale both dimensions uniformly, and use viewport-edge/contact candidates as well as the anchor.
 * Candidate count is bounded for very dense scenes; overflow is deliberately hidden. */
export function tryLayoutSceneLabel(desired: LabelRect, viewport: { width: number; height: number }, occupied: readonly LabelRect[]): LabelRect | null {
  const margin = 8, gap = 4;
  if (![desired.x, desired.y, desired.width, desired.height, viewport.width, viewport.height].every(Number.isFinite) || desired.width <= 0 || desired.height <= 0 || viewport.width <= 2*margin || viewport.height <= 2*margin) return null;
  const ratio = Math.min(1, (viewport.width-2*margin)/desired.width, (viewport.height-2*margin)/desired.height);
  const width=desired.width*ratio, height=desired.height*ratio;
  // Do not draw unreadably tiny dimensions on a collapsed viewport.
  if (height < 12) return null;
  const maxX=viewport.width-margin-width, maxY=viewport.height-margin-height;
  const clampX=(x:number)=>Math.max(margin,Math.min(maxX,x));
  const clampY=(y:number)=>Math.max(margin,Math.min(maxY,y));
  const first={x:clampX(desired.x+(desired.width-width)/2),y:clampY(desired.y+(desired.height-height)/2),width,height};
  const free=(r:LabelRect)=>!occupied.some(o=>labelsOverlap(r,o,gap));
  if(free(first))return first;
  // At most 256 already placed labels: a hard work budget, not a claim of maximal packing.
  if(occupied.length>=256)return null;
  const xs=new Set([first.x,margin,maxX]),ys=new Set([first.y,margin,maxY]);
  for(const o of occupied){xs.add(clampX(o.x-width-gap));xs.add(clampX(o.x+o.width+gap));ys.add(clampY(o.y-height-gap));ys.add(clampY(o.y+o.height+gap));}
  const near=(values:Set<number>,anchor:number)=>[...values].sort((a,b)=>Math.abs(a-anchor)-Math.abs(b-anchor)||a-b).slice(0,32);
  let best:LabelRect|null=null, bestCost=Infinity;
  for(const x of near(xs,first.x))for(const y of near(ys,first.y)){
    const cost=(x-first.x)**2+(y-first.y)**2;
    if(cost>=bestCost)continue;
    const candidate={x,y,width,height};if(free(candidate)){best=candidate;bestCost=cost;}
  }
  return best;
}
