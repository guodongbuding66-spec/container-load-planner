import type {TopTrial} from "./top-trial";

// A gap is measured to the physical wall. Only the intersection with the
// usable cargo envelope can be checked against carton dimensions.
export function usablePatch(report:Pick<TopTrial,"width"|"clearance"|"usableLength">,
  gap:Pick<TopTrial["before"]["examples"][number],"x"|"y"|"dx"|"dy"|"dz">){
  const clip=(a:number,d:number,end:number)=>Math.max(0,Math.min(end,a+d)-Math.max(0,a));
  return [clip(gap.x,gap.dx,report.usableLength),clip(gap.y,gap.dy,report.width-2*report.clearance),gap.dz];
}
