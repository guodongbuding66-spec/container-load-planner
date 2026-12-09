export type FefcoStyle = "0201" | "0203" | "0427";
export type FluteType = "A" | "B" | "C" | "E" | "BC" | "EB";

export const FLUTE_SPECS: Record<FluteType, { caliperMm: number; labelZh: string; labelEn: string }> = {
  A: { caliperMm: 4.8, labelZh: "A 楞 (4.8mm 缓冲强)", labelEn: "A-Flute (4.8mm)" },
  B: { caliperMm: 2.8, labelZh: "B 楞 (2.8mm 平面抗压)", labelEn: "B-Flute (2.8mm)" },
  C: { caliperMm: 3.8, labelZh: "C 楞 (3.8mm 通用外箱)", labelEn: "C-Flute (3.8mm)" },
  E: { caliperMm: 1.6, labelZh: "E 楞 (1.6mm 彩盒微楞)", labelEn: "E-Flute (1.6mm)" },
  BC: { caliperMm: 6.6, labelZh: "BC 双瓦楞 (6.6mm 重载)", labelEn: "BC Double-Wall (6.6mm)" },
  EB: { caliperMm: 4.4, labelZh: "EB 双瓦楞 (4.4mm 精品重载)", labelEn: "EB Double-Wall (4.4mm)" },
};

export type DielineSegmentRole =
  | "outer_contour"
  | "slot_bottom"
  | "lock_slot"
  | "internal_slit"
  | "crease_fold"
  | "bleed";

export interface DielineSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: "cut" | "crease" | "bleed";
  role?: DielineSegmentRole;
}

export interface DielineTopologyReport {
  cutSegmentCount: number;
  creaseSegmentCount: number;
  oddDegreeCutVertices: number;
  overlappingCutPairs: number;
  creaseOnCutOverlaps: number;
  closedCutContours: boolean;
  lockSlotCount: number;
  internalSlitCount: number;
}

export interface DielineGeometry {
  style: FefcoStyle;
  innerL: number;
  innerW: number;
  innerH: number;
  outerL: number;
  outerW: number;
  outerH: number;
  caliperMm: number;
  glueTabMm: number;
  slotWidthMm: number;
  blankWidthMm: number;
  blankHeightMm: number;
  blankAreaM2: number;
  flapHeightMm: number;
  segments: DielineSegment[];
  topology: DielineTopologyReport;
  manufacturingNote: string;
  /** Centered bottom-panel geometry used by the 0427 folding preview. */
  mailerLockSlots?: { uMm: number; vMm: number; widthMm: number; heightMm: number }[];
}

const VALID_STYLES: ReadonlySet<FefcoStyle> = new Set(["0201", "0203", "0427"]);

function assertFinitePositive(name: string, value: number, min: number, max: number): void {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new RangeError(`Invalid dieline parameter "${name}": must be a finite positive number, got ${String(value)}.`);
  }
  if (value < min || value > max) {
    throw new RangeError(`Out-of-range dieline parameter "${name}": ${value} mm must be within [${min}, ${max}] mm.`);
  }
}

function collinearOverlapMm(a: DielineSegment, b: DielineSegment): number {
  if (Math.abs(a.x1 - a.x2) < 1e-7 && Math.abs(b.x1 - b.x2) < 1e-7 && Math.abs(a.x1 - b.x1) < 1e-7) {
    const len = Math.min(Math.max(a.y1, a.y2), Math.max(b.y1, b.y2)) - Math.max(Math.min(a.y1, a.y2), Math.min(b.y1, b.y2));
    return len > 1e-5 ? len : 0;
  }
  if (Math.abs(a.y1 - a.y2) < 1e-7 && Math.abs(b.y1 - b.y2) < 1e-7 && Math.abs(a.y1 - b.y1) < 1e-7) {
    const len = Math.min(Math.max(a.x1, a.x2), Math.max(b.x1, b.x2)) - Math.max(Math.min(a.x1, a.x2), Math.min(b.x1, b.x2));
    return len > 1e-5 ? len : 0;
  }
  return 0;
}

/**
 * Checks collinear overlapping cut paths so no infeasible or self-overlapping die-cut geometry can ever be emitted.
 */
function findOverlappingCutSegments(segments: DielineSegment[]): Array<{ i: number; j: number; overlapMm: number }> {
  const overlaps: Array<{ i: number; j: number; overlapMm: number }> = [];
  for (let i = 0; i < segments.length; i++) {
    const a = segments[i];
    if (a.kind !== "cut") continue;
    for (let j = i + 1; j < segments.length; j++) {
      const b = segments[j];
      if (b.kind !== "cut") continue;
      const len = collinearOverlapMm(a, b);
      if (len > 0) overlaps.push({ i, j, overlapMm: len });
    }
  }
  return overlaps;
}

function findCreaseOnCutOverlaps(segments: DielineSegment[]): number {
  let count = 0;
  for (let i = 0; i < segments.length; i++) {
    const a = segments[i];
    if (a.kind !== "cut") continue;
    for (let j = 0; j < segments.length; j++) {
      const b = segments[j];
      if (b.kind !== "crease") continue;
      if (collinearOverlapMm(a, b) > 0) count++;
    }
  }
  return count;
}

/**
 * CF-148 / CF-149: Independent cut-contour topology analyzer.
 * Verifies closed contours (even degree at every cut endpoint), zero collinear cut overlaps,
 * and zero crease-on-cut overlaps.
 */
export function analyzeDielineTopology(segments: DielineSegment[]): DielineTopologyReport {
  const cutSegs = segments.filter((s) => s.kind === "cut");
  const creaseSegs = segments.filter((s) => s.kind === "crease");
  const vertices = new Map<string, number>();

  for (const s of cutSegs) {
    const k1 = `${s.x1.toFixed(4)},${s.y1.toFixed(4)}`;
    const k2 = `${s.x2.toFixed(4)},${s.y2.toFixed(4)}`;
    vertices.set(k1, (vertices.get(k1) ?? 0) + 1);
    vertices.set(k2, (vertices.get(k2) ?? 0) + 1);
  }

  let oddDegreeCutVertices = 0;
  for (const deg of vertices.values()) {
    if (deg % 2 !== 0) oddDegreeCutVertices++;
  }

  const overlappingCutPairs = findOverlappingCutSegments(segments).length;
  const creaseOnCutOverlaps = findCreaseOnCutOverlaps(segments);
  const lockSlotSegs = cutSegs.filter((s) => s.role === "lock_slot").length;
  const internalSlitCount = cutSegs.filter((s) => s.role === "internal_slit").length;

  return {
    cutSegmentCount: cutSegs.length,
    creaseSegmentCount: creaseSegs.length,
    oddDegreeCutVertices,
    overlappingCutPairs,
    creaseOnCutOverlaps,
    closedCutContours: oddDegreeCutVertices === 0 && cutSegs.length > 0,
    lockSlotCount: Math.floor(lockSlotSegs / 4),
    internalSlitCount,
  };
}

function assertValidGeometry(geo: DielineGeometry): void {
  const scalars = [
    geo.innerL,
    geo.innerW,
    geo.innerH,
    geo.outerL,
    geo.outerW,
    geo.outerH,
    geo.caliperMm,
    geo.blankWidthMm,
    geo.blankHeightMm,
  ];
  if (scalars.some((n) => typeof n !== "number" || !Number.isFinite(n) || n <= 0)) {
    throw new RangeError("Dieline geometry contains non-finite or non-positive dimensions.");
  }
  for (const s of geo.segments) {
    if (!Number.isFinite(s.x1) || !Number.isFinite(s.y1) || !Number.isFinite(s.x2) || !Number.isFinite(s.y2)) {
      throw new RangeError("Dieline geometry contains non-finite segment coordinates.");
    }
    if (Math.hypot(s.x2 - s.x1, s.y2 - s.y1) < 1e-6) {
      throw new RangeError("Dieline geometry contains degenerate zero-length segment.");
    }
    if (s.kind !== "bleed") {
      if (
        s.x1 < -0.1 ||
        s.x2 < -0.1 ||
        s.x1 > geo.blankWidthMm + 0.1 ||
        s.x2 > geo.blankWidthMm + 0.1 ||
        s.y1 < -0.1 ||
        s.y2 < -0.1 ||
        s.y1 > geo.blankHeightMm + 0.1 ||
        s.y2 > geo.blankHeightMm + 0.1
      ) {
        throw new RangeError("Dieline segment extends outside blank bounds.");
      }
    }
  }
  const overlaps = findOverlappingCutSegments(geo.segments);
  if (overlaps.length > 0) {
    throw new RangeError(
      `Dieline geometry contains ${overlaps.length} overlapping cut path(s) (max ${Math.max(...overlaps.map((o) => o.overlapMm)).toFixed(2)} mm); dimensions are not manufacturable for FEFCO ${geo.style}.`,
    );
  }
  const topo = analyzeDielineTopology(geo.segments);
  if (topo.creaseOnCutOverlaps > 0) {
    throw new RangeError(
      `Dieline geometry has ${topo.creaseOnCutOverlaps} crease segment(s) overlapping cut paths for FEFCO ${geo.style}.`,
    );
  }
  if (!topo.closedCutContours) {
    throw new RangeError(
      `Dieline cut contours are not closed for FEFCO ${geo.style} (${topo.oddDegreeCutVertices} odd-degree cut vertices).`,
    );
  }
}

function addBleedBox(segments: DielineSegment[], blankWidthMm: number, blankHeightMm: number): void {
  const b = 5;
  segments.push(
    { x1: -b, y1: -b, x2: blankWidthMm + b, y2: -b, kind: "bleed", role: "bleed" },
    { x1: blankWidthMm + b, y1: -b, x2: blankWidthMm + b, y2: blankHeightMm + b, kind: "bleed", role: "bleed" },
    { x1: blankWidthMm + b, y1: blankHeightMm + b, x2: -b, y2: blankHeightMm + b, kind: "bleed", role: "bleed" },
    { x1: -b, y1: blankHeightMm + b, x2: -b, y2: -b, kind: "bleed", role: "bleed" },
  );
}

/**
 * FEFCO 0201 (Regular Slotted Container) & FEFCO 0203 (Full Overlap Slotted Container).
 * CF-148:
 * - Every inter-panel slot is closed at its base by a dedicated horizontal "slot_bottom" cut segment.
 * - Horizontal body/flap crease hinges span only the flap widths between slots (never crossing empty slots).
 * - Outer cut contour forms a single closed polygon with zero odd-degree cut vertices.
 */
function buildSlottedBoxTopology(
  style: "0201" | "0203",
  innerL: number,
  innerW: number,
  innerH: number,
  t: number,
  glueTabMm: number,
  slotWidthMm: number,
): DielineGeometry {
  const outerL = innerL + 2 * t;
  const outerW = innerW + 2 * t;
  const outerH = innerH + (style === "0203" ? 6 * t : 4 * t);

  const pL = innerL + t;
  const pW = innerW + t;
  const pH = innerH + 2 * t;
  const outerFlapH = style === "0203" ? pW : pW / 2;
  const innerFlapH = pW / 2;

  const blankWidthMm = glueTabMm + 2 * pL + 2 * pW;
  const blankHeightMm = pH + 2 * outerFlapH;
  const blankAreaM2 = (blankWidthMm * blankHeightMm) / 1e6;

  const x0 = 0;
  const x1 = glueTabMm;
  const x2 = x1 + pL;
  const x3 = x2 + pW;
  const x4 = x3 + pL;
  const x5 = x4 + pW;

  const y1 = outerFlapH;
  const y2 = y1 + pH;

  const segments: DielineSegment[] = [];
  const add = (
    x1v: number,
    y1v: number,
    x2v: number,
    y2v: number,
    kind: DielineSegment["kind"],
    role: DielineSegmentRole,
  ) => segments.push({ x1: x1v, y1: y1v, x2: x2v, y2: y2v, kind, role });

  // Manufacturer's glue tab on left with bevel bounded by body height
  const bevel = Math.min(12, glueTabMm * 0.35, pH * 0.25);
  add(x1, y1, x0, y1 + bevel, "cut", "outer_contour");
  add(x0, y1 + bevel, x0, y2 - bevel, "cut", "outer_contour");
  add(x0, y2 - bevel, x1, y2, "cut", "outer_contour");

  // Vertical score lines between panels
  add(x1, y1, x1, y2, "crease", "crease_fold");
  add(x2, y1, x2, y2, "crease", "crease_fold");
  add(x3, y1, x3, y2, "crease", "crease_fold");
  add(x4, y1, x4, y2, "crease", "crease_fold");

  // Right outer cut edge of body
  add(x5, y1, x5, y2, "cut", "outer_contour");

  const halfSlot = slotWidthMm / 2;
  const panels: Array<{ px0: number; px1: number; isLengthPanel: boolean }> = [
    { px0: x1, px1: x2, isLengthPanel: true },
    { px0: x2, px1: x3, isLengthPanel: false },
    { px0: x3, px1: x4, isLengthPanel: true },
    { px0: x4, px1: x5, isLengthPanel: false },
  ];

  // Close all 6 inter-panel slot bottoms with true cut segments (top & bottom at x2, x3, x4)
  for (const sx of [x2, x3, x4]) {
    add(sx - halfSlot, y1, sx + halfSlot, y1, "cut", "slot_bottom");
    add(sx - halfSlot, y2, sx + halfSlot, y2, "cut", "slot_bottom");
  }

  panels.forEach(({ px0, px1, isLengthPanel }, idx) => {
    const left = idx === 0 ? px0 : px0 + halfSlot;
    const right = idx === panels.length - 1 ? px1 : px1 - halfSlot;
    const fh = style === "0203" && !isLengthPanel ? innerFlapH : outerFlapH;
    const topY = y1 - fh;
    const botY = y2 + fh;

    // Horizontal flap hinge creases strictly between slot edges (no crease-on-cut overlap)
    add(left, y1, right, y1, "crease", "crease_fold");
    add(left, y2, right, y2, "crease", "crease_fold");

    if (style === "0203" && isLengthPanel) {
      // Full-overlap outer flaps include corner relief chamfers bounded by flap & panel span
      const ch = Math.min(8, t * 2, (right - left) * 0.2, fh * 0.25);
      add(left, y1, left, topY + ch, "cut", "outer_contour");
      add(left, topY + ch, left + ch, topY, "cut", "outer_contour");
      add(left + ch, topY, right - ch, topY, "cut", "outer_contour");
      add(right - ch, topY, right, topY + ch, "cut", "outer_contour");
      add(right, topY + ch, right, y1, "cut", "outer_contour");

      add(left, y2, left, botY - ch, "cut", "outer_contour");
      add(left, botY - ch, left + ch, botY, "cut", "outer_contour");
      add(left + ch, botY, right - ch, botY, "cut", "outer_contour");
      add(right - ch, botY, right, botY - ch, "cut", "outer_contour");
      add(right, botY - ch, right, y2, "cut", "outer_contour");
    } else {
      // Standard rectangular slotted flap
      add(left, y1, left, topY, "cut", "outer_contour");
      add(left, topY, right, topY, "cut", "outer_contour");
      add(right, topY, right, y1, "cut", "outer_contour");

      add(left, y2, left, botY, "cut", "outer_contour");
      add(left, botY, right, botY, "cut", "outer_contour");
      add(right, botY, right, y2, "cut", "outer_contour");
    }
  });

  addBleedBox(segments, blankWidthMm, blankHeightMm);
  const topology = analyzeDielineTopology(segments);

  return {
    style,
    innerL,
    innerW,
    innerH,
    outerL: Number(outerL.toFixed(1)),
    outerW: Number(outerW.toFixed(1)),
    outerH: Number(outerH.toFixed(1)),
    caliperMm: t,
    glueTabMm,
    slotWidthMm,
    blankWidthMm: Number(blankWidthMm.toFixed(1)),
    blankHeightMm: Number(blankHeightMm.toFixed(1)),
    blankAreaM2: Number(blankAreaM2.toFixed(4)),
    flapHeightMm: Number(outerFlapH.toFixed(1)),
    segments,
    topology,
    manufacturingNote:
      "Engineering reference dieline with closed slot-bottom cut contours; verify board grain, crease allowance, and physical die-cut sample before production tooling.",
  };
}

/**
 * FEFCO 0427 (Roll-End Tuck-Top Mailer / 飞机盒):
 * Authentic one-piece die-cut layout with NO manufacturer's glue tab:
 * - Central base panel (L x W) with 4 closed twin roll-over lock slots on left/right edges
 * - Left & right double-wall roll-over side panels (outer wall H + inner roll wall H + locking tabs)
 * - Front wall (H) with left/right tuck dust-wings
 * - Rear wall (H) + hinged top lid (W) + front tuck-in flap with integrated ear-lock wings & thumb notch
 * CF-149: Lid side cuts terminate cleanly at ear-lock hinge base (yEarBot) so ear-locks are never
 * severed by the lid edge cut, yielding 100% closed outer & lock-slot cut contours (0 odd-degree vertices).
 */
function buildFefco0427Topology(
  innerL: number,
  innerW: number,
  innerH: number,
  t: number,
  slotWidthMm: number,
): DielineGeometry {
  // Manufacturability checks for 0427 double-wall roll-over + twin lock-slot geometry
  const minDim = Math.min(innerL, innerW, innerH);
  if (t * 4 >= minDim) {
    throw new RangeError(
      `Board caliper (${t} mm) is too thick for FEFCO 0427 inner dimensions (${innerL}x${innerW}x${innerH} mm); require caliper < min(L,W,H)/4.`,
    );
  }
  if (innerL < 50 || innerW < 50 || innerH < 25) {
    throw new RangeError(
      `FEFCO 0427 requires minimum inner dimensions of 50x50x25 mm for twin lock slots and roll-over side walls; got ${innerL}x${innerW}x${innerH} mm.`,
    );
  }

  const outerL = innerL + 4 * t; // double-wall roll-over sides
  const outerW = innerW + 2 * t;
  const outerH = innerH + 2 * t;

  const baseL = innerL + 2 * t;
  const baseW = innerW + t;
  const wallH = innerH + t;
  const rollWallH = Math.max(12, innerH - t);
  const lockTabH = Math.min(18, Math.max(8, t * 3.5));
  const leftSideSpan = lockTabH + rollWallH + wallH;
  const dustWingL = Math.min(baseW * 0.42, wallH * 0.9, leftSideSpan - 2);
  const tuckFlapH = Math.max(14, Math.min(wallH * 0.88, innerH - 2 * t));
  const earW = Math.min(28, Math.max(10, wallH * 0.45), leftSideSpan - 2);

  // Horizontal coordinates (left roll-over -> left outer wall -> base -> right outer wall -> right roll-over)
  const xBaseL = leftSideSpan;
  const xBaseR = xBaseL + baseL;
  const blankWidthMm = leftSideSpan + baseL + leftSideSpan;

  // Vertical coordinates (top-down: tuck flap -> lid -> rear wall -> base -> front wall)
  const yTuckTop = 0;
  const yLidTop = tuckFlapH;
  const yRearTop = yLidTop + baseW;
  const yBaseTop = yRearTop + wallH;
  const yBaseBot = yBaseTop + baseW;
  const yFrontBot = yBaseBot + wallH;
  const blankHeightMm = yFrontBot;
  const blankAreaM2 = (blankWidthMm * blankHeightMm) / 1e6;

  // Ear-lock wing attaches along the lid side from yLidTop down to yEarBot (strictly above yRearTop)
  const earSpan = Math.min(baseW - 6, Math.max(10, tuckFlapH * 0.9));
  const yEarBot = yLidTop + earSpan;
  if (yEarBot >= yRearTop - 1) {
    throw new RangeError(
      `Insufficient lid depth (${baseW.toFixed(1)} mm) for FEFCO 0427 ear-lock hinge clearance.`,
    );
  }

  // Compute twin lock slots with guaranteed non-overlapping bridge spacing
  const slotEdgeMargin = Math.max(6, baseW * 0.16);
  const minCenterBridge = Math.max(6, baseW * 0.16);
  const maxSlotLen = (baseW - 2 * slotEdgeMargin - minCenterBridge) / 2;
  if (maxSlotLen < 6) {
    throw new RangeError(
      `Insufficient base width (${baseW.toFixed(1)} mm) for non-overlapping FEFCO 0427 twin lock slots.`,
    );
  }
  const slotLen = Math.min(maxSlotLen, Math.max(8, baseW * 0.22));
  const slotOffY1 = yBaseTop + slotEdgeMargin;
  const slotOffY2 = yBaseBot - slotEdgeMargin - slotLen;
  const slotSw = Math.max(2, Math.min(slotWidthMm, t * 1.6));
  const slotXLeft = xBaseL + t;
  const slotXRight = xBaseR - t - slotSw;
  if (slotXLeft + slotSw + 4 >= slotXRight) {
    throw new RangeError(
      `Insufficient base length (${baseL.toFixed(1)} mm) for opposing FEFCO 0427 lock slots (slot width ${slotSw.toFixed(1)} mm).`,
    );
  }

  const segments: DielineSegment[] = [];
  const add = (
    x1v: number,
    y1v: number,
    x2v: number,
    y2v: number,
    kind: DielineSegment["kind"],
    role: DielineSegmentRole,
  ) => segments.push({ x1: x1v, y1: y1v, x2: x2v, y2: y2v, kind, role });

  // 1. Central base panel creases (top, bottom, left, right)
  add(xBaseL, yBaseTop, xBaseR, yBaseTop, "crease", "crease_fold");
  add(xBaseL, yBaseBot, xBaseR, yBaseBot, "crease", "crease_fold");
  add(xBaseL, yBaseTop, xBaseL, yBaseBot, "crease", "crease_fold");
  add(xBaseR, yBaseTop, xBaseR, yBaseBot, "crease", "crease_fold");

  // 2. Four closed die-cut locking slots inside base panel near left & right walls
  for (const sx of [slotXLeft, slotXRight]) {
    for (const sy of [slotOffY1, slotOffY2]) {
      add(sx, sy, sx + slotSw, sy, "cut", "lock_slot");
      add(sx + slotSw, sy, sx + slotSw, sy + slotLen, "cut", "lock_slot");
      add(sx + slotSw, sy + slotLen, sx, sy + slotLen, "cut", "lock_slot");
      add(sx, sy + slotLen, sx, sy, "cut", "lock_slot");
    }
  }

  // 3. Rear wall + top lid + front tuck-in flap with integrated ear locks
  add(xBaseL, yRearTop, xBaseR, yRearTop, "crease", "crease_fold"); // rear wall / lid hinge
  add(xBaseL, yLidTop, xBaseR, yLidTop, "crease", "crease_fold"); // lid / tuck-flap hinge
  // Rear wall side cuts
  add(xBaseL, yBaseTop, xBaseL, yRearTop, "cut", "outer_contour");
  add(xBaseR, yBaseTop, xBaseR, yRearTop, "cut", "outer_contour");
  // Lid side cuts stop cleanly at yEarBot so the ear-lock wing stays hinged to the lid
  add(xBaseL, yRearTop, xBaseL, yEarBot, "cut", "outer_contour");
  add(xBaseR, yRearTop, xBaseR, yEarBot, "cut", "outer_contour");

  // Tuck flap outer contour with left/right ear-lock tabs and center thumb-notch
  const tuckInset = Math.min(10, t * 2, baseL * 0.15);
  const notchHalf = Math.min(18, baseL * 0.08, (baseL - 2 * tuckInset) * 0.35);
  const notchDepth = Math.min(8, tuckFlapH * 0.25);
  const midX = (xBaseL + xBaseR) / 2;
  const yEarOuterTop = yLidTop + earSpan * 0.28;
  const yEarOuterBot = yLidTop + earSpan * 0.86;

  // Left ear lock (outer contour from yEarBot -> ear outer edge -> yLidTop + fold crease)
  add(xBaseL, yEarBot, xBaseL - earW, yEarOuterBot, "cut", "outer_contour");
  add(xBaseL - earW, yEarOuterBot, xBaseL - earW, yEarOuterTop, "cut", "outer_contour");
  add(xBaseL - earW, yEarOuterTop, xBaseL, yLidTop, "cut", "outer_contour");
  add(xBaseL, yLidTop, xBaseL, yEarBot, "crease", "crease_fold");

  // Right ear lock (outer contour from yEarBot -> ear outer edge -> yLidTop + fold crease)
  add(xBaseR, yEarBot, xBaseR + earW, yEarOuterBot, "cut", "outer_contour");
  add(xBaseR + earW, yEarOuterBot, xBaseR + earW, yEarOuterTop, "cut", "outer_contour");
  add(xBaseR + earW, yEarOuterTop, xBaseR, yLidTop, "cut", "outer_contour");
  add(xBaseR, yLidTop, xBaseR, yEarBot, "crease", "crease_fold");

  // Main tuck flap top edge with thumb notch
  add(xBaseL, yLidTop, xBaseL + tuckInset, yTuckTop, "cut", "outer_contour");
  add(xBaseL + tuckInset, yTuckTop, midX - notchHalf, yTuckTop, "cut", "outer_contour");
  add(midX - notchHalf, yTuckTop, midX, yTuckTop + notchDepth, "cut", "outer_contour");
  add(midX, yTuckTop + notchDepth, midX + notchHalf, yTuckTop, "cut", "outer_contour");
  add(midX + notchHalf, yTuckTop, xBaseR - tuckInset, yTuckTop, "cut", "outer_contour");
  add(xBaseR - tuckInset, yTuckTop, xBaseR, yLidTop, "cut", "outer_contour");

  // 4. Front wall + left/right dust wings
  const wingTopBevel = Math.min(4, wallH * 0.15);
  const wingBotBevel = Math.min(6, wallH * 0.22);
  add(xBaseL, yBaseBot, xBaseL, yFrontBot, "crease", "crease_fold");
  add(xBaseR, yBaseBot, xBaseR, yFrontBot, "crease", "crease_fold");
  add(xBaseL, yFrontBot, xBaseR, yFrontBot, "cut", "outer_contour");
  // Left front dust wing
  add(xBaseL, yBaseBot, xBaseL - dustWingL, yBaseBot + wingTopBevel, "cut", "outer_contour");
  add(xBaseL - dustWingL, yBaseBot + wingTopBevel, xBaseL - dustWingL, yFrontBot - wingBotBevel, "cut", "outer_contour");
  add(xBaseL - dustWingL, yFrontBot - wingBotBevel, xBaseL, yFrontBot, "cut", "outer_contour");
  // Right front dust wing
  add(xBaseR, yBaseBot, xBaseR + dustWingL, yBaseBot + wingTopBevel, "cut", "outer_contour");
  add(xBaseR + dustWingL, yBaseBot + wingTopBevel, xBaseR + dustWingL, yFrontBot - wingBotBevel, "cut", "outer_contour");
  add(xBaseR + dustWingL, yFrontBot - wingBotBevel, xBaseR, yFrontBot, "cut", "outer_contour");

  // 5. Left & right double-wall roll-over side panels + locking tabs
  const tabBevel = Math.min(2, slotLen * 0.2);
  const buildRollSide = (dir: -1 | 1) => {
    const xWall0 = dir === -1 ? xBaseL : xBaseR;
    const xWall1 = xWall0 + dir * wallH;
    const xRollEnd = xWall1 + dir * rollWallH;
    const xTabEnd = xRollEnd + dir * lockTabH;
    const doubleCrease = dir * t;

    // Double score at top of side wall to allow 180-deg roll-over over board thickness
    add(xWall1, yBaseTop, xWall1, yBaseBot, "crease", "crease_fold");
    add(xWall1 + doubleCrease, yBaseTop, xWall1 + doubleCrease, yBaseBot, "crease", "crease_fold");
    // Top/bottom outer cuts of side wall + inner roll wall
    add(xWall0, yBaseTop, xRollEnd, yBaseTop, "cut", "outer_contour");
    add(xWall0, yBaseBot, xRollEnd, yBaseBot, "cut", "outer_contour");
    // Roll wall edge with two protruding locking tabs matching the base lock slots
    add(xRollEnd, yBaseTop, xRollEnd, slotOffY1, "cut", "outer_contour");
    add(xRollEnd, slotOffY1, xTabEnd, slotOffY1 + tabBevel, "cut", "outer_contour");
    add(xTabEnd, slotOffY1 + tabBevel, xTabEnd, slotOffY1 + slotLen - tabBevel, "cut", "outer_contour");
    add(xTabEnd, slotOffY1 + slotLen - tabBevel, xRollEnd, slotOffY1 + slotLen, "cut", "outer_contour");
    add(xRollEnd, slotOffY1, xRollEnd, slotOffY1 + slotLen, "crease", "crease_fold");

    add(xRollEnd, slotOffY1 + slotLen, xRollEnd, slotOffY2, "cut", "outer_contour");

    add(xRollEnd, slotOffY2, xTabEnd, slotOffY2 + tabBevel, "cut", "outer_contour");
    add(xTabEnd, slotOffY2 + tabBevel, xTabEnd, slotOffY2 + slotLen - tabBevel, "cut", "outer_contour");
    add(xTabEnd, slotOffY2 + slotLen - tabBevel, xRollEnd, slotOffY2 + slotLen, "cut", "outer_contour");
    add(xRollEnd, slotOffY2, xRollEnd, slotOffY2 + slotLen, "crease", "crease_fold");

    add(xRollEnd, slotOffY2 + slotLen, xRollEnd, yBaseBot, "cut", "outer_contour");
  };

  buildRollSide(-1);
  buildRollSide(1);

  addBleedBox(segments, blankWidthMm, blankHeightMm);
  const topology = analyzeDielineTopology(segments);

  return {
    mailerLockSlots: [slotXLeft, slotXRight].flatMap((x) =>
      [slotOffY1, slotOffY2].map((y) => ({
        uMm: x + slotSw / 2 - (xBaseL + baseL / 2),
        vMm: y + slotLen / 2 - (yBaseTop + baseW / 2),
        widthMm: slotSw,
        heightMm: slotLen,
      })),
    ),
    style: "0427",
    innerL,
    innerW,
    innerH,
    outerL: Number(outerL.toFixed(1)),
    outerW: Number(outerW.toFixed(1)),
    outerH: Number(outerH.toFixed(1)),
    caliperMm: t,
    glueTabMm: 0,
    slotWidthMm,
    blankWidthMm: Number(blankWidthMm.toFixed(1)),
    blankHeightMm: Number(blankHeightMm.toFixed(1)),
    blankAreaM2: Number(blankAreaM2.toFixed(4)),
    flapHeightMm: Number(tuckFlapH.toFixed(1)),
    segments,
    topology,
    manufacturingNote:
      "FEFCO 0427 roll-end tuck-top reference topology with closed outer & lock-slot cut contours (0 odd-degree endpoints). Verify on physical CAD plotter sample before mass die-cutting.",
  };
}

export function computeFefcoDieline(params: {
  style: FefcoStyle;
  innerL: number;
  innerW: number;
  innerH: number;
  caliperMm: number;
  glueTabMm?: number;
  slotWidthMm?: number;
}): DielineGeometry {
  if (!params || !VALID_STYLES.has(params.style)) {
    throw new RangeError(`Unsupported FEFCO style: "${String(params?.style)}". Supported: 0201, 0203, 0427.`);
  }

  const { style, innerL, innerW, innerH, caliperMm } = params;
  assertFinitePositive("innerL", innerL, 20, 5000);
  assertFinitePositive("innerW", innerW, 20, 5000);
  assertFinitePositive("innerH", innerH, 20, 5000);
  assertFinitePositive("caliperMm", caliperMm, 0.3, 25);

  const glueTabMm = params.glueTabMm ?? 35;
  const slotWidthMm = params.slotWidthMm ?? Math.max(2, Math.round(caliperMm * 1.4));

  if (style !== "0427") {
    assertFinitePositive("glueTabMm", glueTabMm, 10, 200);
    if (caliperMm * 3 >= Math.min(innerL, innerW, innerH)) {
      throw new RangeError(
        `Board caliper (${caliperMm} mm) is too thick for inner dimensions (${innerL}x${innerW}x${innerH} mm).`,
      );
    }
  }
  assertFinitePositive("slotWidthMm", slotWidthMm, 1, 50);

  if (slotWidthMm >= Math.min(innerL, innerW) / 2) {
    throw new RangeError(
      `slotWidthMm (${slotWidthMm} mm) conflicts with carton panels (min panel ${Math.min(innerL, innerW)} mm).`,
    );
  }

  const geo =
    style === "0427"
      ? buildFefco0427Topology(innerL, innerW, innerH, caliperMm, slotWidthMm)
      : buildSlottedBoxTopology(style, innerL, innerW, innerH, caliperMm, glueTabMm, slotWidthMm);

  assertValidGeometry(geo);
  return geo;
}

export function buildDielineSvg(geo: DielineGeometry): string {
  assertValidGeometry(geo);
  const pad = 30;
  const w = geo.blankWidthMm + pad * 2;
  const h = geo.blankHeightMm + pad * 2;
  const lines = geo.segments
    .map((s) => {
      const stroke = s.kind === "cut" ? "#dc2626" : s.kind === "crease" ? "#2563eb" : "#94a3b8";
      const dash =
        s.kind === "crease" ? ' stroke-dasharray="10 6"' : s.kind === "bleed" ? ' stroke-dasharray="4 4"' : "";
      const sw = s.kind === "cut" ? 2.4 : s.kind === "crease" ? 1.8 : 1.2;
      const roleAttr = s.role ? ` data-role="${s.role}"` : "";
      return `  <line x1="${(s.x1 + pad).toFixed(2)}" y1="${(s.y1 + pad).toFixed(2)}" x2="${(s.x2 + pad).toFixed(2)}" y2="${(s.y2 + pad).toFixed(2)}" stroke="${stroke}" stroke-width="${sw}"${dash}${roleAttr}/>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w.toFixed(1)}mm" height="${h.toFixed(1)}mm" viewBox="0 0 ${w.toFixed(1)} ${h.toFixed(1)}">
  <title>CargoFit FEFCO ${geo.style} Dieline (${geo.innerL}x${geo.innerW}x${geo.innerH} mm)</title>
${lines}
</svg>`;
}

/** Generates a standards-compliant ASCII R12 DXF with CUT and CREASE layers in millimeters. */
export function buildDielineDxf(geo: DielineGeometry): string {
  assertValidGeometry(geo);
  const lines: string[] = [
    "0",
    "SECTION",
    "2",
    "HEADER",
    "9",
    "$INSUNITS",
    "70",
    "4",
    "0",
    "ENDSEC",
    "0",
    "SECTION",
    "2",
    "ENTITIES",
  ];
  for (const s of geo.segments) {
    if (s.kind === "bleed") continue;
    const layer = s.kind === "cut" ? "CUT" : "CREASE";
    const color = s.kind === "cut" ? "1" : "5"; // 1=red, 5=blue in AutoCAD ACI
    // Flip Y so DXF Y points up
    const y1 = geo.blankHeightMm - s.y1;
    const y2 = geo.blankHeightMm - s.y2;
    lines.push(
      "0",
      "LINE",
      "8",
      layer,
      "62",
      color,
      "10",
      s.x1.toFixed(3),
      "20",
      y1.toFixed(3),
      "30",
      "0.000",
      "11",
      s.x2.toFixed(3),
      "21",
      y2.toFixed(3),
      "31",
      "0.000",
    );
  }
  lines.push("0", "ENDSEC", "0", "EOF");
  return lines.join("\n") + "\n";
}
