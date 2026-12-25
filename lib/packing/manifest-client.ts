import type {ManifestSheet} from "./business-manifest";
import type {ManifestSettings} from "./manifest-fleet";
import {buildKitGroups} from "./manifest-kits";

// A worker owns a single request at a time. Only a terminal response can
// put a worker back in the pool. Aborted or failed searches are terminated.
let pending:Worker|undefined;
let expires:ReturnType<typeof setTimeout>|undefined;
function createManifestWorker(retry=false){
  if(process.env.NEXT_PUBLIC_MANIFEST_WORKER)
    return new Worker(process.env.NEXT_PUBLIC_MANIFEST_WORKER+(retry?"?retry=1":""),{type:"module"});
  return new Worker(new URL("./manifest.worker.ts",import.meta.url),{type:"module"});
}
export function parkManifestWorker(idle:Worker){
  if(pending===idle)return;
  if(pending){idle.terminate();return;}
  const release=()=>{
    if(pending!==idle)return;
    clearTimeout(expires);idle.terminate();pending=undefined;
  };
  pending=idle;
  idle.onmessage=idle.onerror=idle.onmessageerror=release;
  expires=setTimeout(release,45000);
}
export function warmManifestWorker(){
  if(pending||typeof Worker==="undefined")return;
  try{parkManifestWorker(createManifestWorker());}
  catch{/* Retry on file selection and present any errors in the dialog. */}
}
export function claimManifestWorker(){
  const owned=pending;
  pending=undefined;clearTimeout(expires);
  return owned??createManifestWorker();
}
// Probe only the module startup. On a stalled connection allow one independent
// request, but send the order to exactly one worker and never race the solver.
export function openManifestWorker(signal:AbortSignal,onSlow?:()=>void):Promise<Worker>{
  return new Promise((resolve,reject)=>{
    const booting=new Set<Worker>();
    let closed=false,retried=false;
    const slow=setTimeout(()=>{onSlow?.();attempt(true);},4500);
    // Allow a slow cold download to finish. The solver budget starts separately
    // after readiness, and the user can abort both requests at any point.
    const deadline=setTimeout(cancel,90000);
    function finish(winner?:Worker){
      if(closed)return;
      closed=true;
      clearTimeout(slow);
      clearTimeout(deadline);
      signal.removeEventListener("abort",cancel);
      for(const candidate of booting){
        candidate.onmessage=candidate.onerror=candidate.onmessageerror=null;
        if(candidate!==winner)candidate.terminate();
      }
      booting.clear();
      if(winner)resolve(winner);
      else reject(new Error("Manifest worker unavailable"));
    }
    function cancel(){finish();}
    function attempt(retry:boolean){
      if(closed||retry&&retried)return;
      if(retry)retried=true;
      let candidate:Worker|undefined;
      function failed(){
        if(closed)return;
        if(candidate){
          if(!booting.delete(candidate))return;
          candidate.terminate();
        }
        if(!retried)attempt(true);
        else if(!booting.size)finish();
      }
      try{
        const worker=retry?createManifestWorker(true):claimManifestWorker();
        candidate=worker;
        booting.add(worker);
        worker.onerror=worker.onmessageerror=failed;
        worker.onmessage=({data})=>{
          if(booting.has(worker)&&data?.ready===true)finish(worker);
          else failed();
        };
        worker.postMessage({probe:true});
      }catch{failed();}
    }
    if(signal.aborted){cancel();return;}
    signal.addEventListener("abort",cancel,{once:true});
    attempt(false);
  });
}

export function manifestConflicts(sheet:ManifestSheet,settings:ManifestSettings,groups=buildKitGroups(sheet)){
  if(!settings.keepKits)return [];
  const stops=new Map(sheet.rows.map(r=>[r.row,settings.stops[r.row]??r.product.orderLine?.stop??0]));
  return [...groups.conflicts,...groups.groups.flatMap(g=>new Set(g.rows.map(row=>stops.get(row))).size>1?g.rows:[])];
}
export function canEstimate(sheet:ManifestSheet|undefined,settings:ManifestSettings){
  return !!sheet&&!sheet.error&&!!sheet.rows.length&&settings.clearance>=0&&settings.clearance<=500&&
    settings.keepKits===true&&settings.stackMode==="auto"&&manifestConflicts(sheet,settings).length===0;
}
