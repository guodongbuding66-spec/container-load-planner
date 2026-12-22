import { MIXED_GAP_COPY } from "./mixed-gap-copy";
import {profileRearDoor,REAR_HEIGHT_SCREEN_REVISION,type RearDoorHeightProfile} from "./rear-door-profile";
import type { ContainerSpec, PackingResult, PlacedBox } from "./types";

export const TRANSPORT_GAP_REVIEW_MM = 150;
export const BROAD_FACE_RATIO = 0.9;
/** Changes to release-affecting geometry must retire reviews made under earlier screens. */
export const TRANSPORT_GAP_REVIEW_REVISION = "rear-height-screen-v2";
export function facePercent(fraction:number){
  if(fraction===1)return "100%";
  const cap=fraction<BROAD_FACE_RATIO?89.99:99.99;
  return Math.min(cap,Number((fraction*100).toFixed(2)))+"%";
}
export const MIXED_GAP_SCOPE: [string,string] = [MIXED_GAP_COPY.zh,MIXED_GAP_COPY.en];
/** A partial survey can confirm a positive obstruction-free carton ray, never that
 * arbitrary shaped goods are safe. This version is for review evidence only:
 * it does not change historical workspace or delivery identities. */
export const CARTON_RAY_REVISION = "partial-carton-rays-v1";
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
  /** Representative contiguous clear rectangle crossing subtraction tiles; not an extra CSV section. */
  apertureWitness?: boolean;
  /** Physical X boundary; absent when the vehicle's rear access is not established. */
  endBoundary?: "fixed-head" | "rear-door";
  /** The part of a rear-facing ray inside the longitudinal envelope occupied by cargo. */
  cargoRegionDepthMm?: number;
  cartonId: string;
  cartonNumber?: number;
  sku: string;
  neighborSku?: string;
  neighborId?: string;
  x: number; y: number; z: number;
  dx: number; dy: number; dz: number;
};

/** Product release screen, not an assertion of a regulatory transport limit. */
export function hasBlockingInternalCargoGap(report:(Pick<TransportGapReport,"complete"|"largestInternalMm">&Partial<Pick<TransportGapReport,"maxCumulativeMm"|"cartonRayRevision">>)|undefined) {
  return !!report && (report.complete || report.cartonRayRevision===CARTON_RAY_REVISION) && Math.max(report.largestInternalMm,report.maxCumulativeMm??0)>=TRANSPORT_GAP_REVIEW_MM-EPS;
}

// Product screening thresholds for large, broad wall-facing voids in closed
// loose-carton loads. Neither number is a transport safety certification.
export const TRANSPORT_WALL_VOID_REVIEW_MM = 300;
/** A contiguous aperture at least 300 mm wide and tall is not a narrow slit.
 * This independent shape screen cannot be defeated by falling just below 90%.
 * It is a conservative product review rule, not a transport standard. */
export const TRANSPORT_WALL_APERTURE_REVIEW_MM = TRANSPORT_WALL_VOID_REVIEW_MM;
type EndOpeningMetrics = {
  largestMm: number;
  broadMm: number;
  floorMm: number;
  openPatchMm: number;
};

export type EndBoundaryReview = {
  /** Both coordinates use the same usable-origin frame as placements. */
  cargoRearX: number;
  doorPlaneX: number;
  /** Uniform full-width rear suffix, not a per-ray distance or a restraint allowance. */
  clearRearMm: number;
  fixedHead: EndOpeningMetrics;
  /** Rear-facing openings measured only as far as cargoRearX. */
  rearIntrusion: EndOpeningMetrics;
  /** Exact same-height final-plan screen when complete and versioned; otherwise retain the conservative full-height screen. */
  heightProfile?: RearDoorHeightProfile;
};

type WallScreenReport = Pick<TransportGapReport,"complete"|"closedWalls"|"broadSideMm"|"broadEndMm"|"floorSideMm"|"floorEndMm">&
  Partial<Pick<TransportGapReport,"openPatchSideMm"|"openPatchEndMm"|"endBoundaries"|"cartonRayRevision">>;

const openingMax = (a:EndOpeningMetrics) => Math.max(a.broadMm,a.floorMm,a.openPatchMm);
export function screenedRearRecess(end:EndBoundaryReview) {
  const profile=end.heightProfile;
  const measures=[profile?.broadRelativeMm,profile?.floorRelativeMm,profile?.largestContinuousRelativeRecessMm];
  if(profile?.complete===true&&profile.screenRevision===REAR_HEIGHT_SCREEN_REVISION&&
    measures.every((n):n is number=>typeof n==="number"&&Number.isFinite(n)&&n>=0)){
    return {mm:Math.max(...measures as number[]),method:"same-height" as const};
  }
  return {mm:openingMax(end.rearIntrusion),method:"conservative" as const};
}

export function transportWallScreenDepths(report:WallScreenReport) {
  const sideMm=Math.max(report.broadSideMm,report.floorSideMm,report.openPatchSideMm??0);
  const end=report.endBoundaries;
  // Fixed X− and side walls are never clipped to the cargo envelope.
  // Legacy, unidentified and incomplete data never get the new door allowance.
  // Never infer the door recess of curved freight from its bounding box.
  if(!report.complete && report.cartonRayRevision===CARTON_RAY_REVISION)
    return {sideMm,endMm:end?openingMax(end.fixedHead):0};
  const endMm=end?Math.max(openingMax(end.fixedHead),screenedRearRecess(end).mm):
    Math.max(report.broadEndMm,report.floorEndMm,report.openPatchEndMm??0);
  return {sideMm,endMm};
}

export function hasBlockingWallVoid(report:WallScreenReport|undefined) {
  if(!report || (!report.complete && report.cartonRayRevision!==CARTON_RAY_REVISION) || !report.closedWalls)return false;
  const {sideMm,endMm}=transportWallScreenDepths(report);
  return Math.max(sideMm,endMm)>=TRANSPORT_WALL_VOID_REVIEW_MM-EPS;
}

export type TransportGapReport = {
  complete: boolean;
  cartonRayRevision?: typeof CARTON_RAY_REVISION;
  incompleteReason?: "scan-budget" | "exclusions" | "mixed-geometry";
  largestInternalMm: number;
  /** Single uninterrupted horizontal scan line, excluding wall clearance. */
  maxCumulativeMm: number;
  largestClearTravelMm: number;
  internalExposedAreaMm2: number;
  broadSideMm: number;
  broadEndMm: number;
  /** Largest registered depth for a qualifying clear rectangle. The joint search can stop after a wall is already blocked, so this is not an exhaustive maximum. */
  openPatchSideMm: number;
  openPatchEndMm: number;
  wholeSideMm: number;
  wholeEndMm: number;
  /** Floor intercepts use physical wall coordinates, including the reserve. */
  floorSideMm: number;
  floorEndMm: number;
  closedWalls: boolean;
  /** Present only when the rear door can be located and the rear clear plane is known. */
  endBoundaries?: EndBoundaryReview;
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

/** Cheap overlap predicate for face pairs; construct a patch only for an actual contact. */
function facesOverlap(a:Patch,b:Patch){
  return Math.min(a.z1,b.z1)-Math.max(a.z0,b.z0)>EPS &&
    Math.min(a.u1,b.u1)-Math.max(a.u0,b.u0)>EPS;
}
function compareGapExamples(a:TransportGap,b:TransportGap){
  return Number(b.kind === "between-cargo") - Number(a.kind === "between-cargo")
    || (b.clearTravelMm ?? 0) - (a.clearTravelMm ?? 0)
    || b.distanceMm - a.distanceMm || b.dx * b.dy * b.dz - a.dx * a.dy * a.dz;
}
function intersection(a: Patch, b: Patch): Patch | undefined {
  const z0=Math.max(a.z0,b.z0),z1=Math.min(a.z1,b.z1);
  if(!(z1-z0>EPS))return;
  const u0=Math.max(a.u0,b.u0),u1=Math.min(a.u1,b.u1);
  return u1-u0>EPS?{u0,u1,z0,z1}:undefined;
}

/** The contact is a positive-area intersection of the supplied patch. */
function appendSubtraction(out:Patch[],patch:Patch,occluded:Patch){
  if(occluded.u0-patch.u0>EPS)out.push({...patch,u1:occluded.u0});
  if(patch.u1-occluded.u1>EPS)out.push({...patch,u0:occluded.u1});
  if(occluded.z0-patch.z0>EPS)out.push({...occluded,z0:patch.z0,z1:occluded.z0});
  if(patch.z1-occluded.z1>EPS)out.push({...occluded,z0:occluded.z1,z1:patch.z1});
}

/** Find a contained square or larger rectangle without joining distinct slits.
 * In each horizontal slab the clear intervals are constant. Intersect those
 * unions over adjacent slabs, preserving gaps. A square can always start at
 * the lower edge of its first slab because no blocker changes inside it. */
function contiguousAperture(patches: readonly Patch[], step:()=>boolean):Patch|undefined {
  const min=TRANSPORT_WALL_APERTURE_REVIEW_MM;
  const levels=[...new Set(patches.flatMap(p=>[p.z0,p.z1]))].sort((a,b)=>a-b);
  type Span={u0:number;u1:number};
  const slabs:Span[][]=[];
  for(let i=0;i+1<levels.length;i++){
    const intervals:Span[]=[];
    for(const patch of patches){
      if(!step())return;
      if(patch.z0<=levels[i]&&patch.z1>=levels[i+1])intervals.push({u0:patch.u0,u1:patch.u1});
    }
    intervals.sort((a,b)=>a.u0-b.u0);
    const merged:Span[]=[];
    for(const span of intervals){
      const prev=merged[merged.length-1];
      if(prev&&span.u0<=prev.u1)prev.u1=Math.max(prev.u1,span.u1); else merged.push(span);
    }
    slabs.push(merged.filter(span=>span.u1-span.u0>=min-EPS));
  }
  for(let i=0;i<slabs.length;i++){
    let shared=slabs[i];
    for(let j=i;shared.length&&j<slabs.length;j++){
      if(!step())return;
      if(j>i){
        const next:Span[]=[];
        for(let a=0,b=0;a<shared.length&&b<slabs[j].length;){
          if(!step())return;
          const left=shared[a],right=slabs[j][b];
          const u0=Math.max(left.u0,right.u0),u1=Math.min(left.u1,right.u1);
          if(u1-u0>=min-EPS)next.push({u0,u1});
          if(left.u1<right.u1)a++;else b++;
        }
        shared=next;
      }
      if(shared.length&&levels[j+1]-levels[i]>=min-EPS)return {...shared[0],z0:levels[i],z1:levels[j+1]};
    }
  }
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
  container: Pick<ContainerSpec, "length" | "width" | "loadingAccess" | "category">,
  clearance: number,
  options: { internalOnly?: boolean; onGap?: (gap: TransportGap) => void } = {},
): TransportGapReport {
  return scanGapRays(boxes,container,clearance,options);
}
function scanGapRays(boxes:readonly Box[],container:Parameters<typeof scanTransportGaps>[1],clearance:number,
  {internalOnly=false,onGap}:Parameters<typeof scanTransportGaps>[3]={},exactCartons?:ReadonlySet<string>):TransportGapReport {
  const report: TransportGapReport = {
    complete: true, largestInternalMm: 0, maxCumulativeMm: 0, largestClearTravelMm: 0, internalExposedAreaMm2: 0, largestSideMm: 0, reviewSideAreaMm2: 0, wideSideAreaMm2: 0,
    broadEndMm: 0, broadSideMm: 0, openPatchSideMm: 0, openPatchEndMm: 0, wholeSideMm: 0, wholeEndMm: 0, floorSideMm: 0, floorEndMm: 0, closedWalls: container.loadingAccess !== "open", largestEndMm: 0, longestEndAreaMm2: 0, longEndAreaMm2: 0, affectedCartons: 0, examples: [],
  };
  if (boxes.length > MAX_SCAN_BOXES) return { ...report, complete: false, incompleteReason:"scan-budget" };
  if (!boxes.length) return report;
  const closedWalls = container.loadingAccess !== "open";
  // Standard closed ISO containers use the application's documented X+ rear door.
  // Don't infer a rear door for arbitrary unclassified/open space.
  const knownRear=container.loadingAccess==="rear"||(container.loadingAccess===undefined&&container.category==="container");
  const emptyOpening=():EndOpeningMetrics=>({largestMm:0,broadMm:0,floorMm:0,openPatchMm:0});
  if(!internalOnly&&knownRear){
    const cargoRearX=boxes.reduce((x,b)=>Math.max(x,b.x+b.dx),-Infinity);
    const doorPlaneX=container.length-clearance;
    if(Number.isFinite(cargoRearX)&&Number.isFinite(doorPlaneX)&&cargoRearX<=doorPlaneX+EPS){
      report.endBoundaries={cargoRearX,doorPlaneX,clearRearMm:Math.max(0,doorPlaneX-cargoRearX),
        fixedHead:emptyOpening(),rearIntrusion:emptyOpening()};
    }
  }
  const numbers=new Map<string,number>();
  for(let i=0;i<boxes.length;i++)numbers.set(boxes[i].id,i+1);
  const affected = new Set<string>();
  const largestByKind=new Map<string,TransportGap>();
  const broadMaxima=new Map<string,TransportGap>();
  const openPatchMaxima=new Map<string,TransportGap>();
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
  const registerAperture=(gap:TransportGap)=>{
    const key=gap.axis==="x"?"openPatchEndMm":"openPatchSideMm";
    const prior=openPatchMaxima.get(gap.kind);
    if(!prior||gap.distanceMm>prior.distanceMm||(gap.distanceMm===prior.distanceMm&&
      gap.dx*gap.dy*gap.dz>prior.dx*prior.dy*prior.dz)){
      report[key]=gap.distanceMm;
      openPatchMaxima.set(gap.kind,gap);
    }
  };
  const record = (
    axis: TransportGap["axis"], kind: TransportGap["kind"],
    face: PlacedFace, from: number, to: number, patch: Patch, neighbor?: Box, clearTravelMm?: number, faceFraction?: number, facingEnd?: TransportGap["endBoundary"],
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
    const classified=report.endBoundaries&&facingEnd?
      (facingEnd==="fixed-head"?report.endBoundaries.fixedHead:report.endBoundaries.rearIntrusion):undefined;
    const policyDepth=facingEnd==="rear-door"&&report.endBoundaries?
      Math.max(0,report.endBoundaries.cargoRearX-from):distanceMm;
    if(classified){
      classified.largestMm=Math.max(classified.largestMm,policyDepth);
      if(floor)classified.floorMm=Math.max(classified.floorMm,policyDepth);
      if(faceFraction!==undefined&&faceFraction>=BROAD_FACE_RATIO)classified.broadMm=Math.max(classified.broadMm,policyDepth);
      if(uSize>=TRANSPORT_WALL_APERTURE_REVIEW_MM-EPS&&patch.z1-patch.z0>=TRANSPORT_WALL_APERTURE_REVIEW_MM-EPS)
        classified.openPatchMm=Math.max(classified.openPatchMm,policyDepth);
    }
    const gap: TransportGap = {
      id: `transport-gap-${++serial}`, axis, kind, distanceMm, clearTravelMm, wholeFace, faceFraction,
      ...(classified?{endBoundary:facingEnd,cargoRegionDepthMm:policyDepth}:{}),
      cartonId: face.box.id, cartonNumber:numbers.get(face.box.id), sku: face.box.sku, neighborSku: neighbor?.sku, neighborId:neighbor?.id,
      x: axis === "x" ? from : patch.u0, y: axis === "y" ? from : patch.u0, z: patch.z0,
      dx: axis === "x" ? distanceMm : uSize, dy: axis === "y" ? distanceMm : uSize, dz: patch.z1 - patch.z0,
    };
    onGap?.(gap);
    if(kind!=="between-cargo"&&uSize>=TRANSPORT_WALL_APERTURE_REVIEW_MM-EPS&&
      gap.dz>=TRANSPORT_WALL_APERTURE_REVIEW_MM-EPS){
      registerAperture(gap);
    }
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
    // Retain the same stable first 16 examples without sorting the short
    // list again for every candidate wall or internal gap.
    let index=report.examples.length;
    while(index>0 && compareGapExamples(gap,report.examples[index-1])<0)index--;
    if(index<MAX_EXAMPLES){
      report.examples.splice(index,0,gap);
      if(report.examples.length>MAX_EXAMPLES)report.examples.pop();
    }
  };
  const directions=[1,-1] as const;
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
    // A wall-adjacent void can span multiple cargo faces. For one physical
    // wall all rays with enough depth share the same clear wall-normal band.
    type Ray={patch:Patch;depth:number;face:PlacedFace;fraction:number};
    const wallGroups=[{rays:[] as Ray[],alreadyBlocked:false},{rays:[] as Ray[],alreadyBlocked:false}];
    const rearIntrusionGroup=axis==="x"&&report.endBoundaries?{rays:[] as Ray[],alreadyBlocked:false}:undefined;
    function rememberWall(group:(typeof wallGroups)[number],depth:number,remaining:Patch[],face:PlacedFace,fraction:number) {
      const aperture=TRANSPORT_WALL_APERTURE_REVIEW_MM;
      if(depth<TRANSPORT_WALL_VOID_REVIEW_MM-EPS||group.alreadyBlocked)return true;
      if(fraction>=BROAD_FACE_RATIO||remaining.some(p=>p.u1-p.u0>=aperture-EPS&&p.z1-p.z0>=aperture-EPS)){
        group.alreadyBlocked=true;
        group.rays.length=0;
        return true;
      }
      for(const patch of remaining){
        if(++operations>MAX_SCAN_OPERATIONS){report.complete=false;return false;}
        group.rays.push({patch,depth,face,fraction});
      }
      return true;
    }
    for (const face of faces) {
      // Every envelope still occludes every ray. Only normal carton faces
      // may originate measured rays; internal rays must also end at a carton.
      if(exactCartons && !exactCartons.has(face.box.id))continue;
      for (const direction of directions) {
        const facing = direction === 1 ? faces : reverseFaces;
        const edge = direction === 1 ? face.to : -face.from;
        let clearTravelMm: number | undefined;
        let remaining = [face.patch];
        for (let i = lowerBoundFace(facing, edge, direction); i < facing.length && remaining.length; i++) {
          const other = facing[i];
          if (++operations > MAX_SCAN_OPERATIONS) { report.complete = false; break scan; }
          if (!facesOverlap(face.patch, other.patch)) continue;
          if (clearTravelMm === undefined) {
            clearTravelMm = Math.max(0, (direction === 1 ? other.from : -other.to) - edge);
            if (clearTravelMm > EPS) {
              report.largestClearTravelMm = Math.max(report.largestClearTravelMm, clearTravelMm);
            }
            if (direction === -1 && (internalOnly || !closedWalls)) break;
          }
          let next:Patch[]|undefined;
          for(let j=0;j<remaining.length;j++){
            const patch=remaining[j];
            const contact=intersection(patch,other.patch);
            if(!contact){next?.push(patch);continue;}
            if(direction===1 && (!exactCartons || exactCartons.has(other.box.id)))record(axis,"between-cargo",face,face.to,other.from,contact,other.box,clearTravelMm);
            next??=remaining.slice(0,j);
            appendSubtraction(next,patch,contact);
          }
          if(next)remaining=next;
          operations += remaining.length;
        }
        if (!internalOnly && closedWalls) {
          // Subtraction leaves disjoint rectangles. Sum only within this
          // face and direction. Retain individual markers, never a fictitious slot.
          const area=(p:Patch)=>(p.u1-p.u0)*(p.z1-p.z0);
          const total=area(face.patch);
          const fraction=total>0?Math.min(1,remaining.reduce((s,p)=>s+area(p),0)/total):0;
          const [from,to]=direction===1?[face.to,wallEnd]:[-clearance,face.from];
          const boundary=axis==="x"&&report.endBoundaries?(direction===1?"rear-door":"fixed-head"):undefined;
          for (const patch of remaining) record(axis,wallKind,face,from,to,patch,undefined,undefined,fraction,boundary);
          if(!rememberWall(wallGroups[direction===1?0:1],to-from,remaining,face,fraction))break scan;
          if(direction===1&&rearIntrusionGroup&&report.endBoundaries&&
            !rememberWall(rearIntrusionGroup,report.endBoundaries.cargoRearX-from,remaining,face,fraction))break scan;
        }
      }
    }
    accumulate();
    if(!report.complete)break;
    const scans=rearIntrusionGroup?[...wallGroups,rearIntrusionGroup]:wallGroups;
    for(let i=0;i<scans.length;i++){
      const {alreadyBlocked,rays}=scans[i];
      if(alreadyBlocked||rays.length<2)continue;
      const witness=contiguousAperture(rays.map(r=>r.patch),()=>{
        if(++operations>MAX_SCAN_OPERATIONS){report.complete=false;return false;}return true;
      });
      if(!report.complete)break scan;
      if(!witness)continue;
      const contributors=rays.filter(r=>intersection(witness,r.patch));
      if(!contributors.length)continue;
      const depth=contributors.reduce((min,r)=>Math.min(min,r.depth),Infinity),first=contributors[0];
      const sameCarton=contributors.every(r=>r.face.box.id===first.face.box.id);
      if(i===2&&report.endBoundaries){
        report.endBoundaries.rearIntrusion.openPatchMm=Math.max(report.endBoundaries.rearIntrusion.openPatchMm,depth);
        // This is a clipped classification, not an extra physical void to export or render.
        continue;
      }
      const from=i===0?wallEnd-depth:(-clearance||0),width=witness.u1-witness.u0;
      const boundary=axis==="x"&&report.endBoundaries?(i===0?"rear-door":"fixed-head"):undefined;
      if(boundary==="fixed-head"&&report.endBoundaries)
        report.endBoundaries.fixedHead.openPatchMm=Math.max(report.endBoundaries.fixedHead.openPatchMm,depth);
      registerAperture({id:`transport-aperture-${++serial}`,axis,kind:wallKind,distanceMm:depth,
        ...(boundary?{endBoundary:boundary,cargoRegionDepthMm:boundary==="fixed-head"?depth:
          Math.max(0,report.endBoundaries!.cargoRearX-from)}:{}),
        wholeFace:false,faceFraction:sameCarton?first.fraction:undefined,apertureWitness:true,
        cartonId:first.face.box.id,cartonNumber:numbers.get(first.face.box.id),sku:first.face.box.sku,
        x:axis==="x"?from:witness.u0,y:axis==="y"?from:witness.u0,z:witness.z0,
        dx:axis==="x"?depth:width,dy:axis==="y"?depth:width,dz:witness.z1-witness.z0});
    }
  }
  // Preserve a selectable example for each maximum even in a dense load.
  const maxima=[...largestByKind.values()].sort((a,b)=>Number(b.kind==="between-cargo")-Number(a.kind==="between-cargo"));
  report.examples=[...new Set([...maxima,...broadMaxima.values(),...openPatchMaxima.values(),...report.examples])].slice(0,MAX_EXAMPLES);
  report.affectedCartons = affected.size;
  if(!report.complete)report.incompleteReason="scan-budget";
  return report;
}

/** Attach the same-height door profile after the caller has verified that all
 * coordinates represent conventional rectangular cartons and no exclusions. */
export function addCartonRearHeightProfile(report:TransportGapReport, cartons:readonly Box[]) {
  if(report.complete&&report.endBoundaries)
    report.endBoundaries.heightProfile=profileRearDoor(cartons,report.endBoundaries.doorPlaneX,TRANSPORT_WALL_APERTURE_REVIEW_MM,BROAD_FACE_RATIO);
  return report;
}

const isPlanarCarton=(plan:PackingResult,box:PlacedBox)=>{
  const meta=plan.cargoDetails?.[box.productId];
  return !meta?.solidModel && (!meta?.cargoShape || meta.cargoShape==="box") && !box.nestedDepth
    && (!meta?.cargoType || meta.cargoType==="carton");
};
/** Same scope as the partial closed-vehicle carton screen, below. */
export function needsPartialCartonScreen(plan:PackingResult) {
  return plan.validation.valid && plan.workflow!=="pallet-only" && !plan.palletization && !plan.pallets?.length
    && !plan.floorPallets && plan.container.loadingAccess!=="open"
    && plan.placements.some(b=>isPlanarCarton(plan,b)) && plan.placements.some(b=>!isPlanarCarton(plan,b));
}

export function reviewTransportGaps(plan: PackingResult, support?: { loads:Map<string,number>; unknown:number }): TransportGapReport | undefined {
  if (!plan.validation.valid || !plan.placements.length || plan.workflow === "pallet-only"
    || plan.palletization || plan.pallets?.length || plan.floorPallets) return undefined;
  // Shape envelopes and nested goods do not represent planar contact surfaces.
  // A simple carton's protection gap is a spacing rule, not part of its physical box.
  const cartons = plan.placements.filter(b=>isPlanarCarton(plan,b));
  if (!cartons.length) return undefined;
  const mixed=cartons.length!==plan.placements.length && plan.container.loadingAccess!=="open";
  const evidenceCartons=mixed?new Set(cartons.map(b=>b.id)):undefined;
  if(mixed && plan.placements.length<=MAX_SCAN_BOXES){
    // Interlocking cargo may straddle the ray origin. Do not display or
    // classify an apparent clearance through the wall of a surrounding U-cradle.
    const others=plan.placements.filter(b=>!evidenceCartons!.has(b.id));
    if(cartons.some(a=>others.some(b=>a.x<b.x+b.dx && b.x<a.x+a.dx
      && a.y<b.y+b.dy && b.y<a.y+a.dy && a.z<b.z+b.dz && b.z<a.z+a.dz))){
      return {...scanTransportGaps([],plan.container,plan.clearance),complete:false,
        incompleteReason:plan.container.exclusions?.length?"exclusions":"mixed-geometry"};
    }
  }
  const report = scanGapRays(plan.placements, plan.container, plan.clearance, {},evidenceCartons);
  if(report.complete && report.closedWalls && plan.container.exclusions?.length)
    report.incompleteReason="exclusions";
  if(mixed && report.complete && !report.incompleteReason){
    report.complete=false;
    report.cartonRayRevision=CARTON_RAY_REVISION;
    if(!hasBlockingInternalCargoGap(report) && !hasBlockingWallVoid(report))
      report.incompleteReason="mixed-geometry";
  }
  report.complete &&= cartons.length === plan.placements.length && !plan.container.exclusions?.length;
  addCartonRearHeightProfile(report,cartons);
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
