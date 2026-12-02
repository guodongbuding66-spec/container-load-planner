import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,mkdir,writeFile,rm,symlink} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {startStaticRelease} from "../scripts/serve-static-release.mjs";

test("static release server serves exported routes and keeps files outside its root private",async()=>{
  const fixture=await mkdtemp(join(tmpdir(),"cargo-release-"));
  const root=join(fixture,"out"), sibling=join(fixture,"sibling");
  let server;
  try {
    await Promise.all([mkdir(join(root,"crew"),{recursive:true}),mkdir(join(root,"_next"),{recursive:true}),mkdir(sibling)]);
    await Promise.all([
      writeFile(join(root,"index.html"),"home"),
      writeFile(join(root,"app.html"),"app"),
      writeFile(join(root,"crew","index.html"),"crew"),
      writeFile(join(root,"_next","worker.js"),"export {}"),
      writeFile(join(sibling,"sentinel.txt"),"private fixture"),
    ]);
    await symlink(sibling,join(root,"outside"),process.platform==="win32"?"junction":"dir");
    server=await startStaticRelease(root);
    for(const [path,body] of [["/","home"],["/app","app"],["/crew/","crew"],["/_next/worker.js","export {}"]]){
      const response=await fetch(server.url+path);
      assert.equal(response.status,200);
      assert.equal(await response.text(),body);
    }
    assert.equal((await fetch(server.url+"/_next/worker.js")).headers.get("content-type"),"text/javascript; charset=utf-8");
    assert.equal((await fetch(server.url+"/not-a-route")).status,404);
    assert.equal((await fetch(server.url+"/outside/sentinel.txt")).status,404);
    assert.equal((await fetch(server.url+"/app",{method:"HEAD"})).status,200);
    assert.equal((await fetch(server.url+"/app",{method:"POST"})).status,405);
  } finally {
    await server?.close();
    await rm(fixture,{recursive:true,force:true});
  }
});
