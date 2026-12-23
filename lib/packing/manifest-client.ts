import type {ManifestSheet} from "./business-manifest";
import type {ManifestSettings} from "./manifest-fleet";
import {buildKitGroups} from "./manifest-kits";

// A worker owns a single request at a time. Only a terminal response can
// put a worker back in the pool. Aborted or failed searches are terminated.
let pending:Worker|undefined;
let expires:ReturnType<typeof setTimeout>|undefined;
function createManifestWorker(){
  if(process.env.NEXT_PUBLIC_MANIFEST_WORKER)
    return new Worker(process.env.NEXT_PUBLIC_MANIFEST_WORKER,{type:"module"});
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
export function manifestConflicts(sheet:ManifestSheet,settings:ManifestSettings,groups=buildKitGroups(sheet)){
  if(!settings.keepKits)return [];
  const stops=new Map(sheet.rows.map(r=>[r.row,settings.stops[r.row]??r.product.orderLine?.stop??0]));
  return [...groups.conflicts,...groups.groups.flatMap(g=>new Set(g.rows.map(row=>stops.get(row))).size>1?g.rows:[])];
}
export function canEstimate(sheet:ManifestSheet|undefined,settings:ManifestSettings){
  return !!sheet&&!sheet.error&&!!sheet.rows.length&&settings.clearance>=0&&settings.clearance<=500&&
    settings.keepKits===true&&settings.stackMode==="auto"&&manifestConflicts(sheet,settings).length===0;
}
