import {getPracticalOrientations,requestedUprightCartons,restorePackingSnapshot} from "./engine";
import {auditAccess} from "./access";
import {continuousWalls} from "./mix-walls";
import {bearingLoads} from "./bearing";
import {createShoulderRanker} from "./dual-shoulder-search";
import {TRANSPORT_GAP_REVIEW_MM,TRANSPORT_WALL_VOID_REVIEW_MM} from "./transport-gaps";
import {availablePackingVolume} from "./site-exclusions";
import {reviewResultLayoutStrategy} from "./result-layout-options";
import {uldProfile} from "./uld-profile";
import type {PackingRequest,PlacedBox} from "./types";

type Layout=NonNullable<PackingRequest["loadingRules"]>["layout"];
const top = (b:PlacedBox) => b.z + b.dz;
const far = (b:PlacedBox) => b.x + b.dx;
// Transfer load towards the lighter support of a two-column bridge.
// Boxes that also lean on the adjacent strip stay put. The free boxes
// compensate for their share of the load, up to the available travel.
function alignCourses(boxes:PlacedBox[]) {
  const strips = new Map<number,PlacedBox[]>();
  for (const b of boxes) {
    let strip = strips.get(b.x);
    if (!strip) strips.set(b.x, strip = []);
    strip.push(b);
  }
  for (const [x, strip] of strips) {
    const base = strip.find((b) => !b.z && b.orientation === "WLH");
    if (!base) continue;
    const next = strips.get(far(base));
    if (!next?.some((b) => !b.z && b.productId === base.productId && b.y === base.y && b.dx === base.dx)) continue;
    const z = Math.max(...strip.filter((b) => b.productId === base.productId && b.y === base.y).map(top));
    const run = strip.filter((b) => b.z >= z);
    if (!run.length || run.some((b) => b.dx !== run[0].dx || b.dy !== run[0].dy) || run[0].dx <= base.dx) continue;
    const slack = base.dx * 2 - run[0].dx;
    if (slack <= 0 || slack >= base.dx) continue;
    let fixed = 0, movable = 0;
    const free:PlacedBox[] = [];
    for (const b of run) {
      const overlap = Math.max(0, Math.min(base.y + base.dy, b.y + b.dy) - Math.max(base.y, b.y));
      if (overlap === b.dy) {
        free.push(b);
        movable += b.weight;
      } else fixed += b.weight * overlap / b.dy;
    }
    if (!movable) continue;
    const shift = Math.min(slack, Math.round(slack * (movable + fixed) / (2 * movable)));
    for (const b of free) b.x = x + shift;
  }
}
// Try to move a short, free-standing end column onto identical earlier
// footprints. Leave the original available if any one move would fail.
function promoteTail(boxes:PlacedBox[], height:number) {
  const start = Math.max(...boxes.map((b) => b.x));
  const tail = boxes.filter((b) => b.x === start).sort((a, b) => b.z - a.z);
  if (!tail.length || tail.length > 8 || tail[tail.length-1].z !== 0 || tail.some((t) => t.productId !== tail[0].productId || t.y !== tail[0].y || t.dx !== tail[0].dx)) return;
  const copy = boxes.map((b) => ({ ...b }));
  for (const t of tail) {
    const b = copy[boxes.indexOf(t)];
    const base = copy.filter((p) => p.x < start && p.productId === b.productId && p.dx === b.dx && p.dy === b.dy &&
      top(p) + b.dz <= height &&
      !copy.some((q) => q.x < far(p) && far(q) > p.x && q.y < p.y + p.dy && q.y + q.dy > p.y && q.z >= top(p)))
      .sort((a, b2) => a.x - b2.x || top(a) - top(b2))[0];
    if (!base) return;
    Object.assign(b, { x: base.x, y: base.y, z: top(base), layer: base.layer + 1 });
  }
  return copy;
}
// Shortlist scores only. The independent exact checks below still apply.
function profile(boxes:PlacedBox[], layout:Layout, height:number) {
  const head = Math.min(...boxes.map((b) => b.x)), end = Math.max(...boxes.map(far));
  const first = Math.max(...boxes.filter((b) => b.x === head).map(top));
  let moment = 0, volume = 0, area = 0, excess = 0;
  for (const b of boxes) {
    const v = b.dx * b.dy * b.dz;
    volume += v;
    moment += v * (b.x + b.dx / 2);
    if (!b.z) area += b.dx * b.dy;
    if (top(b) > height * 0.9) excess += v;
  }
  const peak = Math.max(...boxes.map(top)), extent = end - head;
  const centre = moment / volume;
  switch (layout) {
    case "deep-first":
      // Reward a high first wall and completing each aisle before
      // advancing. Avoid sacrificing an entire end bay for one high stack.
      return centre * 2 - first + extent * .5 - excess / volume * height;
    case "layers":
      return peak + (peak - volume / area) * 0.25 + Math.abs(centre - (end + head) / 2) * 0.1;
    case "compact-stacks":
      return extent + area / 1e5 + centre * 0.05;
    default:
      return extent * 0.5 - first * 0.5 + Math.abs(centre - (end + head) / 2) * 0.5;
  }
}
/** Optional worker-only search for complete direct orders. Any unresolved
 * trial falls through to the normal solver with all its original inputs. */
export function workbenchWalls(r:PackingRequest):PlacedBox[]|undefined {
  const { container: c, clearance: reserve, loadingRules: rules } = r;
  if (!rules || rules.cargoOrder !== "auto" || r.mode !== "mixed" || r.workflow !== "direct" || r.comparisonTrial ||
    r.searchPass !== undefined || r.floorPallets || r.palletBuildStage || r.preparedPalletLayout || r.accessConfig?.maneuver ||
    c.loadingAccess !== "rear" || c.engineering || c.exclusions?.length || uldProfile(c) || c.doorWidth > c.width) return;
  const rows = r.products.filter((p) => p.quantity > 0);
  if (rows.length < 3 || rows.length > 12 || rows.some((p) => p.autoQuantity || !p.stackable || p.bottomOnly || p.maxStackLayers > 0 ||
    p.solidModel || p.protectionGap || p.dimensionAllowance || p.longSupport || p.nestingDeltaHeightMm || p.palletBaseHeight ||
    p.cargoShape && p.cargoShape !== "box" || p.cargoType && p.cargoType !== "carton" || !(p.weight > 0)) ||
    new Set(rows.map((p) => p.orderLine?.stop ?? r.delivery?.[p.id]?.stop ?? 0)).size > 1) return;
  const volume = rows.reduce((v, p) => v + p.length * p.width * p.height * p.quantity, 0);
  const space = availablePackingVolume(c, reserve);
  if (volume < space * 0.5 || volume > space * (r.strategy === "practical" ? r.practicalTargetUtilization ?? 1 : 1) ||
    rows.reduce((v, p) => v + p.weight * p.quantity, 0) > c.maxWeight) return;
  const fresh = requestedUprightCartons(rows, 650);
  if (!fresh) return;
  const items = rows.map((p) => ({
    ...p,
    boxes: fresh.filter((b) => b.productId === p.id),
    canTurn: getPracticalOrientations(p).some((o) => o.label === "WLH")
  }));
  const room = {
    reserve,
    rear: c.rearDoorClearanceMm ?? 0,
    length: c.length - 2 * reserve,
    width: c.doorWidth - 2 * Math.max(25, reserve + 15),
    height: Math.min(c.height, c.doorHeight) - Math.max(50, reserve),
    wall: c.width - 2 * reserve
  };
  if(Math.min(room.width,room.height,room.length-room.rear)<=0)return;
  const shortlist:{boxes:PlacedBox[];cost:number}[] = [];
  const rank = createShoulderRanker();
  const frame = { left: -reserve, right: c.width - reserve, head: -reserve, door: c.length - reserve };
  let count = 0;
  for (const seed of continuousWalls(items, room, () => true)) {
    if (++count > (rules.search === "deep" ? 360 : 184)) break;
    if (seed.length !== fresh.length) continue;
    if (rules.layout !== "compact-stacks") alignCourses(seed);
    // Bring edge columns inside the wall screen with a modest buffer.
    // This is only a proposal; full support and gaps must still hold.
    for (const b of seed) {
      const left = reserve + b.y, right = c.width - left - b.dy;
      const target = TRANSPORT_WALL_VOID_REVIEW_MM - 20;
      if (left > target && left < TRANSPORT_WALL_VOID_REVIEW_MM) b.y -= left - target;
      else if (right > target && right < TRANSPORT_WALL_VOID_REVIEW_MM) b.y += right - target;
    }
    const lifted = promoteTail(seed, room.height);
    for (const boxes of lifted ? [lifted, seed] : [seed]) {
      const score = rank(boxes.map(({ x, y, z, dx, dy, dz }) => ({ x, y, z, dx, dy, dz, t: 0 })), frame);
      if (score.internal >= TRANSPORT_GAP_REVIEW_MM || Math.max(score.side, score.floorSide) >= TRANSPORT_WALL_VOID_REVIEW_MM) continue;
      const cost = profile(boxes, rules.layout, room.height);
      shortlist.push({ boxes, cost });
    }
  }
  const byCost = shortlist.sort((a, b) => a.cost - b.cost).slice(0, 48);
  for (const item of byCost) {
    const peak = Math.max(0, ...bearingLoads(item.boxes, r.products).values());
    item.cost += peak * (rules.layout === "auto" || rules.layout === "layers" ? 2 : rules.layout === "compact-stacks" ? 0.25 : 1);
  }
  for (const { boxes } of byCost.sort((a, b) => a.cost - b.cost).slice(0, 12)) {
    try {
      const strategy = r.strategy ?? "practical";
      const trial = restorePackingSnapshot(r, { strategy, workflow: "direct", delivery: r.delivery, accessConfig: r.accessConfig, placements: boxes });
      if (trial.metrics.centerOfGravity.balanced && reviewResultLayoutStrategy(trial, rules.layout, r.products, strategy).ok &&
          auditAccess(trial).valid) return trial.placements;
    } catch {
      // Invalid supports, exceeded load ratings and other rejected geometry.
    }
  }
}
