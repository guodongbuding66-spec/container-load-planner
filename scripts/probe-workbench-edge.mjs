// Run on a GitHub-hosted runner after a release, and independently on the
// release QA machine. A Cloudflare POP is counted only if its header is seen.
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {setTimeout as sleep} from "node:timers/promises";
import {chromium, request, expect} from "@playwright/test";
import {workbenchHost as host, edgeAssets, checkAsset, summarizeStartup} from "./workbench-edge.mjs";

const [commit, flag] = process.argv.slice(2);
assert.match(commit, /^[a-f0-9]{40}$/);
const baseline = flag === "--baseline";
const output = "outputs/browser-release";
const client = await request.newContext({baseURL:host,userAgent:"CargoFit-ReleaseQA/1.0"});
const log = {commit, sessions:[], assets:[]};
const pop = headers => headers["cf-ray"]?.match(/-([A-Z]{3})$/)?.[1] || null;
async function read(path) {
  const res = await client.get(path, {timeout:30000, maxRedirects:0});
  try {
    assert.equal(res.status(),200,path+" HTTP "+res.status());
    return {headers:res.headers(),bytes:await res.body()};
  } finally {await res.dispose();}
}
async function released() {
  const release = await read("/build-manifest.json");
  return JSON.parse(release.bytes.toString()).gitCommitRef;
}
// Keep the original three-session sample comparable. German has a separate
// cold visit because a stalled saved dictionary can mask a healthy document.
async function checkStartup(languages) {
  const browser = await chromium.launch({channel:process.env.QA_BROWSER_CHANNEL || undefined,
    args:["--enable-unsafe-swiftshader"]});
  try {
    const pages = [];
    for (const lang of languages) {
      const context = await browser.newContext({serviceWorkers:"block", locale:lang,
        viewport:{width:lang==="en"?1440:390,height:910}});
      await context.addInitScript(code=>localStorage.setItem("cargo-fit-language",code),lang);
      const page = await context.newPage();
      const row={lang,errors:0,requests:[],resources:[],batch:languages.length};
      const clock={start:0};
      const active=new Map();
      page.on("pageerror",()=>++row.errors);
      page.on("request",r=>{
        const {pathname:path,search} = new URL(r.url());
        if (!/\/(workbench-(?:main|vendor)-|locale-|dict-)|\.css$/.test(path) && path!=="/app")return;
        // A bounded recovery must be visible in evidence. Keep the ordinary
        // duplicate-request check strict and never record arbitrary queries.
        const retry=/^\?(?:dictionary-)?retry=1$/.test(search);
        const name=retry?path+search:path;
        if (path!=="/app")row.requests.push(name);
        const asset={path:name,start:Date.now()-clock.start};
        active.set(r,asset);
        row.resources.push(asset);
      });
      page.on("response",r=>{
        const asset=active.get(r.request());
        if(asset)Object.assign(asset,{first:Date.now()-clock.start,status:r.status(),pop:pop(r.headers()),
          cache:r.headers()["cf-cache-status"]??null,encoding:r.headers()["content-encoding"]??null});
      });
      page.on("requestfinished",r=>{
        const asset=active.get(r);
        if(asset)asset.end=Date.now()-clock.start;
      });
      page.on("requestfailed",r=>{
        const asset=active.get(r);
        if(asset)asset.failed=r.failure()?.errorText??"failed";
      });
      log.sessions.push(row);
      pages.push({page,row,clock});
    }
    const observed = await Promise.allSettled(pages.map(async({page,row,clock})=>{
      const start=clock.start=Date.now();
      const response = await page.goto(host+"/app",{waitUntil:"commit",timeout:45000});
      assert.equal(response?.status(),200);
      row.pop=pop(response.headers());
      const first = page.getByTestId("free-placement").first();
      await expect(first).toBeVisible({timeout:45000});
      await expect(first).toBeEnabled({timeout:15000});
      await expect(page.locator("select.language-select").first()).toHaveValue(row.lang,{timeout:15000});
      row.ready=Date.now()-start;
      assert.ok(!row.requests.some(path=>path.includes("/dict-")),"Unused dictionary loaded during startup");
      if(row.ready>=20000)console.warn("[edge-slow]",row.lang,row.pop,row.ready);
      await first.focus();
      await page.keyboard.press("Control+k");
      await expect(page.locator("dialog.command-palette-dialog[open] [role=combobox]")).toBeFocused({timeout:6000});
      await page.keyboard.press("Escape");
      assert.equal(row.errors,0);
      assert.equal(row.requests.filter(r=>r.includes("/locale-")&&!r.includes("?")).length,row.lang==="en"?0:1);
      assert.equal(row.requests.length,new Set(row.requests).size);
      row.retries=row.requests.filter(r=>r.includes("?"));
      for (const name of row.retries) {
        const original=name.split("?")[0];
        assert.ok(row.requests.indexOf(original)>=0&&row.requests.indexOf(original)<row.requests.indexOf(name));
        assert.equal(row.retries.filter(r=>r.startsWith(original+"?")).length,1);
      }
      console.log("[edge-session]", JSON.stringify(row));
    }));
    // Keep a compact, privacy-safe critical path even when readiness times out.
    for(const {row} of pages)row.startup=summarizeStartup(row.resources,row.ready);
    for(const result of observed) if (result.status==="rejected") throw result.reason;
  } finally {await browser.close();}
}
try {
  const deadline=Date.now()+(process.env.GITHUB_ACTIONS ? 480000 : 0);
  while(await released()!==commit) {
    assert.ok(Date.now()<deadline,"Requested commit not served");
    await sleep(20000);
  }
  // Cold browsers first. Warm the remaining localized resources with at
  // most two in-flight requests, never in a customer browser.
  await checkStartup(["zh-TW","en","ar"]);
  await checkStartup(["de"]);
  const doc=await read("/app");
  const assets=edgeAssets(doc.bytes.toString(),doc.headers.link??"",!baseline);
  for(let i=0;i<assets.length;i+=2) {
    const pair=await Promise.all(assets.slice(i,i+2).map(async asset=>{
      const start = Date.now();
      const {headers,bytes}=await read(asset.path);
      const sha256=checkAsset(asset,new Headers(headers),bytes);
      return {...asset,sha256,pop:pop(headers),size:bytes.length,elapsed:Date.now()-start};
    }));
    log.assets.push(...pair);
  }
  assert.equal(await released(),commit,"Deployment changed during probe");
  console.log("[edge-assets]",log.assets.length,[...new Set(log.assets.map(r=>r.pop))],commit);
  log.complete=true;
} finally {
  await client.dispose();
  await mkdir(output,{recursive:true});
  await writeFile(output+"/edge.json",JSON.stringify(log,null,2));
}
