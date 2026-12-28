import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { copyFile, readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { packWorkbench, workbenchPreloadHeaders } from "./pack-workbench-entry.mjs";
import { warmWorkbenchNavigation } from "./warm-workbench-navigation.mjs";
import { packOffline } from "./pack-offline.mjs";

const next = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
const stampScript = fileURLToPath(new URL("./stamp-build-meta.mjs", import.meta.url));
const sha = process.env.NEXT_PUBLIC_GIT_COMMIT_SHA || process.env.CF_PAGES_COMMIT_SHA ||
  process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA;
const buildTimestamp = process.env.NEXT_PUBLIC_BUILD_TIMESTAMP || new Date().toISOString();
const sharedEnv = {
  ...process.env,
  CF_PAGES: "1",
  NEXT_PUBLIC_BUILD_TIMESTAMP: buildTimestamp,
  ...(sha ? { NEXT_PUBLIC_GIT_COMMIT_SHA: sha } : {}),
};

// CF-225: Always stamp source provenance BEFORE Next.js static export build
const preStamp = spawnSync(process.execPath, [stampScript], { env: sharedEnv, stdio: "inherit" });
if (preStamp.error) throw preStamp.error;
if (preStamp.status !== 0) process.exit(preStamp.status ?? 1);

// Freeze the original stamp in this process; a second build may rewrite public/ during compilation.
const sourceStamp = JSON.parse(await readFile("public/build-manifest.json", "utf8"));
// Webpack's classic worker runtime uses serial importScripts for shared chunks.
// Serve one content-addressed, same-origin module per worker in a static export.
// Compute it within the source stamp window and attest it alongside the pages.
const resources = new Map();
for (const [name, key] of [["spreadsheet","NEXT_PUBLIC_SHEET_WORKER"],["manifest","NEXT_PUBLIC_MANIFEST_WORKER"],["manifest-site","NEXT_PUBLIC_MANIFEST_SITE_WORKER"]]) {
  const entry = "lib/packing/" + name + ".worker.ts";
  if (!existsSync(entry)) continue;
  const {build:bundle} = await import("esbuild");
  const {outputFiles} = await bundle({entryPoints:[entry],bundle:true,write:false,minify:true,
    format:"esm",platform:"browser",target:"es2020",legalComments:"inline",
    // Business-sheet rows only contain dimensions and handling data. Reject
    // unexpected artwork rather than bundling the print encoder into both solvers.
    plugins: name==="spreadsheet" ? [] : [{
      name:"manifest-shape-contract",
      setup(api) {
        api.onResolve({filter:/^\.\/shipping-mark$/},args=>
          args.importer.endsWith("cargo-shape.ts") ? {path:join(args.resolveDir,"manifest-mark-guard.ts")} : undefined);
      },
    }]});
  const data=outputFiles[0].contents;
  const hash=createHash("sha256").update(data).digest("hex").slice(0,24);
  const path="/_next/static/workers/"+name+"-"+hash+".js";
  sharedEnv[key]=path;
  resources.set(path,data);
}
const temp=mkdtempSync(join(tmpdir(),"cargofit-locales-"));
let build;
try {
  if (existsSync("lib/packing/ui-supplement.ts")) {
    const {compileWorkbenchSteps} = await import("./compile-workbench-steps.mjs");
    await compileWorkbenchSteps(temp);
    const {compileBrowserLocales} = await import("./compile-browser-locales.mjs");
    sharedEnv.CARGOFIT_LANGUAGES = JSON.stringify(await compileBrowserLocales(temp));
    sharedEnv.NEXT_PUBLIC_PACKED_LOCALES = "1";
  }
  build = spawnSync(process.execPath, [next, "build", "--webpack"], {
    env: { ...sharedEnv, CARGOFIT_PAGES_WEBPACK:"1" },
    stdio: "inherit",
  });
} finally {
  rmSync(temp,{recursive:true,force:true});
}
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status ?? 1);

if (process.platform === "win32") {
  // Next 16.3.3 exports nested segment files with Windows separators. The
  // browser requests the same dotted filenames it uses for Linux exports.
  for (const entry of await readdir("out", { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".txt")) continue;
    const source = join(entry.parentPath, entry.name);
    const parts = relative("out", source).split(sep);
    const segmentStart = parts.findIndex(part => part.startsWith("__next."));
    if (segmentStart < 0 || segmentStart === parts.length - 1) continue;
    const segmentRoot = join("out", ...parts.slice(0, segmentStart), parts[segmentStart]);
    await copyFile(source, join(dirname(segmentRoot), parts.slice(segmentStart).join(".")));
  }
}

for(const [path,data] of resources){
  const file=join("out",path.slice(1));
  await mkdir(dirname(file),{recursive:true});
  await writeFile(file,data);
  console.log("[worker]",path,data.length);
}

if (existsSync("out/app.html")) {
  const page = await readFile("out/app.html", "utf8");
  if (page.includes('id="cargo-workbench-locale-gate"')) {
    await warmWorkbenchNavigation(page);
    const packed = await packWorkbench(page);
    const headers = await readFile("out/_headers", "utf8");
    await writeFile("out/app.html", packed);
    await writeFile("out/_headers", workbenchPreloadHeaders(packed, headers));
    await packOffline("out");
  }
}

// CF-225: Compute real post-build artifact file manifest & SHA-256 over `out/`
const postStamp = spawnSync(process.execPath, [stampScript, "--artifact-dir=out", "--artifact-layout=pages", `--release-stamp=${JSON.stringify(sourceStamp)}`], {
  env: sharedEnv,
  stdio: "inherit",
});
if (postStamp.error) throw postStamp.error;
if (postStamp.status !== 0) process.exit(postStamp.status ?? 1);
