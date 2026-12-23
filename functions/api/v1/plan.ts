import {CLOUD_ORIGINS} from "../../../lib/cloud/protocol.ts";

// Only the planning endpoint can relay service tokens. Never forward cookies,
// arbitrary destinations, redirects or a user's original query string.
export const onRequest:PagesFunction<{CARGOFIT_ENTERPRISE_ENABLED?:string}>=async ({request,env})=>{
  const error=(status:number,code:string)=>Response.json({error:code},{status,headers:{"cache-control":"no-store"}});
  if(request.method!=="POST")return error(405,"method-not-allowed");
  if(env.CARGOFIT_ENTERPRISE_ENABLED!=="1")return error(503,"unavailable");
  const auth=request.headers.get("authorization")??"";
  if(!/^Bearer [A-Za-z0-9_-]{43}$/i.test(auth))return error(401,"unauthorized");
  if(!/^application\/json(?:;|$)/i.test(request.headers.get("content-type")??""))return error(400,"invalid-input");
  if(Number(request.headers.get("content-length")??0)>65536)return error(413,"file-too-large");
  try{
    const res=await fetch(new URL("/api/v1/plan",CLOUD_ORIGINS[1]),{
      method:"POST",headers:{authorization:auth,"content-type":"application/json"},
      body:request.body,cache:"no-store",redirect:"error"
    });
    if(!res.headers.get("content-type")?.startsWith("application/json"))return error(503,"unavailable");
    return new Response(res.body,{status:res.status,headers:{"content-type":"application/json","cache-control":"private, no-store"}});
  }catch{return error(503,"unavailable");}
};
