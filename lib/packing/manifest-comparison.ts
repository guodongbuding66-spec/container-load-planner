import type {ManifestPlan} from "./manifest-fleet";
import {manifestClearances} from "./manifest-clearances";
import type {PlacedBox} from "./types";

const epsilon=1e-6;

// The corridor is the swept carton envelope along +X. Track loading and
// unloading separately because a multi-stop itinerary can change the order.
export function contactMoves(order:PlacedBox[],unloading:boolean){
  const installed=new Set<PlacedBox>(unloading?order:[]);
  let count=0;
  for(const box of order){
    installed.delete(box);
    for(const fixed of installed){
      if(fixed.x+fixed.dx<=box.x+epsilon||fixed.z>=box.z+box.dz-epsilon||fixed.z+fixed.dz<=box.z+epsilon)continue;
      if(Math.min(Math.abs(fixed.y+fixed.dy-box.y),Math.abs(box.y+box.dy-fixed.y))<=epsilon){
        count++;break;
      }
    }
    if(!unloading)installed.add(box);
  }
  return count;
}

export function summarizeManifest(plan:ManifestPlan){
  let lift=0,contact=0,pressure=0,head=Infinity,distance=Infinity;
  const fleet=new Map<string,number>();
  for(const [i,{plan:load}] of plan.result.loads.entries()){
    const id=load.container.id.toUpperCase();
    fleet.set(id,(fleet.get(id)??0)+1);
    const clear=manifestClearances(load);
    head=Math.min(head,clear.headroom);
    distance=Math.min(distance,clear.spacing??Infinity);
    pressure=Math.max(pressure,clear.topKg);
    const index=new Map(load.placements.map(p=>[p.id,p]));
    for(const box of load.placements)lift=Math.max(lift,box.z);
    contact+=contactMoves(load.placements,false)+contactMoves(plan.unload[i].map(id=>index.get(id)!),true);
  }
  return {lift,contact,pressure,head,distance,tail:plan.tailFill,containers:Array.from(fleet,([id,n])=>n+" × "+id).join(" + ")||"0"};
}
