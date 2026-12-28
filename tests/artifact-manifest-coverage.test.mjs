import { execFileSync } from "node:child_process";
import { appendFileSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import assert from "node:assert/strict";
import test from "node:test";

test("static artifact stamp includes nested generated paths and excludes only its self manifests", t => {
  const root = mkdtempSync(join(tmpdir(), "cargofit-artifact-stamp-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const setup = (name, content) => {
    const p = join(root, name);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, content);
    return p;
  };
  setup("package.json", '{"version":"0.0.0"}');
  mkdirSync(join(root, "scripts"));
  mkdirSync(join(root, "public"));
  mkdirSync(join(root, "lib/packing"), {recursive:true});
  const script = join(root, "scripts/stamp-build-meta.mjs");
  copyFileSync(new URL("../scripts/stamp-build-meta.mjs", import.meta.url), script);
  const runtime = setup("out/_next/static/chunks/next/dist/error.js", "runtime");
  setup("out/.well-known/app.txt", "well-known");
  setup("out/nested/build-manifest.json", "{}");
  const env={...process.env, NEXT_PUBLIC_GIT_COMMIT_SHA:"provenance-fixture"};
  execFileSync(process.execPath, [script], {env});
  const publicStamp=join(root,"public/build-manifest.json"), self=join(root,"out/build-manifest.json");
  copyFileSync(publicStamp,self);
  const original=JSON.parse(readFileSync(self,"utf8"));
  function stamp(pin=true) {
    execFileSync(process.execPath, [script, "--artifact-dir=out", ...(pin?[`--release-stamp=${JSON.stringify(original)}`]:[])], {
      env, stdio:"pipe",
    });
    return JSON.parse(readFileSync(join(root, "out/artifact-manifest.json"), "utf8"));
  }
  const baseline = stamp();
  assert.equal(baseline.artifactFileCount, 3);
  appendFileSync(self, " ");
  assert.equal(stamp().artifactFilesSha256, baseline.artifactFilesSha256);
  appendFileSync(runtime, "\n");
  const changed = stamp();
  assert.equal(changed.artifactFileCount, 3);
  assert.equal(changed.artifactTotalBytes, baseline.artifactTotalBytes + 1);
  assert.notEqual(changed.artifactFilesSha256, baseline.artifactFilesSha256);
  // Pre/post generated metadata is intentionally outside the source hash.
  appendFileSync(join(root,"lib/packing/build-manifest.generated.ts"), "\n");
  assert.equal(stamp().artifactFilesSha256, changed.artifactFilesSha256);
  assert.equal(stamp(false).buildTimestamp, original.buildTimestamp);
  const attestation=readFileSync(join(root,"out/artifact-manifest.json"), "utf8");
  const reject=()=>{assert.throws(()=>stamp(), /Release provenance mismatch/);assert.equal(readFileSync(join(root,"out/artifact-manifest.json"),"utf8"),attestation);};
  writeFileSync(self,JSON.stringify({...original,gitCommitRef:"stale-ref"}));reject();
  copyFileSync(publicStamp,self);
  setup("components/new-feature.ts","export const changed=true;");
  reject(); // Real source drift after the frontend was generated.
  execFileSync(process.execPath,[script],{env});copyFileSync(publicStamp,self);
  reject(); // Even restamping both outputs cannot bless the original in-flight build.
});

test("the Pages build command refuses in-flight source drift, including two rewritten file stamps", t => {
  const root=mkdtempSync(join(tmpdir(),"cargofit-build-pin-"));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  for(const dir of ["scripts","lib/packing","app","public","node_modules/next/dist/bin"])mkdirSync(join(root,dir),{recursive:true});
  for(const script of ["build-pages.mjs","stamp-build-meta.mjs","pack-workbench-entry.mjs","warm-workbench-navigation.mjs","pack-offline.mjs"])copyFileSync(new URL("../scripts/"+script,import.meta.url),join(root,"scripts",script));
  writeFileSync(join(root,"package.json"),'{"version":"0.0.0"}');
  writeFileSync(join(root,"app/source.ts"),"export const input=1;");
  // Only the compiler is replaced: both stamping commands and their sequencing
  // are the real release implementation. No heavyweight Next build is required.
  writeFileSync(join(root,"node_modules/next/dist/bin/next"),`
    const fs=require("node:fs"), cp=require("node:child_process");
    fs.mkdirSync("out",{recursive:true});fs.copyFileSync("public/build-manifest.json","out/build-manifest.json");
    fs.writeFileSync("out/app.html","fixed output");
    fs.appendFileSync("lib/packing/build-manifest.generated.ts","\\n"); // expected generated change
    if(process.env.QA_DRIFT_MODE){
      fs.appendFileSync("app/source.ts","\\n// source changed while building");
      if(process.env.QA_DRIFT_MODE==="restamped"){
        cp.execFileSync(process.execPath,["scripts/stamp-build-meta.mjs"]);
        fs.copyFileSync("public/build-manifest.json","out/build-manifest.json");
      }
    }
  `);
  const run=(mode="")=>execFileSync(process.execPath,["scripts/build-pages.mjs"],{cwd:root,
    env:{...process.env,NEXT_PUBLIC_GIT_COMMIT_SHA:"fixture",NEXT_PUBLIC_BUILD_TIMESTAMP:"2026-12-22T00:00:00.000Z",QA_DRIFT_MODE:mode},stdio:"pipe"});
  run();const known=readFileSync(join(root,"out/artifact-manifest.json"),"utf8");
  for(const mode of ["drift","restamped"]){
    assert.throws(()=>run(mode),/Release provenance mismatch/);
    assert.equal(readFileSync(join(root,"out/artifact-manifest.json"),"utf8"),known,"failed candidates must not be re-attested");
  }
});

test("Sites checks only the Vinext client public stamp and attests the published client path", t => {
  const root=mkdtempSync(join(tmpdir(),"cargofit-sites-build-pin-"));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  for(const dir of ["scripts","lib/packing","app","public","node_modules/.bin"])mkdirSync(join(root,dir),{recursive:true});
  for(const script of ["build-verified.sh","stamp-build-meta.mjs","validate-artifact.sh"])copyFileSync(new URL("../scripts/"+script,import.meta.url),join(root,"scripts",script));
  writeFileSync(join(root,"package.json"),'{"version":"0.0.0","type":"module"}');
  writeFileSync(join(root,"app/source.ts"),"export const input=1;");
  // Actual Vite environment configuration is client=dist/client,
  // copyPublicDir=true; rsc and ssr don't copy publicDir. This small compiler
  // fixture recreates the exact export paths; the build driver's guard is real.
  writeFileSync(join(root,"node_modules/.bin/vinext"),`#!/usr/bin/env node
    import * as fs from "node:fs"; import {execFileSync} from "node:child_process";
    fs.mkdirSync("dist/client",{recursive:true}); fs.mkdirSync("dist/server",{recursive:true}); fs.mkdirSync("dist/.openai",{recursive:true});
    fs.writeFileSync("dist/server/index.js","export default {fetch(){}}");
    fs.writeFileSync("dist/.openai/hosting.json","{}");
    fs.writeFileSync("dist/client/app.html","site output");
    // A previous public self-receipt may have been copied by Vinext.
    fs.writeFileSync("dist/client/artifact-manifest.json","stale");
    if(process.env.QA_DRIFT_MODE==="wrong-position")fs.copyFileSync("public/build-manifest.json","dist/build-manifest.json");
    else fs.copyFileSync("public/build-manifest.json","dist/client/build-manifest.json");
    if(process.env.QA_DRIFT_MODE==="restamped"){
      fs.appendFileSync("app/source.ts","\\n// Vinext inputs drifted");
      execFileSync(process.execPath,["scripts/stamp-build-meta.mjs"]);
      fs.copyFileSync("public/build-manifest.json","dist/client/build-manifest.json");
    }
  `,{mode:0o755});
  const env={...process.env,SITES_ENV_READY:"1",SITES_PROJECT_ROOT:root,NEXT_PUBLIC_GIT_COMMIT_SHA:"fixture",NEXT_PUBLIC_BUILD_TIMESTAMP:"2026-12-22T00:00:00.000Z"};
  const run=(mode="")=>execFileSync("bash",["scripts/build-verified.sh"],{cwd:root,env:{...env,QA_DRIFT_MODE:mode},stdio:"pipe"});
  run();
  const read=path=>readFileSync(join(root,path),"utf8");
  const known=read("public/artifact-manifest.json");
  assert.equal(read("dist/client/artifact-manifest.json"),known);
  assert.equal(read("dist/artifact-manifest.json"),known);
  assert.equal(JSON.parse(known).artifactFileCount,4,"client receipt must not hash itself");
  assert.throws(()=>execFileSync(process.execPath,["scripts/stamp-build-meta.mjs","--artifact-dir=dist","--artifact-layout=pages"],
    {cwd:root,env,stdio:"pipe"}),/missing build-manifest\.json/,"Pages must not fallback to a nested Sites stamp");
  assert.throws(()=>run("wrong-position"),/missing client\/build-manifest\.json/,"Sites must not fallback to a top-level Pages stamp");
  assert.equal(read("public/artifact-manifest.json"),known);
  assert.throws(()=>run("restamped"),/Release provenance mismatch/);
  assert.equal(read("public/artifact-manifest.json"),known,"failed compiles must not be re-attested");
});
