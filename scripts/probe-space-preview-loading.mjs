// node scripts/probe-space-preview-loading.mjs out [chromium|firefox]
// Check the exported first step without invoking cloud, payment or order APIs.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, firefox } from "@playwright/test";
import { startStaticRelease } from "./serve-static-release.mjs";

const root = process.argv[2] || "out";
const engine = process.argv[3] || "chromium";
assert.ok(["chromium", "firefox"].includes(engine));
const dir = join(root, "_next/static/chunks");
const previews = new Set(), editors = new Set();
for (const file of await readdir(dir)) {
  if (!file.endsWith(".js")) continue;
  const source = await readFile(join(dir, file), "utf8");
  const src = "/_next/static/chunks/" + file;
  if (source.includes("space-model-preview fitted-model-preview")) previews.add(src);
  if (source.includes("site-exclusion-3d-canvas")) editors.add(src);
}
assert.ok(previews.size && ![...previews].some(path => path.includes("workbench-main")), "Expected lazy preview");
assert.ok(editors.size && ![...editors].some(path => path.includes("workbench-main")), "Expected lazy editor");
const browser = await (engine === "firefox" ? firefox.launch() : chromium.launch({
  executablePath: process.env.QA_CHROMIUM_PATH, args: ["--enable-unsafe-swiftshader"],
}));
const site = await startStaticRelease(root);
try {
  for (const mode of ["mobile", "focus", "desktop", "no-observer", "no-webgl"]) {
    const width = mode === "desktop" ? 1390 : 390;
    const page = await browser.newPage({viewport: {width, height: 844}, serviceWorkers: "block"});
    const errors = [], requests = [], editorRequests = [];
    try {
      page.setDefaultTimeout(10000);
      page.on("pageerror", error => errors.push(error.message));
      page.on("request", request => {
        if (previews.has(new URL(request.url()).pathname)) requests.push(request.url());
        if (editors.has(new URL(request.url()).pathname)) editorRequests.push(request.url());
      });
      if (mode === "no-observer") {
        await page.addInitScript(() => { delete window.IntersectionObserver; });
      }
      if (mode === "no-webgl") {
        await page.addInitScript(() => {
          const original = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function(type, ...args) {
            return type === "webgl2" ? null : original.call(this, type, ...args);
          };
        });
      }
      await page.goto(site.url + "/app", {waitUntil: "domcontentloaded"});
      await page.waitForFunction(() => !document.querySelector("#cargo-workbench-locale-gate[data-pending]")
        && document.querySelector("main.cargo-workbench")?.ariaBusy === "false");
      const area = page.locator(".wizard-space-viewport");
      const model = area.locator(".space-model-preview");
      await area.waitFor();
      const read = () => area.evaluate(el => {
        const {top,width,height} = el.getBoundingClientRect();
        return {y:top + scrollY, width, height, top};
      });
      const before = await read();
      const delayed = mode === "mobile" || mode === "focus" || mode === "no-webgl";
      if (delayed) {
        assert.ok(before.top > 844 + 300);
        await page.waitForTimeout(450);
        assert.deepEqual(requests, []);
        assert.equal(await model.count(), 0);
        if (mode !== "focus") {
          // Near the viewport, but the actual renderer is still below the fold.
          await page.evaluate(y => scrollTo({top:y - innerHeight - 110, behavior:"instant"}), before.y);
        } else {
          const controls = page.locator(".space-model-section button:visible, .space-model-section select:visible");
          await controls.first().evaluate(el => el.focus({preventScroll:true}));
          assert.equal(await page.evaluate(() => scrollY), 0);
        }
      }
      await model.waitFor();
      assert.equal(requests.length, 1);
      const after = await read();
      for (const key of ["y", "width", "height"]) {
        assert.ok(Math.abs(after[key]-before[key]) <= 1, mode + " preview moved: " + key);
      }
      if (delayed) {
        await area.scrollIntoViewIfNeeded();
        const node = await model.elementHandle();
        await page.evaluate(() => scrollTo({top:0, behavior:"instant"}));
        await area.scrollIntoViewIfNeeded();
        assert.equal(await model.evaluate((el, old) => el === old, node), true);
        assert.equal(requests.length, 1);
      }
      const panel = page.getByTestId("site-exclusion-panel");
      await panel.waitFor();
      assert.equal(await panel.evaluate(el => el.open), false);
      assert.deepEqual(editorRequests, []);
      if (mode === "mobile" || mode === "no-webgl") {
        const gpu = await page.evaluate(() => {
          const context = document.createElement("canvas").getContext("webgl2");
          context?.getExtension("WEBGL_lose_context")?.loseContext();
          return !!context;
        });
        const summary = panel.locator(":scope > summary");
        await summary.click();
        await page.getByTestId("add-site-exclusion-btn").click();
        await page.getByTestId("site-exclusion-entry").first().waitFor();
        const editor = gpu ? page.getByTestId("site-exclusion-3d-canvas") :
          panel.locator('svg[role="img"]').first();
        await editor.waitFor();
        const original = await editor.elementHandle();
        await summary.click();
        await editor.waitFor({state:"hidden"});
        await summary.click();
        await editor.waitFor();
        assert.ok(await editor.evaluate((el, old) => el === old, original));
        assert.equal(editorRequests.length, gpu ? 1 : 0);
        if (mode === "mobile") {
          await page.waitForFunction(() => Object.values(localStorage).some(value => {
            try { return JSON.parse(value)?.container?.exclusions?.length === 1; }
            catch { return false; }
          }));
          await page.reload({waitUntil: "domcontentloaded"});
          await page.getByTestId("site-exclusion-entry").first().waitFor();
          assert.ok(await panel.evaluate(el => el.open), "Saved obstacles open on restore");
          await editor.waitFor();
        }
      }
      assert.deepEqual(errors, []);
      console.log("PASS", engine, mode, Math.round(before.y), "px, preview", requests.length, "editor", editorRequests.length);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
  await site.close();
}
