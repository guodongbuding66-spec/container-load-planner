import { palletQuarterTurns } from "./deck-support";
import { bodyContactArea, quarterTurnOrientation } from "./cargo-body";
import { getOrientations, rebuildPlacementLayers, restorePackingSnapshot, revisePackingResult } from "./engine-core";
import { palletAnchors } from "./floor-pallets";
import { siteExclusionBoxes, usableCargoLength } from "./site-exclusions";
import type { PackingResult, PlacedBox, ProductInput } from "./types";

export type Delta = { x: number; y: number; z: number };
export type EditGroup = "selection" | "set" | "pallet" | "stack";
export type PivotMode = "min" | "center";
export type AlignMode = "minX" | "maxX" | "centerX" | "minY" | "maxY" | "centerY" | "floor" | "drop";

export interface SnapMatch {
  axis: "x" | "y" | "z";
  source: "wall" | "floor" | "box" | "pallet" | "obstacle" | "grid";
  sourceId?: string;
  targetMm: number;
  snappedMm: number;
  distanceMm: number;
}

export interface SnapResult {
  delta: Delta;
  snaps: SnapMatch[];
}

export interface MoveDiagnostic {
  type:
    | "none"
    | "empty-selection"
    | "locked"
    | "out-of-bounds"
    | "collision"
    | "unsupported"
    | "overweight"
    | "forbidden-zone"
    | "orientation"
    | "invalid";
  conflictIds: string[];
  overflowMm?: number;
  axis?: string;
  detail?: string;
  localized?: string;
  messageZh: string;
  messageEn: string;
}

function intervalGap(aMin: number, aMax: number, bMin: number, bMax: number): number {
  if (aMax < bMin) return bMin - aMax;
  if (bMax < aMin) return aMin - bMax;
  return 0;
}

/**
 * Resolves selected IDs into placed cartons. Also resolves direct pallet IDs
 * (e.g., when clicking an opaque wooden crate shell, pallet base, or object tree node).
 */
export function expandSelection(plan: PackingResult, ids: string[], group: EditGroup) {
  const selected = new Set<string>();
  const directPalletIds = new Set<string>();
  const knownPalletIds = new Set((plan.pallets ?? []).map((p) => p.id));

  for (const id of ids) {
    if (knownPalletIds.has(id)) {
      directPalletIds.add(id);
    } else {
      selected.add(id);
    }
  }

  if (directPalletIds.size > 0) {
    for (const b of plan.placements) {
      if (b.palletIds?.some((pid) => directPalletIds.has(pid))) {
        selected.add(b.id);
      }
    }
  }

  const seed = plan.placements.filter((b) => selected.has(b.id));
  if (group === "set") {
    for (const b of plan.placements) {
      if (seed.some((s) => s.setCode && s.setCode === b.setCode && s.setNumber === b.setNumber)) {
        selected.add(b.id);
      }
    }
  }
  if (group === "pallet") {
    for (const b of plan.placements) {
      if (seed.some((s) => s.palletIds?.some((id) => b.palletIds?.includes(id)))) {
        selected.add(b.id);
      }
    }
  }
  if (group === "stack") {
    let changed = true;
    while (changed) {
      changed = false;
      for (const b of plan.placements) {
        if (
          !selected.has(b.id) &&
          plan.placements.some(
            (s) =>
              selected.has(s.id) &&
              bodyContactArea(b, s, plan.cargoDetails?.[b.productId], plan.cargoDetails?.[s.productId]) > 0.0001,
          )
        ) {
          selected.add(b.id);
          changed = true;
        }
      }
    }
  }
  return plan.placements.filter((b) => selected.has(b.id));
}

export function selectionBounds(boxes: PlacedBox[]) {
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const z = Math.min(...boxes.map((b) => b.z));
  return {
    x,
    y,
    z,
    dx: Math.max(...boxes.map((b) => b.x + b.dx)) - x,
    dy: Math.max(...boxes.map((b) => b.y + b.dy)) - y,
    dz: Math.max(...boxes.map((b) => b.z + b.dz)) - z,
  };
}

/**
 * Spatial-aware snapping (fixes SNAP-REMOTE):
 * Candidate faces on other boxes/pallets are only eligible when their orthogonal
 * projections overlap or lie within the proximity margin, preventing magnetic
 * attraction to distant unrelated boxes across the container.
 */
export function snapGroupTranslationDetailed(
  plan: PackingResult,
  boxes: PlacedBox[],
  delta: Delta,
  grid: number,
  tolerance: number,
): SnapResult {
  const bounds = selectionBounds(boxes);
  if (!bounds) return { delta, snaps: [] };

  const out: Delta = { ...delta };
  const snaps: SnapMatch[] = [];
  const ids = new Set(boxes.map((b) => b.id));
  const palletIdSet = new Set((plan.pallets ?? []).map((p) => p.id));
  const exclusionBoxes = siteExclusionBoxes(plan.container,plan.clearance);
  const exclusionIds = new Set(exclusionBoxes.map(b=>b.id));
  const others = [...plan.placements, ...palletAnchors(plan.pallets ?? []), ...exclusionBoxes].filter((b) => !ids.has(b.id));

  // Orthogonal proximity threshold: must overlap or be closely adjacent on the other two axes.
  const orthoMargin = Math.max(tolerance, 50);

  for (const axis of ["x", "y", "z"] as const) {
    if (!delta[axis]) continue; // Never move a stationary axis as a side effect of snapping.
    const d = ({ x: "dx", y: "dy", z: "dz" } as const)[axis];
    const target = bounds[axis] + delta[axis];
    const max = {
      x: usableCargoLength(plan.container, plan.clearance),
      y: plan.container.width - 2 * plan.clearance,
      z: plan.container.height - plan.clearance,
    }[axis];

    const otherAxes = (["x", "y", "z"] as const).filter((a) => a !== axis);
    const dimKey = { x: "dx", y: "dy", z: "dz" } as const;

    type Candidate = { pos: number; source: SnapMatch["source"]; sourceId?: string };
    const candidates: Candidate[] = [
      { pos: 0, source: axis === "z" ? "floor" : "wall", sourceId: axis === "z" ? "floor" : `${axis}-min-wall` },
      { pos: max - bounds[d], source: "wall", sourceId: `${axis}-max-wall` },
    ];

    for (const other of others) {
      // Check orthogonal projection overlap/proximity at target position
      const isOrthogonallyRelevant = otherAxes.every((oa) => {
        const od = dimKey[oa];
        const movingMin = bounds[oa] + out[oa];
        const movingMax = movingMin + bounds[od];
        const otherMin = other[oa];
        const otherMax = otherMin + other[od];
        return intervalGap(movingMin, movingMax, otherMin, otherMax) <= orthoMargin;
      });
      if (!isOrthogonallyRelevant) continue;

      const src: SnapMatch["source"] = palletIdSet.has(other.id) ? "pallet" : exclusionIds.has(other.id) ? "obstacle" : "box";
      candidates.push(
        { pos: other[axis] - bounds[d], source: src, sourceId: other.id },
        { pos: other[axis] + other[d], source: src, sourceId: other.id },
      );
    }

    let bestPos = grid > 0 ? Math.round(target / grid) * grid : target;
    let bestSnap: SnapMatch | null =
      grid > 0 && Math.abs(bestPos - target) > 1e-6
        ? { axis, source: "grid", targetMm: target, snappedMm: bestPos, distanceMm: Math.abs(bestPos - target) }
        : null;

    if (tolerance > 0 && candidates.length > 0) {
      let nearest = candidates[0];
      let nearestDist = Math.abs(nearest.pos - target);
      for (let i = 1; i < candidates.length; i++) {
        const dist = Math.abs(candidates[i].pos - target);
        if (dist < nearestDist) {
          nearest = candidates[i];
          nearestDist = dist;
        }
      }
      if (nearestDist <= tolerance) {
        bestPos = nearest.pos;
        bestSnap = {
          axis,
          source: nearest.source,
          sourceId: nearest.sourceId,
          targetMm: target,
          snappedMm: bestPos,
          distanceMm: nearestDist,
        };
      }
    }

    out[axis] = bestPos - bounds[axis];
    if (bestSnap) snaps.push(bestSnap);
  }

  return { delta: out, snaps };
}

export function snapGroupTranslation(
  plan: PackingResult,
  boxes: PlacedBox[],
  delta: Delta,
  grid: number,
  tolerance: number,
): Delta {
  return snapGroupTranslationDetailed(plan, boxes, delta, grid, tolerance).delta;
}

export function diagnoseMoveFailure(
  plan: PackingResult,
  products: ProductInput[],
  ids: string[],
  group: EditGroup,
  delta: Delta,
  rotate = false,
): MoveDiagnostic {
  const cartons = expandSelection(plan, ids, group);
  const movingPallets = resolveMovingPalletIds(plan, ids, group, cartons);
  const boxes = [...cartons,...palletAnchors(plan.pallets ?? []).filter(p=>movingPallets.has(p.id))];
  if (!boxes.length) {
    return {
      type: "empty-selection",
      conflictIds: [],
      messageZh: "请先选择需要移动的货箱或整托。",
      messageEn: "Select at least one carton or pallet first.",
    };
  }
  const lockedPallets = new Set(plan.pallets?.filter(p=>p.locked).map(p=>p.id));
  const lockedBoxes = boxes.filter(b => b.locked || lockedPallets.has(b.id) || b.palletIds?.some(id=>lockedPallets.has(id)));
  if (lockedBoxes.length > 0) {
    return {
      type: "locked",
      conflictIds: lockedBoxes.map((b) => b.id),
      messageZh: `所选包含 ${lockedBoxes.length} 个已锁定箱位，请先解锁后再移动。`,
      messageEn: `${lockedBoxes.length} selected item(s) are locked. Unlock before moving.`,
    };
  }
  const bounds = selectionBounds(boxes)!;
  const maxX = usableCargoLength(plan.container, plan.clearance);
  const maxY = plan.container.width - 2 * plan.clearance;
  const maxZ = plan.container.height - plan.clearance;

  const targetMinX = bounds.x + delta.x;
  const targetMaxX = targetMinX + (rotate ? bounds.dy : bounds.dx);
  const targetMinY = bounds.y + delta.y;
  const targetMaxY = targetMinY + (rotate ? bounds.dx : bounds.dy);
  const targetMinZ = bounds.z + delta.z;
  const targetMaxZ = targetMinZ + bounds.dz;

  const overflowX = Math.max(0, -targetMinX, targetMaxX - maxX);
  const overflowY = Math.max(0, -targetMinY, targetMaxY - maxY);
  const overflowZ = Math.max(0, -targetMinZ, targetMaxZ - maxZ);
  const maxOverflow = Math.max(overflowX, overflowY, overflowZ);
  if (maxOverflow > 0.5) {
    const axisName = overflowX >= overflowY && overflowX >= overflowZ ? "X (长)" : overflowY >= overflowZ ? "Y (宽)" : "Z (高)";
    return {
      type: "out-of-bounds",
      conflictIds: boxes.map((b) => b.id),
      overflowMm: Math.round(maxOverflow),
      axis: axisName[0],
      messageZh: `超出柜内有效边界：${axisName} 越界 ${Math.round(maxOverflow)} mm。`,
      messageEn: `Out of container bounds on ${axisName[0]} by ${Math.round(maxOverflow)} mm.`,
    };
  }

  let message: string;
  try {
    editPlan(plan, products, ids, group, delta, 0, 0, rotate);
    return { type: "none", conflictIds: [], messageZh: "合法位置", messageEn: "Valid position" };
  } catch (err) {
    message = err instanceof Error ? err.message : String(err);
  }

  const selectedIds = new Set(boxes.map((b) => b.id));
  const collidingIds: string[] = [];
  for (const b of boxes) {
    const nx = rotate ? bounds.x + (b.y - bounds.y) + delta.x : b.x + delta.x;
    const ny = rotate ? bounds.y + bounds.dx - (b.x - bounds.x) - b.dx + delta.y : b.y + delta.y;
    const nz = b.z + delta.z;
    const ndx = rotate ? b.dy : b.dx;
    const ndy = rotate ? b.dx : b.dy;
    const ndz = b.dz;
    for (const o of plan.placements) {
      if (selectedIds.has(o.id)) continue;
      if (
        nx < o.x + o.dx - 0.5 &&
        nx + ndx > o.x + 0.5 &&
        ny < o.y + o.dy - 0.5 &&
        ny + ndy > o.y + 0.5 &&
        nz < o.z + o.dz - 0.5 &&
        nz + ndz > o.z + 0.5
      ) {
        collidingIds.push(o.id);
      }
    }
  }
  if (collidingIds.length > 0 && /重叠|overlap|collision/i.test(message)) {
    const unique = [...new Set(collidingIds)];
    return {
      type: "collision",
      conflictIds: unique,
      messageZh: `与 ${unique.length} 个箱体发生空间碰撞（${unique.slice(0, 3).join(", ")}）。`,
      messageEn: `Collides with ${unique.length} carton(s): ${unique.slice(0, 3).join(", ")}.`,
    };
  }

  {
    const msg = message;
    const lower = msg.toLowerCase();
    if (lower.includes("support") || lower.includes("承托") || lower.includes("支撑") || lower.includes("悬空") || lower.includes("float")) {
      return {
        type: "unsupported",
        conflictIds: boxes.map((b) => b.id),
        messageZh: `承托不足或悬空：${msg}`,
        detail: msg,
        messageEn: "Insufficient support / floating.",
      };
    }
    if (lower.includes("exclusion") || lower.includes("禁占") || lower.includes("障碍")) {
      return {
        type: "forbidden-zone",
        conflictIds: boxes.map((b) => b.id),
        messageZh: `与柜内障碍/禁占区冲突：${msg}`,
        detail: msg,
        messageEn: "Intersects container obstacle / exclusion zone.",
      };
    }
    if (lower.includes("weight") || lower.includes("超重")) {
      return {
        type: "overweight",
        conflictIds: boxes.map((b) => b.id),
        messageZh: `超出载重或承压限制：${msg}`,
        detail: msg,
        messageEn: "Exceeds payload or bearing limit.",
      };
    }
    return {
      type: "invalid",
      conflictIds: boxes.map((b) => b.id),
      messageZh: msg,
      detail: msg,
      messageEn: "Invalid position.",
    };
  }
}

export interface EditPlanOptions {
  /**
   * 3ds Max / Blender free-draft mode: moves selected cartons/pallets immediately even if temporarily
   * overlapping or lifted, marking validation errors on the draft so the user can freely rearrange
   * before dropping/resolving and applying. Formal adoption (`revisePackingResult`) still enforces strict physics.
   */
  freeDraft?: boolean;
}

export function resolveMovingPalletIds(
  plan: PackingResult,
  ids: string[],
  group: EditGroup,
  boxes: PlacedBox[],
): Set<string> {
  const known = new Set((plan.pallets ?? []).map((p) => p.id));
  if (known.size === 0) return new Set();
  const direct = ids.filter((id) => known.has(id));
  if (group === "pallet" || direct.length > 0) {
    return new Set([...boxes.flatMap((b) => b.palletIds ?? []), ...direct]);
  }
  return new Set();
}

export function editPlan(
  plan: PackingResult,
  products: ProductInput[],
  ids: string[],
  group: EditGroup,
  delta: Delta,
  grid = 0,
  tolerance = 0,
  rotate = false,
  options?: EditPlanOptions,
) {
  if (!Object.values(delta).every(Number.isFinite) || grid < 0 || tolerance < 0) {
    throw new Error("Invalid movement");
  }
  const boxes = expandSelection(plan, ids, group);
  const palletIds = resolveMovingPalletIds(plan, ids, group, boxes);
  const movingPallets = palletAnchors(plan.pallets ?? []).filter((p) => palletIds.has(p.id));
  const bounds = selectionBounds([...boxes, ...movingPallets]);
  if (!bounds) throw new Error("Select cargo first");

  if (boxes.some((b) => b.locked)) {
    throw new Error("Selected cargo is locked; unlock before moving");
  }
  if (plan.pallets?.some(p => p.locked && (palletIds.has(p.id) || boxes.some(box => box.palletIds?.includes(p.id))))) {
    throw new Error("请先解除整托锁定 / Unlock the complete pallet first");
  }

  const selected = new Set(boxes.map((b) => b.id));
  const move = rotate ? delta : snapGroupTranslation(plan, [...boxes, ...movingPallets], delta, grid, tolerance);

  const placements = plan.placements.map((b) => {
    if (!selected.has(b.id)) return b;
    const moved = { ...b, x: b.x + move.x, y: b.y + move.y, z: b.z + move.z };
    if (!rotate) return moved;
    return {
      ...moved,
      x: bounds.x + b.y - bounds.y + move.x,
      y: bounds.y + bounds.dx - (b.x - bounds.x) - b.dx + move.y,
      dx: b.dy,
      dy: b.dx,
      ...quarterTurnOrientation(b),
    };
  });

  const pallets = (plan.pallets ?? []).map((p) =>
    !palletIds.has(p.id)
      ? p
      : {
          ...p,
          x: p.x + move.x,
          y: p.y + move.y,
          z: p.z + move.z,
          ...(rotate
            ? {
                quarterTurns: ((palletQuarterTurns(p) + 1) % 4) as 0 | 1 | 2 | 3,
                x: bounds.x + p.y - bounds.y + move.x,
                y: bounds.y + bounds.dx - (p.x - bounds.x) - p.dx + move.y,
                dx: p.dy,
                dy: p.dx,
                orientation: p.orientation === "LWH" ? ("WLH" as const) : ("LWH" as const),
              }
            : {}),
        },
  );
  try {
    return revisePackingResult(plan, placements, products, pallets);
  } catch (err) {
    if (!options?.freeDraft) throw err;
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ...plan,
      id: `manual-draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      placements,
      pallets,
      validation: {
        valid: false,
        errors: [msg],
      },
      warnings: [`自由试摆草稿存在待解决冲突：${msg}`],
    };
  }
}

/** 3ds Max Transform Type-In: move selection directly to absolute X/Y/Z coordinates without silent grid swallowing. */
export function moveToAbsolutePosition(
  plan: PackingResult,
  products: ProductInput[],
  ids: string[],
  group: EditGroup,
  target: Partial<Delta>,
  pivot: PivotMode = "min",
  options?: EditPlanOptions,
) {
  const boxes = expandSelection(plan, ids, group);
  const palletIds = resolveMovingPalletIds(plan, ids, group, boxes);
  const movingPallets = palletAnchors(plan.pallets ?? []).filter((p) => palletIds.has(p.id));
  const bounds = selectionBounds([...boxes, ...movingPallets]);
  if (!bounds) throw new Error("Select cargo first");

  const refX = pivot === "center" ? bounds.x + bounds.dx / 2 : bounds.x;
  const refY = pivot === "center" ? bounds.y + bounds.dy / 2 : bounds.y;
  const refZ = pivot === "center" ? bounds.z + bounds.dz / 2 : bounds.z;

  for (const axis of ["x", "y", "z"] as const) {
    const val = target[axis];
    if (val !== undefined && (typeof val !== "number" || !Number.isFinite(val))) {
      throw new RangeError(`Invalid non-finite absolute coordinate on ${axis.toUpperCase()} axis`);
    }
  }

  const delta: Delta = {
    x: target.x !== undefined ? target.x - refX : 0,
    y: target.y !== undefined ? target.y - refY : 0,
    z: target.z !== undefined ? target.z - refZ : 0,
  };
  return editPlan(plan, products, ids, group, delta, 0, 0, false, options);
}

/** Rotate selection by 90°, 180°, or 270° around Z with full physical validation at every step. */
export function rotateSelection(
  plan: PackingResult,
  products: ProductInput[],
  ids: string[],
  group: EditGroup,
  quarterTurns: 1 | 2 | 3 = 1,
  options?: EditPlanOptions,
) {
  let current = plan;
  for (let i = 0; i < quarterTurns; i++) {
    current = editPlan(current, products, ids, group, { x: 0, y: 0, z: 0 }, 0, 0, true, options);
  }
  return current;
}

/** Align selection to container walls, floor, or drop onto highest valid support surface underneath. */
export function alignSelection(
  plan: PackingResult,
  products: ProductInput[],
  ids: string[],
  group: EditGroup,
  mode: AlignMode,
  options?: EditPlanOptions,
) {
  const boxes = expandSelection(plan, ids, group);
  const palletIds = resolveMovingPalletIds(plan, ids, group, boxes);
  const movingPallets = palletAnchors(plan.pallets ?? []).filter((p) => palletIds.has(p.id));
  const bounds = selectionBounds([...boxes, ...movingPallets]);
  if (!bounds) throw new Error("Select cargo first");

  const maxX = usableCargoLength(plan.container, plan.clearance);
  const maxY = plan.container.width - 2 * plan.clearance;
  const delta: Delta = { x: 0, y: 0, z: 0 };

  if (mode === "minX") delta.x = -bounds.x;
  else if (mode === "maxX") delta.x = maxX - bounds.dx - bounds.x;
  else if (mode === "centerX") delta.x = Math.round((maxX - bounds.dx) / 2) - bounds.x;
  else if (mode === "minY") delta.y = -bounds.y;
  else if (mode === "maxY") delta.y = maxY - bounds.dy - bounds.y;
  else if (mode === "centerY") delta.y = Math.round((maxY - bounds.dy) / 2) - bounds.y;
  else if (mode === "floor") delta.z = -bounds.z;
  else if (mode === "drop") {
    const selectedIds = new Set([...boxes.map((b) => b.id), ...movingPallets.map((p) => p.id)]);
    const below = [...plan.placements, ...palletAnchors(plan.pallets ?? [])].filter(
      (o) =>
        !selectedIds.has(o.id) &&
        o.z + o.dz <= bounds.z + 0.5 &&
        o.x < bounds.x + bounds.dx - 0.5 &&
        o.x + o.dx > bounds.x + 0.5 &&
        o.y < bounds.y + bounds.dy - 0.5 &&
        o.y + o.dy > bounds.y + 0.5,
    );
    const supportZ = below.length ? Math.max(...below.map((o) => o.z + o.dz)) : 0;
    delta.z = supportZ - bounds.z;
  }

  return editPlan(plan, products, ids, group, delta, 0, 0, false, options);
}

/** Evenly distribute 3+ selected loose boxes along X or Y axis while conserving total bounds. */
export function distributeSelection(
  plan: PackingResult,
  products: ProductInput[],
  ids: string[],
  axis: "x" | "y",
) {
  const boxes = expandSelection(plan, ids, "selection");
  if (boxes.length < 3) throw new Error("Select at least 3 cartons to distribute evenly");
  if (boxes.some((b) => b.locked)) throw new Error("Selected cargo is locked");

  const dKey = axis === "x" ? "dx" : "dy";
  const sorted = [...boxes].sort((a, b) => a[axis] - b[axis]);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const span = last[axis] + last[dKey] - first[axis];
  const totalDim = sorted.reduce((acc, b) => acc + b[dKey], 0);
  const gap = (span - totalDim) / (sorted.length - 1);
  if (gap < -0.5) throw new Error("Not enough space between first and last carton to distribute");

  const newPos = new Map<string, number>();
  let cursor = first[axis];
  for (const b of sorted) {
    newPos.set(b.id, Math.round(cursor));
    cursor += b[dKey] + Math.max(0, gap);
  }

  const placements = plan.placements.map((b) => {
    const pos = newPos.get(b.id);
    if (pos === undefined) return b;
    return { ...b, [axis]: pos };
  });
  return revisePackingResult(plan, placements, products, plan.pallets);
}

export function canEditPoolInventory(plan: PackingResult): boolean {
  return plan.mode === "mixed" && !plan.palletization && !plan.deliveryIdentity && !plan.handlingTasks?.length &&
    plan.metrics.loadedCount === plan.placements.length;
}

function finalizePoolChange(plan: PackingResult, nextPlacements: PlacedBox[], products: ProductInput[]): PackingResult {
  const relayered = rebuildPlacementLayers(nextPlacements, plan.pallets ?? [], products, plan.loadingRules, plan.container, plan.clearance);
  const checked = restorePackingSnapshot({ ...plan, products }, { ...plan, placements: relayered });
  return {
    ...plan,
    ...checked,
    id: `manual-pool-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    quoteEstimate: undefined,
    strategyPlans: undefined,
    strategyComparison: undefined,
    warnings: ["未装货物池修改已重新校验 / Unloaded pool edit validated"],
  };
}

/** Inventory-conserving add from unloaded cargo pool: places 1 carton at a valid free spot or requested coordinate. */
export function addBoxFromUnloadedPool(
  plan: PackingResult,
  products: ProductInput[],
  productId: string,
  preferredPos?: Delta,
) {
  if (!canEditPoolInventory(plan)) throw new Error("未装货物池仅支持完整的混装坐标方案 / The unloaded pool requires a full mixed-order coordinate plan");
  const product = products.find((p) => p.id === productId);
  if (!product) throw new Error("Product not found in order");
  if (product.setCode?.trim()) throw new Error("套装必须整套装入 / Kits must be loaded as complete sets");
  const loadedCount = plan.placements.filter((b) => b.productId === productId).length;
  if (loadedCount >= product.quantity) {
    throw new Error(`No unloaded stock remaining for ${product.sku}`);
  }

  const maxX = usableCargoLength(plan.container, plan.clearance);
  const maxY = plan.container.width - 2 * plan.clearance;
  const existingIds = new Set(plan.placements.map((b) => b.id));
  let seq = loadedCount + 1;
  let newId = `${product.sku}-manual-${seq}`;
  while (existingIds.has(newId)) {
    seq += 1;
    newId = `${product.sku}-manual-${seq}`;
  }

  const tryPos = (pos: Delta, rotation: ReturnType<typeof getOrientations>[number]): PackingResult | null => {
    const candidate: PlacedBox = {
      id: newId,
      productId: product.id,
      sku: product.sku,
      name: product.name,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      dx: rotation.dx,
      dy: rotation.dy,
      dz: rotation.dz,
      weight: product.weight,
      color: product.color,
      orientation: rotation.label,
      layer: 1,
    };
    try {
      return finalizePoolChange(plan, [...plan.placements, candidate], products);
    } catch {
      return null;
    }
  };

  const xs = [...new Set([0, ...plan.placements.map((b) => b.x + b.dx)])].sort((a, b) => a - b);
  const ys = [...new Set([0, ...plan.placements.map((b) => b.y + b.dy)])].sort((a, b) => a - b);
  for (const rotation of getOrientations(product)) {
    if (preferredPos) {
      const result = tryPos(preferredPos, rotation);
      if (result) return result;
      continue;
    }
    for (const x of xs) {
      if (x + rotation.dx > maxX) break;
      for (const y of ys) {
        if (y + rotation.dy > maxY) break;
        const result = tryPos({ x, y, z: 0 }, rotation);
        if (result) return result;
      }
    }
  }
  throw new Error(preferredPos ? "Requested position is invalid or occupied" : `No valid free floor space available to add ${product.sku}`);
}

/** Inventory-conserving removal: returns selected cartons back to the unloaded pool. */
export function removeSelectedToUnloadedPool(
  plan: PackingResult,
  products: ProductInput[],
  ids: string[],
  group: EditGroup,
) {
  if (!canEditPoolInventory(plan)) throw new Error("未装货物池仅支持完整的混装坐标方案 / The unloaded pool requires a full mixed-order coordinate plan");
  const boxes = expandSelection(plan, ids, group);
  if (!boxes.length) throw new Error("Select cargo to return to unloaded pool");
  if (boxes.some((b) => b.locked)) throw new Error("Unlock cargo before returning to unloaded pool");
  const removeIds = new Set(boxes.map((b) => b.id));
  const remaining = plan.placements.filter((b) => !removeIds.has(b.id));
  return finalizePoolChange(plan, remaining, products);
}

/**
 * Finds the nearest collision-free valid placement in the container for the current selection
 * (carton(s) or full pallet) starting from its current draft coordinates.
 */
export function findFreeSpotForSelection(
  plan: PackingResult,
  products: ProductInput[],
  ids: string[],
  group: EditGroup,
): PackingResult {
  const boxes = expandSelection(plan, ids, group);
  const palletIds = resolveMovingPalletIds(plan, ids, group, boxes);
  const movingPallets = palletAnchors(plan.pallets ?? []).filter((p) => palletIds.has(p.id));
  const bounds = selectionBounds([...boxes, ...movingPallets]);
  if (!bounds) throw new Error("Select cargo first");

  const maxX = Math.max(0, usableCargoLength(plan.container, plan.clearance) - bounds.dx);
  const maxY = Math.max(0, plan.container.width - 2 * plan.clearance - bounds.dy);
  const selectedIds = new Set([...boxes.map((b) => b.id), ...movingPallets.map((p) => p.id)]);
  const others = [...plan.placements, ...palletAnchors(plan.pallets ?? [])].filter((o) => !selectedIds.has(o.id));

  const xs = [...new Set([
    Math.max(0, Math.min(maxX, Math.round(bounds.x))),
    0,
    maxX,
    ...others.flatMap((o) => [o.x + o.dx, o.x - bounds.dx]).filter((v) => v >= 0 && v <= maxX),
  ])];
  const ys = [...new Set([
    Math.max(0, Math.min(maxY, Math.round(bounds.y))),
    0,
    maxY,
    ...others.flatMap((o) => [o.y + o.dy, o.y - bounds.dy]).filter((v) => v >= 0 && v <= maxY),
  ])];
  const zs = [...new Set([0, Math.max(0, Math.round(bounds.z)), ...others.map((o) => o.z + o.dz)])].sort((a, b) => a - b);

  const candidates: Array<{ x: number; y: number; z: number; dist: number }> = [];
  for (const z of zs) {
    for (const x of xs) {
      for (const y of ys) {
        const dist = Math.hypot(x - bounds.x, y - bounds.y, (z - bounds.z) * 1.5);
        candidates.push({ x, y, z, dist });
      }
    }
  }
  candidates.sort((a, b) => a.dist - b.dist);

  for (const c of candidates.slice(0, 240)) {
    try {
      return editPlan(
        plan,
        products,
        ids,
        group,
        { x: c.x - bounds.x, y: c.y - bounds.y, z: c.z - bounds.z },
        0,
        0,
        false,
        { freeDraft: false },
      );
    } catch {
      // try next candidate
    }
  }
  throw new Error("未在柜内找到无碰撞空闲落位，请先移开周边货物 / No collision-free spot found nearby");
}
