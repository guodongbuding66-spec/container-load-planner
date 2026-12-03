import type { ContainerSpec, PlacedBox } from "./types";
import { parseContainerAccessory, orderedAccessories } from "./container-accessories";

export type ExclusionShape = "box" | "cylinder" | "wedge" | "l-shape" | "u-shape";
export const EXCLUSION_SHAPES: readonly ExclusionShape[] = ["box", "cylinder", "wedge", "l-shape", "u-shape"];

export type SiteExclusion = {
  id: string;
  name: string;
  kind: "obstacle" | "reserved";
  shape?: ExclusionShape;
  locked?: boolean;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  accessory?: import("./container-accessories").ContainerAccessory;
};

type RegionAxis = "x" | "y" | "z";
const regionAxes = ["x", "y", "z"] as const;
const regionSize = { x: "dx", y: "dy", z: "dz" } as const;

export function snapSiteRegionAxis(
  zone: SiteExclusion,
  position: Pick<SiteExclusion, "x" | "y" | "z">,
  axis: RegionAxis,
  limit: number,
  grid: number,
  regions: readonly SiteExclusion[],
): number {
  const proposed = position[axis];
  const size = zone[regionSize[axis]];
  const max = Math.max(0, limit - size);
  const clamp = (value: number) => Math.max(0, Math.min(max, value));
  if (grid <= 0) return clamp(Math.round(proposed));
  const tolerance = Math.min(35, grid);
  const targets = [0, max];
  for (const other of regions) {
    if (other.id === zone.id || !regionAxes.every(key => key === axis || (
      position[key] <= other[key] + other[regionSize[key]] + tolerance &&
      position[key] + zone[regionSize[key]] >= other[key] - tolerance
    ))) continue;
    const start = other[axis];
    const end = start + other[regionSize[axis]];
    targets.push(start - size, end, start, end - size);
  }
  let nearby: number | undefined;
  let distance = tolerance;
  for (const target of targets) {
    const gap = Math.abs(target - proposed);
    if (target >= 0 && target <= max && (gap < distance || (nearby === undefined && gap === distance))) {
      nearby = target;
      distance = gap;
    }
  }
  return nearby ?? clamp(Math.round(proposed / grid) * grid);
}

export type ExclusionSubBox = {
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
};

export function collidingSiteRegion(zone: SiteExclusion, regions: readonly SiteExclusion[]) {
  if (zone.kind !== "obstacle") return undefined;
  const parts = exclusionCollisionSubBoxes(zone);
  return regions.find(other => other.id !== zone.id && other.kind === "obstacle" &&
    parts.some(part => intersectsExclusionShape(part, other)));
}

export const MAX_SITE_EXCLUSIONS = 16;
export const SITE_EXCLUSION_PREFIX = "site-exclusion/";

/**
 * Return the canonical SiteExclusion region.id for a box produced by siteExclusionBoxes,
 * using explicit siteExclusionRegionId first and falling back to productId without relying on `#idx` suffixes.
 */
export function exclusionRegionIdOf(box: Pick<PlacedBox, "id" | "productId" | "siteExclusionRegionId">): string | null {
  if (typeof box.siteExclusionRegionId === "string" && box.siteExclusionRegionId.length > 0) {
    return box.siteExclusionRegionId;
  }
  if (typeof box.productId === "string" && box.productId.startsWith(SITE_EXCLUSION_PREFIX)) {
    return box.productId.slice(SITE_EXCLUSION_PREFIX.length);
  }
  return null;
}


/**
 * Single authoritative parametric proportions for non-overlapping compound shapes (CF-208 / V10 P1-04).
 * Shared identically by exact volume calculation, exact solver collision sub-boxes, and 3D mesh construction:
 * - L-shape: left arm 0.50*dx × 1.00*dy (0.50) + right leg 0.50*dx × 0.50*dy (0.25) = 0.75
 * - U-shape: left arm 0.32*dx × 1.00*dy (0.32) + right arm 0.32*dx × 1.00*dy (0.32) + bridge 0.36*dx × 0.32*dy (0.1152) = 0.7552
 */
export const L_SHAPE_VOLUME_FACTOR = 0.5 + 0.5 * 0.5; // 0.75
export const U_SHAPE_VOLUME_FACTOR = 0.32 + 0.32 + 0.36 * 0.32; // 0.7552

const STEPPED_SLICES = 8;

/**
 * V10 P1-04: Exact geometric sub-box decomposition in physical container coordinates (mm).
 * Matches `SiteExclusion3DViewport` 3D mesh geometry 1:1:
 * - `box`: single exact AABB
 * - `l-shape`: 2 exact non-overlapping sub-boxes (leaves 25% inner cutout fully usable)
 * - `u-shape`: 3 exact non-overlapping sub-boxes (leaves 24.48% inner concave recess fully usable)
 * - `wedge`: 8 tight outer-bound stepped slices along the X slope (recovers 87.5% of open air above ramp, 0% penetration)
 * - `cylinder`: 8 tight outer-bound X-slabs circumscribing the XY ellipse (recovers outer corners, 0% penetration)
 */
export function exclusionCollisionSubBoxes(
  z: Pick<SiteExclusion, "x" | "y" | "z" | "dx" | "dy" | "dz" | "shape">,
): ExclusionSubBox[] {
  const { x, y, z: zz, dx, dy, dz } = z;
  if (dx <= 0 || dy <= 0 || dz <= 0) return [];
  switch (z.shape) {
    case "l-shape":
      return [
        { x, y, z: zz, dx: dx * 0.5, dy, dz },
        { x: x + dx * 0.5, y, z: zz, dx: dx * 0.5, dy: dy * 0.5, dz },
      ];
    case "u-shape":
      return [
        { x, y, z: zz, dx: dx * 0.32, dy, dz },
        { x: x + dx * 0.68, y, z: zz, dx: dx * 0.32, dy, dz },
        { x: x + dx * 0.32, y, z: zz, dx: dx * 0.36, dy: dy * 0.32, dz },
      ];
    case "wedge": {
      const slices: ExclusionSubBox[] = [];
      const sliceDx = dx / STEPPED_SLICES;
      for (let i = 0; i < STEPPED_SLICES; i++) {
        // Slope descends from z+dz at x to z at x+dx; upper bound on slice [i, i+1] is at left edge i
        const sliceDz = dz * ((STEPPED_SLICES - i) / STEPPED_SLICES);
        slices.push({ x: x + i * sliceDx, y, z: zz, dx: sliceDx, dy, dz: sliceDz });
      }
      return slices;
    }
    case "cylinder": {
      const slices: ExclusionSubBox[] = [];
      const sliceDx = dx / STEPPED_SLICES;
      const cy = y + dy / 2;
      const ry = dy / 2;
      for (let i = 0; i < STEPPED_SLICES; i++) {
        const u0 = -1 + (2 * i) / STEPPED_SLICES;
        const u1 = -1 + (2 * (i + 1)) / STEPPED_SLICES;
        const uClosest = u0 <= 0 && u1 >= 0 ? 0 : Math.min(Math.abs(u0), Math.abs(u1));
        const halfY = ry * Math.sqrt(Math.max(0, 1 - uClosest * uClosest));
        if (halfY > 1e-6) {
          slices.push({
            x: x + i * sliceDx,
            y: cy - halfY,
            z: zz,
            dx: sliceDx,
            dy: 2 * halfY,
            dz,
          });
        }
      }
      return slices;
    }
    default:
      return [{ x, y, z: zz, dx, dy, dz }];
  }
}

/**
 * Analytical 3D shape-vs-AABB intersection test in physical container coordinates (mm).
 */
export function intersectsExclusionShape(
  box: { x: number; y: number; z: number; dx: number; dy: number; dz: number },
  zone: Pick<SiteExclusion, "x" | "y" | "z" | "dx" | "dy" | "dz" | "shape">,
  eps = 1e-4,
): boolean {
  // Fast AABB rejection
  if (
    box.x + box.dx <= zone.x + eps ||
    zone.x + zone.dx <= box.x + eps ||
    box.y + box.dy <= zone.y + eps ||
    zone.y + zone.dy <= box.y + eps ||
    box.z + box.dz <= zone.z + eps ||
    zone.z + zone.dz <= box.z + eps
  ) {
    return false;
  }
  const shape = zone.shape ?? "box";
  if (shape === "box") return true;
  if (shape === "l-shape" || shape === "u-shape") {
    return exclusionCollisionSubBoxes(zone).some(
      (sub) =>
        box.x + box.dx > sub.x + eps &&
        sub.x + sub.dx > box.x + eps &&
        box.y + box.dy > sub.y + eps &&
        sub.y + sub.dy > box.y + eps &&
        box.z + box.dz > sub.z + eps &&
        sub.z + sub.dz > box.z + eps,
    );
  }
  if (shape === "wedge") {
    // Wedge occupies z <= zone.z + zone.dz * (1 - (x - zone.x) / zone.dx)
    // Minimum x of overlap gives the maximum wedge height in the overlap region
    const overlapMinX = Math.max(box.x, zone.x);
    const maxWedgeZ = zone.z + zone.dz * (1 - (overlapMinX - zone.x) / zone.dx);
    return box.z < maxWedgeZ - eps;
  }
  if (shape === "cylinder") {
    const cx = zone.x + zone.dx / 2;
    const cy = zone.y + zone.dy / 2;
    const rx = zone.dx / 2;
    const ry = zone.dy / 2;
    const closestX = Math.max(box.x, Math.min(cx, box.x + box.dx));
    const closestY = Math.max(box.y, Math.min(cy, box.y + box.dy));
    const nx = (closestX - cx) / rx;
    const ny = (closestY - cy) / ry;
    return nx * nx + ny * ny < 1 - eps;
  }
  return true;
}

/** Longitudinal clearance is reserved only for rear-loading equipment. */
export function usableCargoLength(c: ContainerSpec, clearance: number) {
  return Math.max(
    0,
    c.length - 2 * Math.max(0, clearance) - (c.loadingAccess === "open" ? 0 : Math.max(0, c.rearDoorClearanceMm ?? 0)),
  );
}

/** Input coordinates use the physical inner nose/left/floor origin, always mm. */
export function parseSiteExclusions(
  value: unknown,
  c: Pick<ContainerSpec, "length" | "width" | "height">,
  draft = false,
): SiteExclusion[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > MAX_SITE_EXCLUSIONS) {
    throw Error("Use at most 16 site regions / 柜内区域最多 16 个");
  }
  const ids = new Set<string>();
  const zones = value.map((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw Error("Invalid site region / 柜内区域格式无效");
    }
    const v = raw as SiteExclusion;
    if (
      typeof v.id !== "string" ||
      !/^[-a-zA-Z0-9_]{1,80}$/.test(v.id) ||
      ids.has(v.id) ||
      typeof v.name !== "string" ||
      (!draft && !v.name.trim()) ||
      v.name.length > 100 ||
      !["obstacle", "reserved"].includes(v.kind)
    ) {
      throw Error("Invalid site region identity / 柜内区域名称、类型或标识无效");
    }
    if (
      ![v.x, v.y, v.z, v.dx, v.dy, v.dz].every((n) => typeof n === "number" && Number.isFinite(n)) ||
      Math.min(v.x, v.y, v.z) < 0 ||
      Math.min(v.dx, v.dy, v.dz) <= 0 ||
      (!draft &&
        (v.x + v.dx > c.length + 0.0001 || v.y + v.dy > c.width + 0.0001 || v.z + v.dz > c.height + 0.0001))
    ) {
      throw Error("Site region must stay inside the physical interior / 区域必须位于实际柜内，尺寸为有效正数");
    }

    // CF-209: Strictly distinguish omitted legacy shape (defaults to box) from explicit invalid shape
    let shape: ExclusionShape | undefined;
    if ("shape" in raw && (raw as Record<string, unknown>).shape !== undefined) {
      const rawShape = (raw as Record<string, unknown>).shape;
      if (typeof rawShape !== "string" || !EXCLUSION_SHAPES.includes(rawShape as ExclusionShape)) {
        throw Error(
          `Invalid site region shape "${String(rawShape)}" on region "${v.id}" (${v.name.trim() || "unnamed"}) / 区域「${v.name.trim() || v.id}」的形状 "${String(rawShape)}" 无效，允许值：${EXCLUSION_SHAPES.join(", ")}`,
        );
      }
      shape = rawShape as ExclusionShape;
    }

    const accessory = parseContainerAccessory(v.accessory, v.kind, draft);
    ids.add(v.id);
    return {
      id: v.id,
      name: v.name.trim(),
      kind: v.kind,
      ...(shape ? { shape } : {}),
      ...(v.locked ? { locked: true } : {}),
      x: v.x,
      y: v.y,
      z: v.z,
      dx: v.dx,
      dy: v.dy,
      dz: v.dz,
      ...(accessory ? { accessory } : {}),
    };
  });

  if (!draft) {
    orderedAccessories(zones);
    for (const s of zones.filter((z) => z.accessory?.support)) {
      if (s.z !== 0) {
        throw Error("Support must rest on the floor / 首阶段支承件必须直接落地，Z 为 0");
      }
      if (
        zones.some(
          (b) =>
            b.id !== s.id &&
            b.kind === "obstacle" &&
            s.x < b.x + b.dx - 0.0001 &&
            b.x < s.x + s.dx - 0.0001 &&
            s.y < b.y + b.dy - 0.0001 &&
            b.y < s.y + s.dy - 0.0001 &&
            s.z < b.z + b.dz - 0.0001 &&
            b.z < s.z + s.dz - 0.0001,
        )
      ) {
        throw Error("Support overlaps another physical region / 支承件与其他实体区域相交");
      }
    }
  }
  return zones.length ? zones : undefined;
}

/**
 * Clip only the part intersecting the usable envelope; walls already consume the safety margin.
 * V10 P1-04: Non-rectangular shapes are decomposed into exact geometric sub-boxes (L/U)
 * or tight outer-bound stepped slices (wedge/cylinder) so concave recesses and open corners
 * are genuinely usable by the packing solver, manual CAD editor, and independent validator.
 */
export function siteExclusionBoxes(c: ContainerSpec, clearance: number): PlacedBox[] {
  const length = usableCargoLength(c, clearance);
  const width = c.width - 2 * clearance;
  const height = c.height - clearance;
  return (parseSiteExclusions(c.exclusions, c) ?? []).flatMap((v) => {
    const subBoxes = exclusionCollisionSubBoxes(v);
    const out: PlacedBox[] = [];
    for (let idx = 0; idx < subBoxes.length; idx++) {
      const sub = subBoxes[idx];
      const x = Math.max(0, sub.x - clearance);
      const y = Math.max(0, sub.y - clearance);
      const z = sub.z;
      const X = Math.min(length, sub.x + sub.dx - clearance);
      const Y = Math.min(width, sub.y + sub.dy - clearance);
      const Z = Math.min(height, sub.z + sub.dz);
      if (X > x && Y > y && Z > z) {
        out.push({
          id: subBoxes.length === 1 ? `${SITE_EXCLUSION_PREFIX}${v.id}` : `${SITE_EXCLUSION_PREFIX}${v.id}#${idx}`,
          productId: `${SITE_EXCLUSION_PREFIX}${v.id}`,
          sku: v.name,
          name: v.name,
          color: v.accessory?.support ? "#348566" : v.kind === "obstacle" ? "#bc5e38" : "#8571b5",
          x,
          y,
          z,
          dx: X - x,
          dy: Y - y,
          dz: Z - z,
          weight: 0,
          layer: 1,
          orientation: "LWH" as const,
          supportOnly: true,
          siteExclusionRegionId: v.id,
        });
      }
    }
    return out;
  });
}

/** Exact union of decomposed collision sub-boxes: overlaps are subtracted once. */
export function siteExcludedVolume(c: ContainerSpec, clearance: number) {
  const boxes = siteExclusionBoxes(c, clearance);
  if (!boxes.length) return 0;
  const xs = [...new Set(boxes.flatMap((b) => [b.x, b.x + b.dx]))].sort((a, b) => a - b);
  let total = 0;
  for (let i = 1; i < xs.length; i++) {
    const bs = boxes.filter((b) => b.x < xs[i] && b.x + b.dx > xs[i - 1]);
    const ys = [...new Set(bs.flatMap((b) => [b.y, b.y + b.dy]))].sort((a, b) => a - b);
    let area = 0;
    for (let j = 1; j < ys.length; j++) {
      const ranges = bs
        .filter((b) => b.y < ys[j] && b.y + b.dy > ys[j - 1])
        .map((b) => [b.z, b.z + b.dz])
        .sort((a, b) => a[0] - b[0]);
      let lo = 0;
      let hi = 0;
      let covered = 0;
      for (const [a, b] of ranges) {
        if (a > hi) {
          covered += hi - lo;
          lo = a;
          hi = b;
        } else {
          hi = Math.max(hi, b);
        }
      }
      covered += hi - lo;
      area += (ys[j] - ys[j - 1]) * covered;
    }
    total += (xs[i] - xs[i - 1]) * area;
  }
  return total;
}

export function availablePackingVolume(c: ContainerSpec, clearance: number) {
  return Math.max(
    0,
    usableCargoLength(c, clearance) * Math.max(0, c.width - 2 * clearance) * Math.max(0, c.height - clearance) -
      siteExcludedVolume(c, clearance),
  );
}

/** Exact geometric volume of a single exclusion shape in mm³ (aligned 1:1 with 3D mesh components, CF-208). */
export function exclusionShapeVolumeMm3(z: Pick<SiteExclusion, "dx" | "dy" | "dz" | "shape">): number {
  const aabb = Math.max(0, z.dx) * Math.max(0, z.dy) * Math.max(0, z.dz);
  switch (z.shape) {
    case "cylinder":
      return (Math.PI / 4) * aabb;
    case "wedge":
      return 0.5 * aabb;
    case "l-shape":
      return L_SHAPE_VOLUME_FACTOR * aabb;
    case "u-shape":
      return U_SHAPE_VOLUME_FACTOR * aabb;
    default:
      return aabb;
  }
}

/** Explicit breakdown of exact geometric volume vs actual solver collision volume (V10 P1-04). */
export function exclusionVolumeBreakdown(z: Pick<SiteExclusion, "dx" | "dy" | "dz" | "shape">) {
  const aabbMm3 = Math.max(0, z.dx) * Math.max(0, z.dy) * Math.max(0, z.dz);
  const exactGeometricMm3 = exclusionShapeVolumeMm3(z);
  const subBoxes = exclusionCollisionSubBoxes({ x: 0, y: 0, z: 0, ...z });
  const collisionEnvelopeMm3 = subBoxes.reduce((sum, b) => sum + b.dx * b.dy * b.dz, 0);
  const shape = z.shape ?? "box";
  const collisionModel =
    shape === "box"
      ? ("exact-box" as const)
      : shape === "l-shape" || shape === "u-shape"
        ? ("exact-subboxes" as const)
        : ("tight-stepped-subboxes" as const);
  return {
    exactGeometricMm3,
    conservativeEnvelopeMm3: collisionEnvelopeMm3,
    aabbEnvelopeMm3: aabbMm3,
    conservativeOverheadMm3: Math.max(0, collisionEnvelopeMm3 - exactGeometricMm3),
    recoveredFromAabbMm3: Math.max(0, aabbMm3 - collisionEnvelopeMm3),
    collisionModel,
  };
}
