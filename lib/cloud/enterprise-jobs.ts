import {randomUUID} from "node:crypto";
import {transaction,type Query} from "./db.ts";
import {enterpriseAuthorization,enterpriseAccess,enterpriseDebit,type Context,type Grant} from "./enterprise.ts";
import {JOB_BODY_BYTES,JOB_SCHEMA,parseBatch} from "./enterprise-batch.ts";
import {jobLocation} from "./job-location.ts";
import {one} from "./store.ts";
import {badInput,CloudFault,jsonObject,missing,readCloudBody,sha256,unavailable,uuid} from "./validation.ts";

const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{
  "cache-control":"private, no-store","x-content-type-options":"nosniff"}});
const metadata=`id,state,progress,units,attempts,failure,created_at AS "createdAt",updated_at AS "updatedAt",expires_at AS "expiresAt"`;
type Summary={id:string;state:string;progress:number;units:number;attempts:number;failure:string|null;
  createdAt:Date;updatedAt:Date;expiresAt:Date};
const expired=(job:Summary)=>job.expiresAt.getTime()<=Date.now()||job.state==="expired";

export async function recordJobEvent(db:Query,org:string,id:string){
  await db.query(`INSERT INTO cf_plan_event(org_id,job_id,state,attempt,progress)
    SELECT org_id,id,state,attempts,progress FROM cf_plan_job WHERE org_id=$1 AND id=$2`,[org,id]);
}

async function submit(request:Request,context:Context,grant:Grant) {
  if(!/^application\/json(?:;|$)/i.test(request.headers.get("content-type")??""))throw badInput();
  const key=uuid(request.headers.get("idempotency-key"));
  const batch=parseBatch(jsonObject(await readCloudBody(request,JOB_BODY_BYTES)));
  const payload=JSON.stringify(batch),fingerprint=sha256(payload);
  return transaction(context.pool,async db=>{
    // Lock the tenant before looking for prior submissions. A duplicate request
    // waits for the first transaction and never debits a second time.
    await enterpriseAccess(db,context,grant);
    const previous=await one<Summary & {fingerprint:string}>(db,`
      SELECT ${metadata},fingerprint FROM cf_plan_job WHERE org_id=$1 AND request_key=$2`,[grant.orgId,key]);
    if(previous){
      const {fingerprint:original,...job}=previous;
      if(original!==fingerprint)throw new CloudFault(409,"idempotency-conflict");
      if(expired(job))throw new CloudFault(410,"job-expired");
      return reply({schema:JOB_SCHEMA,job,replayed:true});
    }
    const active=await one(db,`SELECT 1 FROM cf_plan_worker WHERE singleton AND seen_at>now()-interval '45 seconds'`);
    if(!active)throw unavailable();
    const remaining=await enterpriseDebit(db,grant,batch.length);
    const id=randomUUID();
    const job=await one<Summary>(db,`INSERT INTO cf_plan_job
      (id,org_id,request_key,fingerprint,grant_until,units,state,payload)
      VALUES ($1,$2,$3,$4,$5,$6,'queued',$7) RETURNING ${metadata}`,
      [id,grant.orgId,key,fingerprint,new Date(grant.validUntil),batch.length,payload]);
    await recordJobEvent(db,grant.orgId,id);
    return reply({schema:JOB_SCHEMA,job,replayed:false,remaining},202);
  });
}

async function inspect(context:Context,grant:Grant,id:string,view:string,cancel:boolean){
  return transaction(context.pool,async db=>{
    await enterpriseAccess(db,context,grant,false);
    const scope=[grant.orgId,id];
    const columns=view==="result"?",result":"";
    let job=await one<Summary&{result?:string}>(db,`
      SELECT ${metadata}${columns} FROM cf_plan_job WHERE org_id=$1 AND id=$2${cancel?" FOR UPDATE":""}`,scope);
    if(!job)throw missing();
    if(view==="audit"){
      const {rows:events}=await db.query(`SELECT state,attempt,progress,created_at AS "createdAt"
        FROM cf_plan_event WHERE org_id=$1 AND job_id=$2 ORDER BY seq`,scope);
      return reply({schema:JOB_SCHEMA,job,events});
    }
    if(expired(job))throw new CloudFault(410,"job-expired");
    if(cancel&&job.state!=="cancelled"){
      if(!["queued","running"].includes(job.state))throw new CloudFault(409,"job-finished");
      job=await one<Summary>(db,`UPDATE cf_plan_job SET state='cancelled',updated_at=now(),payload=NULL,
        lease=NULL,lease_until=NULL WHERE org_id=$1 AND id=$2 RETURNING ${metadata}`,scope);
      await recordJobEvent(db,grant.orgId,id);
    }
    if(view==="result"){
      const {result,...summary}=job;
      if(job.state!=="completed"||!result)throw new CloudFault(409,"result-not-ready");
      return reply({schema:JOB_SCHEMA,job:summary,result:JSON.parse(result)});
    }
    return reply({schema:JOB_SCHEMA,job});
  });
}

export async function enterpriseJobs(request:Request,context:Context|null,grants:Map<string,Grant>){
  try{
    if(!["POST","GET","DELETE"].includes(request.method))return reply({error:"method-not-allowed"},405);
    if(!context)throw unavailable();
    const grant=enterpriseAuthorization(request,grants);
    const location=jobLocation(request);
    if(!location)throw badInput();
    if(request.method==="POST")return await submit(request,context,grant);
    return await inspect(context,grant,uuid(location.id),location.view,request.method==="DELETE");
  }catch(error){
    return error instanceof CloudFault?reply({error:error.code},error.status):reply({error:"unavailable"},503);
  }
}
