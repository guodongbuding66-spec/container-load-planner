import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { pack, restorePackingSnapshot } from "../lib/packing/engine.ts";
import { issueDeliveryIdentity } from "../lib/packing/delivery-identity.ts";
import { reviewShippingMark } from "../lib/packing/field-readiness.ts";
import { auditPackingResult } from "../lib/packing/result-audit.ts";
import { reviewPlan, validateSecuringConfirmation } from "../lib/packing/plan-review.ts";
import { computePlanFingerprint, evaluateReleasePolicy } from "../lib/packing/release-policy.ts";
import { exclusionRegionIdOf, siteExclusionBoxes } from "../lib/packing/site-exclusions.ts";
import {
  buildCartonFoldTopology,
  checkCartonArtworkOverlap,
  evaluateFoldedCarton3D,
} from "../lib/carton-studio/fold-topology.ts";
import { computeFefcoDieline } from "../lib/packing/fefco-dieline.ts";
import { BUILD_METADATA, RELEASE_STAGE, SOURCE_TREE_SHA256 } from "../lib/packing/version-meta.ts";

const QA_CONTAINER = {
  id: "qa-v11",
  name: "QA V11 Container",
  length: 1000,
  width: 400,
  height: 400,
  doorWidth: 400,
  doorHeight: 400,
  maxWeight: 2000,
};

const QA_PRODUCT = {
  id: "p1",
  sku: "QA-100",
  name: "QA Carton",
  length: 100,
  width: 100,
  height: 100,
  weight: 10,
  quantity: 1,
  priority: 50,
  rotationPolicy: "fixed",
  stackable: false,
  maxStackLayers: 1,
  maxTopLoadKg: 300,
  color: "#338877",
};

function makeMarkPlan(exclusions, clearance = 0) {
  const req = {
    mode: "mixed",
    strategy: "maximum",
    clearance,
    container: { ...QA_CONTAINER, exclusions },
    products: [QA_PRODUCT],
  };
  const raw = pack(req);
  const placedAtOrigin = restorePackingSnapshot(req, {
    ...raw,
    placements: raw.placements.map((b) => ({ ...b, x: 0, y: 0, z: 0 })),
  });
  return issueDeliveryIdentity(placedAtOrigin);
}

test("CF-216: Compound non-rectangular site exclusions (L/U/cylinder/wedge) are matched by canonical regionId and never conflated with reserved zones", () => {
  // 1. L-shape 10mm from x+ face -> obstructed, 10mm
  const lPlan = makeMarkPlan([
    { id: "l", name: "L Obstacle", kind: "obstacle", shape: "l-shape", x: 110, y: 0, z: 0, dx: 100, dy: 100, dz: 100 },
  ]);
  const lBoxes = siteExclusionBoxes(lPlan.container, 0);
  assert.ok(lBoxes.length >= 2, "L-shape must decompose into >=2 sub-boxes");
  assert.ok(lBoxes.every((b) => exclusionRegionIdOf(b) === "l"), "All L-shape sub-boxes must resolve to canonical regionId 'l'");
  const lMark = reviewShippingMark(lPlan, {
    unitId: lPlan.deliveryIdentity.units[0].unitId,
    face: "x+",
    widthMm: 50,
    heightMm: 40,
    accessMm: 20,
  });
  assert.equal(lMark.status, "obstructed");
  assert.ok(Math.abs(lMark.clearanceMm - 10) < 1e-6);

  // 2. U-shape 12mm from x+ face -> obstructed, 12mm
  const uPlan = makeMarkPlan([
    { id: "u", name: "U Obstacle", kind: "obstacle", shape: "u-shape", x: 112, y: 0, z: 0, dx: 100, dy: 100, dz: 100 },
  ]);
  const uMark = reviewShippingMark(uPlan, {
    unitId: uPlan.deliveryIdentity.units[0].unitId,
    face: "x+",
    widthMm: 50,
    heightMm: 40,
    accessMm: 20,
  });
  assert.equal(uMark.status, "obstructed");
  assert.ok(Math.abs(uMark.clearanceMm - 12) < 1e-6);

  // 3. Cylinder 15mm from x+ face -> obstructed
  const cylPlan = makeMarkPlan([
    { id: "cyl", name: "Cyl Obstacle", kind: "obstacle", shape: "cylinder", x: 115, y: 0, z: 0, dx: 100, dy: 100, dz: 100 },
  ]);
  const cylMark = reviewShippingMark(cylPlan, {
    unitId: cylPlan.deliveryIdentity.units[0].unitId,
    face: "x+",
    widthMm: 50,
    heightMm: 40,
    accessMm: 30,
  });
  assert.equal(cylMark.status, "obstructed");
  assert.ok(cylMark.clearanceMm < 30);

  // 4. Wedge 10mm from x+ face -> obstructed
  const wedgePlan = makeMarkPlan([
    { id: "wdg", name: "Wedge Obstacle", kind: "obstacle", shape: "wedge", x: 110, y: 0, z: 0, dx: 100, dy: 100, dz: 100 },
  ]);
  const wedgeMark = reviewShippingMark(wedgePlan, {
    unitId: wedgePlan.deliveryIdentity.units[0].unitId,
    face: "x+",
    widthMm: 50,
    heightMm: 40,
    accessMm: 20,
  });
  assert.equal(wedgeMark.status, "obstructed");
  assert.ok(Math.abs(wedgeMark.clearanceMm - 10) < 1e-6);

  // 5. Non-solid `reserved` zone 10mm away MUST NOT be treated as a physical obstruction
  const resPlan = makeMarkPlan([
    { id: "res", name: "Reserved Keep-Clear", kind: "reserved", shape: "l-shape", x: 110, y: 0, z: 0, dx: 100, dy: 100, dz: 100 },
  ]);
  const resMark = reviewShippingMark(resPlan, {
    unitId: resPlan.deliveryIdentity.units[0].unitId,
    face: "x+",
    widthMm: 50,
    heightMm: 40,
    accessMm: 20,
  });
  assert.equal(resMark.status, "clear", "Non-solid reserved zone must not block shipping mark reachability");

  // 6. Non-zero clearance (10mm) with L-shape starting at container x=120 -> inner x=110 -> 10mm from carton x+=100
  const clrPlan = makeMarkPlan(
    [{ id: "l-clr", name: "L Clearance", kind: "obstacle", shape: "l-shape", x: 120, y: 10, z: 0, dx: 100, dy: 100, dz: 100 }],
    10,
  );
  const clrMark = reviewShippingMark(clrPlan, {
    unitId: clrPlan.deliveryIdentity.units[0].unitId,
    face: "x+",
    widthMm: 50,
    heightMm: 40,
    accessMm: 20,
  });
  assert.equal(clrMark.status, "obstructed");
  assert.ok(Math.abs(clrMark.clearanceMm - 10) < 1e-6);
});

test("CF-217 & CF-218: evaluateReleasePolicy rejects empty audit, incomplete coordinates, all-NA review, unknown states, duplicate IDs, contradictory counts, and stale fingerprints", () => {
  const plan = pack({ mode: "mixed", strategy: "maximum", clearance: 0, container: QA_CONTAINER, products: [QA_PRODUCT] });
  const audit = auditPackingResult(plan, [QA_PRODUCT]);
  const fp = computePlanFingerprint(plan);

  const validReview = reviewPlan(plan, [QA_PRODUCT], audit, {
    securing: {
      planFingerprint: fp,
      reviewerName: "Engineer Lin",
      reviewerRole: "Packaging Lead",
      methods: ["lashing-straps", "blocking-chocking"],
      ratedCapacityKg: 3000,
      standardRef: "CTU Code",
      onSiteVerified: true,
      verifiedAt: "2026-12-03T01:00:00.000Z",
    },
    path: {
      planFingerprint: fp,
      reviewerName: "Engineer Lin",
      singleStopDirectUnload: true,
      verifiedAt: "2026-12-03T01:00:00.000Z",
    },
  });

  // Sanity: authentic complete evidence passes
  const ok = evaluateReleasePolicy({
    result: plan,
    resultAudit: audit,
    planReview: validReview,
    dirty: false,
    hasPendingDimensionChanges: false,
    importingOrder: false,
  });
  assert.equal(ok.canFormalRelease, true);
  assert.equal(ok.draftStamp, "FORMAL_VALIDATED");

  // 1. Empty audit + completeCoordinates=false
  const emptyAudit = evaluateReleasePolicy({
    result: plan,
    resultAudit: { hasErrors: false, completeCoordinates: false, checks: [], passed: 0, failed: 0, unverified: 0 },
    planReview: validReview,
    dirty: false,
    hasPendingDimensionChanges: false,
    importingOrder: false,
  });
  assert.equal(emptyAudit.canFormalRelease, false);

  // 2. All not-applicable review
  const allNa = evaluateReleasePolicy({
    result: plan,
    resultAudit: audit,
    planReview: {
      checks: [{ id: "securing", state: "not-applicable", scope: ["", ""], model: "none", items: [] }],
      state: "not-applicable",
      passed: 0,
      failed: 0,
      unverified: 0,
    },
    dirty: false,
    hasPendingDimensionChanges: false,
    importingOrder: false,
  });
  assert.equal(allNa.canFormalRelease, false);

  // 3. Contradictory audit/review failed counts
  const contradictory = evaluateReleasePolicy({
    result: plan,
    resultAudit: { ...audit, hasErrors: false, failed: 1 },
    planReview: { ...validReview, failed: 1 },
    dirty: false,
    hasPendingDimensionChanges: false,
    importingOrder: false,
  });
  assert.equal(contradictory.canFormalRelease, false);

  // 4. Duplicate check IDs
  const dupReview = evaluateReleasePolicy({
    result: plan,
    resultAudit: audit,
    planReview: {
      ...validReview,
      checks: [...validReview.checks, validReview.checks[0]],
      passed: validReview.passed + 1,
    },
    dirty: false,
    hasPendingDimensionChanges: false,
    importingOrder: false,
  });
  assert.equal(dupReview.canFormalRelease, false);

  // 5. Unknown check state
  const unknownState = evaluateReleasePolicy({
    result: plan,
    resultAudit: audit,
    planReview: {
      ...validReview,
      checks: validReview.checks.map((c, idx) => (idx === 0 ? { ...c, state: "bogus" } : c)),
    },
    dirty: false,
    hasPendingDimensionChanges: false,
    importingOrder: false,
  });
  assert.equal(unknownState.canFormalRelease, false);

  // 6. Plan mutation changes fingerprint and revokes prior review evidence!
  const mutatedPlan = {
    ...plan,
    placements: plan.placements.map((b) => ({ ...b, x: b.x + 5 })),
  };
  assert.notEqual(computePlanFingerprint(mutatedPlan), fp, "Mutating a placement must change planFingerprint");
  const staleEvidence = evaluateReleasePolicy({
    result: mutatedPlan,
    resultAudit: auditPackingResult(mutatedPlan, [QA_PRODUCT]),
    planReview: validReview, // still bound to old fp!
    dirty: false,
    hasPendingDimensionChanges: false,
    importingOrder: false,
  });
  assert.equal(staleEvidence.canFormalRelease, false, "Old review fingerprint must be rejected after plan edit");
  assert.equal(staleEvidence.draftStamp, "DRAFT_UNVERIFIED");
});

test("CF-219: Securing confirmation requires complete fields + fingerprint match and cannot bypass physical path block", () => {
  const plan = pack({ mode: "mixed", strategy: "maximum", clearance: 0, container: QA_CONTAINER, products: [QA_PRODUCT] });
  const audit = auditPackingResult(plan, [QA_PRODUCT]);
  const fp = computePlanFingerprint(plan);

  // Default ordinary plan stays fail-closed (draft-only)
  const unsignedRev = reviewPlan(plan, [QA_PRODUCT], audit);
  assert.equal(unsignedRev.checks.find((c) => c.id === "securing")?.state, "unverified");
  assert.equal(
    evaluateReleasePolicy({
      result: plan,
      resultAudit: audit,
      planReview: unsignedRev,
      dirty: false,
      hasPendingDimensionChanges: false,
      importingOrder: false,
    }).canFormalRelease,
    false,
  );

  // Incomplete securing confirmation (missing onSiteVerified or 0 ratedCapacityKg) must stay unverified
  assert.equal(
    validateSecuringConfirmation(
      {
        planFingerprint: fp,
        reviewerName: "QA",
        reviewerRole: "Lead",
        methods: ["lashing-straps"],
        ratedCapacityKg: 0,
        standardRef: "CTU Code",
        onSiteVerified: true,
        verifiedAt: "2026-12-03T00:00:00.000Z",
      },
      fp,
    ).valid,
    false,
  );
  assert.equal(
    validateSecuringConfirmation(
      {
        planFingerprint: fp,
        reviewerName: "QA",
        reviewerRole: "Lead",
        methods: ["lashing-straps"],
        ratedCapacityKg: 2000,
        standardRef: "CTU Code",
        onSiteVerified: false,
        verifiedAt: "2026-12-03T00:00:00.000Z",
      },
      fp,
    ).valid,
    false,
  );

  // Physical door obstruction CANNOT be bypassed by PathConfirmation
  const narrowDoorPlan = pack({
    mode: "mixed",
    strategy: "maximum",
    clearance: 0,
    container: { ...QA_CONTAINER, doorWidth: 80 },
    products: [QA_PRODUCT],
  });
  const narrowAudit = auditPackingResult(narrowDoorPlan, [QA_PRODUCT]);
  const narrowFp = computePlanFingerprint(narrowDoorPlan);
  const narrowRev = reviewPlan(narrowDoorPlan, [QA_PRODUCT], narrowAudit, {
    securing: {
      planFingerprint: narrowFp,
      reviewerName: "QA",
      reviewerRole: "Lead",
      methods: ["lashing-straps"],
      ratedCapacityKg: 2000,
      standardRef: "CTU Code",
      onSiteVerified: true,
      verifiedAt: "2026-12-03T00:00:00.000Z",
    },
    path: {
      planFingerprint: narrowFp,
      reviewerName: "QA",
      singleStopDirectUnload: true,
      verifiedAt: "2026-12-03T00:00:00.000Z",
    },
  });
  // Either empty (door blocked packing) or path failed -> cannot formally release
  const narrowPol = evaluateReleasePolicy({
    result: narrowDoorPlan,
    resultAudit: narrowAudit,
    planReview: narrowRev,
    dirty: false,
    hasPendingDimensionChanges: false,
    importingOrder: false,
  });
  assert.equal(narrowPol.canFormalRelease, false);
});

test("CF-220: dimension-scenarios.tsx and plan-viewer.tsx enforce release stamps on all exports", () => {
  const dimSrc = readFileSync(resolve("components/dimension-scenarios.tsx"), "utf8");
  const viewerSrc = readFileSync(resolve("components/plan-viewer.tsx"), "utf8");
  assert.ok(dimSrc.includes("evaluateReleasePolicy"), "dimension-scenarios must evaluate release policy per scenario");
  assert.ok(dimSrc.includes("buildPlacementCsv(plan,selectedPolicy.draftStamp)"), "dimension-scenarios CSV must embed draftStamp");
  assert.ok(dimSrc.includes("releaseStatus:"), "dimension-comparison JSON must embed unified releaseStatus");
  assert.ok(viewerSrc.includes("effectiveRelease"), "PlanViewer must compute fail-closed effectiveRelease when prop is omitted");
});

test("CF-224: Unified parametric carton topology preserves exact 2D-to-3D 0% parity, physical thickness, 0-100% folding, and artwork non-overlap", () => {
  const boxTypes = ["0201", "0203", "0427", "US_SIDE_SEAL"];
  const foldAngles = [0, 25, 50, 75, 100];

  for (const boxType of boxTypes) {
    const topo = buildCartonFoldTopology({
      boxType,
      lengthMm: 420,
      widthMm: 310,
      heightMm: 220,
      thicknessMm: 4.4,
    });
    assert.equal(topo.thicknessMm, 4.4, `${boxType} must preserve exact physical board thickness without clamping`);
    assert.ok(topo.panels.length >= 7, `${boxType} must define complete panel hierarchy`);

    if (boxType === "0427") {
      const base = topo.panels.find((p) => p.id === "base");
      const dieline = computeFefcoDieline({ style: "0427", innerL: 420, innerW: 310, innerH: 220, caliperMm: 4.4 });
      assert.equal(dieline.topology.lockSlotCount, 4);
      assert.equal(base?.slots?.length, dieline.topology.lockSlotCount, "0427 preview must open every slot on the 2D dieline");
      assert.equal(topo.panels.filter(p => p.role === "lock-tab").length, 4, "Each printed slot has its own matching lock tab");
      assert.ok(topo.panels.some((p) => p.role === "tuck"), "0427 must include tuck tab");
    }

    // At 0% fold, EVERY panel's 3D (x, z) bounding box must match its 2D flat (flatX, flatY, widthMm, heightMm) identically!
    const flat3d = evaluateFoldedCarton3D(topo, 0);
    for (let i = 0; i < topo.panels.length; i++) {
      const node = topo.panels[i];
      const evalP = flat3d.panels[i];
      const xs = evalP.cornersMm.map((c) => c[0]);
      const ys = evalP.cornersMm.map((c) => c[1]);
      const zs = evalP.cornersMm.map((c) => c[2]);
      assert.ok(ys.every((y) => Math.abs(y) < 1e-6), `${boxType}/${node.id} must lie flat at y=0 when fold=0%`);
      assert.ok(Math.abs(Math.min(...xs) - node.flatX) < 1e-6, `${boxType}/${node.id} minX matches 2D flatX`);
      assert.ok(Math.abs(Math.max(...xs) - (node.flatX + node.widthMm)) < 1e-6, `${boxType}/${node.id} maxX matches 2D`);
      assert.ok(Math.abs(Math.min(...zs) - node.flatY) < 1e-6, `${boxType}/${node.id} minZ matches 2D flatY`);
      assert.ok(Math.abs(Math.max(...zs) - (node.flatY + node.heightMm)) < 1e-6, `${boxType}/${node.id} maxZ matches 2D`);
    }

    // At 25/50/75/100%, all coordinates must stay finite and non-zero elevation must emerge
    for (const pct of foldAngles.slice(1)) {
      const folded = evaluateFoldedCarton3D(topo, pct);
      const maxY = Math.max(...folded.panels.flatMap((p) => p.cornersMm.map((c) => c[1])));
      assert.ok(Number.isFinite(maxY) && maxY > 10, `${boxType} at ${pct}% must fold into 3D space (maxY=${maxY})`);
    }
  }

  // Artwork overlap & safe-margin check
  const cleanLayout = checkCartonArtworkOverlap({
    panelWidthMm: 420,
    panelHeightMm: 220,
    safeMarginMm: 15,
    blocks: [
      { id: "barcode", xMm: 20, yMm: 20, widthMm: 180, heightMm: 60 },
      { id: "qr", xMm: 240, yMm: 20, widthMm: 60, heightMm: 60 },
      { id: "text", xMm: 20, yMm: 100, widthMm: 280, heightMm: 90 },
    ],
  });
  assert.equal(cleanLayout.valid, true);

  const badLayout = checkCartonArtworkOverlap({
    panelWidthMm: 420,
    panelHeightMm: 220,
    safeMarginMm: 15,
    blocks: [
      { id: "barcode", xMm: 20, yMm: 20, widthMm: 180, heightMm: 60 },
      { id: "text", xMm: 150, yMm: 50, widthMm: 200, heightMm: 80 },
    ],
  });
  assert.equal(badLayout.valid, false);
  assert.deepEqual(badLayout.overlappingPairs, [["barcode", "text"]]);
});

test("CF-225: Build provenance covers public/scripts/configs and separates source hash from post-build artifact manifest", () => {
  assert.equal(RELEASE_STAGE, "V13");
  assert.match(SOURCE_TREE_SHA256, /^[0-9a-f]{64}$/);
  assert.equal(BUILD_METADATA.artifactManifestPath, "/artifact-manifest.json");

  const stampSrc = readFileSync(resolve("scripts/stamp-build-meta.mjs"), "utf8");
  const pagesSrc = readFileSync(resolve("scripts/build-pages.mjs"), "utf8");
  const verifiedSrc = readFileSync(resolve("scripts/build-verified.sh"), "utf8");

  assert.ok(stampSrc.includes('"public"') && stampSrc.includes('"scripts"'), "Source hash must include public/ and scripts/");
  assert.ok(stampSrc.includes("--artifact-dir="), "stamp-build-meta must support post-build real artifact hashing");
  assert.ok(pagesSrc.includes("stamp-build-meta.mjs") && pagesSrc.includes("--artifact-dir=out"), "build-pages must stamp pre-build source and post-build out/");
  assert.ok(verifiedSrc.includes("--artifact-dir=dist"), "build-verified.sh must stamp post-build dist/");
});
