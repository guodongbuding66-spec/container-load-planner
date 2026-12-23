import type {PackingResult} from "./types";

// Distances refer to the final axis-aligned envelopes in a rear-door box.
// They do not include forklift width, turning or an operator safety margin.
export function manifestClearances(plan:PackingResult){
  const ground=plan.placements.filter(b=>b.z===0);
  let distance=Infinity,tiers=0,topKg=0,highest=0;
  for(let i=0;i<ground.length;i++){
    const a=ground[i];
    let load=0;
    for(const b of plan.placements)if(b.z>0&&a.x===b.x&&a.y===b.y&&a.dx===b.dx&&a.dy===b.dy)load+=b.weight;
    topKg=Math.max(topKg,load);
    for(let j=0;j<i;j++){
      const b=ground[j];
      distance=Math.min(distance,Math.max(0,b.x-a.x-a.dx,a.x-b.x-b.dx,b.y-a.y-a.dy,a.y-b.y-b.dy));
    }
  }
  for(const b of plan.placements){
    tiers=Math.max(tiers,b.layer);
    highest=Math.max(highest,b.z+b.dz);
  }
  return {spacing:ground.length>1?distance:null,headroom:Math.min(plan.container.doorHeight,plan.container.height)-highest,tiers,topKg};
}
