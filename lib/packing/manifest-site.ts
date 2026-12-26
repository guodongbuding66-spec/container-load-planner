import type {PackingResult, PlacedBox} from "./types";
import {quarterTurn,validTurn,type TurnInput} from "./manifest-site-turn";
import type {SiteMeasure} from "./manifest-site-field";

export const forkFields = [
  "truckWidth", "truckLength", "mast", "forkLength", "forkSpan", "rise",
  "maxLift", "payload", "turnRadius", "apron",
] as const;
export type ForkField = typeof forkFields[number];
// User-confirmed travel on each side, with payload already de-rated for
// the actual load centre, attachment, lift height and side-shift range.
export type Forklift = Record<ForkField, number> & TurnInput & {sideShift?:number; minForkLength?:number};
export type SitePhase = "load" | "unload";
export type SiteIssue = "wall" | "roof" | "corridor" | "tip" | "short" | "span"
  | "sweep" | "center" | "capacity" | "lift" | "turn" | "radius";
export type ForkStep = {
  box: PlacedBox;
  ordinal: number;
  issues: SiteIssue[];
  blocking: string[];
  shift: number;
  forkLength: number;
  side: number;
  head: number;
};
export type SiteOptions = {forklift: Forklift; all: boolean; palletIds: string[]};
export type SiteRequest = {selected: number; locked: number; spacing: number; reserve: number; padding?: number;measure?:SiteMeasure; machine?: SiteOptions};
const EPS = 1e-7;

export function hasMachine(values: Partial<Forklift>):values is Forklift {
  if(!validTurn(values)||!validTravel(values.sideShift)||!validRange(values))return false;
  return forkFields.every(k => {
    const n=values[k];
    return n!==undefined && Number.isFinite(n) && n>0 && n<=1e6;
  });
}

function validRange({minForkLength:min,forkLength:max}:Partial<Forklift>){
  return min===undefined||Number.isFinite(min)&&min>0&&max!==undefined&&min<=max;
}

// A fixed fork cannot retract at the back wall. Only a confirmed range
// permits a different length pre-set for a whole straight leg.
function workingLength(f:Forklift,depth:number){
  if(!validRange(f))throw Error("equipment");
  return f.minForkLength===undefined?f.forkLength:Math.max(f.minForkLength,Math.min(depth,f.forkLength));
}

function validTravel(n:number|undefined){
  return n===undefined||Number.isFinite(n)&&n>=0&&n<=1e6;
}

// Fork and load stay aligned. Choose one fixed body alignment for the
// entire straight leg, never an unmodelled lateral manoeuvre in the box.
// Obstacles exclude open intervals of truck centre positions. Moving to
// the nearest edge on either side can only extend across overlapping
// exclusions. If no alignment clears, preserve the original warnings.
function alignTruck(center:number,left:number,right:number,face:number,others:PlacedBox[],f:Forklift,margin:number){
  const half=f.truckWidth/2,travel=f.sideShift!;
  let low=Math.max(left+half+margin,center-travel),high=Math.min(right-half-margin,center+travel);
  if(low>high+EPS)return;
  const exclusions=others.filter(a=>a.x+a.dx>face+EPS&&a.z+a.dz>EPS&&a.z<f.mast-EPS)
    .map(a=>[a.y-half-margin,a.y+a.dy+half+margin]);
  const start=Math.max(low,Math.min(high,center));
  low=high=start;
  exclusions.sort((a,b)=>a[0]-b[0]);
  for(const [a,b] of exclusions)if(high>a+EPS&&high<b-EPS)high=b;
  exclusions.sort((a,b)=>b[1]-a[1]);
  for(const [a,b] of exclusions)if(low>a+EPS&&low<b-EPS)low=a;
  const fit=(n:number)=>n>=left+half+margin-EPS&&n<=right-half-margin+EPS&&Math.abs(n-center)<=travel+EPS;
  if(fit(low)&&(!fit(high)||Math.abs(low-center)<=Math.abs(high-center)))return low-center;
  return fit(high)?high-center:undefined;
}

// Coordinates match the manifest. The outer width of both tines is
// treated as one solid span. The swept box extends to the door end.
// Check vertical transfer separately at the destination.
export function forkStep(plan:PackingResult, b:PlacedBox, ordinal:number, others:Iterable<PlacedBox>, f:Forklift):ForkStep {
  const {clearance:g,container:c}=plan;
  const issues=new Set<SiteIssue>();
  const blocking:string[]=[];
  const center=b.y+b.dy/2;
  const face=b.x+b.dx;
  const forkLength=workingLength(f,b.dx);
  const tip=face-forkLength;
  const floor=b.z+f.rise;
  const left=(c.width-Math.min(c.width,c.doorWidth))/2;
  const right=c.width-left-2*g;
  if(!validTravel(f.sideShift))throw Error("equipment");
  const obstacles=f.sideShift?Array.from(others):undefined;
  // Prefer one more clearance of separation if the declared stroke and
  // loaded turn diameter allow it. Keep the nearest legal path otherwise.
  const diameter=(offset:number)=>Math.max(
    Math.hypot(f.truckLength+b.dx,(f.truckWidth+b.dy)/2+Math.abs(offset)),
    Math.hypot(f.truckLength+forkLength,(f.truckWidth+f.forkSpan)/2+Math.abs(offset))
  );
  const buffered=obstacles&&alignTruck(center,left,right,face,obstacles,f,g);
  const shift=buffered!==undefined&&diameter(buffered)<=2*f.turnRadius+EPS?buffered:
    obstacles?alignTruck(center,left,right,face,obstacles,f,0)??0:0;
  const bodyCenter=center+shift;
  const width=Math.max(b.dy,f.forkSpan);
  const side=Math.min(Math.min(center-left,right-center)-width/2,
    Math.min(bodyCenter-left,right-bodyCenter)-f.truckWidth/2);
  const head=Math.min(c.height,c.doorHeight)-g-Math.max(f.mast,floor+b.dz);
  if (side < -EPS) issues.add("wall");
  if (head < -EPS) issues.add("roof");
  if (tip < -EPS) issues.add("tip");
  // Full support depth is a conservative screen, not a universal minimum.
  if (forkLength < b.dx-EPS) issues.add("short");
  if (f.forkSpan > b.dy+EPS) issues.add("span");
  if (f.payload < b.weight) issues.add("capacity");
  // Half depth assumes a uniform mass distribution, flush against the
  // fork face. A flagged load centre requires a different verified chart.
  if (f.centerLimit!==undefined&&b.dx/2>f.centerLimit+EPS)issues.add("center");
  const sweep=quarterTurn(plan,b,f,shift,forkLength);
  if(sweep&&sweep.candidates[0].margin < -EPS)issues.add("sweep");
  if (f.maxLift < floor-EPS) issues.add("lift");
  // A loaded outer turning circle must at least enclose the two opposite
  // extremities. This lower bound cannot predict a vehicle's turn radius.
  const diagonal=diameter(shift);
  if (f.turnRadius*2+EPS < Math.max(diagonal,width)) issues.add("radius");
  if (2*(f.turnRadius+g)>f.apron+EPS) issues.add("turn");
  for (const other of obstacles??others) {
    const sweeps=(x:number,w:number,lo:number,hi:number,y=center) =>
      other.x+other.dx>x+EPS && other.y+other.dy>y-w/2+EPS && other.y<y+w/2-EPS &&
      other.z+other.dz>lo+EPS && other.z<hi-EPS;
    const moving=sweeps(b.x,b.dy,floor,floor+b.dz);
    const transfer=other.x<face-EPS && sweeps(b.x,b.dy,b.z,floor+b.dz);
    const body=sweeps(face,f.truckWidth,0,f.mast,bodyCenter);
    // Fork tine thickness and pocket geometry remain site checks.
    const fork=sweeps(tip,f.forkSpan,b.z,floor);
    if (moving || transfer || body || fork) {
      issues.add("corridor");
      blocking.push(other.id);
    }
  }
  return {box:b,ordinal,issues:[...issues],blocking,shift,forkLength,side,head};
}

export function forkReplay(
  plan:PackingResult, unload:string[], phase:SitePhase, machine:SiteOptions
):ForkStep[] {
  if (!hasMachine(machine.forklift)) throw Error("equipment");
  const boxes=plan.placements;
  const byId=new Map(boxes.map(b=>[b.id,b]));
  if (byId.size!==boxes.length || new Set(unload).size!==boxes.length ||
     unload.length!==boxes.length || unload.some(x=>!byId.has(x))) throw Error("sequence");
  const pallets=new Set(machine.palletIds);
  const order=phase==="load"?boxes:unload.map(id=>byId.get(id)!);
  const present=new Set<PlacedBox>(phase==="load"?[]:boxes);
  const rows:ForkStep[]=[];
  order.forEach((b,i)=>{
    if (phase==="unload") present.delete(b);
    // Even when only pallets are lifted, the other items stay obstacles.
    if (machine.all || pallets.has(b.productId)) {
      rows.push(forkStep(plan,b,i+1,present,machine.forklift));
    }
    if (phase==="load") present.add(b);
  });
  return rows;
}

export type ForkRequirement = {
  id:string; load:number; unload:number; depth:number; weight:number; width:number;
  forkLength:number; reachLimit:number; side:number; truckLimit:number; loadShift:number; unloadShift:number; issues:SiteIssue[];
};

/** Geometry of both loaded legs with the declared vehicle, measured stacks
 * and actual sequence. The full footprint depth is a conservative reference,
 * not a certified fork length. Re-run after any span, lift or order change. */
export function forkRequirements(plan:PackingResult,unload:string[],machine:SiteOptions):ForkRequirement[]{
  const {forklift:f}=machine;
  const {container:c,clearance:g}=plan;
  const left=(c.width-Math.min(c.width,c.doorWidth))/2, right=c.width-left-2*g;
  const entering=forkReplay(plan,unload,"load",machine);
  const leaving=new Map(forkReplay(plan,unload,"unload",machine).map(r=>[r.box.id,r]));
  const exit=new Map(unload.map((id,i)=>[id,i+1]));
  return entering.map(row=>{
    const b=row.box, out=leaving.get(b.id)!;
    const center=b.y+b.dy/2,face=b.x+b.dx;
    const loadY=center+row.shift,unloadY=center+out.shift;
    let truckLimit=2*Math.min(loadY-left,right-loadY,unloadY-left,right-unloadY),reachLimit=face;
    for(const [i,a] of plan.placements.entries()){
      // Earlier loads and later unloads are the union of the two obstacle sets.
      const onLoad=i+1<row.ordinal,onUnload=exit.get(a.id)!>out.ordinal;
      if(!onLoad&&!onUnload)continue;
      const clearance=Math.max(a.y-center,center-a.y-a.dy);
      if(a.x+a.dx>face+EPS&&a.z<f.mast-EPS&&a.z+a.dz>EPS){
        const widthAt=(y:number)=>2*Math.max(a.y-y,y-a.y-a.dy);
        if(onLoad)truckLimit=Math.min(truckLimit,widthAt(loadY));
        if(onUnload)truckLimit=Math.min(truckLimit,widthAt(unloadY));
      }
      if(clearance<f.forkSpan/2-EPS&&a.z+a.dz>b.z+EPS&&a.z<b.z+f.rise-EPS)
        reachLimit=Math.min(reachLimit,face-a.x-a.dx);
    }
    return {id:b.id,load:row.ordinal,unload:out.ordinal,depth:b.dx,weight:b.weight,width:b.dy,
      forkLength:row.forkLength,reachLimit:Math.max(0,reachLimit),truckLimit:Math.max(0,truckLimit),side:Math.min(row.side,out.side),
      loadShift:row.shift,unloadShift:out.shift,
      issues:[...new Set([...row.issues,...out.issues])]};
  });
}

/** Interpolate the loaded leg only. No turning or horizontal side shift
 * inside. Body offset is pre-set for the full straight leg. The final fifth is vertical transfer at the destination. */
export function forkFrame(plan:PackingResult,box:PlacedBox,f:Forklift,phase:SitePhase,progress:number,shift=0){
  const p=Math.max(0, Math.min(1,phase==="load"?progress:1-progress));
  const forkLength=workingLength(f,box.dx);
  const outside=plan.container.length-plan.clearance+Math.max(0,forkLength-box.dx);
  const x=box.x + (outside-box.x) * Math.max(0,1-p/.8);
  const z=box.z + f.rise * Math.min(1,(1-p)/.2);
  const y=box.y+box.dy/2;
  return { x, z, face:x+box.dx, tip:x+box.dx-forkLength,
           truckY:y+shift-f.truckWidth/2, forkY:y-f.forkSpan/2 };
}
