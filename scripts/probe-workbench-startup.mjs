// node scripts/probe-workbench-startup.mjs out [hold-ms]
// Exercise the actual Pages export, never a customer file or remote site.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { startStaticRelease } from "./serve-static-release.mjs";

const site = await startStaticRelease(process.argv[2] || "out");
const hold = Number(process.argv[3] || 8000);
const browser = await chromium.launch({
  executablePath: process.env.QA_CHROMIUM_PATH,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const pageSource = await readFile(join(process.argv[2] || "out", "app.html"), "utf8");
  const startupStyles = new Set([...pageSource.matchAll(/<link rel="preload" as="style" href="([^"]+)"/g)]
    .map(([, href]) => site.url + href));
  assert.ok(startupStyles.size);
  const entry = /\/workbench-main-[a-f0-9]{24}\.js$/;
  const vendor = /\/workbench-vendor-[a-f0-9]{24}\.js$/;
  const locale = /\/locale-([\w-]+?)\.[a-f0-9]+\.js$/;
  const path = pageSource.match(/<script src="(\/_next\/static\/chunks\/workbench-main-[a-f0-9]{24}\.js)"/)?.[1];
  assert.ok(path && pageSource.includes('fetchPriority="high" href="' + path + '"'));
  const code = await readFile(join(process.argv[2] || "out", path.slice(1)));
  assert.ok(path.endsWith(createHash("sha256").update(code).digest("hex").slice(0,24) + ".js"));
  const library = pageSource.match(/<script src="(\/[^"]+\/workbench-vendor-[a-f0-9]{24}\.js)"/)?.[1];
  assert.ok(library && pageSource.includes('fetchPriority="high" href="' + library + '"'));
  const bytes = await readFile(join(process.argv[2] || "out", library.slice(1)));
  assert.ok(library.endsWith(createHash("sha256").update(bytes).digest("hex").slice(0,24) + ".js"));
  // Numeric filenames can also identify on-demand import helpers. Only
  // forbid IDs registered by the actual two packed startup assets.
  const bundledIds = new Set([code,bytes].flatMap(data => [...data.toString().matchAll(
    /webpackChunk_N_E\|\|\[\]\)\.push\(\[\[([\d,]+)\],/g
  )].flatMap(match => match[1].split(","))));
  assert.ok(bundledIds.size >= 3, "Could not identify packed startup registrations");
  // The language and React tree can be mounted while the style request
  // is still outstanding. A shortcut in this interval used to disappear.
  for (const cancel of [false,true]) {
    const page = await browser.newPage({viewport:{width:1440,height:900}});
    let release;
    const held = new Promise(resolve => {release=resolve;});
    const extra=[];
    await page.addInitScript(()=>localStorage.setItem("cargo-fit-language","en"));
    await page.route("**/*.css",async route=>{await held;await route.continue();});
    page.on("request",r=>{
      const path=r.url();
      if(r.resourceType()==="script" && !entry.test(path) && !vendor.test(path) && !path.includes("polyfills-"))
        extra.push(path);
    });
    try {
      await page.goto(site.url+"/app",{waitUntil:"commit"});
      await page.waitForFunction(()=>document.querySelector("#cargo-workbench-locale-gate")?.waitingForStyles &&
        document.querySelector('[data-testid="quick-manifest"]:not(:disabled)'));
      const studio=page.getByTestId("free-placement").first();
      assert.ok(await studio.isDisabled() && !await studio.isVisible());
      await page.keyboard.press("Control+k");
      if(cancel) await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
      assert.deepEqual(extra,[],"Do not queue the 3D preview while the gate waits for CSS");
      release();
      await studio.waitFor({state:"visible"});
      const input=page.locator("dialog.command-palette-dialog[open] [role=combobox]");
      if (cancel) {
        await page.waitForTimeout(200);
        assert.equal(await input.count(),0);
        await page.keyboard.press("Control+k");
      }
      await input.waitFor({timeout:5000});
      await page.keyboard.press("Escape");
      await input.waitFor({state:"hidden"});
    } finally {
      release();
      await page.close();
    }
  }
  console.log("PASS command shortcut and cancellation before stylesheet delivery");
  const scenarios = [
    ["ja", 390, "framework"],
    ["zh", 1440, "stylesheet"], ["ar", 390, "script"], ["de", 1440, "locale"],
    ["en", 390, "http-error"], ["fr", 390, "dictionary-error"],
    ["es", 390, "asset-outage"], ["ko", 1440, "network-recovery"],
    ["nl", 390, "manual-stall"], ["it", 1440, "auto-stall"],
    ["pl", 390, "unknown-stall"],
  ];
  if (hold >= 20000) scenarios.push(["zh-TW", 390, "all"]);
  for (const [lang, width, block] of scenarios) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 500 });
    const page = await context.newPage();
    const errors = [], styles = [], workers = [], retries = [], languages = [], entries = [], held = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", req => {
      const url = req.url();
      if (url.includes("mark-encoders")) errors.push("Eager barcode encoder");
      if (req.resourceType() === "stylesheet") styles.push(url);
      if (url.endsWith("?retry=1")) retries.push(url);
      if (entry.test(url) || vendor.test(url)) entries.push(url);
      const match = locale.exec(url);
      if (match) languages.push(match[1]);
      const pathname = new URL(url).pathname;
      const id = pathname.match(/\/chunks\/(\d+)-[a-f0-9]+\.js$/)?.[1];
      if ((id && bundledIds.has(id)) ||
          /\/chunks\/(?:main-app|webpack|app\/(?:layout|app\/page))-[a-f0-9]+\.js$/.test(pathname)) {
        errors.push("Original entry fetched alongside merged workbench: " + url);
      }
    });
    page.on("worker", worker => {
      if (/\/workers\/manifest-[0-9a-f]+\.js/.test(worker.url())) workers.push(worker.url());
    });
    await page.addInitScript(({language,slow,unknown}) => {
      localStorage.setItem("cargo-fit-language", language);
      // Even a 20s transfer should not race a second request on a slow link.
      Object.defineProperty(navigator,"connection",{configurable:true,value:unknown ? undefined : {
        effectiveType:slow?"2g":"4g",saveData:false,
      }});
      window.filePosts = 0;
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function(message, ...args) {
        if (message?.file instanceof File) ++window.filePosts;
        return post.call(this, message, ...args);
      };
    }, {language:lang,unknown:block === "unknown-stall",slow:["script","framework","stylesheet","all","locale"].includes(block)});
    let unblock;
    const blocked = new Promise(resolve => { unblock = resolve; });
    const failed = new Set();
    const outage = block === "asset-outage" || block === "network-recovery";
    let offline = block === "dictionary-error" || outage;
    const attempts = [];
    await page.route("**/_next/static/**", async route => {
      const url = route.request().url();
      const kind = entry.test(url) ? "script" : vendor.test(url) ? "framework" : startupStyles.has(url) ? "stylesheet" : locale.test(url) ? "locale" : "";
      const original = url.split("?")[0];
      if (outage && (entry.test(original) || vendor.test(original) || startupStyles.has(original))) {
        attempts.push(url);
        if (offline) return route.fulfill({status: 503, body: "unavailable"});
      }
      if (kind && (block === kind || block === "all" || (block.endsWith("-stall") && kind !== "locale" && (block === "manual-stall" || kind !== "stylesheet")))) {
        held.push(url);
        await blocked;
      } else if (kind && block === "http-error" && kind !== "locale" && !failed.has(url)) {
        failed.add(url);
        await blocked;
        return route.fulfill({status: 503, body: "unavailable"});
      } else if (kind === "locale" && offline && !outage) {
        return route.fulfill({status: 404, body: "missing"});
      }
      return route.continue();
    });
    await page.goto(site.url + "/app", { waitUntil: "commit" });
    const gate = page.locator("#cargo-workbench-locale-gate");
    const picker = page.getByTestId("startup-upload");
    let intake;
    try {
      await picker.waitFor({timeout: 8000});
      intake = await page.evaluate(() => Math.round(performance.now()));
      assert.equal(await gate.getAttribute("lang"), lang);
      await picker.setInputFiles({ name: "probe.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from("invalid") });
      assert.equal(await gate.evaluate(el => el.intakeFile?.name), "probe.xlsx");
      assert.equal(await page.locator('script[src*="/workbench-main-"]:not([src*="?"])').getAttribute("fetchpriority"), "high");
      if (outage) {
        const restart = gate.locator("a");
        await restart.waitFor({timeout: 5000});
        const assets = startupStyles.size + 2;
        await page.waitForFunction(n => performance.getEntriesByType("resource").filter(e => e.name.endsWith("?retry=1")).length === n, assets);
        assert.equal(attempts.length, assets * 2);
        assert.equal(await page.evaluate(() => window.filePosts), 0);
        await page.evaluate(() => { window.documentBeforeRetry = document; });
        offline = false;
        if (block === "network-recovery") {
          await page.evaluate(() => window.dispatchEvent(new Event("online")));
        } else await restart.click();
        await page.waitForFunction(() => window.filePosts > 0, undefined, {timeout: 7000});
        assert.ok(await page.evaluate(() => document === window.documentBeforeRetry), "Do not lose the chosen file on reload");
        assert.equal(attempts.length, assets * 3);
        assert.equal(new Set(attempts).size, assets * 3);
      } else if (block.endsWith("-stall")) {
        // Keep the original streams open through handoff. Releasing them
        // afterwards must not initialize another React root.
        const restart = gate.locator("a");
        await restart.waitFor({timeout: 15000});
        assert.deepEqual(retries, []);
        await page.evaluate(() => { window.documentBeforeRetry = document; });
        if (block === "manual-stall") await restart.click();
        if (block === "unknown-stall") {
          await page.waitForFunction(() => performance.now() >= 14500);
          assert.deepEqual(retries, [], "Do not compete with both pending scripts on an unknown link");
        }
        await page.waitForFunction(() => window.filePosts > 0, undefined, {timeout: 15000});
        assert.ok(await page.evaluate(() => document === window.documentBeforeRetry));
        assert.equal(held.length, block === "manual-stall" ? startupStyles.size + 2 : 2);
        assert.deepEqual(retries.sort(), held.map(url => url + "?retry=1").sort());
      } else if (offline) {
        const restart = gate.locator("a");
        await restart.waitFor({timeout: 5000});
        assert.equal(languages.length, 2, "One automatic retry after an actual dictionary error");
        assert.equal(await restart.innerText(), "Réessayer ici");
        const refresh = page.getByTestId("startup-refresh");
        assert.ok(await refresh.isVisible());
        assert.equal(await refresh.innerText(), "Recharger la page");
        await page.evaluate(() => { window.documentBeforeRetry = document; });
        const confirmation = page.waitForEvent("dialog", {timeout: 5000}).then(async dialog => {
          const type = dialog.type();
          await dialog.dismiss();
          return type;
        });
        await refresh.click();
        assert.equal(await confirmation, "confirm");
        assert.equal(await gate.evaluate(el => el.intakeFile?.name), "probe.xlsx");
        assert.ok(await picker.isVisible());
        assert.ok(!await page.getByTestId("quick-manifest").isVisible());
        assert.equal(await page.evaluate(() => window.filePosts), 0);
        offline = false;
        await restart.click();
      } else if (block !== "http-error") {
        await page.waitForTimeout(hold);
        assert.ok(held.length && await picker.isVisible());
        assert.deepEqual(retries, [], "Slow transfers must not trigger competing requests");
        assert.equal(await page.evaluate(() => window.filePosts), 0);
      }
    } finally {
      unblock();
    }
    await page.locator("dialog[open]").filter({hasText: "probe.xlsx"}).waitFor({timeout: 8000});
    if (block === "dictionary-error") {
      assert.ok(await page.evaluate(() => document === window.documentBeforeRetry), "Retry the dictionary in place");
    }
    assert.equal(await gate.evaluate(el => !!el.intakeFile || el.hasAttribute("data-pending")), false);
    await page.waitForLoadState("load");
    await page.waitForFunction(() => window.filePosts > 0);
    assert.equal(await page.evaluate(() => window.filePosts), 1);
    await page.keyboard.press("Escape");
    await page.getByTestId("quick-manifest").waitFor();
    assert.equal(await page.locator(".language-select").inputValue(), lang);
    assert.deepEqual(entries.sort(), [site.url+path, site.url+library].sort());
    assert.equal(workers.length, 1, "Hand off the upload worker exactly once");
    assert.equal(new Set(styles).size, styles.length, "Duplicate stylesheet requests");
    if (block === "http-error") {
      assert.equal(failed.size, startupStyles.size + 2);
      assert.deepEqual(retries.sort(), [...failed].map(url => url + "?retry=1").sort());
    } else if (outage || block.endsWith("-stall")) assert.equal(retries.length, block.endsWith("-stall") && block !== "manual-stall" ? 2 : startupStyles.size + 2);
    else assert.deepEqual(retries, []);
    const count = ["zh", "en"].includes(lang) ? 0 : block === "dictionary-error" ? 3 : 1;
    assert.deepEqual(languages, Array(count).fill(lang));
    assert.deepEqual(errors, []);
    console.log({lang, block, intake, held: held.length, retries: retries.length, dictionaries: languages.length});
    await context.close();
  }
  // A missing optional screen cannot replace the current workbench.
  const tutorial = await browser.newContext({viewport:{width: 1440, height: 900}});
  const guide = await tutorial.newPage();
  const panelErrors = [];
  guide.on("pageerror", error => panelErrors.push(error.message));
  await guide.addInitScript(() => localStorage.setItem("cargo-fit-language", "en"));
  let guideAttempts = 0;
  await guide.route(/\/workbench-tutorial\.[a-f0-9]+\.js$/, route =>
    ++guideAttempts === 1 ? route.abort() : route.continue());
  await guide.goto(site.url + "/app");
  const button = guide.locator(".tutorial-entry");
  await button.waitFor();
  assert.equal(guideAttempts, 0, "Do not load tutorials on startup");
  await button.click();
  await guide.getByRole("button", {name:"Retry", exact:true}).click({timeout: 5000});
  await guide.locator(".tutorial-guide").waitFor({timeout: 5000});
  await guide.keyboard.press("Escape");
  await button.waitFor();
  assert.equal(guideAttempts, 2);

  // The tutorial shares the public dictionary, which should not be fetched
  // on /app. A failed import must be retryable without changing language,
  // replacing the current document or losing a working input.
  const localized = await browser.newPage({viewport:{width:1440,height:900}});
  const sitePacks = [];
  localized.on("pageerror", error => panelErrors.push(error.message));
  await localized.addInitScript(() => localStorage.setItem("cargo-fit-language", "de"));
  await localized.route(/\/dict-site-[\w-]+\.[a-f0-9]+\.js$/, route => {
    sitePacks.push(new URL(route.request().url()).pathname);
    return sitePacks.length === 1 ? route.abort() : route.continue();
  });
  await localized.goto(site.url + "/app");
  await localized.waitForFunction(() => document.querySelector(".language-select")?.value === "de");
  assert.equal(sitePacks.length, 0);
  await localized.locator(".tutorial-entry").click();
  await localized.locator(".workbench-loading[role=alert] button").click({timeout:10000});
  await localized.locator(".tutorial-guide").waitFor({timeout:10000});
  assert.equal(sitePacks.length, 2);
  assert.equal(sitePacks[0], sitePacks[1]);
  const tutorialText = await localized.locator(".tutorial-guide").innerText();
  assert.doesNotMatch(tutorialText, /[\u3400-\u9fff]|Search features or tasks|Create your first load plan/);
  await localized.keyboard.press("Escape");
  await localized.locator(".language-select").selectOption("fr");
  await localized.waitForFunction(() => document.documentElement.lang.split("-")[0] === "fr");
  assert.equal(sitePacks.length, 2, "Closed tutorial must not retain site text");
  await localized.locator(".workspace-resources summary").click();
  await localized.getByTestId("ext-link-benchmarks").click();
  await localized.waitForURL(/\/benchmarks\/?$/);
  await localized.locator("main").waitFor();
  assert.equal(sitePacks.length, 3);
  assert.match(sitePacks[2], /\/dict-site-fr\./);
  // The language chooser lists each language in its own script. Keep
  // every other select (including hidden options) in the content audit.
  const benchmarkText = await localized.locator("main").evaluate(main => {
    const copy = main.cloneNode(true);
    copy.querySelectorAll("select:has(option[value='zh-TW']):has(option[value='fr'])").forEach(select => select.remove());
    return copy.textContent;
  });
  assert.doesNotMatch(benchmarkText, /[\u3400-\u9fff]/);
  await localized.close();
  assert.deepEqual(panelErrors, []);
  await tutorial.close();
  console.log("PASS deferred tutorial and in-place retry");
  // The fleet editor must not block startup. Its first download can fail
  // separately from the solver worker; retrying should reuse the chosen file.
  const context = await browser.newContext({viewport: {width: 390, height: 900}});
  const page = await context.newPage();
  const errors = [];
  let blocked = true, requests = 0;
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem("cargo-fit-language", "en");
    window.filePosts = 0;
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function(message, ...args) {
      if (message?.file instanceof File) ++window.filePosts;
      return post.call(this, message, ...args);
    };
  });
  await page.route(/\/chunks\/manifest-dialog\.[a-f0-9]+\.js$/, route => {
    requests++;
    return blocked ? route.abort() : route.continue();
  });
  await page.goto(site.url + "/app", {waitUntil: "domcontentloaded"});
  const open = page.getByTestId("quick-manifest");
  await open.waitFor();
  assert.equal(requests, 0);
  const chooser = page.waitForEvent("filechooser");
  await open.click();
  await (await chooser).setFiles({name: "offline.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from("invalid")});
  const retry = page.getByTestId("manifest-retry");
  await retry.waitFor();
  assert.ok(requests > 0);
  assert.equal(await page.evaluate(() => window.filePosts), 0);
  blocked = false;
  await retry.click();
  await page.waitForFunction(() => window.filePosts === 1);
  await page.getByTestId("manifest-retry").waitFor();
  assert.equal(await page.evaluate(() => window.filePosts), 1);
  assert.deepEqual(errors, []);
  await context.close();
  console.log("PASS manifest lazy load and retry");

  // An encoder download is mandatory even for an invalid workspace. Never
  // show the chunk URL, silently ignore validation or require a page reload.
  const restore = await browser.newPage();
  await restore.addInitScript(() => localStorage.setItem("cargo-fit-language", "zh"));
  let downloads = 0;
  await restore.route("**/mark-encoders*.js", route =>
    ++downloads <= 2 ? route.abort() : route.continue());
  await restore.goto(site.url + "/app");
  await restore.getByTestId("free-placement").first().waitFor();
  const workspace = restore.locator('input[accept=".json,application/json"]').first();
  const backup = { name: "invalid.json", mimeType: "application/json", buffer: Buffer.from("{") };
  assert.equal(downloads, 0);
  await workspace.setInputFiles(backup);
  const notice = restore.locator(".status-strip");
  await notice.filter({hasText:/工作区校验模块加载失败/}).first().waitFor();
  assert.equal(downloads, 2);
  assert.doesNotMatch(await notice.innerText(), /chunk|_next|https?:/i);
  await restore.locator("select.language-select").first().selectOption("en");
  await notice.filter({hasText:/Workspace validation could not load/}).first().waitFor();
  await workspace.setInputFiles(backup);
  await notice.filter({hasText:/workspace backup JSON/i}).first().waitFor();
  assert.equal(downloads, 3);
  await restore.close();
  console.log("PASS workspace module retry and localized failure");
} finally {
  await browser.close();
  await site.close();
}
