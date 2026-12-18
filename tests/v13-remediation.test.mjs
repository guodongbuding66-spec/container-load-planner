import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pack } from "../lib/packing/engine.ts";
import { computePlanFingerprint, evaluateReleasePolicy } from "../lib/packing/release-policy.ts";
import { auditPackingResult } from "../lib/packing/result-audit.ts";
import { reviewPlan } from "../lib/packing/plan-review.ts";
import {
  editPlan,
  findFreeSpotForSelection,
  moveToAbsolutePosition,
} from "../lib/packing/plan-edit.ts";
import {
  buildCartonFoldTopology,
  checkCartonArtworkOverlap,
  evaluateFoldedCarton3D,
} from "../lib/carton-studio/fold-topology.ts";
import { buildDielineSvg, computeFefcoDieline } from "../lib/packing/fefco-dieline.ts";

const qaContainer = {
  id: "qa-40",
  name: "QA 40",
  length: 3000,
  width: 2000,
  height: 2000,
  doorWidth: 2000,
  doorHeight: 2000,
  maxWeight: 5000,
};

const qaProduct = {
  id: "p1",
  sku: "QA-100",
  name: "QA Carton",
  length: 400,
  width: 300,
  height: 300,
  weight: 12,
  quantity: 4,
  priority: 50,
  rotationPolicy: "upright",
  stackable: true,
  maxStackLayers: 3,
  maxTopLoadKg: 300,
  color: "#0f766e",
};

test("CF-226 & CF-227: Missing review/audit planFingerprint and securing=NA on ordinary container block formal release", () => {
  const plan = pack({ mode: "mixed", strategy: "maximum", clearance: 0, container: { ...qaContainer, length: 840, width: 640, height: 320, doorWidth: 640, doorHeight: 320 }, products: [qaProduct] });
  const fp = computePlanFingerprint(plan);
  const audit = auditPackingResult(plan, [qaProduct]);
  assert.equal(audit.planFingerprint, fp, "auditPackingResult must bind current planFingerprint");

  const evidence = {
    securing: {
      planFingerprint: fp,
      reviewerName: "QA Lead",
      reviewerRole: "Packaging Engineer",
      methods: ["lashing-straps"],
      ratedCapacityKg: 3000,
      standardRef: "CTU Code",
      onSiteVerified: true,
      verifiedAt: "2026-12-03T01:00:00Z",
    },
    path: {
      planFingerprint: fp,
      reviewerName: "QA Lead",
      singleStopDirectUnload: true,
      verifiedAt: "2026-12-03T01:00:00Z",
    },
  };
  const review = reviewPlan(plan, [qaProduct], audit, evidence);
  assert.equal(
    evaluateReleasePolicy({ result: plan, resultAudit: audit, planReview: review, dirty: false, hasPendingDimensionChanges: false, importingOrder: false }).canFormalRelease,
    true,
    "Complete bound evidence passes formal release",
  );

  // Missing review planFingerprint must block
  const revNoFp = { ...review };
  delete revNoFp.planFingerprint;
  assert.equal(
    evaluateReleasePolicy({ result: plan, resultAudit: audit, planReview: revNoFp, dirty: false, hasPendingDimensionChanges: false, importingOrder: false }).canFormalRelease,
    false,
    "Missing review planFingerprint must block formal release",
  );

  // Missing audit planFingerprint must block
  const audNoFp = { ...audit };
  delete audNoFp.planFingerprint;
  assert.equal(
    evaluateReleasePolicy({ result: plan, resultAudit: audNoFp, planReview: review, dirty: false, hasPendingDimensionChanges: false, importingOrder: false }).canFormalRelease,
    false,
    "Missing audit planFingerprint must block formal release",
  );

  // Securing = not-applicable on ordinary container must block
  const revSecNa = {
    ...review,
    checks: review.checks.map((c) => (c.id === "securing" ? { ...c, state: "not-applicable" } : c)),
    passed: review.passed - 1,
  };
  assert.equal(
    evaluateReleasePolicy({ result: plan, resultAudit: audit, planReview: revSecNa, dirty: false, hasPendingDimensionChanges: false, importingOrder: false }).canFormalRelease,
    false,
    "securing=not-applicable must be rejected on ordinary container",
  );
});

test("CF-228 & CF-229: Full engineering snapshot enters planFingerprint and sign-off records distinguish local self-declaration", () => {
  const plan = pack({ mode: "mixed", strategy: "maximum", clearance: 0, container: { ...qaContainer, length: 840, width: 640, height: 320, doorWidth: 640, doorHeight: 320 }, products: [qaProduct] });
  const fpBase = computePlanFingerprint(plan);
  const fpAccess = computePlanFingerprint({ ...plan, container: { ...plan.container, loadingAccess: "open" } });
  const fpPalletMem = computePlanFingerprint({
    ...plan,
    placements: plan.placements.map((b, i) => (i === 0 ? { ...b, palletIds: ["plt-99"] } : b)),
  });
  const fpRatingA = computePlanFingerprint(plan, [qaProduct]);
  const fpRatingB = computePlanFingerprint(plan, [{ ...qaProduct, maxTopLoadKg: 0 }]);

  assert.notEqual(fpBase, fpAccess, "loadingAccess change must change fingerprint");
  assert.notEqual(fpBase, fpPalletMem, "palletIds change must change fingerprint");
  assert.notEqual(fpRatingA, fpRatingB, "maxTopLoadKg change must change fingerprint");

  const audit = auditPackingResult(plan, [qaProduct]);
  const review = reviewPlan(plan, [qaProduct], audit, {
    securing: {
      planFingerprint: fpBase,
      reviewerName: "Site Ops",
      reviewerRole: "Supervisor",
      methods: ["lashing-straps"],
      ratedCapacityKg: 2500,
      standardRef: "CTU Code",
      onSiteVerified: true,
      verifiedAt: "2026-12-03T02:00:00Z",
    },
  });
  const sec = review.checks.find((c) => c.id === "securing");
  assert.ok(sec?.model.includes("local-self-declaration"), "Securing sign-off must explicitly mark local-self-declaration");
  assert.ok(sec?.items.includes("dynamicSecuringVerified:false"), "Dynamic braking must explicitly report unverified");
});

test("CF-230, CF-231, CF-232: Strict carton topology & artwork validation and exact 2D-to-3D dieline blank parity", () => {
  assert.throws(
    () => buildCartonFoldTopology({ boxType: "0201", lengthMm: -500, widthMm: 350, heightMm: 300, thicknessMm: 3.8 }),
    RangeError,
    "Negative dimension must throw RangeError",
  );
  assert.throws(
    () => buildCartonFoldTopology({ boxType: "0201", lengthMm: NaN, widthMm: 350, heightMm: 300, thicknessMm: 3.8 }),
    RangeError,
    "NaN dimension must throw RangeError",
  );

  const nanArt = checkCartonArtworkOverlap({
    panelWidthMm: 200,
    panelHeightMm: 150,
    safeMarginMm: 5,
    blocks: [{ id: "bad", xMm: NaN, yMm: 10, widthMm: 20, heightMm: 20 }],
  });
  assert.equal(nanArt.valid, false, "NaN artwork coordinate must be rejected");

  const dupArt = checkCartonArtworkOverlap({
    panelWidthMm: 200,
    panelHeightMm: 150,
    safeMarginMm: 5,
    blocks: [
      { id: "dup", xMm: 10, yMm: 10, widthMm: 20, heightMm: 20 },
      { id: "dup", xMm: 50, yMm: 10, widthMm: 20, heightMm: 20 },
    ],
  });
  assert.equal(dupArt.valid, false, "Duplicate artwork IDs must be rejected");

  for (const style of ["0201", "0203", "0427"]) {
    const topo = buildCartonFoldTopology({ boxType: style, lengthMm: 500, widthMm: 350, heightMm: 300, thicknessMm: 3.8 });
    const dieline = computeFefcoDieline({ style, innerL: 500, innerW: 350, innerH: 300, caliperMm: 3.8 });
    assert.ok(Math.abs(topo.flatBoundsMm.widthMm - dieline.blankWidthMm) < 0.1, `${style} blank width must align with dieline`);
    assert.ok(Math.abs(topo.flatBoundsMm.heightMm - dieline.blankHeightMm) < 0.1, `${style} blank height must align with dieline`);
    const flat3d = evaluateFoldedCarton3D(topo, 0);
    assert.equal(flat3d.panels.length, topo.panels.length);
  }
});

test("CAD-01 & CAD-02: 3ds Max / Blender free-draft move, full-pallet absolute move, and smart collision resolution", () => {
  const plan = pack({ mode: "mixed", strategy: "practical", clearance: 0, container: qaContainer, products: [qaProduct] });
  const first = plan.placements[0];
  const second = plan.placements[1];

  // Move first box directly onto second box in freeDraft mode (must move immediately and flag validation.valid === false)
  const overlappedDraft = moveToAbsolutePosition(
    plan,
    [qaProduct],
    [first.id],
    "selection",
    { x: second.x, y: second.y, z: second.z },
    "min",
    { freeDraft: true },
  );
  const movedFirst = overlappedDraft.placements.find((b) => b.id === first.id);
  assert.equal(movedFirst?.x, second.x, "Free-draft absolute move must immediately update X coordinate");
  assert.equal(overlappedDraft.validation.valid, false, "Overlapping free-draft must flag validation.valid === false");

  // Smart auto-resolve must move it to a valid collision-free position
  const resolved = findFreeSpotForSelection(overlappedDraft, [qaProduct], [first.id], "selection");
  assert.equal(resolved.validation.valid, true, "findFreeSpotForSelection must produce a strictly valid layout");

  // Full-pallet absolute move via direct pallet ID (even if group is 'selection') must move both pallet and its cargo
  const palletPlan = {
    ...plan,
    pallets: [
      {
        id: "plt-1",
        presetId: "eu",
        name: "Pallet 1",
        x: 0,
        y: 0,
        z: 0,
        dx: 1200,
        dy: 800,
        dz: 150,
        weight: 25,
        maxLoad: 1500,
        orientation: "LWH",
      },
    ],
    placements: [
      {
        ...first,
        x: 0,
        y: 0,
        z: 150,
        palletIds: ["plt-1"],
      },
    ],
  };
  const movedPalletPlan = moveToAbsolutePosition(
    palletPlan,
    [qaProduct],
    ["plt-1"],
    "selection",
    { x: 600, y: 400 },
    "min",
    { freeDraft: true },
  );
  assert.equal(movedPalletPlan.pallets?.[0].x, 600, "Pallet X must move to 600 mm");
  assert.equal(movedPalletPlan.pallets?.[0].y, 400, "Pallet Y must move to 400 mm");
  assert.equal(movedPalletPlan.placements[0].x, 600, "Cargo on pallet must move rigidly with pallet X");
  assert.equal(movedPalletPlan.placements[0].y, 400, "Cargo on pallet must move rigidly with pallet Y");

  // Also verify editPlan in strict mode still rejects floating moves
  assert.throws(
    () => editPlan(plan, [qaProduct], [first.id], "selection", { x: 0, y: 0, z: 250 }, 0, 0, false, { freeDraft: false }),
    "Strict mode must still reject floating boxes",
  );
});

test("UI-01 (CF-235): Landing shares the public header and keeps the interactive demo", () => {
  const src = readFileSync("components/cinematic-landing.tsx", "utf-8");
  assert.ok(src.includes("<PublicSiteHeader />"), "Landing shares navigation with the other public pages");
  assert.ok(src.includes("landing-workflow-detail"), "Workflow steps have an illustrated detail panel");
  assert.ok(src.includes("landing-scroll-progress"), "Landing must render GPU scroll progress ribbon");
  assert.ok(src.includes("cursorParallax"), "Landing must support bounded cursor parallax on 3D hero");
});

test("0427 bottom openings and four folded locking tabs share the exported dieline", () => {
  for (const [lengthMm, widthMm, heightMm, thicknessMm, slotWidthMm] of [[500, 350, 300, 3.8], [500, 350, 300, 3.8, 8], [300, 160, 110, 2.8], [600, 450, 400, 6.6]]) {
    const geo = computeFefcoDieline({ style: "0427", innerL: lengthMm, innerW: widthMm, innerH: heightMm, caliperMm: thicknessMm, slotWidthMm });
    const topo = buildCartonFoldTopology({ boxType: "0427", lengthMm, widthMm, heightMm, thicknessMm, slotWidthMm });
    const flat = evaluateFoldedCarton3D(topo, 0);
    const folded = evaluateFoldedCarton3D(topo, 100);
    const { slots, widthMm: baseL, heightMm: baseW } = flat.panels.find(p => p.id === "base");
    const xBase = geo.blankWidthMm / 2;
    const yBase = geo.segments.find(s => s.kind === "crease" && Math.abs(s.x2 - s.x1 - baseL) < 1e-6 && Math.abs(s.y1 - s.y2) < 1e-6 && s.y1 > baseW).y1 + baseW / 2;
    const almost = (a, b) => Math.abs(a - b) < 1e-6;
    assert.equal(slots.length, 4);
    assert.equal((buildDielineSvg(geo).match(/data-role="lock_slot"/g) ?? []).length, 16);
    assert.equal(folded.panels.filter(p => p.role === "lock-tab").length, 4);
    for (const slot of slots) {
      const x = xBase + slot.uMm - slot.widthMm / 2;
      const y = yBase + slot.vMm - slot.heightMm / 2;
      assert.ok(geo.segments.some(s => s.role === "lock_slot" && almost(x, s.x1) && almost(y, s.y1) && almost(x + slot.widthMm, s.x2) && almost(y, s.y2)));
      const tab = folded.panels.find(p => p.role === "lock-tab" && almost(p.centerMm[0], slot.uMm) && almost(p.centerMm[2], slot.vMm));
      assert.ok(tab, "folded tab axis must align with the corresponding slot");
      assert.ok(tab.cornersMm.some(c => c[1] < 0) && tab.cornersMm.some(c => c[1] > 0));
      assert.ok(tab.cornersMm.every(c => almost(c[0], slot.uMm) && Math.abs(c[2] - slot.vMm) <= slot.heightMm / 2 + 1e-6));
    }
  }
});
