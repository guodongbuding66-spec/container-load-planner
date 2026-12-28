import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdtemp,mkdir,readFile,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {gunzipSync} from "node:zlib";
import vm from "node:vm";
import {packOffline} from "../scripts/pack-offline.mjs";

test("offline archive is repeatable, versioned and limited to public workbench assets",async t=>{
  const root=await mkdtemp(join(tmpdir(),"workbench-pack-"));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await mkdir(join(root,"_next/static/chunks"),{recursive:true});
  await writeFile(join(root,"app.html"),"<html><head></head><body>试算</body></html>");
  await writeFile(join(root,"_headers"),"/*\n  Content-Security-Policy: default-src 'self'\n\n/app\n  Link: <x>");
  await writeFile(join(root,"_next/static/chunks/app.js"),"1");
  await writeFile(join(root,"_next/static/chunks/app.js.map"),"not saved");
  await writeFile(join(root,"workspace.json"),"not saved");
  const id=await packOffline(root);
  assert.equal(id,await packOffline(root));
  const bytes=await readFile(join(root,"_next/static/offline/"+id+".bin"));
  assert.equal(id,createHash("sha256").update(bytes).digest("hex"));
  const raw=gunzipSync(bytes);
  assert.ok(!raw.includes("not saved"));
  const {headers,index}=JSON.parse(raw.subarray(0,raw.indexOf(10)).toString());
  assert.deepEqual(index.map(row=>row[0]),["/app","/_next/static/chunks/app.js"]);
  assert.equal(index.reduce((sum,r)=>sum+r[2],0),raw.length-raw.indexOf(10)-1);
  assert.equal(headers["Content-Security-Policy"],"default-src 'self'");
  assert.equal(headers.Link,undefined);
  await writeFile(join(root,"_next/static/chunks/app.js"),"2");
  assert.notEqual(await packOffline(root),id);
});

async function worker(network) {
  const events={};
  const origin="https://example.test";
  const self={location:{origin},navigator:{onLine:true},addEventListener:(key,fn)=>{events[key]=fn;}};
  const caches={match:async (url,{cacheName})=>{
    if(url===origin+"/__workbench-active" && cacheName==="cargofit-workbench-v1")
      return Response.json({name:cacheName+"-verified"});
    if(cacheName==="cargofit-workbench-v1-verified" && [origin+"/app",origin+"/_next/static/chunks/calc.js"].includes(url))
      return new Response("verified");
  }};
  vm.runInNewContext(await readFile(new URL("../public/workbench-sw.js",import.meta.url),"utf8"),{
    self,caches,URL,Response,fetch:async request=>network(request),setTimeout:(fn,ms)=>setTimeout(fn,Math.min(ms,10),null)
  });
  return (path,opts={})=>{
    let result;
    events.fetch({request:{url:new URL(path,origin).href,headers:new Headers(),method:"GET",...opts},respondWith:p=>{result=p;}});
    return result;
  };
}
test("no interception of cloud, personal, crew, download or external requests",async()=>{
  const get=await worker(()=>assert.fail());
  for(const path of ["/crew","/application","/api/cargo/me","/workspace.json","/_next/static/offline/id.bin","https://other.test/app"])
    assert.equal(get(path,{mode:"navigate"}),undefined);
  assert.equal(get("/app",{mode:"navigate",method:"POST"}),undefined);
  assert.equal(get("/app",{mode:"navigate",headers:new Headers({Authorization:"test"})}),undefined);
  assert.equal(get("/app",{mode:"cors"}),undefined);
});
test("saved workbench survives an outage or stall, preserves normal updates and access denials",async()=>{
  for(const [reply,text] of [
    [()=>Promise.reject(Error("offline")),"verified"],
    [()=>new Promise(()=>{}),"verified"],
    [()=>new Response("outage",{status:503}),"verified"],
    [()=>new Response("denied",{status:403}),"denied"],
    [()=>new Response("updated"),"updated"],
  ]){
    const get=await worker(reply);
    assert.equal(await (await get("/app?lang=en",{mode:"navigate"})).text(),text);
    assert.equal(await (await get("/_next/static/chunks/calc.js",{mode:"same-origin"})).text(),"verified");
  }
});
