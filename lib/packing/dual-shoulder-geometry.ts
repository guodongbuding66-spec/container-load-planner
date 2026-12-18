/**
 * Two split support decks and three short-carton bands, generated from order dimensions alone.
 * This is a narrow constructive family, not a general solver or a release decision.
 * The production caller remains responsible for exact source validation and transport/release gates.
 */

export interface Shape {
  /** Original product array index, independent of the inferred role order. */
  t: number;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
}

export interface ProductShape {
  id?: string;
  length: number;
  width: number;
  height: number;
  quantity: number;
  cargoShape?: string;
  solidModel?: unknown;
  rotationPolicy?: string;
  allowedOrientations?: readonly string[];
  stackable?: boolean;
  bottomOnly?: boolean;
  autoQuantity?: boolean;
  nestingDeltaHeightMm?: number;
  protectionGap?: number;
}

export interface Inputs {
  length: number;
  width: number;
  height: number;
  doorWidth: number;
  doorHeight: number;
  clearance: number;
  loadingAccess?: string;
  products: readonly ProductShape[];
}

export interface Column {
  b: number;
  d: number;
  f: number;
}

export interface State {
  col: Column[][];
  py: number[][];
  px: number[][];
  sig: number[];
  longConfig: number[];
  longOrder: number[][];
  longAT: number[];
  longAX: number[];
  longY: number[];
  offset: number[];
  kx: number;
  osh: number[];
  anchor: number;
  xSlide: number;
  kl: number;
}

export interface DualShoulderContext {
  seed(family?: number): State;
  build(s: State): Shape[] | undefined;
  mutate(s: State, ri: (exclusiveLimit: number) => number): void;
  clone(s: State): State;
  readonly physical: Readonly<{ left: number; right: number; head: number; door: number }>;
}

type Indexed = ProductShape & { index: number };
type Footprint = { x0: number; x1: number; y0: number; y1: number; row: number };

// These constants are search granularity and clearance goals, not saved coordinates.
const COLUMNS = 4;
const SIDE_TARGET = 290;
const MAX_BOXES = 1600;
const MAX_DIMENSION_MM = 100_000;
const intBetween = (n: number, a: number, b: number) =>
  Number.isSafeInteger(n) && n >= a && n <= b;
const div = (value: number, denominator: number) => Math.trunc(value / denominator);
const share = (room: number, proportion: number) => div(room * proportion, 20);
const ceilDiv = (x: number, y: number) => Math.ceil(x / y);
const sequence = (length: number, value: number) => Array.from({ length }, () => value);
const makeColumn = (b = 0, d = 0, f = 0): Column => ({ b, d, f });

function shapeCmp(a: Indexed, b: Indexed) {
  return a.length - b.length || a.width - b.width || a.height - b.height || a.quantity - b.quantity;
}

/** Long/short role inference uses only input geometry and stock, never the SKU string. */
function roles(rows: readonly Indexed[]): readonly Indexed[] | undefined {
  const ordered = [...rows].sort(shapeCmp);
  // Identical dimension triples are ambiguous without a business mapping of product roles.
  if (ordered.some((r, i) => i > 0 && r.length === ordered[i - 1].length &&
      r.width === ordered[i - 1].width && r.height === ordered[i - 1].height)) return;
  const pairs = ordered.flatMap((f, i) => ordered.slice(i + 1)
    .filter(g => f.length < g.length && f.width === g.width && f.height === g.height)
    .map(g => ({ f, g })));
  pairs.sort((a, b) => b.f.width - a.f.width || shapeCmp(a.f, b.f) || shapeCmp(a.g, b.g));
  const pair = pairs[0];
  if (!pair) return;
  const { f, g } = pair;
  const rest = ordered.filter(row => row !== f && row !== g);
  const [b, d] = rest.slice(0, 2).sort((lhs, rhs) => rhs.height - lhs.height || shapeCmp(lhs, rhs));
  const [a, e, c] = rest.slice(2).sort((lhs, rhs) => lhs.height - rhs.height || shapeCmp(lhs, rhs));
  if (!a || !b || !c || !d || !e) return;
  return [a, b, c, d, e, f, g];
}

function orientationAllowed(row: Indexed, swap: boolean) {
  if (swap && row.rotationPolicy === "fixed") return false;
  if (row.rotationPolicy && !["fixed", "upright", "any"].includes(row.rotationPolicy)) return false;
  return !row.allowedOrientations?.length ||
    row.allowedOrientations.includes(swap ? "WLH" : "LWH");
}

function clone(s: State): State {
  return {
    ...s,
    col: s.col.map(row => row.map(column => ({ ...column }))),
    py: s.py.map(row => [...row]), px: s.px.map(row => [...row]),
    sig: [...s.sig], longConfig: [...s.longConfig], longOrder: s.longOrder.map(row => [...row]),
    longAT: [...s.longAT], longAX: [...s.longAX], longY: [...s.longY], offset: [...s.offset], osh: [...s.osh],
  };
}

/** Modifies exactly one neighborhood operation following the prototype's random draw order. */
function mutate(s: State, ri: (n: number) => number) {
  const op = ri(54), row = ri(4), col = ri(4), side = ri(2), otherRow = ri(4), otherCol = ri(4);
  if (op < 15) {
    const prop = (["b", "d", "f"] as const)[ri(3)], count = ri(5) ? 1 : 2;
    const from = s.col[row][col], to = s.col[otherRow][otherCol];
    if (from[prop] >= count) { from[prop] -= count; to[prop] += count; }
  } else if (op < 20) {
    [s.col[row][col], s.col[otherRow][otherCol]] = [s.col[otherRow][otherCol], s.col[row][col]];
  } else if (op < 24) {
    [s.col[row][col], s.col[row][otherCol]] = [s.col[row][otherCol], s.col[row][col]];
  } else if (op < 27) {
    const draw = ri(6); s.py[row][col] = draw < 4 ? draw * 5 : ri(21);
  } else if (op < 29) {
    const draw = ri(6); s.px[row][col] = draw < 4 ? draw * 5 : ri(21);
  } else if (op < 33) {
    // C++17 assignment evaluates the value before the randomized index.
    const value = ri(21); s.offset[ri(5)] = value;
  } else if (op < 37) {
    const key = ri(5);
    s.offset[key] = Math.min(20, Math.max(0, s.offset[key] + (ri(2) ? 1 : -1)));
  } else if (op < 39) {
    const value = ri(21); s.sig[ri(3)] = value;
  } else if (op === 39) {
    s.sig[ri(2) + 3] ^= 1;
  } else if (op === 40) {
    s.kx = ri(11);
  } else if (op < 43) {
    s.osh[side] = ri(3) ? 10 * ri(5) : ri(41);
    s.anchor = ri(21);
  } else if (op === 43) {
    s.kl = 1 + ri(2);
  } else if (op === 44) {
    // Intentional no-op. Keep the two exact-stock A/E sections intact.
  } else if (op < 48) {
    const a = ri(4), b = ri(4);
    [s.longOrder[side][a], s.longOrder[side][b]] = [s.longOrder[side][b], s.longOrder[side][a]];
  } else if (op === 48) {
    s.longAT[side] = ri(3);
  } else if (op === 49) {
    s.longAX[side] = ri(3);
  } else if (op === 50) {
    s.longY[side] = ri(21);
  } else if (op === 51) {
    s.xSlide = ri(41) - 20;
  } else if (op === 52) {
    const swing = 10 * ri(3);
    for (let i = 0; i < 4; i++) s.offset[i] = swing;
  }
}

const bounded = (a: readonly number[], length: number, max: number) =>
  a.length === length && a.every(v => intBetween(v, 0, max));

/** Return null outside the rectangular, closed, fully supported constructive family. */
export function setupDualShoulder(input: Inputs): DualShoulderContext | null {
  if (input.products.length !== 7 || (input.loadingAccess && input.loadingAccess !== "rear")) return null;
  const { length, width, height, doorWidth, doorHeight, clearance } = input;
  if (![length, width, height, doorWidth, doorHeight].every(d => intBetween(d, 1, MAX_DIMENSION_MM)) ||
      !intBetween(clearance, 0, 1_000) || doorWidth > width || doorHeight > height) return null;
  const rows: Indexed[] = input.products.map((p, index) => ({ ...p, index }));
  if (rows.some(p => ![p.length, p.width, p.height].every(d => intBetween(d, 1, MAX_DIMENSION_MM)) ||
      !intBetween(p.quantity, 1, MAX_BOXES) || p.length <= p.width || p.stackable === false ||
      p.bottomOnly || p.autoQuantity || p.nestingDeltaHeightMm || p.protectionGap ||
      (p.cargoShape && p.cargoShape !== "box") || p.solidModel)) return null;
  const total = rows.reduce((n, p) => n + p.quantity, 0);
  if (total > MAX_BOXES) return null;
  const matchedRoles = roles(rows);
  if (!matchedRoles || matchedRoles.some((p, i) => !orientationAllowed(p, i === 6))) return null;
  const role = matchedRoles;
  const [A, B, C, D, E, F, G] = role;
  const uL = length - 2 * clearance;
  const idealW = Math.min(width - 2 * clearance, doorWidth - 2 * clearance);
  // With an odd offset, use the largest integral interval inside the exact door envelope.
  const doorStart = (width - doorWidth) / 2;
  const floorDoor = Math.ceil(doorStart);
  const uW = Math.floor(doorStart + idealW) - floorDoor;
  const uH = Math.min(height, doorHeight) - clearance;
  const physical = Object.freeze({ left: -clearance, right: width - clearance,
    head: -clearance, door: length - clearance });
  if (uL <= 0 || uW <= 0 || uH <= 0) return null;

  const deckDepth = 2 * G.width, deckWide = G.length + F.width;
  if (F.height !== G.height || G.quantity % 2 || F.length > deckDepth || !fitsOneFootprint(B, F) || !fitsOneFootprint(D, F) ||
      deckWide > uW || A.width > E.width || A.length > E.length) return null;
  const gPair = G.quantity / 2;
  const colsA = div(uW, A.width), colsE = div(uW, E.width), colsB = div(uW, B.width), colsD = div(deckWide, D.width);
  if ([colsA, colsE, colsB, colsD].some(n => n !== COLUMNS) ||
      A.quantity % colsA !== E.quantity % colsE || F.quantity < gPair) return null;
  let nC = 0;
  for (let k = Math.min(div(uW, C.width), C.quantity); k >= 1; k--) {
    if (C.quantity % k === 0 && (C.quantity / k) * C.height <= uH && uW - k * C.width < 600) {
      nC = k; break;
    }
  }
  if (!nC) return null;
  const levelsC = C.quantity / nC, spanC = nC * C.width, spanE = colsE * E.width, peakC = levelsC * C.height;
  const xC = 2 * clearance, xA = xC + C.length, xE = xA + E.length, xH = xE + E.length;
  const xL = uL - deckDepth - div(Math.max(0, deckDepth - F.length), 4);
  const zoneShort = xH + deckDepth;
  const nDnear = Math.max(1, ceilDiv(peakC - (gPair - div(gPair, 3)) * G.height, D.height));
  const yC = physical.right - SIDE_TARGET - spanC + 2;
  if (xL <= zoneShort || nDnear * colsD >= D.quantity || floorDoor > yC) return null;

  const colWidth = (v: Column) => v.f ? F.width : v.b ? B.width : v.d ? D.width : 0;
  const colLength = (v: Column) => v.f ? F.length : v.d ? D.length : v.b ? B.length : 0;
  const colHeight = (v: Column) => v.b * B.height + v.d * D.height + v.f * F.height;

  function seed(_family = 0): State {
    void _family;
    const bTall = ceilDiv(peakC, B.height), dTall = ceilDiv(peakC, D.height), bPlain = div(peakC, B.height);
    const bHead = 1;
    const fMid = ceilDiv(peakC - bHead * B.height, F.height) + 1;
    const tailB = B.quantity - 3 * bTall - bHead - 4 * bPlain;
    const tailD = D.quantity - nDnear * colsD - 4 * dTall;
    const tailF = F.quantity - gPair - fMid;
    const headTailF = div(tailF, 3);
    return {
      col: [
        [makeColumn(bTall), makeColumn(bTall), makeColumn(bTall), makeColumn(0, dTall)],
        [makeColumn(bHead, 0, fMid), makeColumn(0, dTall), makeColumn(0, dTall), makeColumn(0, dTall)],
        [makeColumn(bPlain), makeColumn(bPlain), makeColumn(bPlain), makeColumn(bPlain)],
        [makeColumn(div(tailB, 2), 0, headTailF), makeColumn(tailB - div(tailB, 2), 0, headTailF),
          makeColumn(0, tailD, tailF - 2 * headTailF), makeColumn()],
      ],
      py: Array.from({ length: 4 }, () => sequence(4, 20)),
      px: Array.from({ length: 4 }, () => sequence(4, 0)),
      sig: sequence(5, 0), offset: sequence(5, 20), longConfig: [4, 4],
      longOrder: [[0, 1, 2, 3], [0, 1, 2, 3]], longAT: [1, 1], longAX: [1, 1], longY: [20, 20],
      anchor: 10, kx: 0, kl: 1, osh: [0, 0], xSlide: 13,
    };
  }

  function build(s: State): Shape[] | undefined {
    if (s.col.length !== 4 || s.col.some(r => r.length !== 4) ||
        s.px.length !== 4 || s.py.length !== 4 ||
        s.px.some(r => !bounded(r, 4, 20)) || s.py.some(r => !bounded(r, 4, 20)) ||
        !bounded(s.offset, 5, 20) || !bounded(s.sig.slice(0, 3), 3, 20) ||
        !bounded(s.sig.slice(3), 2, 1) || !bounded(s.longY, 2, 20) ||
        !bounded(s.longAX, 2, 2) || s.longOrder.length !== 2 ||
        s.longOrder.some(r => !bounded(r, 4, 3)) || !bounded(s.osh, 2, 40) ||
        !intBetween(s.anchor, 0, 20) || !intBetween(s.xSlide, -20, 20) ||
        !intBetween(s.kx, 0, 10) || !intBetween(s.kl, 1, 2)) return;
    const want = [B.quantity, D.quantity - nDnear * colsD, F.quantity - gPair];
    const fT = div(gPair, 3) + 1 - s.kl, hT = gPair - fT;
    const nearH = hT * G.height, farH = fT * G.height;
    if (fT < 2 || hT < 1 || nearH >= uH) return;
    const widths: number[] = [], lengths: number[] = [];
    for (let r = 0; r < 4; r++) {
      let width = 0, length = 0, count = 0;
      for (const t of s.col[r]) {
        if (!bounded([t.b, t.d, t.f], 3, MAX_BOXES) || (t.b > 0 && t.d > 0)) return;
        const w = colWidth(t);
        if (!w) continue;
        width += w; length = Math.max(length, colLength(t)); count++;
        const high = colHeight(t) + (r === 3 ? farH : 0);
        if (high > uH || high < div(peakC * 3, 4) - 5) return;
        want[0] -= t.b; want[1] -= t.d; want[2] -= t.f;
      }
      if (width > (r === 3 ? deckWide : uW) || width < uW - 2 * SIDE_TARGET || count < 3) return;
      widths.push(width); lengths.push(length);
    }
    if (want.some(Boolean)) return;
    const sum = lengths[0] + lengths[1] + lengths[2], room = xL - zoneShort;
    const slip = s.osh[0] + s.osh[1];
    if (sum - slip > room) return;
    let X = zoneShort + share(room - sum + slip, s.anchor);
    const cy = yC + s.xSlide;
    if (cy < floorDoor || cy + spanC > floorDoor + uW) return;
    const boxes: Shape[] = [], counts = sequence(7, 0), pieces: Footprint[] = [];
    let invalid = false;
    function add(j: number, count: number, x: number, y: number, z: number, swap = false) {
      if (!count || invalid) return;
      const p = role[j], dx = swap ? p.width : p.length, dy = swap ? p.length : p.width, dz = p.height;
      if (count < 0 || x < 0 || x + dx > uL || y < floorDoor || y + dy > floorDoor + uW ||
          z < 0 || z + dz * count > uH) { invalid = true; return; }
      counts[j] += count;
      for (let k = 0; k < count; k++) boxes.push({ t: p.index, x, y, z: z + k * dz, dx, dy, dz });
    }

    for (let j = 0; j < nC; j++) add(2, levelsC, xC, cy + C.width * j, 0);
    const aLow = div(A.quantity, colsA), aHigh = A.quantity % colsA;
    const eLow = div(E.quantity, colsE), eFeet = E.quantity % colsE;
    {
      const yy = floorDoor + share(uW - spanE, s.longY[0]);
      const mirror = s.longOrder[0][0] !== 0;
      const feetY = yy + (mirror ? (colsA - eFeet) * A.width : 0);
      for (let j = 0; j < eFeet; j++) add(4, 1, xA, feetY + E.width * j, 0);
      const firstY = yy + (mirror ? 0 : eFeet * (E.width - A.width));
      const aX = xA + div((E.length - A.length) * s.longAX[0], 2);
      // Allocate exact remainder to the lower supports first. For equal split this is the prototype.
      let freeTall = Math.min(aHigh, colsA - eFeet), feetTall = aHigh - freeTall;
      for (let j = 0; j < colsA; j++) {
        const mixed = mirror ? j >= colsA - eFeet : j < eFeet;
        const tall = mixed ? feetTall > 0 : freeTall > 0;
        if (tall) { if (mixed) feetTall--; else freeTall--; }
        add(0, aLow + Number(tall), aX, firstY + A.width * j, mixed ? E.height : 0);
      }
    }
    {
      const yy = floorDoor + share(uW - spanE, s.longY[1]);
      for (let j = 0; j < colsE; j++) add(4, eLow, xE, yy + E.width * j, 0);
    }

    const yh = floorDoor + share(uW - deckWide, s.offset[4]);
    const yl = floorDoor + share(uW - deckWide, s.offset[3]);
    const roofHiX = xH + div((deckDepth - F.length) * 7, 10);
    const roofLoX = xL + div((deckDepth - F.length) * s.kx, 10);
    for (let j = 0; j < 2; j++) add(6, hT, xH + G.width * j, yh + (s.sig[4] ? F.width : 0), 0, true);
    add(5, hT, roofHiX, yh + (s.sig[4] ? 0 : G.length), 0);
    for (let j = 0; j < colsD; j++) add(3, nDnear, roofHiX, yh + D.width * j, nearH);
    for (let j = 0; j < 2; j++) add(6, fT, xL + G.width * j, yl + (s.sig[3] ? F.width : 0), 0, true);
    add(5, fT, roofLoX, yl + (s.sig[3] ? 0 : G.length), 0);

    for (let r = 0; r < 4; r++) {
      let y = r === 3 ? yl + share(deckWide - widths[r], s.sig[2]) :
        floorDoor + share(uW - widths[r], s.offset[r]);
      const xx = r === 3 ? roofLoX : X, z = r === 3 ? farH : 0;
      for (let k = 0; k < 4; k++) {
        const t = s.col[r][k], w = colWidth(t), l = colLength(t);
        if (!w) continue;
        const bx = xx + (r < 3 ? share(lengths[r] - l, s.sig[r]) : 0);
        if (r < 3) {
          if (bx < zoneShort || bx + l > xL) return;
          pieces.push({ x0: bx, x1: bx + l, y0: y, y1: y + w, row: r });
        }
        add(5, t.f, bx, y, z);
        if (t.b || t.d) {
          const j = t.b ? 1 : 3, p = role[j];
          add(j, t.b + t.d, bx + share(l - p.length, s.px[r][k]),
            y + share(w - p.width, s.py[r][k]), z + t.f * F.height);
        }
        y += w;
      }
      if (r < 3) X += lengths[r] - (r < 2 ? s.osh[r] : 0);
    }
    for (let i = 0; i < pieces.length; i++) for (let j = 0; j < i; j++) {
      const a = pieces[i], b = pieces[j];
      if (a.row !== b.row && a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1) return;
    }
    if (invalid || counts.some((n, i) => n !== role[i].quantity) || boxes.length !== total) return;
    return boxes;
  }

  // Viable seed prerequisite avoids spending bounded production search budget on mismatched shapes.
  if (!build(seed())) return null;
  return { seed, build, mutate, clone, physical };
}

/** Same-sized or smaller cartons can sit on one of the F shelves. */
function fitsOneFootprint(upper: Indexed, lower: Indexed) {
  return upper.length <= lower.length && upper.width <= lower.width;
}

