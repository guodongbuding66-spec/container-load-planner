import { CREW_SHARE_MAX_BYTES, CREW_SHARE_TTL_SECONDS, CrewShareBodyError, isCrewPayload, isCrewShareId, newCrewShareId, readCrewShareBody } from "../../lib/packing/crew-share-contract";
/** Optional account-free capability links. Upload only after explicit client action.
 * Existing legacy links remain readable until their original KV expiration.
 */
interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}
interface PagesContext {
  request: Request;
  env: { CREW_SHARE_KV?: KVNamespaceLike };
}
const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "no-store, private",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};
const error = (code: string, status: number) => Response.json({error:code},{status,headers:HEADERS});
export async function onRequestOptions(): Promise<Response> {
  return new Response(null, {status:204,headers:HEADERS});
}
export async function onRequestGet({request,env}:PagesContext):Promise<Response> {
  if (!env.CREW_SHARE_KV) return error("KV_NOT_BOUND",501);
  const id = new URL(request.url).searchParams.get("id");
  if (!isCrewShareId(id)) return error("INVALID_ID",400);
  try {
    const raw = await env.CREW_SHARE_KV.get(`crew:${id}`);
    if (!raw) return error("NOT_FOUND",404);
    if (new TextEncoder().encode(raw).byteLength > CREW_SHARE_MAX_BYTES || !isCrewPayload(JSON.parse(raw))) return error("INVALID_STORED_PAYLOAD",500);
    return new Response(raw,{status:200,headers:{...HEADERS,"Content-Type":"application/json; charset=utf-8"}});
  } catch { return error("UNAVAILABLE",503); }
}
export async function onRequestPost({request,env}:PagesContext):Promise<Response> {
  if (!env.CREW_SHARE_KV) return error("KV_NOT_BOUND",501);
  // Old clients without Content-Type continue working; explicit unsupported types are rejected.
  const contentType = request.headers.get("content-type");
  if (contentType && !/^(application\/json|text\/plain)(?:\s*;|$)/i.test(contentType)) return error("INVALID_CONTENT_TYPE",415);
  let body: string;
  try { body = await readCrewShareBody(request); }
  catch (e) { return e instanceof CrewShareBodyError ? error(e.code,e.status) : error("INVALID_JSON",400); }
  let parsed:unknown;
  try {parsed=JSON.parse(body);} catch {return error("INVALID_JSON",400);}
  if (!isCrewPayload(parsed)) return error("INVALID_PAYLOAD",400);
  try {
    // KV does not offer atomic create-if-absent. A 128-bit random ID makes collisions negligible;
    // a bounded existence check also avoids knowingly overwriting an existing link.
    for (let attempt=0;attempt<3;attempt++) {
      const id=newCrewShareId();
      if (await env.CREW_SHARE_KV.get(`crew:${id}`)) continue;
      await env.CREW_SHARE_KV.put(`crew:${id}`,body,{expirationTtl:CREW_SHARE_TTL_SECONDS});
      return Response.json({id,expiresInDays:30},{status:201,headers:HEADERS});
    }
  } catch {return error("UNAVAILABLE",503);}
  return error("UNAVAILABLE",503);
}
