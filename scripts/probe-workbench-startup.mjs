// node scripts/probe-workbench-startup.mjs out [hold-ms]
// Exercise the actual Pages export, never a customer file or remote site.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { startStaticRelease } from "./serve-static-release.mjs";

const site = await startStaticRelease(process.argv[2] || "out");
const hold = Number(process.argv[3] || 8000);
const browser = await chromium.launch({
  executablePath: process.env.QA_CHROMIUM_PATH,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const scenarios = [["zh", 1440, "stylesheet"], ["ar", 390, "script"], ["de", 1440, "locale"]];
  if (hold >= 20000) scenarios.push(["en", 390, "two-scripts"]);
  for (const [lang, width, block] of scenarios) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 500 });
    const page = await context.newPage();
    const errors = [], styles = [], workers = [], retries = [], languages = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", req => {
      if (req.url().includes("mark-encoders")) errors.push("Eager barcode encoder");
      if (req.resourceType() === "stylesheet") styles.push(req.url());
      if (req.url().endsWith("?retry=1")) retries.push(req.url());
      else {
        const match = /\/locale-([\w-]+?)\.[a-f0-9]+\.js$/.exec(req.url());
        if (match) languages.push(match[1]);
      }
    });
    page.on("worker", worker => {
      if (/\/workers\/manifest-[0-9a-f]+\.js/.test(worker.url())) workers.push(worker.url());
    });
    await page.addInitScript(locale => localStorage.setItem("cargo-fit-language", locale), lang);
    let unblock;
    const blocked = new Promise(resolve => { unblock = resolve; });
    await page.addInitScript(() => {
      window.filePosts = 0;
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function(message, ...args) {
        if (message?.file instanceof File) ++window.filePosts;
        return post.call(this, message, ...args);
      };
    });
    let paused = "", companion = "", earlyRetry = "";
    const busy = block === "script" && hold >= 20000;
    await page.route("**/_next/static/**", async route => {
      const url = route.request().url();
      if (block === "two-scripts" && !companion && /\/chunks\/\d+-[0-9a-f]+\.js$/.test(url)) {
        companion = url;
        await blocked;
      }
      if (busy && !companion && /\/chunks\/\d+-[0-9a-f]+\.js$/.test(url)) {
        companion = url;
        // Reproduce a registration queue that outlives all three old checks.
        await new Promise(resolve => setTimeout(resolve, 14500));
        earlyRetry = retries[0];
      }
      if (!paused && (block === "stylesheet" ? url.endsWith(".css") :
          block === "locale" ? url.includes("/chunks/locale-de.") : url.includes("/chunks/app/app/page-"))) {
        paused = url;
        await blocked;
      }
      await route.continue();
    });
    await page.goto(site.url + "/app", { waitUntil: "commit" });
    const gate = page.locator("#cargo-workbench-locale-gate");
    try {
      const picker = page.getByTestId("startup-upload");
      await picker.waitFor({ timeout: 8000 });
      const intake = await page.evaluate(() => Math.round(performance.now()));
      assert.equal(await gate.getAttribute("lang"), lang);
      // No focus or hover. This is how a native mobile chooser can return.
      await picker.setInputFiles({ name: "probe.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from("invalid") });
      assert.ok(paused && await picker.isVisible(), "Picker must remain usable while " + block + " is delayed");
      assert.equal(await gate.evaluate(el => el.intakeFile?.name), "probe.xlsx");
      // Once a timed-out chunk registers, the runtime removes its script tag.
      if (block === "script" || block === "two-scripts") {
        assert.equal(await page.locator('script[src*="/app/app/page-"]:not([src*="?"])').getAttribute("fetchpriority"), "high");
      }
      await page.waitForTimeout(hold);
      if (busy) {
        assert.ok(companion, "No concurrent registration was held");
        assert.equal(earlyRetry, paused + "?retry=1");
      }
      if (hold >= 8000) {
        await page.locator("dialog[open]").filter({ hasText: "probe.xlsx" }).waitFor({ timeout: 5000 });
        if (block === "two-scripts") {
          assert.ok(companion, "A second registration must be held until the workbench recovers");
          assert.deepEqual(retries, [paused + "?retry=1", companion + "?retry=1"]);
        } else assert.deepEqual(retries, [paused + "?retry=1"]);
      }
      console.log({ lang, block, intake, hold, retries: retries.length });
    } finally {
      unblock();
    }
    await page.locator("dialog[open]").filter({ hasText: "probe.xlsx" }).waitFor();
    assert.equal(await gate.evaluate(el => !!el.intakeFile || el.hasAttribute("data-pending")), false);
    await page.waitForLoadState("load");
    await page.waitForFunction(() => window.filePosts > 0);
    assert.equal(await page.evaluate(() => window.filePosts), 1, "Late response must not restart file processing");
    await page.keyboard.press("Escape");
    await page.getByTestId("quick-manifest").waitFor();
    assert.equal(workers.length, 1, "A warm worker must be handed off exactly once");
    assert.equal(new Set(styles).size, styles.length, "Duplicate stylesheet requests");
    assert.deepEqual(languages.sort(), ["zh", "en"].includes(lang) ? [] : [lang],
      "Only the saved locale dictionary should load, once each");
    assert.deepEqual(errors, []);
    await context.close();
  }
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
} finally {
  await browser.close();
  await site.close();
}
