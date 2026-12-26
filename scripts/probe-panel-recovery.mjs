// node scripts/probe-panel-recovery.mjs out [chromium|firefox]
// Test actual exported chunks and local draft edits, without uploading a file.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, firefox } from "@playwright/test";
import { startStaticRelease } from "./serve-static-release.mjs";

const root = process.argv[2] || "out";
const dir = join(root, "_next/static/chunks");
const targets = [
  { name: "cargo", marker: '"cargo-shape-picker"', failures: 1 },
  { name: "scene", marker: '"cad-viewport-hud"', failures: 2 },
  { name: "studio", marker: '"studio-close"', failures: 1 },
];
const files = (await readdir(dir)).filter(f => f.endsWith(".js") && !f.startsWith("locale-"));
for (const file of files) {
  const source = await readFile(join(dir, file), "utf8");
  for (const target of targets) {
    if (!source.includes(target.marker)) continue;
    assert.ok(!target.file, "Ambiguous chunk " + target.name);
    target.file = file;
    target.requests = 0;
  }
}
for (const target of targets) {
  assert.ok(target.file && !target.file.startsWith("workbench-main"), "No separate " + target.name + " chunk");
}
assert.equal(new Set(targets.map(t => t.file)).size, targets.length);
const isFirefox = process.argv[3] === "firefox";
const browser = isFirefox ? await firefox.launch() : await chromium.launch({
  executablePath: process.env.QA_CHROMIUM_PATH, args: ["--enable-unsafe-swiftshader"],
});
const site = await startStaticRelease(root);
try {
  const page = await browser.newPage({viewport: {width: 1280, height: 760}, serviceWorkers: "block"});
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const draft = {
    workflow: "direct", mode: "mixed", strategy: "maximum", clearance: 10,
    lengthUnit: "mm", weightUnit: "kg",
    container: {id: "qa-40", name: "QA", length: 12000, width: 2350, height: 2600, doorWidth: 2330, doorHeight: 2500, maxWeight: 25000},
    products: [{id: "qa-a", sku: "QA-A", name: "QA", length: 400, width: 300, height: 200, weight: 10, quantity: 1,
      priority: 50, rotationPolicy: "fixed", stackable: true, maxStackLayers: 0, color: "#218379"}],
  };
  await page.addInitScript(value => {
    localStorage.setItem("cargo-fit-language", "en");
    localStorage.setItem("cargo-fit-workspace-v1", JSON.stringify(value));
  }, draft);
  for (const target of targets) {
    await page.route("**/" + target.file, route => ++target.requests <= target.failures
      ? route.fulfill({status: 503, body: "offline"}) : route.continue());
  }
  const button = name => page.getByRole("button", {name, exact: true});
  const retry = button("Retry");
  const reload = button("Reload 3D view");
  const activate = async action => {
    await action.waitFor();
    // Playwright click() scrolls automatically. Verify the customer can see
    // and hit the recovery button first, without an automatic scroll.
    await page.waitForFunction(element => {
      const bounds = element.getBoundingClientRect();
      return element.contains(document.elementFromPoint(
        bounds.left + bounds.width / 2, bounds.top + bounds.height / 2,
      ));
    }, await action.elementHandle());
    await action.click();
  };
  await page.goto(site.url + "/app", {waitUntil: "domcontentloaded"});
  await page.getByTestId("quick-manifest").waitFor();
  const token = await page.evaluate(() => window.sameOrder = crypto.randomUUID());
  await button("Next · Floor options").click();
  await button("Next · Cargo").click();
  const sku = page.locator(".sku-input:visible").first();
  await sku.fill("QA-RECOVER");
  const count = page.getByRole("textbox", {name: "QA-RECOVER Cartons", exact: true});
  await count.fill("3");
  await count.press("Tab");
  assert.deepEqual(targets.map(t => t.requests), [0, 0, 0]);
  await button("QA-RECOVER Cargo settings").click();
  await activate(retry);
  await page.locator(".cargo-shape-picker:visible").waitFor();
  await page.keyboard.press("Escape");
  await button("Quick calculate").click();
  await activate(reload);
  await activate(reload);
  await page.locator(".scene-shell canvas:visible, .scene-shell svg rect[role=button]:visible").first().waitFor();
  assert.equal(await reload.count(), 0);
  await page.getByTestId("free-placement").click();
  await activate(retry);
  await page.getByTestId("studio-close").click();
  await button("Edit cargo or layout").click();
  assert.equal(await sku.inputValue(), "QA-RECOVER");
  assert.equal(await count.inputValue(), "3");
  assert.equal(await page.evaluate(() => window.sameOrder), token);
  assert.deepEqual(errors, []);
  assert.deepEqual(targets.map(t => t.requests), [2, 3, 2]);
  console.log("PASS cargo, 3D, placement retries kept the order and all edits", browser.version());
} finally {
  await browser.close();
  await site.close();
}
