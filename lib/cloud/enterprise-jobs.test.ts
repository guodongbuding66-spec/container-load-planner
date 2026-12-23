import {randomUUID} from "node:crypto";
import {PGlite} from "@electric-sql/pglite";
import {PGLiteSocketServer} from "@electric-sql/pglite-socket";
import {afterAll,afterEach,beforeAll,beforeEach,describe,expect,it,vi} from "vitest";
import {onRequest} from "../../functions/api/v1/jobs";
import {CargoFitJobs,type JobResponse} from "../sdk/enterprise-jobs";
import {CLOUD_ORIGINS} from "./protocol";
import {CLOUD_MIGRATION} from "./schema";
import {createCloudPool} from "./db";
import {enterpriseGrants,enterprisePlan,type Context} from "./enterprise";
import {enterpriseJobs} from "./enterprise-jobs";
import {parseBatch,JOB_SCHEMA} from "./enterprise-batch";
import {announceWorker,runNextJob} from "./enterprise-queue";
import {solveBatch} from "./enterprise-solve";
import {newToken,sha256} from "./validation";

const endpoint=CLOUD_ORIGINS[0]+"/api/v1/jobs";
const line={sku:"A",lengthMm:4300,widthMm:1800,heightMm:1500,grossKg:2000,cartons:2};
const first={reference:"A",containerId:"20gp",maxContainers:2,lines:[line]};
const second={reference:"B",containerId:"40hq",maxContainers:3,stackMode:"loose",lines:[
  {...line,sku:"P",kit:"set",part:"1/2",lengthMm:1200,widthMm:800,pallets:1},
  {...line,sku:"Q",kit:"set",part:"2/2",lengthMm:900,widthMm:500,heightMm:200,grossKg:20},
]};
const single={schema:JOB_SCHEMA,orders:[first]};
const batch={schema:JOB_SCHEMA,orders:[first,second]};
const token=newToken(),spare=newToken(),other=newToken();
const org=randomUUID(),tenant=randomUUID();
const grant=(orgId:string,key:string)=>({orgId,tokenHash:sha256(key),monthlyLimit:2,expiresAt:"2099-01-01T00:00:00Z"});
const grants=enterpriseGrants(JSON.stringify([grant(org,token),grant(org,spare),grant(tenant,other)]));
let db:PGlite,server:PGLiteSocketServer,ctx:Context;
function req(method:string,query="",key:string=randomUUID(),input:unknown=batch,auth=token){
  return new Request(endpoint+query,{method,headers:{authorization:"Bearer "+auth,"content-type":"application/json",
    "idempotency-key":key,cookie:"private=value"},...(method==="POST"?{body:JSON.stringify(input)}:{})});
}
const submit=(key:string=randomUUID(),payload:unknown=batch,auth=token)=>enterpriseJobs(req("POST","",key,payload,auth),ctx,grants);
const inspect=(id:string,view="status",auth=token)=>enterpriseJobs(req("GET","?id="+id+"&view="+view,"",null,auth),ctx,grants);
const cancel=(id:string,auth=token)=>enterpriseJobs(req("DELETE","?id="+id,"",null,auth),ctx,grants);
const bodyOf=async(response:Response|Promise<Response>)=>(await response).json() as Promise<JobResponse>;
const solver=async(input:ReturnType<typeof parseBatch>,progress:(n:number)=>void)=>solveBatch(input,progress);
async function usage(){
  return (await ctx.pool.query("SELECT total FROM cf_plan_usage WHERE org_id=$1",[org])).rows[0]?.total??0;
}
async function enqueue(){
  const response=await submit();
  expect(response.status).toBe(202);
  return (await bodyOf(response)).job.id;
}

beforeAll(async()=>{
  db=await PGlite.create();
  await db.exec(CLOUD_MIGRATION);
  await db.exec(CLOUD_MIGRATION);
  await db.exec("SET search_path=cargofit_cloud");
  server=new PGLiteSocketServer({db,port:0,host:"127.0.0.1",maxConnections:6});
  await server.start();
  const pool=createCloudPool(`postgresql://postgres@${server.getServerConn()}/postgres`);
  ctx={pool,mode:"sandbox",trialDays:14};
  await pool.query("INSERT INTO cf_environment(mode) VALUES ('sandbox')");
  await pool.query("INSERT INTO cf_org(id,owner_id,name,trial_until) VALUES($1,'first','A',now()+interval '1 day'),($2,'other','B',now()+interval '1 day')",[org,tenant]);
},45000);
beforeEach(async()=>{
  await ctx.pool.query("DELETE FROM cf_plan_job; DELETE FROM cf_plan_usage; UPDATE cf_org SET paused=false");
  await announceWorker(ctx,true);
});
afterEach(()=>vi.unstubAllGlobals());
afterAll(async()=>{await ctx?.pool.end();await server?.stop();await db?.close();});

describe("durable enterprise planning jobs",()=>{
  it("rejects unsupported jobs, ambiguous kits and invalid hard limits before reserving quota",async()=>{
    for(const patch of [{pallets:3},{part:"2/3"},{part:"1/2",kit:"X"},{lengthMm:0},{ignored:1},{maxStackLayers:2},
        {maxStackLayers:2,maxTopLoadKg:3},{stop:-1},{cartons:4001},{cartons:1.5},{heightMm:0}])
      expect(()=>parseBatch({...single,orders:[{...first,lines:[{...line,...patch}]}]})).toThrow();
    expect(()=>parseBatch({...batch,orders:[first,first]})).toThrow();
    expect(()=>parseBatch({...batch,orders:[{...second,lines:second.lines.map((x,i)=>({...x,stop:i+1}))}]})).toThrow();
    expect((await submit(randomUUID(),{...batch,orgId:tenant})).status).toBe(400);
    expect((await submit("invalid")).status).toBe(400);
    expect((await submit(randomUUID(),batch,newToken())).status).toBe(401);
    expect((await enterpriseJobs(req("POST"),null,grants)).status).toBe(503);
    expect((await enterpriseJobs(req("POST"),{...ctx,mode:"private"},grants)).status).toBe(503);
    expect((await submit(randomUUID(),{...batch,big:"x".repeat(256*1024)})).status).toBe(413);
    expect(await usage()).toBe(0);
  });
  it("refuses a new batch when the worker heartbeat is absent",async()=>{
    await ctx.pool.query("UPDATE cf_plan_worker SET seen_at=now()-interval '60 seconds'");
    expect((await submit()).status).toBe(503);
    expect(await usage()).toBe(0);
  });
  it("denies all job methods if grants, account configuration or either proxy flag is missing",async()=>{
    const fetcher=vi.fn();
    vi.stubGlobal("fetch",fetcher);
    for (const method of ["GET","DELETE","POST"]){
      const request=req(method,method==="POST"?"":"?id="+randomUUID());
      for(const env of [{},{CARGOFIT_ENTERPRISE_ENABLED:"1"},{CARGOFIT_ENTERPRISE_JOBS:"1"}]){
        const off=await onRequest({request,env} as Parameters<typeof onRequest>[0]);
        expect(off.status).toBe(503);
        expect(await off.json()).toEqual({error:"unavailable"});
      }
      for(const raw of [undefined,"[]","invalid","[{}]"]){
        expect((await enterpriseJobs(request,ctx,enterpriseGrants(raw))).status).toBe(503);
      }
      expect((await enterpriseJobs(request,null,grants)).status).toBe(503);
      const noToken=new Request(request);
      noToken.headers.delete("authorization");
      expect((await enterpriseJobs(noToken,ctx,grants)).status).toBe(401);
    }
    expect(fetcher).not.toHaveBeenCalled();
    expect(await usage()).toBe(0);
  });
  it("honours automatic light limits and explicit support limits, returning partial plans as partial",async()=>{
    const row={...line,heightMm:700,grossKg:28,stop:5};
    const order={...first,stackMode:"auto",lightLimitKg:14,maxContainers:1,cargoGapMm:40};
    const calc=(patch={},limits={})=>solveBatch(parseBatch({...single,
      orders:[{...order,lines:[{...row,...patch}],...limits}]}),()=>{})[0];
    const full=calc();
    expect(full).toMatchObject({complete:true,assignedCartons:2,reviewRequired:true,
      upperUnits:1,stopsProvided:true,unverifiedSupports:1,automatic:{topKg:14,onPallets:0}});
    expect(full.loads[0].moves.map(m=>[m.load,m.unload,m.stop,m.topKg])).toEqual([[1,2,5,14],[2,1,5,0]]);
    expect(calc({maxStackLayers:2,maxTopLoadKg:14}).unverifiedSupports).toBe(0);
    for(const result of [calc({maxStackLayers:2,maxTopLoadKg:13}),calc({maxStackLayers:1,maxTopLoadKg:0}),
      calc({pallets:2}),calc({},{lightLimitKg:0}),calc({},{lightLimitKg:13.99})]){
      expect(result).toMatchObject({complete:false,assignedCartons:1,upperUnits:0,reviewRequired:true,
        unplaced:[{line:1,units:1,cartons:1}]});
    }
    expect(calc({},{minHeadroomMm:1000})).toMatchObject({complete:false,assignedCartons:1,upperUnits:0});
    const manual={stackMode:"double",lightLimitKg:undefined,cargoGapMm:undefined,allowPalletStack:false};
    expect(calc({pallets:2},manual)).toMatchObject({complete:false,upperUnits:0});
    expect(calc({pallets:2},{...manual,allowPalletStack:true})).toMatchObject({complete:true,upperUnits:1});
    for(const invalid of [{cargoGapMm:-1},{lightLimitKg:Infinity},{lightLimitKg:-1},{stackMode:"single"},
      {minHeadroomMm:-1},{minHeadroomMm:1e6+1},{allowPalletStack:1}])
      expect(()=>calc({},invalid)).toThrow();
  });
  it("serializes concurrent retries, distinguishes a changed order, and atomically meters each order",async()=>{
    const key=randomUUID();
    const results=await Promise.all([submit(key),submit(key,batch,spare)]);
    expect(results.map(r=>r.status).sort()).toEqual([200,202]);
    const bodies=await Promise.all(results.map(bodyOf));
    expect(bodies[0].job.id).toBe(bodies[1].job.id);
    expect(bodies.map(r=>r.replayed).sort()).toEqual([false,true]);
    expect((await submit(key,single)).status).toBe(409);
    expect((await submit(randomUUID(),single)).status).toBe(429);
    expect((await submit(key,batch,other)).status).toBe(202);
    expect(await usage()).toBe(2);
  });
  it("shares the final allowance with the synchronous endpoint and never admits half a batch",async()=>{
    expect((await submit(randomUUID(),single)).status).toBe(202);
    expect((await submit()).status).toBe(429);
    const body={schema:"cargo-fit-api-v1.8",containerId:"40hq",products:[
      {sku:"A",quantity:1,lengthMm:200,widthMm:200,heightMm:200,weightKg:10}]};
    const next=enterprisePlan(req("POST","","",body),ctx,grants);
    const results=await Promise.all([next,submit(randomUUID(),single,spare)]);
    expect(results.filter(r=>r.ok)).toHaveLength(1);
    expect(results.filter(r=>r.status===429)).toHaveLength(1);
    expect(await usage()).toBe(2);
  });
  it("runs multiple containers and kit loads with one active lease, status and audit without order payloads",async()=>{
    const id=await enqueue();
    expect((await inspect(id,"result")).status).toBe(409);
    const executions=await Promise.all([runNextJob(ctx,solver),runNextJob(ctx,solver)]);
    expect(executions.filter(Boolean)).toHaveLength(1);
    const response=await inspect(id,"result",spare);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const data=await bodyOf(response);
    if(!data.result)throw Error("Missing result");
    expect(data.job).toMatchObject({state:"completed",progress:100,units:2,attempts:1});
    expect(data.result[0]).toMatchObject({complete:true,cartons:2,assignedCartons:2});
    expect(data.result[0].loads).toHaveLength(2);
    expect(data.result[1].loads[0].kits).toEqual([{kit:"set",sets:2}]);
    expect(data.result[1].loads[0].moves).toHaveLength(3);
    expect(data.result[1].loads[0].moves.find((v:{pallet:boolean})=>v.pallet)).toMatchObject({cartons:2,positionMm:[expect.any(Number),expect.any(Number),0]});
    expect((await inspect(id)).headers.get("cache-control")).toContain("private");
    const audit=await bodyOf(inspect(id,"audit"));
    expect(audit.events?.map(e=>e.state)).toEqual(["queued","running","completed"]);
    expect(Object.keys(audit).sort()).toEqual(["events","job","schema"]);
    expect(JSON.stringify(audit)).not.toContain("sku");
    expect((await cancel(id)).status).toBe(409);
    expect((await ctx.pool.query("SELECT payload FROM cf_plan_job")).rows[0].payload).toBeNull();
  });
  it("does not disclose other tenants or let them cancel tasks",async()=>{
    const id=await enqueue();
    for(const view of ["status","audit","result"])expect((await inspect(id,view,other)).status).toBe(404);
    expect((await cancel(id,other)).status).toBe(404);
    expect((await inspect(id,"other")).status).toBe(400);
    expect((await enterpriseJobs(req("GET","?id="+id+"&id="+id),ctx,grants)).status).toBe(400);
    expect((await cancel(id)).status).toBe(200);
    expect((await cancel(id)).status).toBe(200);
    expect(await runNextJob(ctx,solver)).toBe(false);
    expect((await bodyOf(inspect(id))).job.state).toBe("cancelled");
  });
  it("reports progress and discards an in-flight result after cancellation",async()=>{
    const id=await enqueue();
    let aborted=false;
    const execute=runNextJob(ctx,async(_,report,signal)=>{
      report(44);
      await new Promise<void>(resolve=>signal.addEventListener("abort",()=>{aborted=true;resolve();},{once:true}));
      return ["late"];
    },{interval:40,timeout:9000});
    await vi.waitFor(async()=>expect((await bodyOf(inspect(id))).job.progress).toBe(44),{timeout:6000});
    expect((await cancel(id)).status).toBe(200);
    await execute;
    expect(aborted).toBe(true);
    expect((await ctx.pool.query("SELECT state,payload,result,lease FROM cf_plan_job")).rows[0]).toEqual(
      {state:"cancelled",payload:null,result:null,lease:null});
  });
  it("recovers abandoned work without redelivery by the old lease or another charge",async()=>{
    const id=await enqueue();
    let finish:()=>void=()=>{};
    const barrier=new Promise<void>(resolve=>{finish=resolve;});
    const previous=runNextJob(ctx,async()=>{await barrier;return ["stale"];},{interval:10000});
    await vi.waitFor(async()=>expect((await bodyOf(inspect(id))).job.state).toBe("running"),{timeout:6000});
    await ctx.pool.query("UPDATE cf_plan_job SET lease_until=now()-interval '1 second'");
    expect(await runNextJob(ctx,solver)).toBe(true);
    finish();await previous;
    const data=await bodyOf(inspect(id,"result"));
    expect(data.job.attempts).toBe(2);
    expect(data.result?.[0].loads).toHaveLength(2);
    expect(await usage()).toBe(2);
  });
  it("rejects paused organizations and expires data while keeping only audit metadata",async()=>{
    const id=await enqueue();
    await ctx.pool.query("UPDATE cf_org SET paused=true WHERE id=$1",[org]);
    expect((await inspect(id)).status).toBe(403);
    expect(await runNextJob(ctx,solver)).toBe(false);
    await ctx.pool.query("UPDATE cf_org SET paused=false");
    expect((await bodyOf(inspect(id))).job).toMatchObject({state:"failed",failure:"access-ended"});
    await ctx.pool.query("UPDATE cf_plan_job SET expires_at=now()-interval '1 minute'");
    expect((await inspect(id)).status).toBe(410);
    await announceWorker(ctx,true);
    expect((await bodyOf(inspect(id,"audit"))).job.state).toBe("expired");
    await ctx.pool.query("UPDATE cf_plan_job SET created_at=now()-interval '31 days'");
    await announceWorker(ctx,true);
    expect((await inspect(id,"audit")).status).toBe(404);
    expect((await ctx.pool.query("SELECT seq FROM cf_plan_event")).rows).toEqual([]);
  });
  it("terminates runaway work and never exposes solver errors",async()=>{
    const id=await enqueue();
    await runNextJob(ctx,async(_,__,signal)=>{
      await new Promise<void>(resolve=>signal.addEventListener("abort",()=>resolve(),{once:true}));
      throw Error("private order");
    },{timeout:20});
    const data=await bodyOf(inspect(id));
    expect(data.job).toMatchObject({state:"failed",failure:"timeout"});
    expect(JSON.stringify(data)).not.toContain("private order");
  });
  it("enforces fixed proxy origin, methods, fields, and separate enable flags",async()=>{
    const fetcher=vi.fn<(url:URL,init:RequestInit)=>Promise<Response>>(async()=>Response.json({ok:true},{headers:{"set-cookie":"bad=1"}}));
    vi.stubGlobal("fetch",fetcher);
    const relay=(request:Request,flag="1")=>onRequest({request,env:{CARGOFIT_ENTERPRISE_ENABLED:"1",CARGOFIT_ENTERPRISE_JOBS:flag}} as Parameters<typeof onRequest>[0]);
    const key=randomUUID();
    expect((await relay(req("POST"),"0")).status).toBe(503);
    expect((await relay(req("PUT"))).status).toBe(405);
    expect((await relay(req("GET","?id="+key+"&bad=x"))).status).toBe(400);
    expect((await relay(req("POST","?key=x"))).status).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
    expect((await relay(req("POST","",key))).headers.has("set-cookie")).toBe(false);
    await relay(req("GET","?id="+key+"&view=result"));
    await relay(req("DELETE","?id="+key));
    const [url,params]=fetcher.mock.calls[0];
    expect(url.href).toBe(CLOUD_ORIGINS[1]+"/api/v1/jobs");
    expect(params.headers).toEqual({authorization:"Bearer "+token,"content-type":"application/json","idempotency-key":key});
    expect(params.redirect).toBe("error");
    expect(fetcher.mock.calls[1][0].search).toBe("?id="+key+"&view=result");
    expect(fetcher.mock.calls[2][1].method).toBe("DELETE");
  });
  it("uses the TypeScript SDK with the same authenticated contract",async()=>{
    const fetcher=vi.fn(async(url:string,init:RequestInit)=>enterpriseJobs(new Request(url,init),ctx,grants));
    vi.stubGlobal("fetch",fetcher);
    expect(()=>new CargoFitJobs("http://outside.example.test",token)).toThrow();
    const client=new CargoFitJobs(CLOUD_ORIGINS[0],token);
    expect(JSON.stringify(client)).not.toContain(token);
    const order={...first,containerId:"20gp" as const};
    const state=await client.submit([order],randomUUID());
    expect((await client.get(state.job.id)).job.state).toBe("queued");
    expect((await client.cancel(state.job.id)).job.state).toBe("cancelled");
    expect(fetcher.mock.calls.every(([,init])=>init.redirect==="error")).toBe(true);
  });
});
