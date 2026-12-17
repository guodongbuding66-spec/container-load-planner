import type { ContainerSpec } from "./types";
import type { SiteExclusion } from "./site-exclusions";

// Lufthansa Cargo equipment brochure pp. 9–13. Millimetres, kg.
// X runs through the door, Y across its face. Use the minimum internal depth.
// Outer dimensions describe the shell, never the usable cargo box.
const ld3 = {
  length: 1390, width: 1950, base: 1420, height: 1570, doorWidth: 1410, doorHeight: 1500,
  outerLength: 1534, outerWidth: 2007, outerBase: 1562, outerHeight: 1626, sides: 1, gross: 1588,
};
const ld345 = {
  length: 1390, width: 2390, base: 1420, height: 1090, doorWidth: 1420, doorHeight: 1040,
  outerLength: 1534, outerWidth: 2438, outerBase: 1562, outerHeight: 1143, sides: 2, gross: 1588,
};
export const ULD_PROFILES = [
  { ...ld3, id: "air-ld3-ake", name: "AKE · LD3 单侧切角航空柜", tare: 84 },
  { ...ld345, id: "air-ld345-akh", name: "AKH · LD3-45 双侧切角航空柜", tare: 84 },
  { ...ld3, id: "air-ld3-ava", name: "AVA · LD3 贵重货物柜", tare: 102 },
  { ...ld345, length: 1400, id: "air-ld345-akw", name: "AKW · LD3-45 双切角贵重货物柜", tare: 96 },
  { ...ld3, id: "air-ld3-yke", name: "YKE · LD3 折叠航空柜（展开）", tare: 96 },
  { id: "air-amp", name: "AMP · 10 英尺航空柜", length: 2310, width: 3040, base: 3040, height: 1540,
    doorWidth: 2890, doorHeight: 1490, outerLength: 2438, outerWidth: 3175, outerBase: 3175,
    outerHeight: 1600, sides: 0, gross: 6804, tare: 292 },
];
export type UldProfile = (typeof ULD_PROFILES)[number];
export const ULD_PREFIX = "uld-contour-";
export function uldProfile(c: ContainerSpec) {
  // Legacy workspace AKE records used exterior dimensions on different axes.
  const custom = c.id?.startsWith("custom-") && c.exclusions?.some(z=>z.id?.startsWith(ULD_PREFIX));
  return ULD_PROFILES.find(p => (p.id === c.id || (custom && p.sides)) &&
    p.length === c.length && p.width === c.width && p.height === c.height);
}
export function doorLeft(c: ContainerSpec) {
  const profile = uldProfile(c);
  const span = profile?.sides === 1 ? profile.base : c.width;
  return Math.max(0, (span - c.doorWidth) / 2);
}
export function measuredShoulder(c: ContainerSpec) {
  const zones = c.exclusions?.filter(zone => zone.id.startsWith(ULD_PREFIX)) ?? [];
  const rise = Math.max(0, ...zones.map(zone => zone.z + zone.dz));
  return rise > 0 && rise < c.height ? rise : undefined;
}
export function contourZones(p: UldProfile, rise?: number): SiteExclusion[] {
  if (!p.sides) return [];
  if (rise !== undefined && (!Number.isInteger(rise) || rise < 1 || rise >= p.height)) throw Error("Invalid ULD shoulder");
  // With no measured inside shoulder, keep the entire overhang out of the solver.
  // Each slice uses the widest forbidden extent, rounded outwards.
  const span = (p.width - p.base) / p.sides;
  const height = rise ?? p.height;
  const count = rise ? Math.min(6, rise) : 1;
  const zones: SiteExclusion[] = [];
  for (let i = 0; i < count; i++) {
    const z = Math.floor(height * i / count);
    const dy = Math.ceil(span * (height - z) / height);
    for (const right of p.sides === 2 ? [false, true] : [true]) {
      zones.push({
        id: ULD_PREFIX + (right ? "r" : "l") + i, name: (right ? "右" : "左") + "切角预留 " + (i + 1),
        kind: "reserved", locked: true, x: 0, y: right ? p.width - dy : 0, z,
        dx: p.length, dy, dz: Math.floor(height * (i + 1) / count) - z,
      });
    }
  }
  return zones;
}
export function validContour(c: ContainerSpec, p: UldProfile) {
  if (!p.sides) return true;
  const actual = c.exclusions?.filter(zone => zone.id.startsWith(ULD_PREFIX)) ?? [];
  const expected = contourZones(p, measuredShoulder(c));
  return actual.length === expected.length && expected.every(zone => actual.some(v =>
    v.id === zone.id && v.locked && v.kind === "reserved" && (!v.shape || v.shape === "box") &&
    v.x === zone.x && v.y === zone.y && v.z === zone.z && v.dx === zone.dx && v.dy === zone.dy && v.dz === zone.dz));
}

export const ULD_PRESETS = ULD_PROFILES.map((p): ContainerSpec => ({
  id: p.id, name: p.name, category: "container", loadingAccess: "rear",
  length: p.length, width: p.width, height: p.height, doorWidth: p.doorWidth, doorHeight: p.doorHeight,
  maxWeight: p.gross - p.tare, exclusions: p.sides ? contourZones(p) : undefined,
  specificationNote: "Lufthansa Cargo · 请按实际 ULD 铭牌、内轮廓和航司限载复核。",
}));
