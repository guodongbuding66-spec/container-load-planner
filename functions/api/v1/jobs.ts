import {CLOUD_ORIGINS} from "../../../lib/cloud/protocol.ts";
import {jobLocation} from "../../../lib/cloud/job-location.ts";

type Env={CARGOFIT_ENTERPRISE_ENABLED?:string;CARGOFIT_ENTERPRISE_JOBS?:string};

export const onRequest:PagesFunction<Env>=async({request,env})=>{
  const error=(status:number,code:string)=>Response.json({error:code},{status,headers:{"cache-control":"no-store"}});
  const method=request.method;
  if(!["POST","GET","DELETE"].includes(method))return error(405,"method-not-allowed");
  if(env.CARGOFIT_ENTERPRISE_ENABLED!=="1"||env.CARGOFIT_ENTERPRISE_JOBS!=="1")return error(503,"unavailable");
  const authorization=request.headers.get("authorization")??"";
  if(!/^Bearer [A-Za-z0-9_-]{43}$/i.test(authorization))return error(401,"unauthorized");
  const q=jobLocation(request);
  if(!q)return error(400,"invalid-input");
  const url=new URL("/api/v1/jobs",CLOUD_ORIGINS[1]);
  const headers:Record<string,string>={authorization};
  if(method==="POST"){
    if(!/^application\/json(?:;|$)/i.test(request.headers.get("content-type")??""))return error(400,"invalid-input");
    if(Number(request.headers.get("content-length")??0)>256*1024)return error(413,"file-too-large");
    headers["idempotency-key"]=request.headers.get("idempotency-key")??"";
    headers["content-type"]="application/json";
  }else{
    url.searchParams.set("id",q.id);
    if(q.view!=="status")url.searchParams.set("view",q.view);
  }
  try{
    const res=await fetch(url,{method,headers,cache:"no-store",redirect:"error",...(method==="POST"?{body:request.body}:{})});
    if(!res.headers.get("content-type")?.startsWith("application/json"))return error(503,"unavailable");
    return new Response(res.body,{status:res.status,headers:{"content-type":"application/json","cache-control":"private, no-store"}});
  }catch{return error(503,"unavailable");}
};
