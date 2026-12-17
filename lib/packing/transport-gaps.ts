import type { ContainerSpec, PackingResult, PlacedBox } from "./types";

export const TRANSPORT_GAP_REVIEW_MM = 150;
export const BROAD_FACE_RATIO = 0.9;
export function facePercent(fraction:number){
  if(fraction===1)return "100%";
  const cap=fraction<BROAD_FACE_RATIO?89.99:99.99;
  return Math.min(cap,Number((fraction*100).toFixed(2)))+"%";
}
const EPS = 0.0001;
const MAX_SCAN_BOXES = 1600;
const MAX_SCAN_OPERATIONS = 1_200_000;
const MAX_EXAMPLES = 16;

type Box = Pick<PlacedBox, "id" | "sku" | "x" | "y" | "z" | "dx" | "dy" | "dz">;
type Patch = { u0: number; u1: number; z0: number; z1: number };
type PlacedFace = { box: Box; from: number; to: number; patch: Patch };
export type TransportGap = {
  id: string;
  axis: "x" | "y";
  kind: "between-cargo" | "side-wall" | "container-end";
  distanceMm: number;
  clearTravelMm?: number;
  /** Wall/end sight line spans this carton's complete face. */
  wholeFace?: boolean;
  /** Union of visible patches on this face toward this one wall. */
  faceFraction?: number;
  cartonId: string;
  cartonNumber?: number;
  sku: string;
  neighborSku?: string;
  neighborId?: string;
  x: number; y: number; z: number;
  dx: number; dy: number; dz: number;
};

export type TransportGapReport = {
  complete: boolean;
  largestInternalMm: number;
  /** Single uninterrupted horizontal scan line, excluding wall clearance. */
  maxCumulativeMm: number;
  largestClearTravelMm: number;
  internalExposedAreaMm2: number;
  broadSideMm: number;
  broadEndMm: number;
  wholeSideMm: number;
  wholeEndMm: number;
  /** Floor intercepts use physical wall coordinates, including the reserve. */
  floorSideMm: number;
  floorEndMm: number;
  closedWalls: boolean;
  largestSideMm: number;
  /** Exposed faces reaching a side wall at the review threshold and beyond one metre. */
  reviewSideAreaMm2: number;
  wideSideAreaMm2: number;
  supportReview?: {
    spanning: number;
    unknown: number;
    peakKg: number;
    peakSku: string;
    examples: {id:string; sku:string; x:number; y:number; z:number; supports:number}[];
  };
  largestEndMm: number;
  /** Sum of unobstructed face patches tied at the longest end distance. */
  longestEndAreaMm2: number;
  /** Summed end-facing sections with > 3 m of unobstructed space. Comparison only. */
  longEndAreaMm2: number;
  affectedCartons: number;
  examples: TransportGap[];
};

function intersection(a: Patch, b: Patch): Patch | undefined {
  const common = { u0: Math.max(a.u0, b.u0), u1: Math.min(a.u1, b.u1), z0: Math.max(a.z0, b.z0), z1: Math.min(a.z1, b.z1) };
  return common.u1 - common.u0 > EPS && common.z1 - common.z0 > EPS ? common : undefined;
}

function subtract(patch: Patch, occluded: Patch): Patch[] {
  return [
    { ...patch, u1: occluded.u0 },
    { ...patch, u0: occluded.u1 },
    { ...occluded, z0: patch.z0, z1: occluded.z0 },
    { ...occluded, z0: occluded.z1, z1: patch.z1 },
  ].filter(p => p.u1 - p.u0 > EPS && p.z1 - p.z0 > EPS);
}

function lowerBoundFace(faces: readonly PlacedFace[], edge: number, direction: number) {
  let low = 0;
  let high = faces.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    const distance = direction === 1 ? faces[middle].from : -faces[middle].to;
    if (distance < edge - EPS) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** Nearest facing surfaces on each horizontal axis, at the same height.
 * A contacting carton occludes only the part of the face it actually covers.
 * Never project a higher layer down into a void or count the same face pair twice. */
export function scanTransportGaps(
  boxes: readonly Box[],
  container: Pick<ContainerSpec, "length" | "width" | "loadingAccess">,
  clearance: number,
  { internalOnly = false, onGap }: { internalOnly?: boolean; onGap?: (gap: TransportGap) => void } = {},
): TransportGapReport {
  const report: TransportGapReport = {
    complete: true, largestInternalMm: 0, maxCumulativeMm: 0, largestClearTravelMm: 0, internalExposedAreaMm2: 0, largestSideMm: 0, reviewSideAreaMm2: 0, wideSideAreaMm2: 0,
    broadEndMm: 0, broadSideMm: 0, wholeSideMm: 0, wholeEndMm: 0, floorSideMm: 0, floorEndMm: 0, closedWalls: container.loadingAccess !== "open", largestEndMm: 0, longestEndAreaMm2: 0, longEndAreaMm2: 0, affectedCartons: 0, examples: [],
  };
  if (boxes.length > MAX_SCAN_BOXES) return { ...report, complete: false };
  if (!boxes.length) return report;
  const closedWalls = container.loadingAccess !== "open";
  const numbers=new Map(boxes.map((b,i)=>[b.id,i+1]));
  const affected = new Set<string>();
  const largestByKind=new Map<string,TransportGap>();
  const broadMaxima=new Map<string,TransportGap>();
  let operations = 0;
  let serial = 0;
  // Each gap covers a rectangle on the perpendicular plane. Sweep that plane,
  // removing intervals before adding neighbours sharing the same boundary.
  // Summing only overlapping rectangles avoids adding different lanes or tiers.
  const strips: {u:number;z0:number;z1:number;delta:number}[]=[];
  function accumulate() {
    if(!strips.length)return;
    const levels=[...new Set(strips.flatMap(e=>[e.z0,e.z1]))].sort((a,b)=>a-b);
    const index=new Map(levels.map((z,i)=>[z,i]));
    const totals=new Float64Array(levels.length);
    strips.sort((a,b)=>a.u-b.u || a.delta-b.delta);
    for(const {z0,z1,delta} of strips){
      const end=index.get(z1)!;
      for(let k=index.get(z0)!;k<end;k++){
        if(++operations>MAX_SCAN_OPERATIONS){report.complete=false;return;}
        totals[k]+=delta;
        report.maxCumulativeMm=Math.max(report.maxCumulativeMm,totals[k]);
      }
    }
    strips.length=0;
  }
  const record = (
    axis: TransportGap["axis"], kind: TransportGap["kind"],
    face: PlacedFace, from: number, to: number, patch: Patch, neighbor?: Box, clearTravelMm?: number, faceFraction?: number,
  ) => {
    const distanceMm = to - from;
    if(distanceMm<=EPS)return;
    if(kind==="between-cargo"){
      report.largestInternalMm=Math.max(report.largestInternalMm,distanceMm);
      if(!internalOnly){
        if(strips.length>=100_000){report.complete=false;return;}
        strips.push({u:patch.u0,z0:patch.z0,z1:patch.z1,delta:distanceMm},
          {u:patch.u1,z0:patch.z0,z1:patch.z1,delta:-distanceMm});
      }
    }
    // A narrow strip beside a step can extend to the door without giving the
    // full carton freedom to move. Report unobstructed floor faces separately.
    // Uncut patches retain the original face. Compare every edge, including
    // the lower edge: a full-width slit above a blocker is still partial.
    const wholeFace=kind!=="between-cargo"&&patch.z0===face.patch.z0&&patch.z1===face.patch.z1&&
      patch.u0===face.patch.u0&&patch.u1===face.patch.u1;
    const floor=wholeFace&&patch.z0<=EPS;
    if(wholeFace){
      const key=axis==="x"?"wholeEndMm":"wholeSideMm";
      report[key]=Math.max(report[key],distanceMm);
    }
    if(floor){
      const key=axis==="x"?"floorEndMm":"floorSideMm";
      report[key]=Math.max(report[key],distanceMm);
    }

    if (kind==="between-cargo"||distanceMm>=TRANSPORT_GAP_REVIEW_MM-EPS) affected.add(face.box.id);
    if (neighbor) affected.add(neighbor.id);
    const uSize = patch.u1 - patch.u0;
    if (kind === "between-cargo") {
      report.internalExposedAreaMm2 += uSize * (patch.z1 - patch.z0);
    } else if (kind === "side-wall") {
      const area=uSize*(patch.z1-patch.z0);
      if(distanceMm>=TRANSPORT_GAP_REVIEW_MM-EPS)report.reviewSideAreaMm2+=area;
      if(distanceMm>1000+EPS)report.wideSideAreaMm2+=area;
      report.largestSideMm = Math.max(report.largestSideMm, distanceMm);
    } else {
      if (distanceMm > 3000 + EPS) report.longEndAreaMm2 += uSize * (patch.z1 - patch.z0);
      if (distanceMm > report.largestEndMm + EPS) report.longestEndAreaMm2 = 0;
      if (distanceMm >= report.largestEndMm - EPS)
        report.longestEndAreaMm2 += uSize * (patch.z1 - patch.z0);
      report.largestEndMm = Math.max(report.largestEndMm, distanceMm);
    }
    if (internalOnly) return;
    const gap: TransportGap = {
      id: `transport-gap-${++serial}`, axis, kind, distanceMm, clearTravelMm, wholeFace, faceFraction,
      cartonId: face.box.id, cartonNumber:numbers.get(face.box.id), sku: face.box.sku, neighborSku: neighbor?.sku, neighborId:neighbor?.id,
      x: axis === "x" ? from : patch.u0, y: axis === "y" ? from : patch.u0, z: patch.z0,
      dx: axis === "x" ? distanceMm : uSize, dy: axis === "y" ? distanceMm : uSize, dz: patch.z1 - patch.z0,
    };
    onGap?.(gap);
    if(faceFraction!==undefined&&faceFraction>=BROAD_FACE_RATIO){
      const key=axis==="x"?"broadEndMm":"broadSideMm";
      const prior=broadMaxima.get(kind);
      if(!prior||distanceMm>prior.distanceMm||(distanceMm===prior.distanceMm&&
        gap.dx*gap.dy*gap.dz>prior.dx*prior.dy*prior.dz)){
        report[key]=distanceMm;
        broadMaxima.set(kind,gap);
      }
    }
    if(distanceMm>(largestByKind.get(kind)?.distanceMm??0))largestByKind.set(kind,gap);
    if(wholeFace&&distanceMm>(largestByKind.get("whole-"+kind)?.distanceMm??0))largestByKind.set("whole-"+kind,gap);
    if(floor&&distanceMm>(largestByKind.get("floor-"+kind)?.distanceMm??0))largestByKind.set("floor-"+kind,gap);
    if(kind!=="between-cargo"&&distanceMm<TRANSPORT_GAP_REVIEW_MM-EPS)return;
    report.examples.push(gap);
    report.examples.sort((a, b) => Number(b.kind === "between-cargo") - Number(a.kind === "between-cargo")
      || (b.clearTravelMm ?? 0) - (a.clearTravelMm ?? 0)
      || b.distanceMm - a.distanceMm || b.dx * b.dy * b.dz - a.dx * a.dy * a.dz);
    if (report.examples.length > MAX_EXAMPLES) report.examples.pop();
  };
  scan: for (const axis of ["x", "y"] as const) {
    const horizontal = axis === "x" ? "y" : "x";
    const alongSize = axis === "x" ? "dx" : "dy";
    const crossSize = axis === "x" ? "dy" : "dx";
    const wallEnd = (axis === "x" ? container.length : container.width) - clearance;
    const wallKind = axis === "x" ? "container-end" : "side-wall";
    const faces = boxes.map(box => ({
      box, from: box[axis], to: box[axis] + box[alongSize],
      patch: { u0: box[horizontal], u1: box[horizontal] + box[crossSize], z0: box.z, z1: box.z + box.dz },
    })).sort((a, b) => a.from - b.from);
    const reverseFaces = [...faces].sort((a, b) => b.to - a.to);
    for (const face of faces) {
      for (const direction of [1, -1]) {
        const facing = direction === 1 ? faces : reverseFaces;
        const edge = direction === 1 ? face.to : -face.from;
        let clearTravelMm: number | undefined;
        let remaining = [face.patch];
        for (let i = lowerBoundFace(facing, edge, direction); i < facing.length && remaining.length; i++) {
          const other = facing[i];
          if (++operations > MAX_SCAN_OPERATIONS) { report.complete = false; break scan; }
          if (!intersection(face.patch, other.patch)) continue;
          if (clearTravelMm === undefined) {
            clearTravelMm = Math.max(0, (direction === 1 ? other.from : -other.to) - edge);
            if (clearTravelMm > EPS) {
              report.largestClearTravelMm = Math.max(report.largestClearTravelMm, clearTravelMm);
            }
            if (direction === -1 && (internalOnly || !closedWalls)) break;
          }
          remaining = remaining.flatMap(patch => {
            const contact = intersection(patch, other.patch);
            if (!contact) return [patch];
            if (direction === 1) record(axis, "between-cargo", face, face.to, other.from, contact, other.box, clearTravelMm);
            return subtract(patch, contact);
          });
          operations += remaining.length;
        }
        if (!internalOnly && closedWalls) {
          // Subtraction leaves disjoint rectangles. Sum only within this
          // face and direction. Retain individual markers, never a fictitious slot.
          const area=(p:Patch)=>(p.u1-p.u0)*(p.z1-p.z0);
          const total=area(face.patch);
          const fraction=total>0?Math.min(1,remaining.reduce((s,p)=>s+area(p),0)/total):0;
          for (const patch of remaining) {
            const [from,to]=direction===1?[face.to,wallEnd]:[-clearance,face.from];
            record(axis,wallKind,face,from,to,patch,undefined,undefined,fraction);
          }
        }
      }
    }
    accumulate();
    if(!report.complete)break;
  }
  // Preserve a selectable example for each maximum even in a dense load.
  const maxima=[...largestByKind.values()].sort((a,b)=>Number(b.kind==="between-cargo")-Number(a.kind==="between-cargo"));
  report.examples=[...new Set([...maxima,...broadMaxima.values(),...report.examples])].slice(0,MAX_EXAMPLES);
  report.affectedCartons = affected.size;
  return report;
}

export function reviewTransportGaps(plan: PackingResult, support?: { loads:Map<string,number>; unknown:number }): TransportGapReport | undefined {
  if (!plan.validation.valid || !plan.placements.length || plan.workflow === "pallet-only"
    || plan.palletization || plan.pallets?.length || plan.floorPallets) return undefined;
  // Shape envelopes and nested goods do not represent planar contact surfaces.
  const cartons = plan.placements.filter(box => {
    const meta = plan.cargoDetails?.[box.productId];
    return !meta?.solidModel && (!meta?.cargoShape || meta.cargoShape === "box") && !box.nestedDepth
      && (!meta?.cargoType || meta.cargoType === "carton") && !meta?.protectionGap;
  });
  if (!cartons.length) return undefined;
  const report = scanTransportGaps(plan.placements, plan.container, plan.clearance);
  report.complete &&= cartons.length === plan.placements.length && !plan.container.exclusions?.length;
  if(report.complete&&support){
    const details:NonNullable<TransportGapReport["supportReview"]>={spanning:0,unknown:support.unknown,peakKg:0,peakSku:"",examples:[]};
    const tops = new Map<number,Box[]>();
    for(const b of cartons){
      const key=Math.round((b.z+b.dz)/EPS);
      const list=tops.get(key)??[];
      list.push(b);
      tops.set(key,list);
    }
    for(const b of cartons){
      const load=support.loads.get(b.id)??0;
      if(load>details.peakKg){details.peakKg=load;details.peakSku=b.sku;}
      if(b.z<=EPS)continue;
      const supports=tops.get(Math.round(b.z/EPS))?.filter(t=>
        Math.min(t.x+t.dx,b.x+b.dx)-Math.max(t.x,b.x)>EPS&&Math.min(t.y+t.dy,b.y+b.dy)-Math.max(t.y,b.y)>EPS).length??0;
      if(supports>1){
        details.spanning++;
        if(details.examples.length<20)details.examples.push({id:b.id,sku:b.sku,x:b.x,y:b.y,z:b.z,supports});
      }
    }
    report.supportReview=details;
  }
  return report;
}
