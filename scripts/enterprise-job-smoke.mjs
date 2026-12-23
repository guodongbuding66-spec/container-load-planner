/** Local SDK to HTTP to temporary Postgres to a real solver thread. */
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {randomUUID} from "node:crypto";
import {once} from "node:events";
import {createServer} from "node:http";
import {setTimeout as delay} from "node:timers/promises";
import {build} from "esbuild";
import {PGlite} from "@electric-sql/pglite";
import {PGLiteSocketServer} from "@electric-sql/pglite-socket";
import "./build-enterprise-worker.mjs";

await build({stdin:{contents:[
  'export {enterpriseJobs} from "./lib/cloud/enterprise-jobs.ts";',
  'export {enterpriseGrants} from "./lib/cloud/enterprise.ts";',
  'export {announceWorker,runNextJob} from "./lib/cloud/enterprise-queue.ts";',
  'export {threadedSolver} from "./lib/cloud/enterprise-executor.ts";',
  'export {CLOUD_MIGRATION} from "./lib/cloud/schema.ts";',
  'export {createCloudPool} from "./lib/cloud/db.ts";',
  'export {sha256,newToken} from "./lib/cloud/validation.ts";',
  'export {CargoFitJobs} from "./lib/sdk/enterprise-jobs.ts";',
].join("\n"),resolveDir:process.cwd()},outfile:"server-build/enterprise-smoke.mjs",
bundle:true,packages:"external",platform:"node",target:"node22",format:"esm"});
const api=await import("../server-build/enterprise-smoke.mjs");
const solver=api.threadedSolver(new URL("../server-build/enterprise-thread.mjs",import.meta.url));
const db=await PGlite.create();
let socket,pool,server,loop,done=false;
try{
  await db.exec(api.CLOUD_MIGRATION);
  await db.exec("SET search_path=cargofit_cloud");
  socket=new PGLiteSocketServer({db,port:0,host:"127.0.0.1",maxConnections:5});
  await socket.start();
  pool=api.createCloudPool(`postgresql://postgres@${socket.getServerConn()}/postgres`);
  const orgId=randomUUID(),token=api.newToken(),ctx={pool,mode:"sandbox",trialDays:1};
  await pool.query("INSERT INTO cf_environment(mode) VALUES('sandbox')");
  await pool.query("INSERT INTO cf_org(id,owner_id,name,trial_until) VALUES($1,'demo','SDK',now()+interval '1 day')",[orgId]);
  const grants=api.enterpriseGrants(JSON.stringify([{orgId,tokenHash:api.sha256(token),monthlyLimit:3,
    expiresAt:new Date(Date.now()+120000).toISOString()}]));
  await api.announceWorker(ctx,true);
  server=createServer(async(req,res)=>{
    try{
      const path=new URL(req.url,"http://127.0.0.1");
      if(path.pathname!=="/api/v1/jobs"){res.writeHead(404);res.end();return;}
      const request=new Request(path,{method:req.method,headers:req.headers,
        ...(req.method==="POST"?{body:req,duplex:"half"}:{})});
      const response=await api.enterpriseJobs(request,ctx,grants);
      res.writeHead(response.status,Object.fromEntries(response.headers));
      res.end(await response.text());
    }catch{res.writeHead(500);res.end();}
  });
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  const url="http://127.0.0.1:"+server.address().port;
  const client=new api.CargoFitJobs(url,token);
  const initial=await client.submit([{reference:"T",containerId:"20gp",maxContainers:2,
    lines:[{sku:"A",lengthMm:3000,widthMm:2000,heightMm:900,cartons:2,grossKg:800}]}],randomUUID());
  assert.equal((await client.cancel(initial.job.id)).job.state,"cancelled");
  console.log("PASS TypeScript SDK queued and cancelled one job");
  loop=(async()=>{while(!done){if(!await api.runNextJob(ctx,solver))await delay(70);}})();
  const child=spawn(process.env.PYTHON||"python",["-B","tests/enterprise-sdk-smoke.py"],{
    stdio:"inherit",env:{...process.env,NO_PROXY:"127.0.0.1",no_proxy:"127.0.0.1",QA_API_URL:url,QA_API_TOKEN:token}});
  const [code]=await once(child,"exit");
  assert.equal(code,0);
  const usage=await pool.query("SELECT total FROM cf_plan_usage WHERE org_id=$1",[orgId]);
  assert.equal(usage.rows[0].total,3);
  console.log("PASS one cancelled and two solved orders consumed 3 units. A retry used no extra quota.");
}finally{
  done=true;
  server?.close();
  try{await loop;}finally{
    if(pool)await pool.end();
    if(socket)await socket.stop();
    await db.close();
  }
}
