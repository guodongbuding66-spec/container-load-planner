import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { summarizeFieldCalibration } from "../lib/packing/field-calibration.ts";
import {
  exclusionShapeVolumeMm3,
  parseSiteExclusions,
  siteExcludedVolume,
} from "../lib/packing/site-exclusions.ts";
import { analyzeDielineTopology, computeFefcoDieline } from "../lib/packing/fefco-dieline.ts";
import { pack } from "../lib/packing/engine.ts";

const require = createRequire(import.meta.url);
const CartonDomain = require("../lib/carton-studio/vendor/domain.cjs");
const CartonBoxDesign = require("../lib/carton-studio/vendor/box-design.cjs");
const CartonCodes = require("../lib/carton-studio/vendor/codes.cjs");
const CartonPdf = require("../lib/carton-studio/vendor/pdf.cjs");

test("CF-159: 0 field samples returns null meanFillAchievementPct (never 100%)", () => {
  const summary = summarizeFieldCalibration([]);
  assert.equal(summary.sampleCount, 0);
  assert.equal(summary.meanFillAchievementPct, null);
});

test("CF-178 & CF-179: overlapping 100mm cubes yield exact 0.0015 m³ union volume and non-rectangular shapes parse", () => {
  const container = {
    id: "test-c",
    name: "Test",
    length: 1000,
    width: 1000,
    height: 1000,
    doorWidth: 1000,
    doorHeight: 1000,
    maxWeight: 5000,
    exclusions: [
      { id: "z1", name: "Cube 1", kind: "obstacle", shape: "box", x: 0, y: 0, z: 0, dx: 100, dy: 100, dz: 100 },
      { id: "z2", name: "Cube 2", kind: "obstacle", shape: "box", x: 50, y: 0, z: 0, dx: 100, dy: 100, dz: 100 },
    ],
  };
  const unionMm3 = siteExcludedVolume(container, 0);
  assert.equal(unionMm3, 1_500_000, "Two 100^3mm cubes overlapping by 50mm must equal 1,500,000 mm³ (0.0015 m³)");

  const parsed = parseSiteExclusions(
    [
      { id: "cyl", name: "Wheel Arch", kind: "obstacle", shape: "cylinder", x: 100, y: 0, z: 0, dx: 200, dy: 200, dz: 300 },
      { id: "lsh", name: "L Access", kind: "reserved", shape: "l-shape", x: 400, y: 0, z: 0, dx: 200, dy: 200, dz: 300 },
    ],
    container,
  );
  assert.equal(parsed?.length, 2);
  assert.equal(parsed?.[0].shape, "cylinder");
  assert.equal(parsed?.[1].shape, "l-shape");
  assert.ok(Math.abs(exclusionShapeVolumeMm3(parsed[0]) - (Math.PI / 4) * 200 * 200 * 300) < 1e-3);
  assert.equal(exclusionShapeVolumeMm3(parsed[1]), 0.75 * 200 * 200 * 300);
});

test("CF-182 & CF-183: migrated Carton Artwork Studio v2.0.0 + FEFCO 0201/0203/0427 dieline integrity", () => {
  const artwork = { ...CartonDomain.defaultArtwork, length: 19.685, width: 13.78, height: 11.811 };
  const metrics = CartonBoxDesign.metrics(artwork);
  assert.ok(metrics.dielineWidthMm > 0 && metrics.dielineHeightMm > 0 && metrics.sheetAreaM2 > 0);

  const svg = CartonBoxDesign.structureSvg(artwork);
  assert.ok(svg.includes('data-layer="cut"'));
  assert.ok(svg.includes('data-layer="crease"'));
  assert.ok(svg.includes('data-layer="bleed"'));
  assert.ok(svg.includes('data-layer="safe"'));

  const itfOut = CartonCodes.itf14Svg("10012345678902");
  const itfSvg = typeof itfOut === "string" ? itfOut : itfOut?.svg ?? "";
  assert.ok(itfSvg.includes("<svg") || itfSvg.includes("<rect"));

  const geometry = CartonDomain.sideSealGeometry(artwork);
  const computed = CartonDomain.computed(artwork);
  const codeModel = CartonCodes.code128Bars(String(artwork.barcode || "CF-BOX-001"));
  const qrMatrix = CartonCodes.qrMatrix(String(artwork.qrPayload || "CF-BOX-001"));
  const pdfBytes = CartonPdf.createPdfBytes({ artwork, geometry, computed, codeModel, qrMatrix, mode: "proof" });
  assert.ok(pdfBytes instanceof Uint8Array && pdfBytes.length > 500);
  const pdfHeader = Buffer.from(pdfBytes.slice(0, 8)).toString("ascii");
  assert.ok(pdfHeader.startsWith("%PDF-"));

  for (const style of ["0201", "0203", "0427"]) {
    const geo = computeFefcoDieline({
      style,
      innerL: 500,
      innerW: 350,
      innerH: 300,
      caliperMm: 3.8,
      slotWidthMm: 5,
    });
    const topo = analyzeDielineTopology(geo.segments);
    assert.equal(topo.oddDegreeCutVertices, 0, `FEFCO ${style} must have 0 odd-degree cut vertices`);
    assert.equal(topo.creaseOnCutOverlaps, 0, `FEFCO ${style} must have 0 crease-on-cut overlaps`);
    assert.equal(topo.closedCutContours, true, `FEFCO ${style} cut contours must be closed`);
  }
});

test("CF-187: T01 container benchmark 3000x2000x1000 with 500x500x500 loads exactly 48 cartons", () => {
  const res = pack({
    mode: "single",
    strategy: "maximum",
    clearance: 0,
    container: {
      id: "bench-3x2x1",
      name: "3x2x1",
      length: 3000,
      width: 2000,
      height: 1000,
      doorWidth: 2000,
      doorHeight: 1000,
      maxWeight: 50000,
    },
    products: [
      {
        id: "p1",
        sku: "CUBE-500",
        name: "Cube 500",
        length: 500,
        width: 500,
        height: 500,
        weight: 10,
        quantity: 100,
        priority: 100,
        rotationPolicy: "upright",
        stackable: true,
        maxStackLayers: 0,
        color: "#0f766e",
      },
    ],
  });
  assert.equal(res.metrics.loadedCount, 48);
  assert.equal(res.validation.valid, true);
});
