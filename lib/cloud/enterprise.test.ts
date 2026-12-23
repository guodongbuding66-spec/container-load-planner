import {randomUUID} from "node:crypto";
import {afterEach, describe, expect, it, vi} from "vitest";
import {onRequest} from "../../functions/api/v1/plan";
import {enterpriseGrants, enterpriseInput} from "./enterprise";
import {CLOUD_ORIGINS} from "./protocol";
import {newToken, sha256} from "./validation";

afterEach(()=>vi.unstubAllGlobals());

describe("enterprise service grants and wire format",()=>{
  it("rejects quota drift during rotation, including mixed-case tenant identifiers",()=>{
    const row={orgId:randomUUID(),monthlyLimit:5,expiresAt:"2099-01-01T00:00:00Z",tokenHash:sha256(newToken())};
    const next={...row,orgId:row.orgId.toUpperCase(),tokenHash:sha256(newToken())};
    expect(enterpriseGrants(JSON.stringify([row,next])).size).toBe(2);
    expect(enterpriseGrants(JSON.stringify([row,{...next,monthlyLimit:6}])).size).toBe(0);
    expect(enterpriseGrants("invalid").size).toBe(0);
  });
  it("maps a compact request without removing a no-load rule or silently accepting unknown constraints",()=>{
    const product={sku:"A",lengthMm:1200,widthMm:400,heightMm:360,weightKg:18.5,quantity:2,stackable:true,maxTopLoadKg:0};
    const data={schema:"cargo-fit-api-v1.8",containerId:"40hq",products:[product]};
    expect(enterpriseInput(data).products[0]).toMatchObject({length:1200,width:400,height:360,maxTopLoadKg:0});
    for(const flags of [{stackable:false,maxStackLayers:3},{fragile:true},{quantity:2.5},{maxTopLoadKg:-1}]){
      expect(()=>enterpriseInput({...data,products:[{...product,...flags}]})).toThrow();
    }
  });
  it("gates Pages requests and forwards only planning credentials to the fixed API host",async()=>{
    const fetcher=vi.fn<(url:URL, init:RequestInit)=>Promise<Response>>(
      async ()=>Response.json({remaining:1},{headers:{"set-cookie":"private=1"}}));
    vi.stubGlobal("fetch",fetcher);
    const auth="Bearer "+newToken();
    const relay=(flag:string,token:string,method="POST",length="2")=>{
      const request=new Request(CLOUD_ORIGINS[0]+"/api/v1/plan?unused=ignored",{method,
        headers:{authorization:token,cookie:"test=1","content-type":"application/json","content-length":length},
        ...(method==="POST"?{body:"{}"}:{})});
      return onRequest({request,env:{CARGOFIT_ENTERPRISE_ENABLED:flag}} as Parameters<typeof onRequest>[0]);
    };
    expect((await relay("0",auth)).status).toBe(503);
    expect((await relay("1","")).status).toBe(401);
    expect((await relay("1",auth,"GET")).status).toBe(405);
    expect((await relay("1",auth,"POST","65537")).status).toBe(413);
    expect(fetcher).not.toHaveBeenCalled();
    const res=await relay("1",auth);
    expect(res.status).toBe(200);
    expect(res.headers.has("set-cookie")).toBe(false);
    const [url,init]=fetcher.mock.calls[0];
    expect(url.href).toBe(CLOUD_ORIGINS[1]+"/api/v1/plan");
    expect(init.redirect).toBe("error");
    expect(init.headers).toEqual({authorization:auth,"content-type":"application/json"});
    fetcher.mockResolvedValueOnce(new Response("unexpected text"));
    expect((await relay("1",auth)).status).toBe(503);
  });
});
