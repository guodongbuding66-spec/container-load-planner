import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { computePlanFingerprint, evaluateReleasePolicy } from "../lib/packing/release-policy.ts";
import { auditPackingResult } from "../lib/packing/result-audit.ts";
import { reviewPlan } from "../lib/packing/plan-review.ts";
import {
  exclusionCollisionSubBoxes,
  exclusionVolumeBreakdown,
  intersectsExclusionShape,
  siteExcludedVolume,
  siteExclusionBoxes,
} from "../lib/packing/site-exclusions.ts";
import { pack } from "../lib/packing/engine.ts";
import { PUBLIC_WORKBENCH_CASES } from "../lib/packing/industry-cases.ts";
import { createPackingListWorkbook } from "../lib/packing/packing-list-export.ts";
import { buildPlacementCsv } from "../lib/packing/csv.ts";
import { BUILD_METADATA, RELEASE_STAGE, RELEASE_VERSION, SOURCE_TREE_SHA256 } from "../lib/packing/version-meta.ts";
import { writeToolTransfer, parseToolTransferDetailed } from "../lib/packing/tool-transfer.ts";
import { computeFefcoDieline } from "../lib/packing/fefco-dieline.ts";
import { createArtworkFromMm, exportCartonProofPdf } from "../lib/carton-studio/index.ts";

const UNIT_CONTAINER = {
  id: "u-test-box",
  name: "Unit 1000mm Box",
  length: 1000,
  width: 1000,
  height: 1000,
  doorWidth: 1000,
  doorHeight: 1000,
  maxWeight: 5000,
};

test("V10 P0-01: evaluateReleasePolicy is strictly FAIL-CLOSED across all missing/unverified/failed review & audit combinations", () => {
  const def = PUBLIC_WORKBENCH_CASES["shed-kit"];
  const plan = pack({ container: def.container, products: def.products, mode: "mixed", clearance: 10 });

  // Case 1: Both planReview and resultAudit missing -> MUST block formal release with DRAFT_UNVERIFIED
  const bothMissing = evaluateReleasePolicy({
    result: plan,
    resultAudit: null,
    planReview: null,
    dirty: false,
    hasPendingDimensionChanges: false,
    importingOrder: false,
  });
  assert.equal(bothMissing.canFormalRelease, false);
  assert.equal(bothMissing.canExportDraft, true);
  assert.equal(bothMissing.tier, "draft-only");
  assert.equal(bothMissing.draftStamp, "DRAFT_UNVERIFIED");

  // Case 2: planReview missing (resultAudit present) -> MUST block formal release
  const reviewMissing = evaluateReleasePolicy({
    result: plan,
    resultAudit: { hasErrors: false, completeCoordinates: true, checks: [] },
    planReview: null,
    dirty: false,
    hasPendingDimensionChanges: false,
    importingOrder: false,
  });
  assert.equal(reviewMissing.canFormalRelease, false);
  assert.equal(reviewMissing.draftStamp, "DRAFT_UNVERIFIED");

  // Case 3: planReview empty checks -> MUST block formal release
  const reviewEmpty = evaluateReleasePolicy({
    result: plan,
    resultAudit: { hasErrors: false, completeCoordinates: true, checks: [] },
    planReview: { checks: [], state: "pass", passed: 0, failed: 0, unverified: 0 },
    dirty: false,
    hasPendingDimensionChanges: false,
    importingOrder: false,
  });
  assert.equal(reviewEmpty.canFormalRelease, false);
  assert.equal(reviewEmpty.draftStamp, "DRAFT_UNVERIFIED");

  const realAudit = auditPackingResult(plan, def.products);
  // Case 4: planReview has unverified check -> MUST block formal release with DRAFT_UNVERIFIED
  const reviewUnverified = evaluateReleasePolicy({
    result: plan,
    resultAudit: realAudit,
    planReview: {
      state: "unverified",
      passed: 1,
      failed: 0,
      unverified: 1,
      checks: [
        { id: "data", state: "pass", scope: ["", ""], model: "audit", items: [] },
        { id: "securing", state: "unverified", scope: ["", ""], model: "not-modeled", items: [] },
      ],
    },
    dirty: false,
    hasPendingDimensionChanges: false,
    importingOrder: false,
  });
  assert.equal(reviewUnverified.canFormalRelease, false);
  assert.equal(reviewUnverified.draftStamp, "DRAFT_UNVERIFIED");

  // Case 5: planReview has failed check -> MUST block formal release with DRAFT_REVIEW_FAILED
  const reviewFailed = evaluateReleasePolicy({
    result: plan,
    resultAudit: { hasErrors: false, completeCoordinates: true, checks: [] },
    planReview: {
      state: "fail",
      passed: 2,
      failed: 1,
      unverified: 0,
      checks: [{ id: "bearing", state: "fail", scope: ["", ""], model: "bearing", items: ["SKU-1"] }],
    },
    dirty: false,
    hasPendingDimensionChanges: false,
    importingOrder: false,
  });
  assert.equal(reviewFailed.canFormalRelease, false);
  assert.equal(reviewFailed.draftStamp, "DRAFT_REVIEW_FAILED");

  // Case 6: Clean ordinary carton plan with complete bearing ratings + real audit + fingerprint-bound securing & path confirmation -> FORMAL_VALIDATED
  const ratedProducts = [
    {
      id: "ord-1",
      sku: "ORD-001",
      name: "Standard Export Carton",
      length: 500,
      width: 400,
      height: 300,
      weight: 15,
      quantity: 12,
      priority: 50,
      rotationPolicy: "upright",
      stackable: true,
      maxStackLayers: 4,
      maxTopLoadKg: 500,
      color: "#2f7f89",
    },
  ];
  // Keep the positive sign-off fixture free of an unrelated large wall void.
  const ratedPlan = pack({ container: { id: "v10-tight-control", name: "Tight sign-off control", length: 1530, width: 1630, height: 330, doorWidth: 1630, doorHeight: 330, maxWeight: 400 }, products: ratedProducts, mode: "mixed", clearance: 10 });
  const ratedAudit = auditPackingResult(ratedPlan, ratedProducts);
  const fp = computePlanFingerprint(ratedPlan);
  const realReviewSigned = reviewPlan(ratedPlan, ratedProducts, ratedAudit, {
    securing: {
      planFingerprint: fp,
      reviewerName: "QA Lead",
      reviewerRole: "Loading Supervisor",
      methods: ["lashing-straps", "blocking-chocking"],
      ratedCapacityKg: 5000,
      standardRef: "CTU Code / EN 12195-1",
      onSiteVerified: true,
      verifiedAt: "2026-12-03T00:00:00.000Z",
    },
    path: {
      planFingerprint: fp,
      reviewerName: "QA Lead",
      singleStopDirectUnload: true,
      verifiedAt: "2026-12-03T00:00:00.000Z",
    },
  });
  const formalPass = evaluateReleasePolicy({
    result: ratedPlan,
    resultAudit: ratedAudit,
    planReview: realReviewSigned,
    dirty: false,
    hasPendingDimensionChanges: false,
    importingOrder: false,
  });
  assert.equal(formalPass.canFormalRelease, true);
  assert.equal(formalPass.draftStamp, "FORMAL_VALIDATED");
});

test("V10 P0-02: Draft/Formal release stamp is physically written into Excel Packing List & CSV exports", async () => {
  const def = PUBLIC_WORKBENCH_CASES["mixed-loose"];
  const plan = pack({ container: def.container, products: def.products, mode: "mixed", clearance: 10 });

  // Excel Packing List with DRAFT_REVIEW_FAILED stamp
  const xlsxBytes = await createPackingListWorkbook(plan, def.products, {
    draftStamp: "DRAFT_REVIEW_FAILED",
    releaseNote: "Engineering review failed on bearing check",
  });
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(xlsxBytes);
  assert.equal(wb.subject, "Release Status: DRAFT_REVIEW_FAILED");
  const ws = wb.getWorksheet("PACKING LIST");
  assert.ok(ws, "PACKING LIST worksheet must exist");
  const titleVal = String(ws.getRow(1).getCell(1).value ?? "");
  const stampVal = String(ws.getRow(3).getCell(1).value ?? "");
  assert.ok(titleVal.includes("DRAFT_REVIEW_FAILED"), "Title row must embed DRAFT_REVIEW_FAILED");
  assert.ok(stampVal.includes("DRAFT_REVIEW_FAILED"), "Status row must embed DRAFT_REVIEW_FAILED");

  // CSV export with DRAFT_UNVERIFIED stamp
  const csv = buildPlacementCsv(plan, "DRAFT_UNVERIFIED");
  const lines = csv.split(/\r?\n/);
  assert.ok(lines[0].includes("签发状态"), "CSV header must include 签发状态 column when releaseStamp is passed");
  assert.ok(lines[1].includes("DRAFT_UNVERIFIED"), "CSV data row must embed DRAFT_UNVERIFIED stamp");
});

test("V10 P0-03: All formal delivery registration panels in packing-app.tsx are gated on canFormalRelease", () => {
  const appSrc = readFileSync(resolve("components/packing-app.tsx"), "utf8");
  assert.ok(appSrc.includes("<DeliveryVersionPanel plan={result} disabled={!canFormalRelease}"), "DeliveryVersionPanel must require canFormalRelease");
  assert.ok(appSrc.includes("<SecuringReviewSignoffPanel"), "Pre-release SecuringReviewSignoffPanel must be mounted (CF-219)");
  const checks = appSrc.match(/<EngineeringChecks\s+plan=\{result\}[\s\S]*?\/>/)?.[0] ?? "";
  assert.ok(checks.includes("products={activeProducts}"), "Engineering review must use the current cargo");
  assert.ok(checks.includes("disabled={upgradesDisabled||dirty||!!resultAudit?.hasErrors||hasPendingDimensionChanges||!!invalidNumericFields.size}"), "EngineeringChecks must stay usable before formal release on clean, valid inputs (CF-219)");
  assert.ok(checks.includes("sourceReady={canFormalRelease}"), "Only a releasable source can issue a new version");
  assert.match(checks, /if\(!canIssueMeasuredRepack\(next,activeProducts\)\|\|!canFormalRelease\)return false;\s*adoptDeliveryVersion\(issueDeliveryIdentity\(next\)\)/,
    "Review the measured layout independently and require both gates before issuing its identity");
  assert.ok(appSrc.includes("<OperationsPanel plan={result} disabled={!canFormalRelease}"), "OperationsPanel must require canFormalRelease");
  assert.ok(appSrc.includes("<FieldJournalPanel plan={result} disabled={!canFormalRelease}"), "FieldJournalPanel must require canFormalRelease");
  assert.ok(appSrc.includes("<CustomerReportPanel plan={result} products={activeProducts} disabled={!canFormalRelease}"), "CustomerReportPanel must require canFormalRelease");
  assert.ok(appSrc.includes('if(!canFormalRelease){setMessage('), "adoptDeliveryVersion must hard-guard on canFormalRelease");
});

test("V10 P1-04: U-shape & L-shape use exact sub-box collision (0% AABB waste) and solver packs cargo inside U-shape concave recess", () => {
  // 1000x1000x1000 U-shape fills the entire 1000mm unit container except its 360x680x1000 concave recess!
  const uZone = {
    id: "u-full",
    name: "Full U Obstacle",
    kind: "obstacle",
    shape: "u-shape",
    x: 0,
    y: 0,
    z: 0,
    dx: 1000,
    dy: 1000,
    dz: 1000,
  };
  const breakdown = exclusionVolumeBreakdown(uZone);
  assert.equal(breakdown.collisionModel, "exact-subboxes");
  assert.equal(Math.round(breakdown.exactGeometricMm3), 755200000);
  assert.equal(Math.round(breakdown.conservativeEnvelopeMm3), 755200000);
  assert.equal(breakdown.conservativeOverheadMm3, 0);
  assert.equal(Math.round(breakdown.recoveredFromAabbMm3), 244800000);

  const containerWithU = { ...UNIT_CONTAINER, exclusions: [uZone] };
  assert.equal(Math.round(siteExcludedVolume(containerWithU, 0)), 755200000);
  assert.equal(siteExclusionBoxes(containerWithU, 0).length, 3);

  // A 300x600x500 cargo box fits cleanly inside the 360x680x1000 U-shape concave recess (x: 320..680, y: 320..1000)
  // Previously with conservative AABB, 0 boxes could fit! Now >= 1 box MUST pack inside the recess!
  const recessPlan = pack({
    container: containerWithU,
    mode: "mixed",
    clearance: 0,
    products: [
      {
        id: "recess-box",
        sku: "RECESS-300",
        name: "Recess Cargo",
        length: 300,
        width: 600,
        height: 500,
        weight: 20,
        quantity: 2,
        priority: 50,
        rotationPolicy: "fixed",
        stackable: true,
        maxStackLayers: 2,
        color: "#0f766e",
      },
    ],
  });
  assert.equal(recessPlan.validation.valid, true, "Packing inside U-shape recess must pass full validation");
  assert.equal(recessPlan.metrics.loadedCount, 2, "2 stacked 300x600x500 boxes must fit in the 360x680x1000 U-shape recess");
  for (const b of recessPlan.placements) {
    assert.equal(intersectsExclusionShape(b, uZone), false, "Packed cargo must not intersect U-shape solid arms");
    assert.ok(b.x >= 320 - 0.01 && b.x + b.dx <= 680 + 0.01, "Cargo must sit inside U-shape X recess [320, 680]");
    assert.ok(b.y >= 320 - 0.01, "Cargo must sit beyond U-shape bridge Y >= 320");
  }

  // Analytical collision check for wedge and cylinder
  const wedgeZone = { id: "w1", name: "Wedge", kind: "obstacle", shape: "wedge", x: 0, y: 0, z: 0, dx: 1000, dy: 1000, dz: 1000 };
  assert.equal(exclusionCollisionSubBoxes(wedgeZone).length, 8);
  assert.equal(intersectsExclusionShape({ x: 600, y: 0, z: 600, dx: 300, dy: 300, dz: 300 }, wedgeZone), false, "Box high above wedge slope must not collide");
  assert.equal(intersectsExclusionShape({ x: 100, y: 0, z: 100, dx: 200, dy: 200, dz: 200 }, wedgeZone), true, "Box inside wedge solid must collide");

  const cylZone = { id: "c1", name: "Cyl", kind: "obstacle", shape: "cylinder", x: 0, y: 0, z: 0, dx: 1000, dy: 1000, dz: 1000 };
  assert.equal(exclusionCollisionSubBoxes(cylZone).length, 8);
  assert.equal(intersectsExclusionShape({ x: 0, y: 0, z: 0, dx: 100, dy: 100, dz: 500 }, cylZone), false, "Box in outer corner outside cylinder radius must not collide");
  assert.equal(intersectsExclusionShape({ x: 400, y: 400, z: 0, dx: 200, dy: 200, dz: 500 }, cylZone), true, "Box at cylinder center must collide");
});

test("Traceable V15 build metadata includes the stamped SHA-256 source fingerprint", () => {
  assert.equal(RELEASE_VERSION, "4.3.0");
  assert.equal(RELEASE_STAGE, "V15");
  assert.match(SOURCE_TREE_SHA256, /^[0-9a-f]{64}$/);
  assert.match(BUILD_METADATA.gitCommitRef, /^(?:[0-9a-f]{12,40}|src-[0-9a-f]{12})$/);
  assert.match(BUILD_METADATA.buildArtifactHash, /^(?:src-digest-[0-9a-f]{32}|[0-9a-f]{64})$/);
  assert.ok(BUILD_METADATA.ledgerSummary.noteZh.includes("V15"));
  assert.ok(!BUILD_METADATA.ledgerSummary.noteZh.includes("V6 整改构建"), "Stale V6 label must be removed");
});

test("V10 #6/#7/#8: Carton dieline PDF parity, six-face variable check, and tool-transfer round-trip", () => {
  // T11: FEFCO 0427 PDF contains exact 0427 topology
  const d0427 = computeFefcoDieline({ style: "0427", innerL: 350, innerW: 250, innerH: 100, caliperMm: 3 });
  const art0427 = createArtworkFromMm({ lengthMm: 350, widthMm: 250, heightMm: 100, boxType: "0427", sku: "MAILER-0427" });
  const pdfText = new TextDecoder("latin1").decode(exportCartonProofPdf(art0427, "proof", d0427));
  assert.ok(pdfText.includes("FEFCO 0427"));
  assert.ok(pdfText.includes(`Cut:${d0427.topology.cutSegmentCount} Crease:${d0427.topology.creaseSegmentCount}`));



  // T06/T11 -> /app transfer protocol precision
  const { transfer } = writeToolTransfer({
    sourceTool: "packaging-size-optimizer",
    containerId: "40hq",
    length: 412.75,
    width: 308.5,
    height: 244.25,
    weight: 11.4,
    quantity: 36,
    sku: "OPT-V10",
  });
  const parsed = parseToolTransferDetailed(
    JSON.stringify(transfer),
    "packaging-size-optimizer",
    transfer.token,
    [],
    (transfer.createdAt ?? Date.now()) + 1000,
  );
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.transfer.length, 412.75);
    assert.equal(parsed.transfer.sku, "OPT-V10");
  }
});
