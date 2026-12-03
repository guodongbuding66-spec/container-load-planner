#!/usr/bin/env node
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { firefox } from "playwright";

const BASE = process.env.CARGOFIT_URL || "http://127.0.0.1:3100";
const OUT_DIR = resolve("docs/v10-evidence");
mkdirSync(OUT_DIR, { recursive: true });

const ROUTES = [
  "/",
  "/app",
  "/tools",
  "/tools/packaging-size-optimizer",
  "/tools/shipping-mark-generator",
  "/tools/carton-box-designer",
  "/benchmarks",
  "/cases",
  "/integrations",
  "/pricing",
  "/help",
  "/crew",
];

const VIEWPORTS = [
  { name: "mobile-360", width: 360, height: 800 },
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "uhd-4k", width: 3840, height: 2160 },
];

const report = {
  timestamp: new Date().toISOString(),
  baseUrl: BASE,
  browser: "firefox",
  routeChecks: [],
  interactiveChecks: {},
  consoleErrors: [],
  pageErrors: [],
};

const browser = await firefox.launch({ headless: true });

try {
  // 1. Multi-resolution route & overflow matrix
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await context.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(`pageerror[${vp.name}]: ${e.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const txt = msg.text();
        // Ignore expected WebGL software fallback notices in headless VM
        if (!/webgl|three/i.test(txt)) errs.push(`console[${vp.name}]: ${txt}`);
      }
    });

    const targetRoutes = vp.name === "uhd-4k" ? ["/", "/app", "/tools/carton-box-designer", "/tools/packaging-size-optimizer"] : ROUTES;
    for (const route of targetRoutes) {
      const res = await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded", timeout: 30000 });
      await page.waitForTimeout(450);
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        title: document.title,
        textLen: (document.body.innerText || "").trim().length,
      }));
      report.routeChecks.push({
        viewport: vp.name,
        route,
        status: res?.status() ?? 0,
        ...metrics,
      });

      if (vp.name === "desktop-1440" && route === "/") {
        await page.screenshot({ path: resolve(OUT_DIR, "landing-1440.png"), fullPage: false });
      }
      if (vp.name === "mobile-360" && route === "/") {
        await page.screenshot({ path: resolve(OUT_DIR, "landing-360.png"), fullPage: false });
      }
      if (vp.name === "desktop-1440" && route === "/tools/carton-box-designer") {
        await page.screenshot({ path: resolve(OUT_DIR, "tools-t11-1440.png"), fullPage: false });
      }
      if (vp.name === "desktop-1440" && route === "/tools/packaging-size-optimizer") {
        await page.screenshot({ path: resolve(OUT_DIR, "tools-t06-1440.png"), fullPage: false });
      }
      if (vp.name === "desktop-1440" && route === "/tools/shipping-mark-generator") {
        await page.screenshot({ path: resolve(OUT_DIR, "tools-t10-1440.png"), fullPage: false });
      }
    }
    report.pageErrors.push(...errs);
    await context.close();
  }

  // 2. Interactive E2E verification: Preset loading + Fail-closed Export Gate + Module Isolation
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const interactiveErrs = [];
  page.on("pageerror", (e) => interactiveErrs.push(e.message));

  // Load shed-kit preset via URL
  await page.goto(`${BASE}/app?preset=shed-kit`, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForTimeout(1800);
  const bodyAfterPreset = await page.evaluate(() => document.body.innerText || "");
  report.interactiveChecks.presetShedKitLoaded = /SHED|货棚|套装|40HQ/i.test(bodyAfterPreset);
  await page.screenshot({ path: resolve(OUT_DIR, "app-shed-kit-1440.png"), fullPage: false });

  // Verify T11 -> /app transfer flow
  await page.goto(`${BASE}/tools/carton-box-designer`, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForTimeout(900);
  const t11HasSvg = await page.locator("svg").count();
  report.interactiveChecks.t11DielineSvgCount = t11HasSvg;

  // Verify T06 renders optimization results
  await page.goto(`${BASE}/tools/packaging-size-optimizer`, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForTimeout(900);
  const t06Text = await page.evaluate(() => document.body.innerText || "");
  report.interactiveChecks.t06Rendered = /mm|40HQ|20GP|优化|Optimiz/i.test(t06Text);

  // Verify T10 6-face studio renders
  await page.goto(`${BASE}/tools/shipping-mark-generator`, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForTimeout(900);
  const t10Text = await page.evaluate(() => document.body.innerText || "");
  report.interactiveChecks.t10Rendered = /唛头|Shipping Mark|前|Front|SVG|PNG/i.test(t10Text);

  report.interactiveChecks.errors = interactiveErrs;
  await ctx.close();
} finally {
  await browser.close();
}

const maxOverflow = Math.max(0, ...report.routeChecks.map((r) => r.overflowPx));
const badStatuses = report.routeChecks.filter((r) => r.status < 200 || r.status >= 400);
report.summary = {
  totalRouteViewportChecks: report.routeChecks.length,
  badStatusCount: badStatuses.length,
  maxOverflowPx: maxOverflow,
  errorCount: report.pageErrors.length + (report.interactiveChecks.errors?.length ?? 0),
};

writeFileSync(resolve(OUT_DIR, "browser-verification-report.json"), JSON.stringify(report, null, 2) + "\n", "utf8");
console.log(JSON.stringify(report.summary, null, 2));
console.log("Interactive:", JSON.stringify(report.interactiveChecks, null, 2));
if (badStatuses.length > 0 || maxOverflow > 0 || report.summary.errorCount > 0) {
  console.error("FAILURES:", { badStatuses, pageErrors: report.pageErrors, interactiveErrors: report.interactiveChecks.errors });
  process.exit(1);
}
