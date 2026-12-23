import {build} from "esbuild";
await build({
  entryPoints:["lib/cloud/enterprise-thread.ts","lib/cloud/enterprise-runner.ts"],
  outdir:"server-build",outExtension:{".js":".mjs"},
  bundle:true,packages:"external",platform:"node",target:"node22",format:"esm",
});
