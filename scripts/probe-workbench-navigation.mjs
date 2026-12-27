// node scripts/probe-workbench-navigation.mjs out [chromium|firefox]
// Use the exported site, with no remote order, payment or account actions.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium, firefox } from "@playwright/test";
import { startStaticRelease } from "./serve-static-release.mjs";

const root = process.argv[2] || "out";
const engine = process.argv[3] || "chromium";
assert.ok(["chromium", "firefox"].includes(engine));
const home = await readFile(join(root, "index.html"), "utf8");
const payload = await readFile(join(root, "app.txt"), "utf8");
const imports = payload.split(/\r?\n/).find(row => /^[a-f\d]+:I\[/.test(row)
  && row.includes("static/chunks/app/app/page-") && row.includes('"PackingApp"'));
assert.ok(imports, "Missing workbench route imports");
const [, assets] = JSON.parse(imports.slice(imports.indexOf("[")));
const required = [...new Set(assets.filter(value => /^static\/chunks\/(?:app\/app\/)?[\w.]+-[a-f0-9]+\.js$/.test(value))
  .map(file => "/_next/" + file).filter(file => !home.includes('<script src="' + file + '"')))];
assert.ok(required.some(value => value.includes("/app/app/page-")));
const gateReady = ([isApp, locale]) => {
  const el = document.querySelector(isApp ? '[data-testid="quick-manifest"]' : '[data-testid="hero-cta-app"]');
  return el && !el.disabled && document.documentElement.lang === locale &&
    !document.querySelector("#cargo-public-locale-gate[data-pending],#cargo-workbench-locale-gate[data-pending]");
};
const site = await startStaticRelease(root);
const browser = await (engine === "firefox" ? firefox.launch() : chromium.launch({
  executablePath: process.env.QA_CHROMIUM_PATH,
  args: ["--enable-unsafe-swiftshader"],
}));
try {
  for (const [i, failed] of [null, ...required].entries()) {
    const lang = i % 2 ? "ar" : "fr";
    const context = await browser.newContext({locale: "en-US", serviceWorkers: "block"});
    const page = await context.newPage();
    const urls = [], errors = [], eager = [];
    let attempts = 0;
    const ready = app => page.waitForFunction(gateReady, [app, lang], {timeout: 10000});
    try {
      await context.addInitScript(locale => {
        localStorage.setItem("cargo-fit-language", locale);
        window.testNavigationId = crypto.randomUUID();
      }, lang);
      page.on("request", request => {
        const path = new URL(request.url()).pathname;
        if (request.isNavigationRequest() && request.frame() === page.mainFrame()) urls.push(path);
        if (path === "/" && request.method() === "HEAD") eager.push(path);
      });
      page.on("pageerror", error => errors.push(error.message));
      if (failed) {
        await page.route(site.url + failed, route => {
          attempts++;
          return route.fulfill({status: 503, body: "test", headers: {"Cache-Control": "no-store"}});
        });
      }
      await page.goto(site.url, {waitUntil: "domcontentloaded"});
      await ready(false);
      const before = await page.evaluate(() => window.testNavigationId);
      const cta = page.getByTestId("hero-cta-app");
      await cta.click();
      await page.waitForURL(site.url + "/app");
      await ready(true);
      // A false recovery can start just after React commits the route.
      await page.waitForTimeout(350);
      await ready(true);
      const result = await page.evaluate(() => ({id: window.testNavigationId,
        locale: localStorage.getItem("cargo-fit-language"),
        value: document.querySelector("select.language-select")?.value}));
      assert.equal(result.locale, lang);
      assert.equal(result.value, lang);
      assert.deepEqual(eager, [], "home should not prefetch itself");
      if (failed) {
        assert.ok(attempts > 0);
        assert.notEqual(result.id, before);
        assert.deepEqual(urls, ["/", "/app"]);
        assert.deepEqual(errors.filter(message => !message.includes(failed)), []);
      } else {
        assert.equal(result.id, before);
        await page.goBack({waitUntil: "commit"});
        await ready(false);
        await cta.click();
        await ready(true);
        assert.equal(await page.evaluate(() => window.testNavigationId), before);
        assert.deepEqual(urls, ["/"]);
        assert.deepEqual(errors, []);
      }
      console.log("PASS", engine, lang, failed || "same-document navigation, back and re-entry", attempts);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
  await site.close();
}
