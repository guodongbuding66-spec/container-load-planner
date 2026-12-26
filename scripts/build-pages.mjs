import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { copyFile, readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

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

// Start only the saved language's dictionary alongside
// the application, rather than waiting for React to initialize the store.
// The browser can reuse these same URLs when import() injects its scripts.
function scheduleWorkbench(chunks, locales, recover) {
  try {
    const language = localStorage.getItem("cargo-fit-language");
    const net = navigator.connection;
    if (language && Object.hasOwn(locales, language) && language !== "common" &&
        !net?.saveData && !["slow-2g", "2g"].includes(net?.effectiveType)) {
      const entry = locales[language];
      const preload = document.createElement("link");
      preload.rel = "preload";
      preload.as = "script";
      preload.fetchPriority = "low";
      preload.href = entry[0];
      document.head.appendChild(preload);
      chunks.push(entry);
    }
  } catch { /* Storage may be unavailable. Normal import() still works. */ }
  setTimeout(recover, 4500, chunks);
}

// Serialized into /app only. Late copies are idempotent because webpack's
// registration callback skips entries whose chunk ids are already installed.
function recoverStalledRegistration(chunks, check = 0, attempts = []) {
  const gate = document.getElementById("cargo-workbench-locale-gate");
  if (!gate?.hasAttribute("data-pending") || navigator.connection?.saveData) return;
  // Keep watching after a successful retry: a second missing dependency
  // still prevents the workbench from starting. Never duplicate the runtime,
  // arbitrary URLs, speculative locale preloads or a previous retry.
  const later = () => {
    if (check < 27) setTimeout(recoverStalledRegistration, 1500, chunks, check + 1, attempts);
  };
  const slow = ["slow-2g", "2g"].includes(navigator.connection?.effectiveType);
  if (attempts.length >= (slow ? 1 : 3)) return;
  if (document.hidden) return later();
  const queue = self.webpackChunk_N_E;
  const seen = new Set(Array.isArray(queue) ? queue.flatMap(record => record[0]) : []);
  const scripts = new Set([...document.scripts].map(script => script.src));
  const pending = chunks.filter(([path, ids]) =>
    scripts.has(location.origin + path) && ids.some(id => !seen.has(id)));
  if (!pending.length) return later();
  const eligible = pending.filter(([path]) => !attempts.some(a => a.path === path));
  if (!eligible.length) return later();
  // Space retries out. Allow the rest of the normal queue to drain before
  // considering another stranded registration.
  if (attempts.length && (check < 8 || check - attempts[attempts.length - 1].at < 3)) return later();
  let candidate = check >= (slow ? 8 : 2)
    ? eligible.find(([path]) => path.startsWith("/_next/static/chunks/app/app/page-"))
    : undefined;
  if (!candidate) {
    if (slow || (pending.length > 1 && check < 4) ||
        !Array.isArray(queue) || queue.push === Array.prototype.push) return later();
    const cutoff = performance.now() - 1500;
    if (chunks.some(([path]) => performance.getEntriesByName(location.origin + path)
      .some(entry => entry.responseEnd > cutoff))) return later();
    candidate = eligible[0];
  }
  const path = candidate[0];
  const url = location.origin + path + "?retry=1";
  attempts.push({path, at: check});
  if (scripts.has(url)) return later();
  const retry = document.createElement("script");
  retry.async = true;
  retry.fetchPriority = "high";
  retry.src = url;
  document.head.appendChild(retry);
  later();
}

// Only the full workbench document owns the parser-time upload gate.
// Start fetching the same styles immediately, then activate them after
// the gate is available. Leave Next's RSC links and other routes alone.
if (existsSync("out/app.html")) {
  const page = await readFile("out/app.html", "utf8");
  if (page.includes('id="cargo-workbench-locale-gate"')) {
    // Match known webpack registration files by content, never the runtime,
    // polyfills, arbitrary URLs or a future unrecognized output format.
    const chunks = [], locales = {};
    const registration = async path => {
      const source = await readFile(join("out", path.slice(1)), "utf8");
      const ids = /^(?:"use strict";)?\(self\.webpackChunk_N_E=self\.webpackChunk_N_E\|\|\[\]\)\.push\(\[\[([0-9,]+)\],/.exec(source)?.[1];
      return ids && [path, ids.split(",").map(Number)];
    };
    for (const [, path] of page.matchAll(/<script src="(\/_next\/static\/chunks\/(?:app\/(?:app\/)?)?[\w.-]+-[a-f0-9]+\.js)"/g)) {
      if (/\/(?:webpack|polyfills)-/.test(path)) continue;
      const entry = await registration(path);
      if (entry) chunks.push(entry);
    }
    // Resolve the real content hashes at build time. No path is derived
    // from storage, and native Chinese and English need no extra scripts.
    for (const file of await readdir("out/_next/static/chunks")) {
      const code = /^locale-(common|[a-z]{2}(?:-[A-Z]{2})?)[.-][a-f0-9]+\.js$/.exec(file)?.[1];
      if (!code) continue;
      const entry = await registration("/_next/static/chunks/" + file);
      if (entry) locales[code] = entry;
    }
    if (Object.keys(locales).length !== 12 || locales.common || /<script[^>]+src="[^"]*mark-encoders/.test(page)) {
      throw Error("Workbench must load just the active language and defer the barcode encoder");
    }
    const fallback = chunks.length > 1
      ? "<script>(" + scheduleWorkbench.toString() + ")(" + JSON.stringify(chunks) + "," +
        JSON.stringify(locales) + "," + recoverStalledRegistration.toString() + ");</script>"
      : "";
    // Prioritize the non-retryable runtime and the large workbench entry
    // so they are not queued behind small dependencies on limited links.
    const optimized = page.replace("</head>", () => fallback + "</head>").replace(
      /<link rel="preload" as="script" fetchPriority="low" href="(\/_next\/static\/chunks\/webpack-[a-f0-9]+\.js)"\/>/,
      '<link rel="preload" as="script" fetchPriority="high" href="$1"/>',
    ).replace(
      /<script src="\/_next\/static\/chunks\/app\/app\/page-[a-f0-9]+\.js" async=""/,
      '$& fetchpriority="high"',
    ).replace(
      /<link rel="stylesheet" href="(\/_next\/static\/css\/[a-f0-9]+\.css)" data-precedence="next"\/>/g,
      '<link rel="preload" as="style" href="$1" data-precedence="next" data-cargo-style=""/><noscript>$&</noscript>',
    );
    if (optimized !== page) await writeFile("out/app.html", optimized);
  }
}

// CF-225: Compute real post-build artifact file manifest & SHA-256 over `out/`
const postStamp = spawnSync(process.execPath, [stampScript, "--artifact-dir=out", "--artifact-layout=pages", `--release-stamp=${JSON.stringify(sourceStamp)}`], {
  env: sharedEnv,
  stdio: "inherit",
});
if (postStamp.error) throw postStamp.error;
if (postStamp.status !== 0) process.exit(postStamp.status ?? 1);
