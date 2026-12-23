/** Service-to-service SDK. Keep the token outside browser code and logs. */
export type BatchLine={
  sku:string; cartons:number; pallets?:number; lengthMm:number; widthMm:number; heightMm:number; grossKg:number;
  stop?:number; kit?:string; part?:string; maxStackLayers?:number; maxTopLoadKg?:number;
};
export type BatchOrder={
  reference:string;containerId:"20gp"|"40gp"|"40hq";maxContainers:number;clearanceMm?:number;
  allowSmallTail?:boolean;stackMode?:"single"|"auto"|"loose"|"double"|"height";lightLimitKg?:number;
  cargoGapMm?:number;minHeadroomMm?:number;allowPalletStack?:boolean;lines:BatchLine[];
};
export type JobStatus={
  id:string;state:"queued"|"running"|"completed"|"cancelled"|"failed"|"expired";
  progress:number;units:number;attempts:number;failure:string|null;createdAt:string;updatedAt:string;expiresAt:string;
};
export type JobMove={
  line:number;load:number;unload:number;pallet:boolean;cartons:number;stop:number|null;
  positionMm:[number,number,number];sizeMm:[number,number,number];
  grossKg:number;topKg:number;maxTopLoadKg:number|null;
};
export type JobLoad={
  number:number;containerId:string;clearanceMm:number;minGapMm:number|null;headroomMm:number;
  peakTopKg:number;balanced:boolean;kits:{kit:string;sets:number}[];cartons:number;grossKg:number;moves:JobMove[];
};
export type JobOrderResult={
  reference:string;complete:boolean;reviewRequired:true;stopsProvided:boolean;
  automatic:{lightLimitKg:number;gap:number;topKg:number;turns:number;onPallets:number;
    layers:Record<number,number>;trials:number}|null;
  cartons:number;assignedCartons:number;grossKg:number;upperUnits:number;unverifiedSupports:number;
  balanceWarnings:number;tailFill:number;unplaced:{line:number;units:number;cartons:number}[];loads:JobLoad[];
};
export type JobResponse={
  schema:"cargo-fit-jobs-v1";job:JobStatus;remaining?:number;replayed?:boolean;
  events?:{state:JobStatus["state"];attempt:number;progress:number;createdAt:string}[];
  result?:JobOrderResult[];
};
const id=(v:string)=>{
  if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v))throw Error("UUID required");
  return v;
};

export class CargoFitJobs{
  private readonly root:string;
  readonly #token:string;
  constructor(origin:string,token:string){
    const base=new URL(origin);
    if(base.search||base.hash||base.username||base.password||base.pathname!=="/"||
      !(base.protocol==="https:"||base.protocol==="http:"&&["127.0.0.1","[::1]","localhost"].includes(base.hostname)))
      throw Error("HTTPS origin required");
    this.root=base.origin+"/api/v1/jobs";
    this.#token=token;
  }
  private async send(query:string,init:RequestInit,signal?:AbortSignal):Promise<JobResponse>{
    const response=await fetch(this.root+query,{
      ...init,signal:signal??AbortSignal.timeout(30000),redirect:"error",cache:"no-store",
      headers:{...init.headers,authorization:`Bearer ${this.#token}`},
    });
    if(!response.ok)throw Error(`CargoFit jobs HTTP ${response.status}`);
    const body=await response.json() as JobResponse;
    if(body.schema!=="cargo-fit-jobs-v1")throw Error("Unexpected response");
    return body;
  }
  submit(orders:BatchOrder[],key:string,signal?:AbortSignal){
    return this.send("",{method:"POST",headers:{"content-type":"application/json","idempotency-key":id(key)},
      body:JSON.stringify({schema:"cargo-fit-jobs-v1",orders})},signal);
  }
  get(jobId:string,view:"status"|"result"|"audit"="status",signal?:AbortSignal){
    return this.send("?id="+id(jobId)+"&view="+view,{method:"GET"},signal);
  }
  cancel(jobId:string,signal?:AbortSignal){
    return this.send("?id="+id(jobId),{method:"DELETE"},signal);
  }
}
