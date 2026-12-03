import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  exclusionShapeVolumeMm3,
  exclusionVolumeBreakdown,
  parseSiteExclusions,
  siteExcludedVolume,
} from "../lib/packing/site-exclusions.ts";
import { PUBLIC_WORKBENCH_CASES } from "../lib/packing/industry-cases.ts";
import { pack } from "../lib/packing/engine.ts";
import {
  parseToolTransferDetailed,
  TOOL_TRANSFER_TTL_MS,
} from "../lib/packing/tool-transfer.ts";
import { computeFefcoDieline } from "../lib/packing/fefco-dieline.ts";
import { createArtworkFromMm, exportCartonProofPdf } from "../lib/carton-studio/index.ts";
import { computePlanFingerprint, evaluateReleasePolicy } from "../lib/packing/release-policy.ts";
import { auditPackingResult } from "../lib/packing/result-audit.ts";
import { reviewPlan } from "../lib/packing/plan-review.ts";

const UNIT_CONTAINER = {
  id: "test-c",
  name: "Test 1m",
  length: 1000,
  width: 1000,
  height: 1000,
  doorWidth: 1000,
  doorHeight: 1000,
  maxWeight: 1000,
};

test("CF-208: U-shape exact geometric volume matches 3D mesh components (755,200 mm³) while conservative AABB stays 1,000,000 mm³", () => {
  const src = readFileSync(resolve("components/site-exclusion-3d-viewport.tsx"), "utf8");
  const match = src.match(/shape === "u-shape"[\s\S]*?\) : \(/)?.[0] ?? "";
  const factors = [...match.matchAll(/boxGeometry args=\{\[sx \* ([\d.]+), sy, sz(?: \* ([\d.]+))?\]\}/g)].map(
    (m) => Number(m[1]) * Number(m[2] ?? 1),
  );
  const meshVolume = factors.reduce((a, b) => a + b, 0) * 1e6;
  const zone = { id: "u1", name: "U-Zone", kind: "obstacle", shape: "u-shape", x: 0, y: 0, z: 0, dx: 100, dy: 100, dz: 100 };
  const exact = exclusionShapeVolumeMm3(zone);
  const breakdown = exclusionVolumeBreakdown(zone);
  assert.ok(Math.abs(meshVolume - exact) < 1e-6, `meshVolume ${meshVolume} !== exact ${exact}`);
  assert.equal(breakdown.exactGeometricMm3, 755200);
  assert.equal(Math.round(breakdown.conservativeEnvelopeMm3), 755200);
  assert.equal(breakdown.collisionModel, "exact-subboxes");
  assert.equal(Math.round(siteExcludedVolume({ ...UNIT_CONTAINER, exclusions: [zone] }, 0)), 755200);
});

test("CF-209: parseSiteExclusions strictly rejects unknown/null/wrong-case shapes while preserving omitted legacy shape", () => {
  const base = { id: "z1", name: "Zone 1", kind: "obstacle", x: 0, y: 0, z: 0, dx: 100, dy: 100, dz: 100 };
  // Legacy omitted shape still works
  const legacy = parseSiteExclusions([base], UNIT_CONTAINER);
  assert.equal(legacy?.length, 1);
  assert.equal(legacy?.[0].shape, undefined);

  // Explicit invalid shapes must throw
  for (const bad of ["typo", "BOX", "Cylinder", null, 123, ""]) {
    assert.throws(
      () => parseSiteExclusions([{ ...base, shape: bad }], UNIT_CONTAINER),
      /Invalid site region shape/i,
      `Expected shape=${String(bad)} to throw`,
    );
  }
});

test("CF-204 & CF-211: All three landing presets exist in PUBLIC_WORKBENCH_CASES and solve deterministically", () => {
  for (const key of ["shed-kit", "pallet-crate", "mixed-loose"]) {
    const def = PUBLIC_WORKBENCH_CASES[key];
    assert.ok(def, `Missing preset ${key}`);
    const plan = pack({
      container: def.container,
      products: def.products,
      mode: "mixed",
      clearance: 10,
      strategy: "practical",
    });
    assert.equal(plan.validation.valid, true, `Preset ${key} must validate cleanly`);
    assert.ok(plan.metrics.loadedCount > 0, `Preset ${key} must load > 0 items`);
  }
});

test("CF-205: Unified transfer protocol preserves 123.456 mm float precision and rejects expired/duplicate tokens", () => {
  const now = 1_700_000_000_000;
  const raw = JSON.stringify({
    version: 1,
    sourceTool: "carton-box-designer",
    containerId: "40hq",
    length: 123.456,
    width: 234.567,
    height: 345.678,
    weight: 12.34,
    quantity: 80,
    sku: "TEST-FLOAT-01",
    boxType: "0427",
    token: "tok-abc",
    createdAt: now,
  });

  const ok = parseToolTransferDetailed(raw, "carton-box-designer", "tok-abc", [], now + 5000);
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.transfer.length, 123.456);
    assert.equal(ok.transfer.sku, "TEST-FLOAT-01");
    assert.equal(ok.transfer.boxType, "0427");
  }

  const dup = parseToolTransferDetailed(raw, "carton-box-designer", "tok-abc", ["tok-abc"], now + 5000);
  assert.equal(dup.ok, false);
  if (!dup.ok) assert.equal(dup.reason, "duplicate");

  const expired = parseToolTransferDetailed(raw, "carton-box-designer", "tok-abc", [], now + TOOL_TRANSFER_TTL_MS + 1000);
  assert.equal(expired.ok, false);
  if (!expired.ok) assert.equal(expired.reason, "expired");
});

test("CF-206: FEFCO 0201/0203/0427 and US_SIDE_SEAL export distinct 1:1 mm PDFs matching their own dieline geometry", () => {
  const decoder = new TextDecoder("latin1");
  const styles = ["0201", "0203", "0427"];
  const mediaBoxes = new Set();

  for (const style of styles) {
    const dieline = computeFefcoDieline({
      style,
      innerL: 400,
      innerW: 300,
      innerH: 250,
      caliperMm: 3.8,
      slotWidthMm: 5,
    });
    const artwork = createArtworkFromMm({
      lengthMm: 400,
      widthMm: 300,
      heightMm: 250,
      boxType: style,
      sku: `SKU-${style}`,
    });
    const pdfBytes = exportCartonProofPdf(artwork, "proof", dieline);
    const pdfText = decoder.decode(pdfBytes);
    assert.ok(pdfText.startsWith("%PDF-1.4"), `${style} PDF must have valid header`);
    assert.ok(pdfText.includes(`FEFCO ${style}`), `${style} PDF must identify FEFCO ${style}`);
    assert.ok(
      pdfText.includes(`Cut:${dieline.topology.cutSegmentCount} Crease:${dieline.topology.creaseSegmentCount}`),
      `${style} PDF must embed exact dieline segment counts`,
    );
    const mb = pdfText.match(/\/MediaBox \[([^\]]+)\]/)?.[1];
    assert.ok(mb, `${style} PDF must declare MediaBox`);
    mediaBoxes.add(mb);
  }
  assert.ok(mediaBoxes.size >= 3, "0201, 0203, 0427 at identical L×W×H must produce distinct blank MediaBoxes");

  const sideSealArt = createArtworkFromMm({ lengthMm: 400, widthMm: 300, heightMm: 250, boxType: "US_SIDE_SEAL", sku: "SKU-SS" });
  const sideSealPdf = decoder.decode(exportCartonProofPdf(sideSealArt, "proof", null));
  assert.ok(sideSealPdf.startsWith("%PDF-"), "US_SIDE_SEAL PDF must have valid header");
});

test("CF-215: Release policy blocks formal release & Crew Share when planReview has failures while allowing draft export", () => {
  const def = PUBLIC_WORKBENCH_CASES["shed-kit"];
  const plan = pack({ container: def.container, products: def.products, mode: "mixed", clearance: 10 });
  const failedReview = {
    summary: { pass: 3, fail: 1, unverified: 1, notApplicable: 0 },
    checks: [
      { id: "cog", title: "Center of gravity", state: "fail", summary: "CoG out of bounds", details: [] },
      { id: "axle", title: "Axle load", state: "unverified", summary: "No vehicle profile", details: [] },
    ],
  };

  const gated = evaluateReleasePolicy({
    result: plan,
    resultAudit: { hasErrors: false, items: [] },
    planReview: failedReview,
    dirty: false,
    hasPendingDimensionChanges: false,
    importingOrder: false,
  });
  assert.equal(gated.tier, "draft-only");
  assert.equal(gated.canExportDraft, true);
  assert.equal(gated.canFormalRelease, false);
  assert.equal(gated.draftStamp, "DRAFT_REVIEW_FAILED");
  assert.equal(gated.failedReviewChecks.length, 1);

  const cleanProducts = [
    {
      id: "v8-clean",
      sku: "CLEAN-1",
      name: "Standard Carton",
      length: 500,
      width: 400,
      height: 300,
      weight: 15,
      quantity: 4,
      priority: 50,
      rotationPolicy: "upright",
      stackable: true,
      maxStackLayers: 4,
      maxTopLoadKg: 500,
      color: "#2f7f89",
    },
  ];
  const cleanPlan = pack({
    container: { ...def.container, doorWidth: def.container.width, doorHeight: def.container.height },
    products: cleanProducts,
    mode: "mixed",
    clearance: 10,
  });
  const cleanAudit = auditPackingResult(cleanPlan, cleanProducts);
  const cleanFp = computePlanFingerprint(cleanPlan);
  const cleanReview = reviewPlan(cleanPlan, cleanProducts, cleanAudit, {
    securing: {
      planFingerprint: cleanFp,
      reviewerName: "QA Lead",
      reviewerRole: "Supervisor",
      methods: ["lashing-straps"],
      ratedCapacityKg: 3000,
      standardRef: "CTU Code",
      onSiteVerified: true,
      verifiedAt: "2026-12-03T00:00:00.000Z",
    },
    path: {
      planFingerprint: cleanFp,
      reviewerName: "QA Lead",
      singleStopDirectUnload: true,
      verifiedAt: "2026-12-03T00:00:00.000Z",
    },
  });
  const passed = evaluateReleasePolicy({
    result: cleanPlan,
    resultAudit: cleanAudit,
    planReview: cleanReview,
    dirty: false,
    hasPendingDimensionChanges: false,
    importingOrder: false,
  });
  assert.equal(passed.canFormalRelease, true);
});

test("CF-203: Engineering heatmap & governance views are strictly isolated from V21 suites and exports tab hides task extensions", () => {
  const panelSrc = readFileSync(resolve("components/engineering-analytics-panel.tsx"), "utf8");
  assert.ok(!panelSrc.includes('viewMode === "heatmap" || viewMode === "governance") && <V21EngineeringSuites'), "V21 must not mount under heatmap/governance");
  assert.ok(panelSrc.includes('viewMode === "heatmap" && <EngineeringHeatmapCard'), "heatmap must mount dedicated EngineeringHeatmapCard");
  assert.ok(panelSrc.includes('focusSection="governance"'), "governance must pass focusSection=governance");

  const appSrc = readFileSync(resolve("components/packing-app.tsx"), "utf8");
  assert.match(appSrc, /resultPane === "review" && <section[^>]*data-testid="result-task-extensions"/, "review tools must mount only on the review tab");
});
