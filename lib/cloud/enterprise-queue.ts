import {randomUUID} from "node:crypto";
import {transaction,type Query} from "./db.ts";
import {enterpriseAccess,type Context} from "./enterprise.ts";
import type {Batch} from "./enterprise-batch.ts";
import {recordJobEvent} from "./enterprise-jobs.ts";
import {one} from "./store.ts";
import {CloudFault,sha256,unavailable} from "./validation.ts";

type Claim={org:string;id:string;lease:string;until:Date;payload:string;fingerprint:string;attempts:number};
export type ExecuteBatch=(batch:Batch,progress:(percent:number)=>void,signal:AbortSignal)=>Promise<unknown>;

async function verifyMode(db:Query,context:Context) {
  const env=await one<{mode:string}>(db,"SELECT mode FROM cf_environment WHERE singleton");
  if(env?.mode!==context.mode)throw unavailable();
}

// The service is not ready just because it has an API key. Without a recent
// worker heartbeat new work is rejected before it consumes the team's quota.
export async function announceWorker(context:Context,clean=false){
  await transaction(context.pool,async db=>{
    await verifyMode(db,context);
    if(clean){
      await db.query(`WITH expired AS (
        UPDATE cf_plan_job SET state='expired',payload=NULL,result=NULL,lease=NULL,lease_until=NULL,updated_at=now()
          WHERE state<>'expired' AND expires_at<=now() RETURNING id,org_id,state,attempts,progress
        ) INSERT INTO cf_plan_event(org_id,job_id,state,attempt,progress)
        SELECT org_id,id,state,attempts,progress FROM expired`);
      await db.query("DELETE FROM cf_plan_job WHERE created_at<=now()-interval '30 days'");
    }
    await db.query(`INSERT INTO cf_plan_worker (seen_at) VALUES (now())
      ON CONFLICT(singleton) DO UPDATE SET seen_at=EXCLUDED.seen_at`);
  });
}

async function allowed(db:Query,context:Context,job:Claim){
  try{
    await enterpriseAccess(db,context,{orgId:job.org,validUntil:job.until.getTime()},false);
    return true;
  }catch(e){
    if(e instanceof CloudFault&&e.status===403)return false;
    throw e;
  }
}

async function take(context:Context) {
  return transaction(context.pool,async db=>{
    await verifyMode(db,context);
    const job=await one<Claim>(db,`SELECT org_id AS org,id,grant_until AS until,payload,fingerprint,attempts
      FROM cf_plan_job WHERE expires_at>now() AND (state='queued' OR (state='running' AND lease_until<=now()))
      ORDER BY created_at,id LIMIT 1 FOR UPDATE SKIP LOCKED`);
    if(!job)return null;
    const failure=job.attempts>=3?"worker-lost":
      sha256(job.payload)!==job.fingerprint?"integrity-error":
      !await allowed(db,context,job)?"access-ended":null;
    if(failure){
      await db.query(`UPDATE cf_plan_job SET state='failed',failure=$3,lease=NULL,lease_until=NULL,
        payload=NULL,updated_at=now() WHERE org_id=$1 AND id=$2`,[job.org,job.id,failure]);
      await recordJobEvent(db,job.org,job.id);
      return null;
    }
    job.lease=randomUUID();
    await db.query(`UPDATE cf_plan_job SET state='running',attempts=attempts+1,lease=$3,
      lease_until=now()+interval '60 seconds',updated_at=now() WHERE org_id=$1 AND id=$2`,[job.org,job.id,job.lease]);
    await recordJobEvent(db,job.org,job.id);
    return job;
  });
}

async function renew(context:Context,job:Claim,percent:number){
  const active=await one(context.pool,`UPDATE cf_plan_job SET progress=GREATEST(progress,$4),
    lease_until=now()+interval '60 seconds',updated_at=now()
    WHERE org_id=$1 AND id=$2 AND lease=$3 AND state='running' AND lease_until>now() AND expires_at>now()
    RETURNING id`,[job.org,job.id,job.lease,percent]);
  return !!active;
}

// A DELETE or a different worker taking over an expired lease always wins.
// Never leave the submitted freight manifest in a terminal job row.
async function publish(context:Context,job:Claim,output:string|null,failure:string|null){
  await transaction(context.pool,async db=>{
    if(!await allowed(db,context,job))failure="access-ended";
    const row=await one(db,`UPDATE cf_plan_job SET state=$4,failure=$5,result=$6,
      progress=CASE WHEN $4='completed' THEN 100 ELSE progress END,payload=NULL,
      lease=NULL,lease_until=NULL,updated_at=now()
      WHERE org_id=$1 AND id=$2 AND lease=$3 AND state='running' AND lease_until>now() AND expires_at>now()
      RETURNING id`,[job.org,job.id,job.lease,failure?"failed":"completed",failure,failure?null:output]);
    if(row)await recordJobEvent(db,job.org,job.id);
  });
}

export async function runNextJob(context:Context,execute:ExecuteBatch,{interval=1000,timeout=180000}={}){
  const job=await take(context);
  if(!job)return false;
  const controller=new AbortController();
  let percent=0,stopped=false,busy=false,reason="solver-failed";
  const poll=setInterval(async()=>{
    if(busy||stopped)return;
    busy=true;
    try{
      if(!await renew(context,job,percent)){
        stopped=true;
        controller.abort();
      }
    }catch{
      // Leave the lease for another worker if the database disappears.
      stopped=true;
      controller.abort();
    }finally{busy=false;}
  },interval);
  const deadline=setTimeout(()=>{reason="timeout";controller.abort();},timeout);
  let output:string|null=null;
  try{
    const result=await execute(JSON.parse(job.payload),(p)=>{
      if(Number.isFinite(p))percent=Math.max(percent,Math.min(99,Math.round(p)));
    },controller.signal);
    if(!controller.signal.aborted){
      const serialized=JSON.stringify(result);
      if(serialized&&Buffer.byteLength(serialized)<=3*1024*1024)output=serialized;
      else reason="result-too-large";
    }
  }catch{
    // Error messages can contain customer identifiers. Persist only a code.
  }finally{
    clearInterval(poll);
    clearTimeout(deadline);
  }
  if(!stopped)await publish(context,job,output,output?null:reason);
  return true;
}
