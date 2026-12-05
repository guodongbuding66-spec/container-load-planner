import { palletParts } from "./floor-pallets";
import type { ContainerSpec } from "./types";
import type { SceneSize } from "./camera-fit";

export type TransportDisplayMode = "model" | "wireframe";
export type TransportPart = {
  color?: string;
  name: string;
  shape: "box" | "wheel";
  role: "body" | "frame" | "floor" | "tire" | "glass" | "cab";
  // Coordinates use X=length, Y=height, Z=width, in mm; cargo floor is Y=0.
  position: SceneSize;
  size: SceneSize;
};
export const DEFAULT_TRANSPARENCY = 65;
export const TRANSPORT_COLORS = { body: "#739da6", frame: "#456c79", floor: "#b49b79", tire: "#39434b", glass: "#8ebdce", cab: "#d9e5e8" };
export function transportOpacity(transparency: number) {
  return 1 - Math.min(100, Math.max(0, Number.isFinite(transparency) ? transparency : DEFAULT_TRANSPARENCY)) / 100;
}

/** Authentic exterior CAD geometry for containers, trailers, roll cages, ULD, rail & ship holds. Every panel stays strictly outside the entered cargo envelope. */
export function createTransportParts(space: ContainerSpec, reduced = false): TransportPart[] {
  const { length: l, width: w, height: h } = space;
  if (![l, w, h].every(n => Number.isFinite(n) && n > 0)) return [];
  const id = space.id.toLowerCase();
  const category = space.category ?? (id.startsWith("truck-") ? "truck" : id.startsWith("pallet-") ? "pallet" : "container");
  const parts: TransportPart[] = [];
  const box = (name: string, role: TransportPart["role"], position: SceneSize, size: SceneSize, color?: string) =>
    parts.push({ name, role, position, size, shape: "box", ...(color ? { color } : {}) });

  // 1. Warehouse Roll Cage (steel wire mesh cage + 4 caster wheels)
  if (id.includes("roll-cage")) {
    const base = Math.max(25, Math.min(80, (space.baseHeight ?? 150) * 0.32));
    const casterD = Math.max(40, Math.min(110, (space.baseHeight ?? 150) - base));
    const post = Math.max(16, Math.min(32, Math.min(l, w) * 0.035));
    const wire = Math.max(8, post * 0.35);
    box("roll-cage-deck", "floor", [0, -base / 2, 0], [l + post * 2, base, w + post * 2], "#64748b");
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      box("cage-corner-post", "frame", [sx * (l / 2 + post / 2), h / 2, sz * (w / 2 + post / 2)], [post, h + base, post], "#475569");
      parts.push({ name: "wheel", role: "tire", shape: "wheel", position: [sx * (l * 0.38), -base - casterD / 2, sz * (w * 0.38)], size: [casterD, casterD, casterD * 0.36], color: "#1e293b" });
    }
    // Top & mid perimeter rails on left, right, and rear (front open for loading)
    for (const yFrac of reduced ? [0.5, 0.98] : [0.25, 0.5, 0.75, 0.98]) {
      const y = h * yFrac;
      for (const sz of [-1, 1]) box("cage-side-rail", "frame", [0, y, sz * (w / 2 + wire / 2)], [l, wire, wire], "#94a3b8");
      box("cage-rear-rail", "frame", [-l / 2 - wire / 2, y, 0], [wire, wire, w], "#94a3b8");
    }
    const vBars = reduced ? 2 : 4;
    for (let i = 1; i <= vBars; i++) {
      const x = -l / 2 + (i * l) / (vBars + 1);
      for (const sz of [-1, 1]) box("cage-mesh-bar", "frame", [x, h / 2, sz * (w / 2 + wire / 2)], [wire, h * 0.96, wire], "#94a3b8");
    }
    if (!reduced) {
      for (let i = 1; i <= 3; i++) {
        const z = -w / 2 + (i * w) / 4;
        box("cage-rear-mesh", "frame", [-l / 2 - wire / 2, h / 2, z], [wire, h * 0.96, wire], "#94a3b8");
      }
    }
    return parts;
  }

  // 2. Standard Pallets
  if (category === "pallet") {
    const base = space.baseHeight ?? 144;
    if (base > 0) for (const p of palletParts(l, w, base)) box(`pallet-${p.kind}`, "floor", [p.x + p.dx / 2 - l / 2, p.z + p.dz / 2 - base, p.y + p.dy / 2 - w / 2], [p.dx, p.dz, p.dy]);
    return parts;
  }

  const t = Math.max(4, Math.min(45, Math.min(l, w, h) * 0.018));
  const open = space.loadingAccess === "open";
  const rack = category === "container" && /(?:20|40)fr$/i.test(id);
  const openTop = category === "container" && /(?:20|40)ot$/i.test(id);
  const reefer = /(?:rf|rh)$/i.test(id);
  const airUld = id.includes("air-ld3") || id.includes("ake");
  const railBoxcar = id.includes("rail-boxcar");
  const vesselHold = id.includes("bulk-cargo-hold");
  const stepDeck = id.includes("step-deck");
  const flatbed = category === "truck" && open;
  const wallHeight = open ? Math.min(h, w) : h;

  // 3. Air ULD LD3 (AKE aluminum contour container with canvas curtain front trim)
  if (airUld) {
    const baseT = Math.max(14, t * 1.1);
    box("uld-base-plate", "floor", [0, -baseT / 2, 0], [l + baseT * 2, baseT, w + baseT * 2], "#94a3b8");
    box("front-wall", "body", [-l / 2 - t / 2, h / 2, 0], [t, h, w], "#cbd5e1");
    box("roof", "body", [0, h + t / 2, 0], [l + 2 * t, t, w + 2 * t], "#e2e8f0");
    for (const side of [-1, 1]) {
      box("side-wall", "body", [0, h / 2, side * (w / 2 + t / 2)], [l, h, t], "#cbd5e1");
      box("uld-curtain-frame", "frame", [l / 2 + t * 0.8, h / 2, side * (w / 2 + t * 0.8)], [t * 1.4, h, t * 1.4], "#ea580c");
    }
    box("uld-top-trim", "frame", [l / 2 + t * 0.8, h + t * 0.8, 0], [t * 1.4, t * 1.4, w + 2 * t], "#ea580c");
    box("uld-contour-brace", "frame", [l / 2 + t * 0.8, h * 0.16, 0], [t * 1.2, h * 0.32, w * 0.96], "#94a3b8");
    return parts;
  }

  // 4. Breakbulk Vessel Hold (heavy hull plating + hatch coaming rim)
  if (vesselHold) {
    const hullT = Math.max(80, t * 3);
    box("floor", "floor", [0, -hullT / 2, 0], [l + hullT * 2, hullT, w + hullT * 2], "#475569");
    box("front-wall", "body", [-l / 2 - hullT / 2, h / 2, 0], [hullT, h, w], "#64748b");
    box("rear-frame", "body", [l / 2 + hullT / 2, h / 2, 0], [hullT, h, w], "#64748b");
    for (const side of [-1, 1]) {
      box("side-wall", "body", [0, h / 2, side * (w / 2 + hullT / 2)], [l, h, hullT], "#475569");
      box("hatch-coaming-side", "frame", [0, h + hullT * 0.75, side * (w / 2 + hullT * 0.5)], [l + hullT * 2, hullT * 1.5, hullT * 1.4], "#334155");
    }
    for (const sx of [-1, 1]) {
      box("hatch-coaming-end", "frame", [sx * (l / 2 + hullT * 0.5), h + hullT * 0.75, 0], [hullT * 1.4, hullT * 1.5, w], "#334155");
    }
    return parts;
  }

  // Floor & heavy base structure
  const floorThickness = rack ? Math.max(t * 4.5, 220) : t;
  box("floor", "floor", [0, -floorThickness / 2, 0], [l + 2 * t, floorThickness, w + 2 * t], rack ? "#334155" : reefer ? "#cbd5e1" : undefined);
  if (!reduced) {
    const crossMembers = Math.min(24, Math.max(4, Math.ceil(l / 625)));
    for (let i = 0; i < crossMembers; i++) {
      box("floor-crossmember", "frame", [-l / 2 + (i + 0.5) * l / crossMembers, -floorThickness - 0.25 * t, 0], [1.25 * t, 0.5 * t, w]);
    }
  }
  // Flat-rack side I-beam girders & forklift pockets below floor
  if (rack) {
    for (const side of [-1, 1]) {
      box("flatrack-girder", "frame", [0, -floorThickness / 2, side * (w / 2 + t * 1.2)], [l + 2 * t, floorThickness, t * 1.2], "#1e3a5f");
    }
  }

  if (!flatbed) {
    const bodyColor = railBoxcar ? "#7c4a3a" : reefer ? "#e2e8f0" : rack ? "#1e40af" : openTop ? "#2563eb" : undefined;
    box("front-wall", "body", [-l / 2 - t / 2, wallHeight / 2, 0], [t, wallHeight, w], bodyColor);
    if (!rack) for (const side of [-1, 1]) {
      box("side-wall", "body", [0, wallHeight / 2, side * (w / 2 + t / 2)], [l, wallHeight, t], bodyColor);
      const ribs = reduced ? Math.min(12, Math.max(4, Math.ceil(l / 1050))) : Math.min(48, Math.max(6, Math.ceil(l / 295)));
      for (let i = 0; i < ribs; i++) {
        box("wall-rib", "body", [-l / 2 + (i + 0.5) * l / ribs, wallHeight / 2, side * (w / 2 + t * 1.15)], [Math.min(l / ribs * 0.42, t * 2.3), wallHeight * 0.93, t * 0.65], bodyColor);
      }
      // Reefer exterior red airflow load-line marker band (strictly outside side wall)
      if (reefer) {
        box("reefer-red-line", "frame", [0, Math.max(t, h - 130), side * (w / 2 + t * 1.6)], [l * 0.96, Math.max(18, t * 0.8), t * 0.3], "#dc2626");
      }
      // Rail boxcar center sliding side doors
      if (railBoxcar) {
        box("rail-sliding-door", "frame", [0, wallHeight * 0.48, side * (w / 2 + t * 1.8)], [Math.min(3200, l * 0.22), wallHeight * 0.88, t * 0.7], "#5c3428");
      }
    }
    if (!open) {
      box("roof", "body", [0, h + t / 2, 0], [l + 2 * t, t, w + 2 * t], bodyColor);
      if (!reduced) {
        const ribs = Math.min(24, Math.max(4, Math.ceil(l / 535)));
        for (let i = 0; i < ribs; i++) box("roof-rib", "body", [-l / 2 + (i + 0.5) * l / ribs, h + t * 1.15, 0], [t * 1.8, t * 0.3, w * 0.93], bodyColor);
      }
      if (railBoxcar) {
        box("rail-roofwalk", "frame", [0, h + t * 1.7, 0], [l * 0.96, t * 0.4, w * 0.22], "#475569");
      }
    } else if (openTop) {
      // Open-Top removable roof bows positioned cleanly above cargo envelope (y = h + t/2)
      const bowCount = reduced ? 3 : 6;
      for (let i = 1; i <= bowCount; i++) {
        const x = -l / 2 + (i * l) / (bowCount + 1);
        box("opentop-roof-bow", "frame", [x, h + t * 0.6, 0], [t * 0.9, t * 0.9, w + 2 * t], "#1d4ed8");
      }
      box("opentop-rear-header", "frame", [l / 2 + t * 0.7, wallHeight - t * 0.6, 0], [t * 1.2, t * 1.5, w], "#1e3a8a");
    }

    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      box("corner-post", "frame", [x * (l / 2 + t / 2), wallHeight / 2, z * (w / 2 + t / 2)], [t, wallHeight + t, t]);
      for (const y of [0, wallHeight]) box("corner-fitting", "frame", [x * (l / 2 + t * 1.2), y, z * (w / 2 + t * 1.2)], [t * 2.2, t * 2, t * 2.2]);
    }
    for (const z of [-1, 1]) for (const y of [0, wallHeight]) box("side-rail", "frame", [0, y, z * (w / 2 + t * 0.8)], [l, t * 1.4, t * 0.8]);
    if (rack) {
      box("rear-frame", "body", [l / 2 + t / 2, wallHeight / 2, 0], [t, wallHeight, w], bodyColor);
      // Reinforced end-wall vertical stanchions
      for (const sx of [-1, 1]) for (const sz of [-0.3, 0.3]) {
        box("flatrack-stanchion", "frame", [sx * (l / 2 + t * 1.2), wallHeight / 2, sz * w], [t * 1.1, wallHeight * 0.94, t * 1.5], "#1e3a5f");
      }
    } else if (!open && !railBoxcar) {
      const dw = Math.min(w, Math.max(1, space.doorWidth)), dh = Math.min(h, Math.max(1, space.doorHeight));
      for (const side of [-1, 1]) {
        box("rear-door", "body", [l / 2 + t / 2, dh / 2, side * dw / 4], [t, dh, dw / 2 - Math.min(t / 4, dw / 10)], bodyColor);
        for (const fraction of [0.14, 0.37]) box("door-lock-rod", "frame", [l / 2 + t * 1.25, dh / 2, side * dw * fraction], [t * 0.35, dh * 0.88, t * 0.35]);
        box("door-handle", "frame", [l / 2 + t * 1.7, dh * 0.42, side * dw * 0.3], [t * 0.4, t * 1.2, Math.min(dw / 5, t * 4)]);
        if (!reduced) for (const fraction of [0.16, 0.4, 0.63, 0.85]) {
          box("door-hinge", "frame", [l / 2 + t * 1.18, dh * fraction, side * dw * 0.475], [t * 0.55, t * 1.65, t * 2.1]);
          box("door-rod-guide", "frame", [l / 2 + t * 1.26, dh * fraction, side * dw * 0.37], [t * 0.45, t * 0.63, t * 0.95]);
        }
      }
      box("door-header", "frame", [l / 2 + t / 2, (h + dh) / 2, 0], [t, Math.max(t, h - dh), w]);
    } else if (railBoxcar) {
      box("rear-frame", "body", [l / 2 + t / 2, wallHeight / 2, 0], [t, wallHeight, w], bodyColor);
    }
  }

  // Rail bogies & couplers below floor
  if (railBoxcar) {
    const r = Math.min(460, w * 0.16);
    for (const bx of [-l * 0.35, l * 0.35]) {
      box("rail-bogie", "frame", [bx, -r * 0.7 - t, 0], [r * 4.4, r * 0.8, w * 0.75], "#334155");
      for (const ox of [-r * 1.35, r * 1.35]) for (const sz of [-1, 1]) {
        parts.push({ name: "wheel", role: "tire", shape: "wheel", position: [bx + ox, -r - t, sz * (w * 0.34)], size: [r * 2, r * 2, r * 0.32], color: "#1e293b" });
      }
    }
    for (const sx of [-1, 1]) box("rail-coupler", "frame", [sx * (l / 2 + t * 5), -r * 0.5, 0], [t * 7, t * 3, t * 4], "#1e293b");
  }

  if (category === "truck") {
    const radius = Math.min(w * 0.15, h * 0.19, l * 0.09), tireWidth = w * 0.13;
    const cabLength = Math.min(l * 0.23, w * 0.85), cabHeight = h * 0.78;
    box("cab", "cab", [-l / 2 - t * 2 - cabLength / 2, cabHeight / 2 - radius * 0.35, 0], [cabLength, cabHeight, w * 0.9]);
    box("windshield", "glass", [-l / 2 - t * 2 - cabLength - t / 2, cabHeight * 0.65, 0], [t, cabHeight * 0.28, w * 0.75]);
    for (const z of [-1, 1]) box("cab-window", "glass", [-l / 2 - t * 2 - cabLength * 0.52, cabHeight * 0.68, z * w * 0.455], [cabLength * 0.62, cabHeight * 0.3, t]);
    box("chassis", "frame", [-cabLength / 2, -t * 2, 0], [l + cabLength, t * 2, w * 0.68]);
    // Step-Deck gooseneck beam & landing gear structure
    if (stepDeck) {
      const gooseLen = Math.min(l * 0.3, 3800);
      box("step-deck-gooseneck-beam", "frame", [-l / 2 + gooseLen / 2, -t * 3.5, 0], [gooseLen, t * 2.5, w * 0.85], "#334155");
      for (const sz of [-1, 1]) {
        box("landing-gear-leg", "frame", [-l / 2 + gooseLen * 0.85, -radius * 0.9 - t * 2, sz * w * 0.34], [t * 2.2, radius * 1.4, t * 2.2], "#1e293b");
      }
    }
    const axles = [-l / 2 - cabLength * 0.58, -l * 0.27, l * 0.3];
    if (l > 9000) axles.push(l * 0.3 - radius * 2.4);
    for (const x of axles) for (const z of [-1, 1]) parts.push({ name: "wheel", role: "tire", shape: "wheel", position: [x, -radius - t * 2, z * (w / 2 - tireWidth / 2)], size: [radius * 2, radius * 2, tireWidth] });
    box("rear-bumper", "frame", [l / 2 + t * 2, -radius, 0], [t * 2, t * 2, w * 0.8]);
  } else if (reefer) {
    const depth = Math.min(w * 0.14, l * 0.045);
    box("refrigeration-unit", "cab", [-l / 2 - t - depth / 2, wallHeight * 0.52, 0], [depth, wallHeight * 0.72, w * 0.8], "#f1f5f9");
    for (let i = 0; i < 5; i++) box("reefer-grille", "frame", [-l / 2 - t - depth, wallHeight * (0.36 + i * 0.065), 0], [t * 0.3, t * 0.4, w * 0.64], "#475569");
  }
  return parts;
}

/** Includes wheels/cab and the usable envelope, without changing packing dimensions. */
export function transportSceneBounds(space: ContainerSpec, scale: number, mode: TransportDisplayMode, baseY = space.baseHeight ?? 0) {
  const min: SceneSize = [-space.length / 2, 0, -space.width / 2];
  const max: SceneSize = [space.length / 2, space.height, space.width / 2];
  if (mode === "model") for (const p of createTransportParts(space)) for (let i = 0; i < 3; i++) {
    min[i] = Math.min(min[i], p.position[i] - p.size[i] / 2);
    max[i] = Math.max(max[i], p.position[i] + p.size[i] / 2);
  }
  return { size: max.map((n, i) => (n - min[i]) * scale) as SceneSize, origin: [(min[0] + max[0]) / 2 * scale, (min[1] + baseY) * scale, (min[2] + max[2]) / 2 * scale] as SceneSize };
}
