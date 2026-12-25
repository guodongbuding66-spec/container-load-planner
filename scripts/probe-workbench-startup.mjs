// node scripts/probe-workbench-startup.mjs out [hold-ms]
// Exercise the actual Pages export, never a customer file or remote site.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { startStaticRelease } from "./serve-static-release.mjs";

const site = await startStaticRelease(process.argv[2] || "out");
const hold = Number(process.argv[3] || 1000);
const browser = await chromium.launch({
  executablePath: process.env.QA_CHROMIUM_PATH,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const [lang, width, block] of [["zh", 1440, "stylesheet"], ["ar", 390, "script"]]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 500 });
    const page = await context.newPage();
    const errors = [], styles = [], workers = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", req => { if (req.resourceType() === "stylesheet") styles.push(req.url()); });
    page.on("worker", worker => {
      if (/\/workers\/manifest-[0-9a-f]+\.js/.test(worker.url())) workers.push(worker.url());
    });
    await page.addInitScript(locale => localStorage.setItem("cargo-fit-language", locale), lang);
    let unblock;
    const blocked = new Promise(resolve => { unblock = resolve; });
    let paused = false;
    await page.route("**/_next/static/**", async route => {
      const url = route.request().url();
      if (!paused && (block === "stylesheet" ? url.endsWith(".css") : url.includes("/chunks/app/app/page-"))) {
        paused = true;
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
      await page.waitForTimeout(hold);
      assert.ok(paused && await picker.isVisible(), "Picker must remain usable while " + block + " is delayed");
      assert.equal(await gate.evaluate(el => el.intakeFile?.name), "probe.xlsx");
      assert.equal(workers.length, 1, "One worker should be warming");
      console.log({ lang, block, intake, hold });
    } finally {
      unblock();
    }
    await page.locator("dialog[open]").filter({ hasText: "probe.xlsx" }).waitFor();
    assert.equal(await gate.evaluate(el => !!el.intakeFile || el.hasAttribute("data-pending")), false);
    await page.keyboard.press("Escape");
    await page.getByTestId("quick-manifest").waitFor();
    assert.equal(workers.length, 1, "A warm worker must be handed off exactly once");
    assert.equal(new Set(styles).size, styles.length, "Duplicate stylesheet requests");
    assert.deepEqual(errors, []);
    await context.close();
  }
} finally {
  await browser.close();
  await site.close();
}
