import type {PackingResult, PlacedBox} from "./types";
import type {SiteMeasure} from "./manifest-site-field";

export const forkFields = [
  "truckWidth", "truckLength", "mast", "forkLength", "forkSpan", "rise",
  "maxLift", "payload", "turnRadius", "apron",
] as const;
export type ForkField = typeof forkFields[number];
export type Forklift = Record<ForkField, number>;
export type SitePhase = "load" | "unload";
export type SiteIssue = "wall" | "roof" | "corridor" | "tip" | "short" | "span"
  | "capacity" | "lift" | "turn" | "radius";
export type ForkStep = {
  box: PlacedBox;
  ordinal: number;
  issues: SiteIssue[];
  blocking: string[];
  side: number;
  head: number;
};
export type SiteOptions = {forklift: Forklift; all: boolean; palletIds: string[]};
export type SiteRequest = {selected: number; locked: number; spacing: number; reserve: number; padding?: number;measure?:SiteMeasure; machine?: SiteOptions};
const EPS = 1e-7;

export function hasMachine(values: Partial<Forklift>):values is Forklift {
  return forkFields.every(k => {
    const n=values[k];
    return n!==undefined && Number.isFinite(n) && n>0 && n<=1e6;
  });
}

// Coordinates match the manifest. The body and the fork are centred on the
// handling unit. The outer width of both tines is treated as one solid span.
// The swept box extends to the door end. Vertical transfer at the final
// position is checked separately to avoid skipping the initial/final lift.
export function forkStep(plan:PackingResult, b:PlacedBox, ordinal:number, others:Iterable<PlacedBox>, f:Forklift):ForkStep {
  const {clearance:g,container:c}=plan;
  const issues=new Set<SiteIssue>();
  const blocking:string[]=[];
  const center=b.y+b.dy/2;
  const face=b.x+b.dx;
  const tip=face-f.forkLength;
  const floor=b.z+f.rise;
  const left=(c.width-Math.min(c.width,c.doorWidth))/2;
  const right=c.width-left-2*g;
  const width=Math.max(f.truckWidth,b.dy,f.forkSpan);
  const side=Math.min(center-left,right-center)-width/2;
  const head=Math.min(c.height,c.doorHeight)-g-Math.max(f.mast,floor+b.dz);
  if (side < -EPS) issues.add("wall");
  if (head < -EPS) issues.add("roof");
  if (tip < -EPS) issues.add("tip");
  // Full support depth is a conservative screen, not a universal minimum.
  if (f.forkLength < b.dx-EPS) issues.add("short");
  if (f.forkSpan > b.dy+EPS) issues.add("span");
  if (f.payload < b.weight) issues.add("capacity");
  if (f.maxLift < floor-EPS) issues.add("lift");
  // A loaded outer turning circle must at least enclose the two opposite
  // extremities. This lower bound cannot predict a vehicle's turn radius.
  const diagonal=Math.max(
    Math.hypot(f.truckLength+b.dx,(f.truckWidth+b.dy)/2),
    Math.hypot(f.truckLength+f.forkLength,(f.truckWidth+f.forkSpan)/2)
  );
  if (f.turnRadius*2+EPS < Math.max(diagonal,width)) issues.add("radius");
  if (2*(f.turnRadius+g)>f.apron+EPS) issues.add("turn");
  for (const other of others) {
    const sweeps=(x:number,w:number,lo:number,hi:number) =>
      other.x+other.dx>x+EPS && other.y+other.dy>center-w/2+EPS && other.y<center+w/2-EPS &&
      other.z+other.dz>lo+EPS && other.z<hi-EPS;
    const moving=sweeps(b.x,b.dy,floor,floor+b.dz);
    const transfer=other.x<face-EPS && sweeps(b.x,b.dy,b.z,floor+b.dz);
    const body=sweeps(face,f.truckWidth,0,f.mast);
    // Fork tine thickness and pocket geometry remain site checks.
    const fork=sweeps(tip,f.forkSpan,b.z,floor);
    if (moving || transfer || body || fork) {
      issues.add("corridor");
      blocking.push(other.id);
    }
  }
  return {box:b,ordinal,issues:[...issues],blocking,side,head};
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

/** Interpolate the loaded leg only. No turning or horizontal side shift
 * inside. The final fifth is vertical transfer at the destination. */
export function forkFrame(plan:PackingResult,box:PlacedBox,f:Forklift,phase:SitePhase,progress:number){
  const p=Math.max(0, Math.min(1,phase==="load"?progress:1-progress));
  const outside=plan.container.length-plan.clearance+Math.max(0,f.forkLength-box.dx);
  const x=box.x + (outside-box.x) * Math.max(0,1-p/.8);
  const z=box.z + f.rise * Math.min(1,(1-p)/.2);
  const y=box.y+box.dy/2;
  return { x, z, face:x+box.dx, tip:x+box.dx-f.forkLength,
           truckY:y-f.truckWidth/2, forkY:y-f.forkSpan/2 };
}
