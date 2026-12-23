import type { Pool } from "pg";
import { randomUUID } from "node:crypto";
import { transaction, type Query } from "./db.ts";
import { one, entitlement, type Org } from "./store.ts";
import { badInput, CloudFault, denied, jsonObject, object, readCloudBody, sha256, text, TOKEN, unavailable, UUID } from "./validation.ts";
import { CONTAINER_PRESETS } from "../packing/presets";
import { packLoadingWorkflow } from "../packing/pack-loading";
import type { PackingRequest, ProductInput } from "../packing/types";

export type Grant = {orgId:string; monthlyLimit:number; validUntil:number};
export type Context = {pool:Pool; mode:"private"|"sandbox"; trialDays:number};
const responseHeaders={"cache-control":"no-store, private","x-content-type-options":"nosniff"};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:responseHeaders});

// A separate deployment grant is required in addition to active team access.
// The server only holds digests. Keys cannot specify or override their tenant.
export function enterpriseGrants(raw?:string){
  const grants=new Map<string,Grant>();
  const quotas=new Map<string,number>();
  if(!raw)return grants;
  try{
    const entries:unknown=JSON.parse(raw);
    if(!Array.isArray(entries)||entries.length>500)return new Map<string,Grant>();
    for(const entry of entries){
      const {orgId,tokenHash,monthlyLimit,expiresAt}=object(entry);
      const validUntil=typeof expiresAt==="string"?Date.parse(expiresAt):NaN;
      if(typeof orgId!=="string"||!UUID.test(orgId)||typeof tokenHash!=="string"||!/^[a-f0-9]{64}$/.test(tokenHash)||
        typeof monthlyLimit!=="number"||!Number.isSafeInteger(monthlyLimit)||monthlyLimit<1||monthlyLimit>1_000_000||
        !Number.isFinite(validUntil)||grants.has(tokenHash))return new Map<string,Grant>();
      const tenant=orgId.toLowerCase();
      if(quotas.has(tenant)&&quotas.get(tenant)!==monthlyLimit)return new Map<string,Grant>();
      quotas.set(tenant,monthlyLimit);
      grants.set(tokenHash,{orgId:tenant,monthlyLimit,validUntil});
    }
  }catch{return new Map<string,Grant>();}
  return grants;
}

function number(v:unknown,min:number,max:number,integer=false){
  if(typeof v!=="number"||!Number.isFinite(v)||v<min||v>max||(integer&&!Number.isSafeInteger(v)))throw badInput();
  return v;
}
function only(input:Record<string,unknown>,allowed:string[]){
  if(Object.keys(input).some(k=>!allowed.includes(k)))throw badInput();
}

// This is the compact wire format used by the Python client. Do not accept
// arbitrary internal engine objects or silently discard unsupported constraints.
export function enterpriseInput(data:Record<string,unknown>):PackingRequest{
  only(data,["schema","containerId","strategy","mode","clearanceMm","products"]);
  const {schema,containerId,strategy="practical",mode="mixed",clearanceMm=10}=data;
  const container=CONTAINER_PRESETS.find(c=>c.id===containerId&&c.category==="container");
  if(schema!=="cargo-fit-api-v1.8"||!container||(strategy!=="practical"&&strategy!=="maximum")||
    (mode!=="mixed"&&mode!=="single")||!Array.isArray(data.products)||!data.products.length||
    data.products.length>40||(mode==="single"&&data.products.length!==1))throw badInput();
  let total=0;
  const products=data.products.map((v,i):ProductInput=>{
    const p=object(v);
    only(p,["sku","lengthMm","widthMm","heightMm","weightKg","quantity","name","rotationPolicy","stackable","maxStackLayers","maxTopLoadKg"]);
    const {rotationPolicy="upright",stackable=false,maxStackLayers=0}=p;
    if((rotationPolicy!=="upright"&&rotationPolicy!=="fixed"&&rotationPolicy!=="any")||typeof stackable!=="boolean")throw badInput();
    const layers=number(maxStackLayers,0,stackable?99:1,true);
    const sku=text(p.sku,80),quantity=number(p.quantity,1,400,true);
    total+=quantity;
    if(total>400)throw badInput();
    return {id:"api-"+(i+1),sku,name:p.name==null?sku:text(p.name,120),
      length:number(p.lengthMm,1,50000),width:number(p.widthMm,1,50000),height:number(p.heightMm,1,50000),
      weight:number(p.weightKg,.001,100000),quantity,priority:50,color:"#087d73",rotationPolicy,stackable,
      bottomOnly:!stackable,maxStackLayers:stackable?layers:1,
      ...(p.maxTopLoadKg!==undefined?{maxTopLoadKg:number(p.maxTopLoadKg,0,100000)}:{})};
  });
  return {container,products,mode,strategy,workflow:"direct",clearance:number(clearanceMm,0,500)};
}

export function enterpriseAuthorization(request:Request,grants:Map<string,Grant>){
  if(!grants.size)throw unavailable();
  const token=request.headers.get("authorization")?.match(/^Bearer ([A-Za-z0-9_-]{43})$/i)?.[1];
  const grant=token&&TOKEN.test(token)?grants.get(sha256(token)):undefined;
  if(!grant||grant.validUntil<=Date.now())throw new CloudFault(401,"unauthorized");
  return grant;
}

export async function enterpriseAccess(db:Query,context:Context,grant:Pick<Grant,"orgId"|"validUntil">,lock=true) {
    const environment=await one<{mode:string}>(db,"SELECT mode FROM cf_environment WHERE singleton");
    if(environment?.mode!==context.mode)throw unavailable();
    const org=await one<Omit<Org,"role">>(db,
      'SELECT id,name,paused,trial_until AS "trialUntil" FROM cf_org WHERE id=$1'+(lock?" FOR UPDATE":""),[grant.orgId]);
    if(!org||org.paused||grant.validUntil<=Date.now())throw denied();
    const access=await entitlement(db,{...org,role:"viewer"},context.trialDays);
    if(access.plan!=="team")throw denied();
}

/** The single-container route and durable jobs share this atomic monthly counter. */
export async function enterpriseDebit(db:Query,grant:Grant,units=1){
    if(!Number.isSafeInteger(units)||units<1||units>grant.monthlyLimit)throw new CloudFault(429,"quota-exceeded");
    const usage=await one<{total:number}>(db,`
      INSERT INTO cf_plan_usage(org_id,period,total)
      VALUES($1,to_char(now() AT TIME ZONE 'UTC','YYYY-MM'),$3)
      ON CONFLICT(org_id,period) DO UPDATE SET total=cf_plan_usage.total+EXCLUDED.total
      WHERE cf_plan_usage.total + EXCLUDED.total <= $2 RETURNING total`,[grant.orgId,grant.monthlyLimit,units]);
    if(!usage)throw new CloudFault(429,"quota-exceeded");
    return grant.monthlyLimit-usage.total;
}

export async function enterprisePlan(request:Request,context:Context|null,grants:Map<string,Grant>){
  try{
    if(request.method!=="POST")return reply({error:"method-not-allowed"},405);
    if(!context||!grants.size)throw unavailable();
    const grant=enterpriseAuthorization(request,grants);
    if(!/^application\/json(?:;|$)/i.test(request.headers.get("content-type")??""))throw badInput();
    const input=enterpriseInput(jsonObject(await readCloudBody(request,64*1024)));
    const remaining=await transaction(context.pool,async db=>{
      await enterpriseAccess(db,context,grant);
      return enterpriseDebit(db,grant);
    });
    const start=performance.now();
    const result=packLoadingWorkflow(input);
    return reply({schema:"cargo-fit-api-v1.8",requestId:randomUUID(),ok:true,mode:context.mode,
      elapsedMs:Math.round(performance.now()-start),remaining,result});
  }catch(error){
    return error instanceof CloudFault?reply({error:error.code},error.status):reply({error:"unavailable"},503);
  }
}
