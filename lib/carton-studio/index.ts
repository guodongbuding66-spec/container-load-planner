import qrcodeGen from "./vendor/qrcode-generator.cjs";
import { pdfUnicode, type ProofText } from "./proof-text.ts";
if (typeof globalThis !== "undefined" && !(globalThis as Record<string, unknown>).qrcode) {
  (globalThis as Record<string, unknown>).qrcode = qrcodeGen;
}
// Migrated mature Carton Artwork Studio v2.0.0 core engine (CF-182, CF-183, CF-184, CF-206)
// Source repository: carton-artwork-studio (commit 07cf05eae379c179c1f8c8ae3911626b8ca71c47)
import domainMod from "./vendor/domain.cjs";
import boxDesignMod from "./vendor/box-design.cjs";
import codesMod from "./vendor/codes.cjs";
import pdfMod from "./vendor/pdf.cjs";
import xlsxMod from "./vendor/xlsx-lite.cjs";
import batchMod from "./vendor/batch.cjs";
import zipMod from "./vendor/zip.cjs";
import { computeFefcoDieline, type DielineGeometry, type FefcoStyle } from "../packing/fefco-dieline";

export interface CartonMaterialSpec {
  id: string;
  label: string;
  family: string;
  nominalThicknessMm: number;
}

export interface CartonArtworkInput {
  boxType?: string;
  materialId?: string;
  paperThicknessMm?: number;
  bleedMm?: number;
  safeMarginMm?: number;
  dimensionMode?: "OUTER" | "INNER";
  length?: number; // inches in CartonDomain
  width?: number;
  height?: number;
  sku?: string;
  itemName?: string;
  factoryId?: string;
  crn?: string;
  country?: string;
  barcode?: string;
  qrPayload?: string;
  codeBlockSize?: "250x80" | "200x64";
  packageCount?: number;
  packageIndex?: number;
  grossWeightLbs?: number;
  netWeightLbs?: number;
  [key: string]: unknown;
}

export interface CartonBoxMetrics {
  boxType: string;
  materialId: string;
  material: CartonMaterialSpec;
  paperThicknessMm: number;
  bleedMm: number;
  dimensionMode: string;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  dielineWidthMm: number;
  dielineHeightMm: number;
  sheetWidthMm: number;
  sheetHeightMm: number;
  sheetAreaM2: number;
  panelCount: number;
  closingTabMm: number;
}

export interface CartonPreflightIssue {
  id?: string;
  category?: string;
  severity?: "error" | "warn" | "info" | "pass";
  message?: string;
  code?: string;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export const CartonDomain = domainMod as any;
export const CartonBoxDesign = boxDesignMod as {
  MATERIALS: readonly CartonMaterialSpec[];
  settings: (artwork?: CartonArtworkInput) => Record<string, unknown>;
  dimensionsMm: (artwork?: CartonArtworkInput) => { lengthMm: number; widthMm: number; heightMm: number };
  metrics: (artwork?: CartonArtworkInput) => CartonBoxMetrics;
  layerLegend: () => Array<{ id: string; label: string; color: string; dash: string }>;
  structureSvg: (
    artwork?: CartonArtworkInput,
    options?: { showBleed?: boolean; showSafe?: boolean; showPanels?: boolean; showDimensions?: boolean; labels?: Record<string, string> },
  ) => string;
  preview3dMarkup: (artwork?: CartonArtworkInput, options?: Record<string, unknown>) => string;
};
export const CartonCodes = codesMod as any;
export const CartonPdf = pdfMod as any;
export const CartonXlsx = xlsxMod as any;
export const CartonBatch = batchMod as any;
export const CartonZip = zipMod as any;
/* eslint-enable @typescript-eslint/no-explicit-any */

const MM_TO_PT = 72 / 25.4;

export function mmToInches(mm: number): number {
  return Number((mm / 25.4).toFixed(4));
}

export function createArtworkFromMm(params: {
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  boxType?: string;
  materialId?: string;
  paperThicknessMm?: number;
  bleedMm?: number;
  safeMarginMm?: number;
  sku?: string;
  barcode?: string;
  qrPayload?: string;
  codeBlockSize?: "250x80" | "200x64";
  factoryId?: string;
}): CartonArtworkInput {
  const base =
    typeof CartonDomain.defaultArtwork === "function"
      ? CartonDomain.defaultArtwork()
      : { ...(CartonDomain.defaultArtwork ?? {}) };
  return {
    ...base,
    ...(params.boxType ? { boxType: params.boxType } : {}),
    length: mmToInches(Math.max(10, params.lengthMm)),
    width: mmToInches(Math.max(10, params.widthMm)),
    height: mmToInches(Math.max(10, params.heightMm)),
    materialId: params.materialId ?? "B_FLUTE_KRAFT",
    paperThicknessMm: params.paperThicknessMm ?? 3.0,
    bleedMm: params.bleedMm ?? 3,
    safeMarginMm: params.safeMarginMm ?? 15,
    sku: params.sku ?? base.sku ?? "SKU-001",
    barcode: params.barcode ?? base.barcode ?? "123456789012",
    qrPayload: params.qrPayload ?? base.qrPayload ?? "https://cargofit.local/sku/001",
    codeBlockSize: params.codeBlockSize ?? "250x80",
    ...(params.factoryId ? { factoryId: params.factoryId } : {}),
  };
}

function pdfEscapeText(input: string): string {
  return input.replace(/[^\x20-\x7e]/g, "?").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

/**
 * Generates a true 1:1 millimeter vector PDF directly from a computed FEFCO DielineGeometry
 * (0201 / 0203 / 0427), ensuring SVG, DXF, and PDF share the exact same single parametric
 * cut/crease/bleed topology and physical dimensions (CF-206).
 */
export function exportFefcoDielinePdf(
  dieline: DielineGeometry,
  options: { sku?: string; bleedMm?: number; mode?: "proof" | "production"; labels?: ProofText } = {},
): Uint8Array {
  const bleedMm = Math.max(0, options.bleedMm ?? 3);
  const marginMm = Math.max(12, bleedMm + 10);
  const headerBandMm = 14;
  const pageWMm = dieline.blankWidthMm + marginMm * 2;
  const pageHMm = dieline.blankHeightMm + marginMm * 2 + headerBandMm;
  const pageWPt = Number((pageWMm * MM_TO_PT).toFixed(3));
  const pageHPt = Number((pageHMm * MM_TO_PT).toFixed(3));
  const trimX1 = Number((marginMm * MM_TO_PT).toFixed(3));
  const trimY1 = Number((marginMm * MM_TO_PT).toFixed(3));
  const trimX2 = Number(((marginMm + dieline.blankWidthMm) * MM_TO_PT).toFixed(3));
  const trimY2 = Number(((marginMm + dieline.blankHeightMm) * MM_TO_PT).toFixed(3));

  const tx = (mmX: number) => ((marginMm + mmX) * MM_TO_PT).toFixed(3);
  const ty = (mmY: number) => ((marginMm + (dieline.blankHeightMm - mmY)) * MM_TO_PT).toFixed(3);

  const ops: string[] = [];
  // White page background
  ops.push(`1 1 1 rg 0 0 ${pageWPt} ${pageHPt} re f`);

  // The standalone SDK keeps its Helvetica fallback. Browser proofs pass language-specific masks.
  const labels = options.mode === "production" ? undefined : options.labels;
  const skuLabel = pdfEscapeText(options.sku || "CF-BOX");
  const modeLabel = options.mode === "production" ? "PRODUCTION" : "PROOF";
  const titleLine = `CargoFit Dieline 1:1 mm | FEFCO ${dieline.style} | ${modeLabel} | SKU: ${skuLabel}`;
  const specLine = `Inner: ${dieline.innerL}x${dieline.innerW}x${dieline.innerH} mm | Outer: ${dieline.outerL.toFixed(1)}x${dieline.outerW.toFixed(1)}x${dieline.outerH.toFixed(1)} mm | Caliper: ${dieline.caliperMm} mm | Blank: ${dieline.blankWidthMm.toFixed(1)}x${dieline.blankHeightMm.toFixed(1)} mm | Cut:${dieline.topology.cutSegmentCount} Crease:${dieline.topology.creaseSegmentCount}`;
  ops.push("0.08 0.12 0.18 rg");
  let info = `/Title (FEFCO ${dieline.style} Dieline ${skuLabel}) /Subject (CargoFit 1:1 mm Parametric Dieline) /Keywords (FEFCO-${dieline.style},Cut-${dieline.topology.cutSegmentCount},Crease-${dieline.topology.creaseSegmentCount}) /Creator (CargoFit Carton Studio)`;
  if (labels) {
    const {isolate,render} = labels;
    const title = `CargoFit ${labels.dieline} ${isolate(`1:1 mm | FEFCO ${dieline.style}`)} | ${labels.warning} | ${isolate(`SKU: ${options.sku || "CF-BOX"}`)}`;
    const spec = [
      `${labels.inner}: ${isolate(`${dieline.innerL}×${dieline.innerW}×${dieline.innerH} mm`)}`,
      `${labels.outer}: ${isolate(`${dieline.outerL.toFixed(1)}×${dieline.outerW.toFixed(1)}×${dieline.outerH.toFixed(1)} mm`)}`,
      `${labels.thickness}: ${isolate(dieline.caliperMm + " mm")}`,
      `${labels.blank}: ${isolate(`${dieline.blankWidthMm.toFixed(1)}×${dieline.blankHeightMm.toFixed(1)} mm`)}`,
      `${labels.cut}: ${dieline.topology.cutSegmentCount}`,
      `${labels.crease}: ${dieline.topology.creaseSegmentCount}`,
    ].join(" | ");
    ops.push(render(title, trimX1, pageHPt - 18, 10, trimX2-trimX1));
    ops.push(render(spec, trimX1, pageHPt - 30, 7.5, trimX2-trimX1));
    info = `/Title ${pdfUnicode(title)} /Subject ${pdfUnicode(spec)} /Creator (CargoFit)`;
  } else {
    ops.push(`BT /F1 10 Tf ${trimX1} ${(pageHPt - 18).toFixed(3)} Td (${pdfEscapeText(titleLine)}) Tj ET`);
    ops.push(`BT /F1 7.5 Tf ${trimX1} ${(pageHPt - 30).toFixed(3)} Td (${pdfEscapeText(specLine)}) Tj ET`);
  }

  // Bleed guide frame (when bleedMm > 0)
  if (bleedMm > 0) {
    const bx = Number(((marginMm - bleedMm) * MM_TO_PT).toFixed(3));
    const by = Number(((marginMm - bleedMm) * MM_TO_PT).toFixed(3));
    const bw = Number(((dieline.blankWidthMm + bleedMm * 2) * MM_TO_PT).toFixed(3));
    const bh = Number(((dieline.blankHeightMm + bleedMm * 2) * MM_TO_PT).toFixed(3));
    ops.push("q 0.08 0.55 0.35 RG 0.5 w [3 2] 0 d");
    ops.push(`${bx} ${by} ${bw} ${bh} re S Q`);
  }

  // Crease segments (dashed blue)
  const creases = dieline.segments.filter((s) => s.kind === "crease");
  if (creases.length > 0) {
    ops.push("q 0.08 0.44 0.85 RG 0.65 w [5 3] 0 d");
    for (const seg of creases) {
      ops.push(`${tx(seg.x1)} ${ty(seg.y1)} m ${tx(seg.x2)} ${ty(seg.y2)} l S`);
    }
    ops.push("Q");
  }

  // Cut segments (solid red)
  const cuts = dieline.segments.filter((s) => s.kind === "cut");
  if (cuts.length > 0) {
    ops.push("q 0.85 0.12 0.12 RG 0.9 w [] 0 d");
    for (const seg of cuts) {
      ops.push(`${tx(seg.x1)} ${ty(seg.y1)} m ${tx(seg.x2)} ${ty(seg.y2)} l S`);
    }
    ops.push("Q");
  }

  const streamBody = ops.join("\n");
  const encoder = new TextEncoder();
  const streamBytesLen = encoder.encode(streamBody).length;

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWPt} ${pageHPt}] /TrimBox [${trimX1} ${trimY1} ${trimX2} ${trimY2}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    `5 0 obj\n<< /Length ${streamBytesLen} >>\nstream\n${streamBody}\nendstream\nendobj\n`,
    `6 0 obj\n<< ${info} >>\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(encoder.encode(pdf).length);
    pdf += obj;
  }
  const xrefPos = encoder.encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  return encoder.encode(pdf);
}

const FEFCO_STYLES: ReadonlySet<string> = new Set(["0201", "0203", "0427"]);

/**
 * Exports a 1:1 mm proof/production PDF matched to the selected box style (CF-206):
 * - FEFCO 0201 / 0203 / 0427: exports directly from the exact parametric FEFCO DielineGeometry.
 * - US_SIDE_SEAL: exports via migrated Carton Artwork Studio v2.0.0 sideSealGeometry engine.
 */
export function exportCartonProofPdf(
  artwork: CartonArtworkInput,
  mode: "proof" | "production" = "proof",
  fefcoDieline?: DielineGeometry | null,
  labels?: ProofText,
): Uint8Array {
  if (fefcoDieline) {
    return exportFefcoDielinePdf(fefcoDieline, {
      sku: String(artwork.sku || "CF-BOX-001"),
      bleedMm: typeof artwork.bleedMm === "number" ? artwork.bleedMm : 3,
      mode, labels,
    });
  }

  if (artwork.boxType && FEFCO_STYLES.has(artwork.boxType)) {
    const lengthMm = Number(((artwork.length ?? 12) * 25.4).toFixed(3));
    const widthMm = Number(((artwork.width ?? 8) * 25.4).toFixed(3));
    const heightMm = Number(((artwork.height ?? 6) * 25.4).toFixed(3));
    const computedDieline = computeFefcoDieline({
      style: artwork.boxType as FefcoStyle,
      innerL: lengthMm,
      innerW: widthMm,
      innerH: heightMm,
      caliperMm: typeof artwork.paperThicknessMm === "number" ? artwork.paperThicknessMm : 3.8,
      slotWidthMm: 5,
    });
    return exportFefcoDielinePdf(computedDieline, {
      sku: String(artwork.sku || "CF-BOX-001"),
      bleedMm: typeof artwork.bleedMm === "number" ? artwork.bleedMm : 3,
      mode, labels,
    });
  }

  const geometry = CartonDomain.sideSealGeometry(artwork);
  const computed = CartonDomain.computed(artwork);
  const codeText = String(artwork.barcode || artwork.sku || "CF-BOX-001");
  const codeModel = CartonCodes.code128Bars(codeText);
  const qrPayload = String(artwork.qrPayload || codeText);
  const qrMatrix = CartonCodes.qrMatrix(qrPayload);
  const country = String(computed.originText).replace(/^Made in /, "");
  const proofLabels = mode === "proof" && labels ? {
    warning: labels.warning,
    weights: `${labels.net} ${labels.isolate(artwork.netWeight + " lb")}   ${labels.gross} ${labels.isolate(artwork.grossWeight + " lb")}`,
    dimensions: `${labels.size} ${labels.isolate(computed.packageMeas.replace(/ INCH$/, " in"))}`,
    contract: `${labels.contract} ${artwork.contractNo}`,
    origin: `${labels.origin} ${country === "China" ? labels.china : country === "Vietnam" ? labels.vietnam : country}`,
    note: labels.packageCount.replace("{0}",String(artwork.currentPackage)).replace("{1}",String(artwork.packageCount)),
    render: (x: number, y: number, size: number, text: string, angle = 0) => labels.render(
      String(text ?? ""), x*MM_TO_PT, y*MM_TO_PT, size,
      (angle === 90 ? geometry.totalHeight-y-2 : geometry.totalWidth-x-2)*MM_TO_PT, angle,
    ),
  } : undefined;
  return CartonPdf.createPdfBytes({
    artwork,
    geometry,
    computed,
    codeModel,
    qrMatrix,
    mode,
    proofLabels,
  });
}

export * from "./fold-topology";
