/** Bounded open-order dual-shoulder search. The projection is a ranker, never a pass oracle. */
import { setupDualShoulder, type Inputs, type Shape } from "./dual-shoulder-geometry";
type Frame={left:number;right:number;head:number;door:number};
type ProxyScore={internal:number;side:number;end:number;floorSide:number;floorEnd:number;voidVolume:number;exposure:number;gradient:number};
class Twister {
  private state=new Uint32Array(624);
  private next=624;
  constructor(seed:number){this.state[0]=seed>>>0;for(let i=1;i<624;i++){const x=this.state[i-1];this.state[i]=(Math.imul(1812433253,x^(x>>>30))+i)>>>0;}}
  uint(){
    const s=this.state;if(this.next>=624){for(let i=0;i<624;i++){const x=(s[i]&0x80000000)|(s[(i+1)%624]&0x7fffffff);s[i]=s[(i+397)%624]^(x>>>1)^((x&1)?0x9908b0df:0);}this.next=0;}
    let y=s[this.next++];y^=y>>>11;y^=(y<<7)&0x9d2c5680;y^=(y<<15)&0xefc60000;y^=y>>>18;return y>>>0;
  }
}
type Column=Shape&{top:number;i:number;j:number;k:number;l:number};
/**
 * Compress 1-D boundaries once per projection. Index endpoints directly in
 * the columns so the grid never scales with the number of millimetres.
 */
class Edges {
  points: number[] = [];
  private sorted: number[] = [];
  private ranks: number[] = [];

  compress(lo: number, hi: number, columns: Column[], count: number, transverse: boolean) {
    const { points, sorted, ranks } = this;
    // The family has only a few dozen columns with many repeated edges.
    // Insertion sort on indices avoids per-trial maps, sets and key tuples.
    let n = 0;
    const add = (v: number) => {
      let k = n;
      points[n] = v;
      while (k && points[sorted[k - 1]] > v) {
        sorted[k] = sorted[k - 1];
        k--;
      }
      sorted[k] = n++;
    };
    add(lo);
    add(hi);
    for (let a = 0; a < count; a++) {
      const b = columns[a];
      const start = transverse ? b.y : b.x;
      add(start);
      add(start + (transverse ? b.dy : b.dx));
    }
    let previous = Number.NaN, index = -1;
    for (let a = 0; a < n; a++) {
      const value = points[sorted[a]];
      if (value !== previous) { previous = value; index++; }
      ranks[sorted[a]] = index;
    }
    for (let a = 0; a < count; a++) {
      const b = columns[a];
      const start = ranks[2 * a + 2], end = ranks[2 * a + 3];
      if (transverse) { b.k = start; b.l = end; }
      else { b.i = start; b.j = end; }
    }
    // Copy from each original endpoint rather than reading an already
    // overwritten location when the order is not monotonic.
    for (let a = 0; a < n; a++) sorted[ranks[a]] = points[a];
    for (let a = 0; a <= index; a++) points[a] = sorted[a];
    return index;
  }
}

export function createShoulderRanker() {
  // This workspace belongs to a single search, never to a worker or a
  // module. Callbacks may start a second solver without sharing state.
  const xs = new Edges(), ys = new Edges(), groups: Column[] = [];
  let h = new Float64Array(0);
  const before = [new Float64Array(0), new Float64Array(0)];
  const after = [new Float64Array(0), new Float64Array(0)];
  const heights: number[] = [], left: number[] = [], right: number[] = [];

  return function rank(boxes: Shape[], frame: Frame): ProxyScore {
    let count = 0;
    for (const b of boxes) {
      const p = groups[count - 1];
      if (p && p.x === b.x && p.y === b.y && p.dx === b.dx && p.dy === b.dy &&
          p.t === b.t && p.top === b.z) {
        p.top += b.dz;
        continue;
      }
      const c = groups[count];
      if (!c) {
        groups.push({ ...b, top: b.z + b.dz, i: 0, j: 0, k: 0, l: 0 });
      } else {
        c.t = b.t; c.x = b.x; c.y = b.y; c.z = b.z;
        c.dx = b.dx; c.dy = b.dy; c.dz = b.dz; c.top = b.z + b.dz;
      }
      count++;
    }
    const nx = xs.compress(frame.head, frame.door, groups, count, false);
    const ny = ys.compress(frame.left, frame.right, groups, count, true);
    const x = xs.points, y = ys.points, n = nx * ny;
    if (h.length < n) {
      const capacity = Math.max(n, h.length * 2);
      h = new Float64Array(capacity);
      for (let axis = 0; axis < 2; axis++) {
        before[axis] = new Float64Array(capacity);
        after[axis] = new Float64Array(capacity);
      }
    } else {
      h.fill(0, 0, n);
    }
    for (let a = 0; a < count; a++) {
      const b = groups[a];
      for (let iy = b.k; iy < b.l; iy++) for (let ix = b.i; ix < b.j; ix++) {
        const cell = iy * nx + ix;
        if (b.top > h[cell]) h[cell] = b.top;
      }
    }
    let internal = 0, voidVolume = 0, exposure = 0, gradient = 0;
    let side = 0, end = 0, floorSide = 0, floorEnd = 0;
    for (let axis = 0; axis < 2; axis++) {
      const across = axis ? nx : ny, along = axis ? ny : nx;
      const edges = axis ? y : x, outside = axis ? x : y;
      for (let r = 0; r < across; r++) {
        const offset = r * along, delta = outside[r + 1] - outside[r];
        let front = 0, back = 0, runs = 0, last = -1;
        for (let k = 0; k < along; k++) {
          const z = axis ? h[k * nx + r] : h[r * nx + k];
          before[axis][offset + k] = front;
          if (z > front) front = z;
          if (!z) continue;
          if (last >= 0 && heights[last] === z && right[last] === edges[k]) {
            right[last] = edges[k + 1];
            continue;
          }
          // Stable descending runs. Evaluate a height only when all
          // the other columns at that height have joined the profile.
          let m = runs++;
          while (m && heights[m - 1] < z) {
            heights[m] = heights[m - 1];
            left[m] = left[m - 1];
            right[m] = right[m - 1];
            m--;
          }
          heights[m] = z; left[m] = edges[k]; right[m] = edges[k + 1];
          last = m;
        }
        for (let k = along - 1; k >= 0; k--) {
          const z = axis ? h[k * nx + r] : h[r * nx + k];
          after[axis][offset + k] = back;
          if (z > back) back = z;
          voidVolume += Math.max(0, Math.min(back, before[axis][offset + k]) - z) * (edges[k + 1] - edges[k]) * delta;
        }
        let lo = Infinity, hi = -Infinity, active = 0;
        for (let k = 0; k < runs; k++) {
          lo = Math.min(lo, left[k]); hi = Math.max(hi, right[k]); active += right[k] - left[k];
          if (k + 1 === runs || heights[k + 1] !== heights[k]) internal = Math.max(internal, hi - lo - active);
        }
      }
    }
    for (let a = 0; a < count; a++) {
      const b = groups[a];
      for (let axis = 0; axis < 2; axis++) for (let dir = 0; dir < 2; dir++) {
        const lo = axis ? b.i : b.k, hi = axis ? b.j : b.l;
        const along = axis ? (dir ? b.l - 1 : b.k) : (dir ? b.j - 1 : b.i);
        const stride = axis ? ny : nx, edges = axis ? x : y;
        const dst = axis ? (dir ? frame.right - b.y - b.dy : b.y - frame.left)
          : (dir ? frame.door - b.x - b.dx : b.x - frame.head);
        let open = 0, base = 0;
        const area = b.dz * (edges[hi] - edges[lo]), obs = dir ? after[axis] : before[axis];
        for (let k = lo; k < hi; k++) {
          const d = edges[k + 1] - edges[k], z = obs[k * stride + along];
          open += d * Math.max(0, Math.min(b.dz, b.top - z));
          base += d * Math.max(0, Math.min(b.dz, b.z + b.dz - z));
        }
        const f = open / area;
        if (f > .8999999) {
          if (axis) side = Math.max(side, dst); else end = Math.max(end, dst);
          exposure += open * Math.max(0, dst - 299);
        }
        if (!b.z && base > .9999999 * area) {
          if (axis) floorSide = Math.max(floorSide, dst); else floorEnd = Math.max(floorEnd, dst);
        }
        if (dst >= 300 && f > .52) {
          const d = Math.max(0, f - .76), s = Math.pow(Math.max(0, f - .52), 2);
          gradient += Math.sqrt(area / 1e5) * Math.sqrt(dst / 300) * (12 * d + 1.8 * s);
        }
      }
    }
    return { internal, side, end, floorSide, floorEnd, voidVolume, exposure, gradient };
  };
}

export function rankShoulderProjection(boxes: Shape[], frame: Frame): ProxyScore {
  return createShoulderRanker()(boxes, frame);
}
type SearchStats={iterations:number;shortlists:number;deadline:boolean};
export function searchDualShoulder<T>(input:Inputs,validate:(b:Shape[])=>T|undefined,
  opts:{limit?:number;deadlineMs?:number;seed?:number;onStats?:(x:SearchStats)=>void}={}):T|undefined {
  const context=setupDualShoulder(input);if(!context)return undefined;
  const deadline=performance.now()+(opts.deadlineMs??40000),limit=opts.limit??180000;
  const ranker = createShoulderRanker();
  const rng=new Twister(opts.seed??121221),ri=(n:number)=>rng.uint()%n;
  const hard=[.3,.75,1.4,1.9,.7],walls=[1.1,.85,.55,.14,.85];
  const elite=hard.map(()=>context.seed()),best=hard.map(()=>Infinity),tie=[Infinity,Infinity,Infinity],seen=new Set<string>();
  let round=0,shortlists=0,exploratory=0,hitDeadline=false;
  const finish=()=>opts.onStats?.({iterations:round,shortlists,deadline:hitDeadline});
  while(round<limit){
    const mode=ri(5),schedule=1200+ri(1000);let current=Infinity;const scale=ri(3)?180:580;
    let state=round&&ri(12)?elite[mode]:context.seed();
    for(let k=0;k<schedule&&round<limit;k++,round++){
      if(!(round&127)&&performance.now()>deadline){hitDeadline=true;finish();return;}
      const next=context.clone(state);if(round)context.mutate(next,ri);
      const boxes=context.build(next);if(!boxes)continue;
      const q=ranker(boxes,context.physical),ex=Math.max(0,q.end-299)+Math.max(0,q.side-299)+Math.max(0,Math.max(q.floorSide,q.floorEnd)-299);
      const iv=Math.max(0,q.internal-149),y=Math.sqrt(q.voidVolume/1e6),z=Math.sqrt(q.exposure/1e6);
      let score=Infinity;
      for(let j=0;j<5;j++){const a=iv*hard[j]+ex*walls[j]+(j===4?18:6)*y+(j===4?12:4)*z+q.gradient*.05;
        if(a<best[j]){best[j]=a;elite[j]=next;}if(j===mode)score=a;
      }
      // Raw rear-wall distances remain part of the heuristic's smooth score. They are not a
      // rejection condition here: only an exact same-height validation may decide that gate.
      const rank=[iv+ex,iv?1e7+100*iv+ex:ex,ex?1e7+100*ex+iv:iv];
      let improved=false;
      for(let j=0;j<3;j++){rank[j]+=y*.0002+q.gradient*.000015;if(rank[j]<tie[j]-1e-6){tie[j]=rank[j];improved=true;}}
      if(iv===0&&q.side<300&&q.floorSide<300&&(improved||(!ex&&exploratory<12))){
        const key=boxes.map(b=>[b.t,b.x,b.y,b.z,b.dx,b.dy,b.dz].join(",")).join(";");
        if(!seen.has(key)){seen.add(key);shortlists++;if(!improved)exploratory++;const result=validate(boxes);if(result!==undefined){finish();return result;}}
      }
      const t=scale*Math.pow(.00055,k/schedule);
      if(score<current||rng.uint()/4294967295<Math.exp((current-score)/t)){state=next;current=score;}
    }
  }
  finish();
}
