#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { firefox } from "playwright";

const BASE = process.env.CARGOFIT_URL || "http://127.0.0.1:3100";
const OUT_DIR = resolve("docs/v11-evidence");
mkdirSync(OUT_DIR, { recursive: true });

const CORE_ROUTES = [
  "/",
  "/landing",
  "/app",
  "/tools",
  "/benchmarks",
  "/cases",
  "/integrations",
  "/pricing",
  "/help",
  "/crew",
];

const ALL_12_TOOLS = [
  "/tools/carton-box-designer",
  "/tools/cbm-calculator",
  "/tools/container-load-calculator",
  "/tools/logistics-unit-converter",
  "/tools/multi-carton-kit-calculator",
  "/tools/packaging-size-optimizer",
  "/tools/pallet-stacking-calculator",
  "/tools/shipping-mark-generator",
  "/tools/space-utilization-calculator",
  "/tools/truck-axle-load-calculator",
  "/tools/unit-freight-calculator",
  "/tools/vgm-weight-calculator",
];

const VIEWPORTS = [
  { name: "mobile-360", width: 360, height: 800 },
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "uhd-4k", width: 3840, height: 2160 },
];

// Read build provenance so browser report is bound to exact source/artifact hashes (CF-225)
let buildManifest = null;
let artifactManifest = null;
try {
  buildManifest = JSON.parse(readFileSync(resolve("public/build-manifest.json"), "utf8"));
} catch {}
try {
  artifactManifest = JSON.parse(readFileSync(resolve("public/artifact-manifest.json"), "utf8"));
} catch {}

const report = {
  timestamp: new Date().toISOString(),
  baseUrl: BASE,
  browser: "firefox",
  provenance: {
    releaseLabel: buildManifest?.releaseLabel ?? null,
    gitCommitRef: buildManifest?.gitCommitRef ?? null,
    sourceTreeSha256: buildManifest?.sourceTreeSha256 ?? null,
    artifactFilesSha256: artifactManifest?.artifactFilesSha256 ?? null,
  },
  webglProbe: null,
  routeChecks: [],
  businessAssertions: {},
  downloadedFileChecks: {},
  consoleErrors: [],
  pageErrors: [],
};

const browser = await firefox.launch({ headless: true });

try {
  // 0. Explicit WebGL2 capability probe (distinguish real WebGL2 vs software fallback — never hide errors silently)
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/landing`, { waitUntil: "domcontentloaded", timeout: 30000 });
    report.webglProbe = await page.evaluate(() => {
      try {
        const canvas = document.createElement("canvas");
        const gl2 = canvas.getContext("webgl2");
        const gl1 = gl2 ? null : canvas.getContext("webgl");
        const gl = gl2 || gl1;
        return {
          webgl2: Boolean(gl2),
          webgl1: Boolean(gl1),
          mode: gl2 ? "webgl2" : gl1 ? "webgl1" : "software-fallback",
          renderer: gl ? String(gl.getParameter(gl.RENDERER) ?? "") : "none",
        };
      } catch (e) {
        return { webgl2: false, webgl1: false, mode: "software-fallback", error: String(e) };
      }
    });
    await ctx.close();
  }

  // 1. Multi-viewport route & overflow matrix (ALL core routes + ALL 12 tools)
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await context.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(`pageerror[${vp.name}]: ${e.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const txt = msg.text();
        // Record WebGL-absence notices separately only when probe confirmed software-fallback
        if (report.webglProbe?.mode === "software-fallback" && /webgl context|Error creating WebGL context/i.test(txt)) {
          return;
        }
        errs.push(`console[${vp.name}]: ${txt}`);
      }
    });

    const targetRoutes =
      vp.name === "desktop-1440"
        ? [...CORE_ROUTES, ...ALL_12_TOOLS]
        : vp.name === "mobile-360"
          ? [...CORE_ROUTES, "/tools/packaging-size-optimizer", "/tools/shipping-mark-generator", "/tools/carton-box-designer"]
          : ["/landing", "/app", "/tools", "/tools/carton-box-designer", "/tools/packaging-size-optimizer"];

    for (const route of targetRoutes) {
      const res = await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded", timeout: 30000 });
      await page.waitForTimeout(400);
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
        await page.screenshot({ path: resolve(OUT_DIR, "workbench-root-1440.png"), fullPage: false });
      }
      if (vp.name === "desktop-1440" && route === "/landing") {
        await page.screenshot({ path: resolve(OUT_DIR, "landing-brand-1440-act1.png"), fullPage: false });
      }
      if (vp.name === "mobile-360" && route === "/landing") {
        await page.screenshot({ path: resolve(OUT_DIR, "landing-brand-360.png"), fullPage: false });
      }
      if (vp.name === "desktop-1440" && route === "/tools/packaging-size-optimizer") {
        await page.screenshot({ path: resolve(OUT_DIR, "tools-t06-1440.png"), fullPage: false });
      }
      if (vp.name === "desktop-1440" && route === "/tools/shipping-mark-generator") {
        await page.screenshot({ path: resolve(OUT_DIR, "tools-t10-1440.png"), fullPage: false });
      }
      if (vp.name === "desktop-1440" && route === "/tools/carton-box-designer") {
        await page.screenshot({ path: resolve(OUT_DIR, "tools-t11-1440.png"), fullPage: false });
      }
    }
    report.pageErrors.push(...errs);
    await context.close();
  }

  // 2. CF-223: Dedicated /landing 7-act interactive + reduced-motion verification
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(`landing: ${e.message}`));
    await page.goto(`${BASE}/landing`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(500);

    const actButtons = page.locator('button[aria-label^="Act 0"]');
    const actCount = await actButtons.count();
    report.businessAssertions.landingHasSevenActs = actCount === 7;

    let act4Switched = false;
    if (actCount >= 4) {
      await actButtons.nth(3).scrollIntoViewIfNeeded();
      await actButtons.nth(3).click();
      await page.waitForTimeout(300);
      act4Switched = (await page.locator('[data-testid="act-visual-stage-4"]').count()) === 1;
      await page.screenshot({ path: resolve(OUT_DIR, "landing-brand-1440-act4.png"), fullPage: false });
    }
    report.businessAssertions.landingAct4InteractiveSwitch = act4Switched;
    report.pageErrors.push(...errs);
    await ctx.close();

    // Reduced-motion context
    const rmCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const rmPage = await rmCtx.newPage();
    await rmPage.goto(`${BASE}/landing`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await rmPage.waitForTimeout(350);
    const rmTextLen = await rmPage.evaluate(() => (document.body.innerText || "").trim().length);
    report.businessAssertions.landingReducedMotionRenders = rmTextLen > 400;
    await rmCtx.close();
  }

  // 3. CF-222: Real Preset Load + Confirm Dialog + Verify Real SKU Rows
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(`preset: ${e.message}`));

    await page.goto(`${BASE}/app?preset=shed-kit`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(600);

    // Click confirm button in FeatureDialog ("载入案例" / "Load case")
    const confirmBtn = page.locator("button.primary", { hasText: /载入案例|Load case/ }).first();
    const dialogVisible = await confirmBtn.isVisible();
    report.businessAssertions.presetConfirmationDialogAppeared = dialogVisible;
    if (dialogVisible) {
      await confirmBtn.click();
      await page.waitForTimeout(500);
    }
    const skuValues = await page.evaluate(() =>
      Array.from(document.querySelectorAll("input.sku-input")).map((el) => el.value),
    );
    report.businessAssertions.presetShedKitPopulatedRealSkus =
      skuValues.length >= 2 && skuValues.some((v) => /SHED/i.test(v));
    await page.screenshot({ path: resolve(OUT_DIR, "app-shed-kit-1440.png"), fullPage: false });

    // Theme toggle check
    const themeBtn = page.locator("button.topbar-theme-btn");
    await themeBtn.click();
    await page.waitForTimeout(200);
    const darkApplied = await page.evaluate(() => document.documentElement.dataset.theme === "dark");
    report.businessAssertions.darkThemeToggleWorks = darkApplied;
    await themeBtn.click(); // restore light

    report.pageErrors.push(...errs);
    await ctx.close();
  }

  // 4. CF-222: Real Calculation -> Draft Gate -> Actual File Downloads (CSV & JSON) -> Pre-Release Securing Sign-Off
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(`workflow: ${e.message}`));

    await page.goto(`${BASE}/app`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(600);

    // Trigger 1-Click Demo 3D Plan
    const demoBtn = page.locator("button.quick-start-pill.is-accent").first();
    await demoBtn.click();
    await page.waitForTimeout(400);
    const confirmDemo = page.locator("button.primary", { hasText: /载入示例|Load example/ }).first();
    if (await confirmDemo.isVisible()) {
      await confirmDemo.click();
    }

    // Wait for calculation result tabs to appear (up to 25s)
    const exportsTab = page.locator("button", { hasText: /清单与导出|Manifests & exports/ }).first();
    await exportsTab.waitFor({ state: "visible", timeout: 25000 });
    await exportsTab.click();
    await page.waitForTimeout(500);

    // Verify fail-closed draft-only banner before securing sign-off
    const gateTierBefore = await page
      .locator('[data-testid="export-status-gate"]')
      .getAttribute("data-release-tier");
    report.businessAssertions.initialPlanIsDraftOnlyFailClosed = gateTierBefore === "draft-only";

    // Download ACTUAL CSV and verify header + DRAFT_UNVERIFIED stamp + coordinates
    const csvBtn = page.locator('[data-testid="result-export-pane"] button', { hasText: /导出坐标 CSV|Export.*CSV/ }).first();
    await csvBtn.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => {
      const btn = Array.from(document.querySelectorAll('[data-testid="result-export-pane"] button'))
        .find((b) => /导出坐标 CSV|Export.*CSV/.test(b.textContent || ""));
      return Boolean(btn && !btn.disabled);
    }, { timeout: 15000 });
    const [csvDownload] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), csvBtn.click()]);
    const csvPath = await csvDownload.path();
    const csvText = csvPath ? readFileSync(csvPath, "utf8") : "";
    const csvLines = csvText.trim().split(/\r?\n/);
    report.downloadedFileChecks.csvFilename = csvDownload.suggestedFilename();
    report.downloadedFileChecks.csvLineCount = csvLines.length;
    report.businessAssertions.downloadedCsvHasDraftStampAndCoords =
      csvDownload.suggestedFilename().includes("DRAFT_") &&
      csvLines.length > 2 &&
      csvLines[0].includes("签发状态") &&
      csvLines[1].includes("DRAFT_");

    // Download ACTUAL JSON and verify releaseStatus + planFingerprint
    const jsonBtn = page.locator('[data-testid="result-export-pane"] button', { hasText: /方案 JSON|Plan JSON/ }).first();
    await jsonBtn.scrollIntoViewIfNeeded();
    const [jsonDownload] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), jsonBtn.click()]);
    const jsonPath = await jsonDownload.path();
    const jsonObj = jsonPath ? JSON.parse(readFileSync(jsonPath, "utf8")) : null;
    report.downloadedFileChecks.jsonFilename = jsonDownload.suggestedFilename();
    report.downloadedFileChecks.jsonReleaseStatus = jsonObj?.releaseStatus ?? null;
    report.businessAssertions.downloadedJsonHasStampedFingerprint =
      Boolean(jsonObj?.releaseStatus?.draftStamp?.startsWith("DRAFT_")) &&
      typeof jsonObj?.releaseStatus?.planFingerprint === "string" &&
      /^cfp-[0-9a-f]{16}$/.test(jsonObj.releaseStatus.planFingerprint);

    // CF-219: Jump to Review tab and submit real SecuringReviewSignoffPanel
    const reviewTab = page.locator("button", { hasText: /装载明细与复核|Breakdown & review/ }).first();
    await reviewTab.click();
    await page.waitForTimeout(400);

    const signoffVisible = await page.locator('[data-testid="securing-review-signoff"]').isVisible();
    report.businessAssertions.securingSignoffPanelAccessibleBeforeRelease = signoffVisible;

    if (signoffVisible) {
      await page.locator('[data-testid="securing-reviewer-name"]').fill("Zhang Gong");
      await page.locator('[data-testid="securing-reviewer-role"]').fill("QA Supervisor");
      await page.locator('[data-testid="securing-standard-ref"]').fill("Synthetic QA SOP");
      await page.locator('[data-testid="securing-method-lashing-straps"]').check();
      await page.locator('[data-testid="securing-rated-capacity"]').fill("5000");
      await page.locator('[data-testid="securing-onsite-verified"]').check();
      const singleStopBox = page.locator('[data-testid="securing-confirm-single-stop"]');
      if (await singleStopBox.isVisible()) {
        await singleStopBox.check();
      }
      await page.locator('[data-testid="securing-signoff-submit"]').click();
      await page.waitForTimeout(400);
      const securingStateAfter = await page
        .locator('[data-review-check="securing"]')
        .getAttribute("data-review-state");
      report.businessAssertions.securingCheckPassesAfterSignoff = securingStateAfter === "pass";
    } else {
      report.businessAssertions.securingCheckPassesAfterSignoff = false;
    }

    report.pageErrors.push(...errs);
    await ctx.close();
  }

  // 5. CF-222 + CF-224: T11 Carton Box Designer — switch to 0427 + fold slider + SVG die-line check
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(`t11: ${e.message}`));
    await page.goto(`${BASE}/tools/carton-box-designer`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(600);

    const svgPrimitives = await page.locator("svg line, svg path, svg rect, svg polygon").count();
    report.businessAssertions.t11RendersRealDielineGeometry = svgPrimitives >= 10;

    // Switch box type selector to 0427 if available
    const boxSelect = page.locator("select").first();
    if (await boxSelect.isVisible()) {
      const options = await boxSelect.locator("option").allTextContents();
      const has0427 = options.some((t) => t.includes("0427"));
      if (has0427) {
        await boxSelect.selectOption({ value: "0427" }).catch(() => {});
        await page.waitForTimeout(300);
      }
    }
    const foldSlider = page.locator('input[type="range"]').first();
    if (await foldSlider.isVisible()) {
      await foldSlider.fill("100");
      await page.waitForTimeout(200);
    }
    await page.screenshot({ path: resolve(OUT_DIR, "tools-t11-0427-1440.png"), fullPage: false });
    report.pageErrors.push(...errs);
    await ctx.close();
  }

  // 6. CF-222: T06 -> /app real transfer click & verification
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", (e) => errs.push(`t06: ${e.message}`));
    await page.goto(`${BASE}/tools/packaging-size-optimizer`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(600);

    const importBtn = page.locator('[data-testid="apply-opt-candidate-to-app"]').first();
    const hasImportBtn = await importBtn.isVisible();
    let transferArrived = false;
    if (hasImportBtn) {
      await importBtn.click();
      await page.waitForURL(/\/app/, { timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(600);
      const confirmTransfer = page.locator("button.primary", { hasText: /导入参数|Import parameters/ }).first();
      transferArrived = await confirmTransfer.isVisible();
      if (transferArrived) {
        await confirmTransfer.click();
        await page.waitForTimeout(400);
      }
    }
    report.businessAssertions.t06TransferToWorkbenchWorks = hasImportBtn && transferArrived;
    report.pageErrors.push(...errs);
    await ctx.close();
  }
} finally {
  await browser.close();
}

const maxOverflow = Math.max(0, ...report.routeChecks.map((r) => r.overflowPx));
const badStatuses = report.routeChecks.filter((r) => r.status < 200 || r.status >= 400);
const failedBusinessAssertions = Object.entries(report.businessAssertions)
  .filter(([, ok]) => ok !== true)
  .map(([k]) => k);

report.summary = {
  totalRouteViewportChecks: report.routeChecks.length,
  badStatusCount: badStatuses.length,
  maxOverflowPx: maxOverflow,
  webglMode: report.webglProbe?.mode ?? "unknown",
  businessAssertionsPassed: Object.values(report.businessAssertions).filter((v) => v === true).length,
  businessAssertionsTotal: Object.keys(report.businessAssertions).length,
  failedBusinessAssertions,
  errorCount: report.pageErrors.length,
};

writeFileSync(resolve(OUT_DIR, "browser-verification-report.json"), JSON.stringify(report, null, 2) + "\n", "utf8");
console.log("SUMMARY:", JSON.stringify(report.summary, null, 2));
console.log("ASSERTIONS:", JSON.stringify(report.businessAssertions, null, 2));
console.log("DOWNLOADS:", JSON.stringify(report.downloadedFileChecks, null, 2));

// CF-222: STRICT FAIL-CLOSED GATE — ANY failed business assertion, overflow, bad status, or page error exits non-zero!
if (
  badStatuses.length > 0 ||
  maxOverflow > 0 ||
  report.summary.errorCount > 0 ||
  failedBusinessAssertions.length > 0
) {
  console.error("BROWSER GATE FAILED:", {
    badStatuses,
    maxOverflow,
    failedBusinessAssertions,
    pageErrors: report.pageErrors,
  });
  process.exit(1);
}
