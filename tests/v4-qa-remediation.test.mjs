import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import {
  BATCH_MARKS_MAX_BYTES,
  BATCH_MARKS_MAX_FIELD_BYTES,
  BATCH_MARKS_MAX_TEMPLATE_BYTES,
  generateBatchMarks,
  renderBatchTemplateForRow,
  tokenizeBatchTemplate,
  utf8ByteLength,
  validateBatchBoardsBinding,
} from "../lib/packing/batch-marks.ts";
import {
  exportBatchZipInWorker,
  parseBatchMarksInWorker,
} from "../lib/packing/batch-marks-client.ts";
import {
  analyzeDielineTopology,
  buildDielineDxf,
  buildDielineSvg,
  computeFefcoDieline,
} from "../lib/packing/fefco-dieline.ts";
import { pack } from "../lib/packing/engine.ts";
import {
  addBoxFromUnloadedPool,
  moveToAbsolutePosition,
  removeSelectedToUnloadedPool,
} from "../lib/packing/plan-edit.ts";
import { BUILD_METADATA, RELEASE_VERSION } from "../lib/packing/version-meta.ts";

const root = process.cwd();

function findCutOverlaps(segments) {
  const out = [];
  for (let i = 0; i < segments.length; i++) {
    for (let j = i + 1; j < segments.length; j++) {
      const a = segments[i];
      const b = segments[j];
      if (a.kind !== "cut" || b.kind !== "cut") continue;
      for (const axis of ["x", "y"]) {
        const other = axis === "x" ? "y" : "x";
        if (
          Math.abs(a[axis + "1"] - a[axis + "2"]) < 1e-8 &&
          Math.abs(b[axis + "1"] - b[axis + "2"]) < 1e-8 &&
          Math.abs(a[axis + "1"] - b[axis + "1"]) < 1e-8
        ) {
          const len =
            Math.min(Math.max(a[other + "1"], a[other + "2"]), Math.max(b[other + "1"], b[other + "2"])) -
            Math.max(Math.min(a[other + "1"], a[other + "2"]), Math.min(b[other + "1"], b[other + "2"]));
          if (len > 1e-6) out.push({ i, j, overlapMm: len });
        }
      }
    }
  }
  return out;
}

test("CF-125 / CF-142 / CF-146: version consistency, verify gate wiring, and honest build provenance", () => {
  const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
  const lock = JSON.parse(readFileSync(resolve(root, "package-lock.json"), "utf8"));
  assert.equal(pkg.version, RELEASE_VERSION);
  assert.equal(lock.version, RELEASE_VERSION);
  assert.equal(lock.packages?.[""]?.version, RELEASE_VERSION);
  assert.equal(BUILD_METADATA.appVersion, RELEASE_VERSION);
  assert.equal(BUILD_METADATA.engineVersion, RELEASE_VERSION);
  assert.equal(RELEASE_VERSION, "4.2.0");
  assert.ok(!BUILD_METADATA.gitCommitRef.includes("4.1.20"));
  assert.ok(typeof BUILD_METADATA.buildArtifactHash === "string" && BUILD_METADATA.buildArtifactHash.length > 0);
  // CF-142: verify must invoke test:qa-remediation
  assert.ok(typeof pkg.scripts["test:qa-remediation"] === "string");
  assert.ok(pkg.scripts.verify.includes("test:qa-remediation"), "package.json verify must run test:qa-remediation");
});

test("CF-130 / CF-131 / CF-137 / CF-138 / CF-139 / CF-140 / CF-147: strict RFC 4180 CSV, UTF-8 byte caps, template tokenizer, duplicate header gate, and prototype safety", () => {
  // BATCH-SIMPLE
  const simple = generateBatchMarks("SKU,PO\nA,123\nB,456", "{{SKU}} {{PO}}");
  assert.equal(simple.errors.length, 0);
  assert.equal(simple.rendered.length, 2);
  assert.equal(simple.rendered[0].text, "A 123");
  assert.equal(simple.rendered[1].text, "B 456");

  // BATCH-QUOTED (quoted comma preserved, following column intact)
  const quoted = generateBatchMarks('SKU,PO\n"A, B",123', "{{SKU}}|{{PO}}");
  assert.equal(quoted.errors.length, 0);
  assert.equal(quoted.rendered.length, 1);
  assert.equal(quoted.rendered[0].text, "A, B|123");

  // BATCH-MULTILINE (quoted newline remains one row)
  const multiline = generateBatchMarks('SKU,NOTE\nA,"line1\nline2"', "{{NOTE}}");
  assert.equal(multiline.errors.length, 0);
  assert.equal(multiline.rendered.length, 1);
  assert.equal(multiline.rendered[0].text, "line1\nline2");

  // BATCH-MISSING-VARIABLE (unknown placeholder reported, not silently blank)
  const missingVar = generateBatchMarks("SKU,PO\nA,123", "{{SKU}} {{CARTON_NO}}");
  assert.ok(missingVar.errors.length > 0);
  assert.equal(missingVar.rendered.length, 0);

  // Explicit default syntax works intentionally
  const withDefault = generateBatchMarks("SKU,PO\nA,123", "{{SKU}} {{CARTON_NO|N/A}}");
  assert.equal(withDefault.errors.length, 0);
  assert.equal(withDefault.rendered[0].text, "A N/A");

  // CSV-BOM-CRLF
  const bomAndQuotes = generateBatchMarks('\uFEFFSKU,NOTE\r\n00123,"a""b"\r\n', "{{SKU}}|{{NOTE}}");
  assert.equal(bomAndQuotes.errors.length, 0);
  assert.equal(bomAndQuotes.rendered[0].text, '00123|a"b');

  // CSV-TSV
  const tsv = generateBatchMarks('SKU\tNOTE\n001\t"A,B"', "{{SKU}}|{{NOTE}}");
  assert.equal(tsv.errors.length, 0);
  assert.equal(tsv.rendered[0].text, "001|A,B");

  // CSV-UNTERMINATED
  const unterminated = generateBatchMarks('SKU,PO\nA,"123', "{{SKU}} {{PO}}");
  assert.ok(unterminated.errors.length > 0);
  assert.equal(unterminated.rendered.length, 0);

  // CF-137: CSV-AFTER-QUOTE & CSV-BARE-QUOTE
  const afterQuote = generateBatchMarks('SKU,PO\nA,"123"X', "{{SKU}} {{PO}}");
  assert.ok(afterQuote.errors.length > 0, "Invalid characters after closing quote must fail");
  assert.equal(afterQuote.rendered.length, 0);

  const bareQuote = generateBatchMarks('SKU,PO\nA,12"3', "{{SKU}} {{PO}}");
  assert.ok(bareQuote.errors.length > 0, "Bare quote in unquoted field must fail");
  assert.equal(bareQuote.rendered.length, 0);

  // CF-138: CSV-DUPLICATE must block printable output
  const dupHeader = generateBatchMarks("SKU,sku\nA,B", "{{SKU}}");
  assert.ok(dupHeader.errors.length > 0);
  assert.equal(dupHeader.rendered.length, 0, "Duplicate header must not emit ambiguous printable output");
  assert.equal(dupHeader.hasStructuralError, true);

  // CF-139: CSV-EMPTY-TOKEN & CSV-UNCLOSED-TOKEN + escaped literal braces
  const emptyTok = generateBatchMarks("SKU,PO\nA,123", "{{SKU}} {{}}");
  assert.ok(emptyTok.errors.length > 0);
  assert.equal(emptyTok.rendered.length, 0);

  const unclosedTok = generateBatchMarks("SKU,PO\nA,123", "{{SKU}} {{PO");
  assert.ok(unclosedTok.errors.length > 0);
  assert.equal(unclosedTok.rendered.length, 0);

  const escaped = generateBatchMarks("SKU,PO\nA,123", "\\{{LITERAL\\}} {{SKU}}");
  assert.equal(escaped.errors.length, 0);
  assert.equal(escaped.rendered[0].text, "{{LITERAL}} A");
  assert.equal(tokenizeBatchTemplate("{{SKU}}").errors.length, 0);

  // CF-140: CSV-PROTOTYPE (__proto__, constructor, toString)
  const protoRes = generateBatchMarks("SKU,__proto__,toString\nA,001,VAL", "{{__proto__}}|{{toString}}");
  assert.equal(protoRes.errors.length, 0);
  assert.equal(protoRes.rendered.length, 1);
  assert.equal(protoRes.rendered[0].text, "001|VAL");

  // Multi-face variable helper
  const faceBound = renderBatchTemplateForRow("ITEM: {{SKU}} / {{__proto__}}", protoRes.rows[0].variables);
  assert.equal(faceBound.errors.length, 0);
  assert.equal(faceBound.text, "ITEM: A / 001");

  // CF-147: Exact UTF-8 byte length across ASCII, 2-byte, CJK 3-byte, and 4-byte emoji
  for (const sample of ["ASCII-123", "café", "货柜装柜", "📦🚢货Aé"]) {
    assert.equal(utf8ByteLength(sample), Buffer.byteLength(sample, "utf8"));
  }
  // CF-147: Reject >5 MiB UTF-8 multi-byte CJK input even when JS string.length < 5 MiB
  const oversizedCjk = "SKU,NOTE\nA," + "货".repeat(1_800_000);
  assert.ok(oversizedCjk.length < BATCH_MARKS_MAX_BYTES);
  assert.ok(Buffer.byteLength(oversizedCjk, "utf8") > BATCH_MARKS_MAX_BYTES);
  const cjkRes = generateBatchMarks(oversizedCjk, "{{SKU}}");
  assert.equal(cjkRes.rendered.length, 0);
  assert.equal(cjkRes.hasStructuralError, true);
  assert.ok(cjkRes.errors.length > 0);

  // CF-147: Exact +/-1 byte boundary at 5 MiB
  const headerPrefix = "SKU,NOTE\nA,";
  const padExact = BATCH_MARKS_MAX_BYTES - Buffer.byteLength(headerPrefix, "utf8");
  const overByOne = headerPrefix + "x".repeat(padExact + 1);
  assert.equal(Buffer.byteLength(overByOne, "utf8"), BATCH_MARKS_MAX_BYTES + 1);
  const overRes = generateBatchMarks(overByOne, "{{SKU}}");
  assert.equal(overRes.rendered.length, 0);
  assert.equal(overRes.hasStructuralError, true);

  // CF-147: Per-field 64 KiB cap & template 64 KiB cap
  const hugeField = "SKU,NOTE\nA," + "货".repeat(Math.ceil((BATCH_MARKS_MAX_FIELD_BYTES + 3) / 3));
  const hugeFieldRes = generateBatchMarks(hugeField, "{{SKU}}");
  assert.equal(hugeFieldRes.rendered.length, 0);
  assert.ok(hugeFieldRes.errors.length > 0);

  const hugeTpl = "货".repeat(Math.ceil((BATCH_MARKS_MAX_TEMPLATE_BYTES + 3) / 3));
  const hugeTplRes = generateBatchMarks("SKU\nA", hugeTpl);
  assert.equal(hugeTplRes.rendered.length, 0);
  assert.equal(hugeTplRes.hasStructuralError, true);
});

test("CF-150 / CF-151: six-face batch template preflight gating & off-main-thread Worker ZIP budget", async () => {
  const csv = "SKU,PO\nSKU-01,PO-100\nSKU-02,";
  const parsed = generateBatchMarks(csv, "{{SKU}}");
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.rendered.length, 2);

  // Main template {{SKU}} is valid, but back face has {{MISSING}} -> MUST report error with face & layer
  const boardsMissing = {
    front: { elements: [{ id: "el-front-1", kind: "text", value: "SKU: {{SKU}}" }] },
    back: { elements: [{ id: "el-back-qr", kind: "qr", value: "{{MISSING}}" }] },
  };
  const missingErrs = validateBatchBoardsBinding(parsed.rows, parsed.headers, boardsMissing, ["front", "back"]);
  assert.ok(missingErrs.length > 0, "Unknown variable on back face must be reported");
  assert.equal(missingErrs[0].face, "back");
  assert.equal(missingErrs[0].layerId, "el-back-qr");
  assert.equal(missingErrs[0].layerKind, "qr");

  // Back face references {{PO}} which is blank on row 3 -> MUST report rowNumber 3 & face back
  const boardsBlankVal = {
    front: { elements: [{ id: "el-front-1", kind: "text", value: "{{SKU}}" }] },
    back: { elements: [{ id: "el-back-bc", kind: "barcode", value: "{{PO}}" }] },
  };
  const blankErrs = validateBatchBoardsBinding(parsed.rows, parsed.headers, boardsBlankVal, ["front", "back"]);
  assert.equal(blankErrs.length, 1);
  assert.equal(blankErrs[0].rowNumber, 3);
  assert.equal(blankErrs[0].face, "back");
  assert.equal(blankErrs[0].layerKind, "barcode");

  // Once fixed to {{PO|N/A}}, zero errors
  const boardsFixed = {
    front: { elements: [{ id: "el-front-1", kind: "text", value: "{{SKU}}" }] },
    back: { elements: [{ id: "el-back-bc", kind: "barcode", value: "{{PO|N/A}}" }] },
  };
  const fixedErrs = validateBatchBoardsBinding(parsed.rows, parsed.headers, boardsFixed, ["front", "back"]);
  assert.equal(fixedErrs.length, 0);

  // CF-151: Worker client parse + real ZIP export + budget enforcement
  const workerParse = await parseBatchMarksInWorker({
    csvText: "SKU,PO\nSKU-01,PO-100\nSKU-02,PO-200",
    template: "{{SKU}} {{PO}}",
    boardsByFace: boardsMissing,
    targetFaces: ["front", "back"],
  });
  assert.equal(workerParse.result.rendered.length, 2);
  assert.ok(workerParse.bindingErrors.length > 0);

  const zipOut = await exportBatchZipInWorker({
    entries: [
      { path: "marks/0001-SKU-01-front.svg", svg: "<svg><text>SKU-01</text></svg>" },
      { path: "marks/0002-SKU-02-front.svg", svg: "<svg><text>SKU-02</text></svg>" },
    ],
    manifestJson: JSON.stringify({ count: 2 }),
  });
  const unzipped = unzipSync(zipOut.bytes);
  assert.ok(unzipped["marks/0001-SKU-01-front.svg"]);
  assert.ok(unzipped["manifest.json"]);
  assert.equal(strFromU8(unzipped["marks/0001-SKU-01-front.svg"]), "<svg><text>SKU-01</text></svg>");

  // Output byte budget rejection
  await assert.rejects(
    () =>
      exportBatchZipInWorker({
        entries: [{ path: "marks/big.svg", svg: "<svg>" + "A".repeat(1024) + "</svg>" }],
        manifestJson: "{}",
        maxUncompressedBytes: 128,
      }),
    /budget/i,
  );
});

test("CF-133 / CF-134 / CF-141 / CF-148 / CF-149: FEFCO dieline validation, closed cut contours, and zero overlapping paths", () => {
  const base = { style: "0201", innerL: 500, innerW: 350, innerH: 300, caliperMm: 3.8 };

  // DIELINE-VALID + CF-148 closed slot-bottom cut contours for 0201 and 0203
  const g0201 = computeFefcoDieline(base);
  const g0203 = computeFefcoDieline({ ...base, style: "0203" });
  const g0427 = computeFefcoDieline({ ...base, style: "0427" });

  for (const geo of [g0201, g0203, g0427]) {
    const svg = buildDielineSvg(geo);
    const dxf = buildDielineDxf(geo);
    assert.ok(geo.blankWidthMm > 0 && geo.blankHeightMm > 0);
    assert.ok(svg.includes("mm") && !svg.includes("NaN"));
    assert.ok(dxf.includes("ENTITIES") && !dxf.includes("NaN"));
    assert.equal(findCutOverlaps(geo.segments).length, 0);

    const topo = analyzeDielineTopology(geo.segments);
    assert.equal(topo.oddDegreeCutVertices, 0, `FEFCO ${geo.style} must have 0 odd-degree cut vertices`);
    assert.equal(topo.overlappingCutPairs, 0, `FEFCO ${geo.style} must have 0 overlapping cut pairs`);
    assert.equal(topo.creaseOnCutOverlaps, 0, `FEFCO ${geo.style} must have 0 crease-on-cut overlaps`);
    assert.equal(topo.closedCutContours, true, `FEFCO ${geo.style} cut contours must be closed`);
  }

  // CF-148: 0201 & 0203 must each have 6 explicit slot_bottom cut segments (3 top + 3 bottom)
  assert.equal(g0201.segments.filter((s) => s.role === "slot_bottom").length, 6);
  assert.equal(g0203.segments.filter((s) => s.role === "slot_bottom").length, 6);

  // CF-149: 0427 must have 4 closed lock slots and distinct topology from 0201
  assert.equal(g0427.topology.lockSlotCount, 4);
  assert.equal(g0427.glueTabMm, 0);
  assert.notEqual(
    g0201.segments.map((s) => s.kind).join(","),
    g0427.segments.map((s) => s.kind).join(","),
  );

  // DIELINE-NEGATIVE / ZERO / NAN / INFINITY
  assert.throws(() => computeFefcoDieline({ ...base, innerL: -500 }), RangeError);
  assert.throws(() => computeFefcoDieline({ ...base, innerW: 0 }), RangeError);
  assert.throws(() => computeFefcoDieline({ ...base, innerL: NaN }), RangeError);
  assert.throws(() => computeFefcoDieline({ ...base, innerH: Infinity }), RangeError);
  assert.throws(() => computeFefcoDieline({ ...base, caliperMm: -2 }), RangeError);

  // CF-141: DIELINE-0427-SMALL & DIELINE-0427-THICK rejected cleanly
  assert.throws(
    () => computeFefcoDieline({ style: "0427", innerL: 20, innerW: 20, innerH: 20, caliperMm: 0.3 }),
    RangeError,
  );
  assert.throws(
    () => computeFefcoDieline({ style: "0427", innerL: 20, innerW: 20, innerH: 20, caliperMm: 25, slotWidthMm: 2 }),
    RangeError,
  );
  // Minimum valid 0427 must also have closed contours & zero overlaps
  const g0427Min = computeFefcoDieline({ style: "0427", innerL: 50, innerW: 50, innerH: 25, caliperMm: 1.6 });
  assert.equal(g0427Min.topology.oddDegreeCutVertices, 0);
  assert.equal(findCutOverlaps(g0427Min.segments).length, 0);
});

test("CF-127: moveToAbsolutePosition preserves decimals and rejects non-finite coordinates", () => {
  const product = {
    id: "p",
    sku: "P",
    name: "P",
    length: 400,
    width: 300,
    height: 200,
    weight: 10,
    quantity: 1,
    priority: 50,
    rotationPolicy: "fixed",
    stackable: false,
    maxStackLayers: 1,
    color: "#337788",
  };
  const req = {
    container: {
      id: "qa",
      name: "QA",
      length: 2000,
      width: 1000,
      height: 1000,
      doorWidth: 1000,
      doorHeight: 1000,
      maxWeight: 1000,
    },
    products: [product],
    mode: "mixed",
    strategy: "maximum",
    workflow: "direct",
    clearance: 0,
  };
  const plan = pack(req);
  const id = plan.placements[0].id;

  // CAD-ABSOLUTE
  const moved = moveToAbsolutePosition(plan, [product], [id], "selection", { x: 123.456 });
  assert.ok(Math.abs(moved.placements[0].x - 123.456) < 1e-6);

  // CAD-NONFINITE
  assert.throws(() => moveToAbsolutePosition(plan, [product], [id], "selection", { x: NaN }), RangeError);
  assert.throws(() => moveToAbsolutePosition(plan, [product], [id], "selection", { y: Infinity }), RangeError);
  assert.throws(() => moveToAbsolutePosition(plan, [product], [id], "selection", { z: -Infinity }), RangeError);

  // CAD-POOL-ROUNDTRIP
  const removed = removeSelectedToUnloadedPool(plan, [product], [id], "selection");
  const added = addBoxFromUnloadedPool(removed, [product], "p");
  assert.equal(removed.metrics.loadedCount, 0);
  assert.equal(removed.metrics.loadedVolume, 0);
  assert.equal(removed.metrics.grossWeight, 0);
  assert.equal(removed.metrics.centerOfGravity.x, 0);
  assert.equal(removed.summaries[0].unloaded, 1);
  assert.equal(added.metrics.loadedCount, 1);
  assert.equal(added.metrics.requestedCount, 1);
  assert.equal(added.metrics.loadedVolume, 24_000_000);
  assert.equal(added.metrics.volumeUtilization, 0.012);
  assert.equal(added.metrics.weightUtilization, 0.01);
  assert.deepEqual(added.metrics.centerOfGravity, plan.metrics.centerOfGravity);
  assert.equal(added.validation.valid, true);
});

test("CF-126 / CF-128 / CF-129 / CF-132 / CF-143 / CF-144 / CF-145 / CF-150 / CF-151: UI source invariants", () => {
  const handles = readFileSync(resolve(root, "components/scene-edit-handles.tsx"), "utf8");
  assert.ok(!handles.includes("}, [gl, anchor, onDragging, editor]);"), "Drag cancel effect must not depend on editor object");
  assert.ok(handles.includes("editorRef.current.setDragPreview"), "Drag handlers must use stable editorRef");
  // CF-143: no duplicate solid ghost boxGeometry during drag
  assert.ok(!handles.includes("<boxGeometry"), "SceneEditHandles must not duplicate solid ghost boxGeometry");

  const scene = readFileSync(resolve(root, "components/container-scene.tsx"), "utf8");
  assert.ok(scene.includes("draggedPalletIds"), "ContainerModel must live-translate real pallets & cartons during drag");

  const preview = readFileSync(resolve(root, "components/shipping-mark-3d-preview.tsx"), "utf8");
  assert.ok(!preview.includes("Math.max(44,"), "3D preview must not clamp thin boxes to 44px");
  assert.ok(preview.includes("onPointerCancel"), "3D preview must handle pointercancel");
  assert.ok(preview.includes("onLostPointerCapture"), "3D preview must handle lostpointercapture");
  assert.ok(preview.includes("DRAG_THRESHOLD_PX"), "3D preview must use displacement threshold before capturing pointer");

  const editor = readFileSync(resolve(root, "components/shipping-mark-editor.tsx"), "utf8");
  assert.ok(editor.includes("parseBatchMarksInWorker"), "ShippingMarkEditor must parse CSV in background Worker");
  assert.ok(editor.includes("exportBatchZipInWorker"), "ShippingMarkEditor must compress ZIP in background Worker");
  assert.ok(editor.includes("validateBatchBoardsBinding"), "ShippingMarkEditor must preflight all 6 faces before Apply/Export");
  assert.ok(editor.includes("BATCH_MARKS_MAX_BYTES"), "ShippingMarkEditor must enforce upload size limit");
  assert.ok(editor.includes("BATCH_MARKS_MAX_EXPORT_BYTES"), "ShippingMarkEditor must enforce export byte budget");
  assert.ok(editor.includes("batchBlocked"), "ShippingMarkEditor must gate Apply and Export on structural & binding errors");
  assert.ok(editor.includes("batchTotalPages"), "ShippingMarkEditor must paginate full batch preview beyond 10 rows");
  assert.ok(editor.includes("batchTemplateBoards"), "ShippingMarkEditor must preserve board templates across row switches");
});
