import * as THREE from "three";

export type PbrMaterialPresetId =
  | "kraft-carton"
  | "timber-pallet"
  | "plywood-crate"
  | "hdpe-plastic"
  | "corten-steel"
  | "industrial-floor"
  | "rubber-antislip";

export interface PbrMaterialSpec {
  id: PbrMaterialPresetId;
  labelZh: string;
  labelEn: string;
  baseColor: string;
  roughness: number;
  metalness: number;
  bumpScale: number;
  grainType: "corrugated" | "wood" | "diamond-plate" | "matte" | "ribbed";
}

export const PBR_MATERIAL_SPECS: Record<PbrMaterialPresetId, PbrMaterialSpec> = {
  "kraft-carton": {
    id: "kraft-carton",
    labelZh: "瓦楞牛皮纸箱",
    labelEn: "Corrugated Kraft Carton",
    baseColor: "#c8a378",
    roughness: 0.88,
    metalness: 0.02,
    bumpScale: 0.008,
    grainType: "corrugated",
  },
  "timber-pallet": {
    id: "timber-pallet",
    labelZh: "ISPM-15 实木托盘",
    labelEn: "ISPM-15 Timber Pallet",
    baseColor: "#c9aa7c",
    roughness: 0.82,
    metalness: 0.03,
    bumpScale: 0.015,
    grainType: "wood",
  },
  "plywood-crate": {
    id: "plywood-crate",
    labelZh: "免熏蒸胶合板箱",
    labelEn: "Plywood Export Crate",
    baseColor: "#d5be97",
    roughness: 0.78,
    metalness: 0.02,
    bumpScale: 0.01,
    grainType: "wood",
  },
  "hdpe-plastic": {
    id: "hdpe-plastic",
    labelZh: "HDPE 工业塑料托盘",
    labelEn: "HDPE Plastic Pallet",
    baseColor: "#2e6b9e",
    roughness: 0.42,
    metalness: 0.05,
    bumpScale: 0.005,
    grainType: "matte",
  },
  "corten-steel": {
    id: "corten-steel",
    labelZh: "考登钢集装箱壁板",
    labelEn: "Corten Steel Container Wall",
    baseColor: "#4b6478",
    roughness: 0.56,
    metalness: 0.48,
    bumpScale: 0.02,
    grainType: "ribbed",
  },
  "industrial-floor": {
    id: "industrial-floor",
    labelZh: "浅色工业防滑底板",
    labelEn: "Light Industrial Floor Plate",
    baseColor: "#dce4ea",
    roughness: 0.72,
    metalness: 0.08,
    bumpScale: 0.006,
    grainType: "diamond-plate",
  },
  "rubber-antislip": {
    id: "rubber-antislip",
    labelZh: "高摩擦橡胶防滑垫",
    labelEn: "High-Friction Anti-Slip Mat",
    baseColor: "#2c343d",
    roughness: 0.94,
    metalness: 0.0,
    bumpScale: 0.012,
    grainType: "matte",
  },
};

export function createProceduralSurfaceTexture(
  spec: PbrMaterialSpec,
  tintHex?: string,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = tintHex || spec.baseColor;
  ctx.fillRect(0, 0, 256, 256);

  if (spec.grainType === "wood") {
    ctx.strokeStyle = "rgba(80, 52, 24, 0.14)";
    ctx.lineWidth = 2;
    for (let y = 0; y < 256; y += 9) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(85, y + ((y % 18) - 9) * 0.4, 170, y - ((y % 18) - 9) * 0.4, 256, y);
      ctx.stroke();
    }
  } else if (spec.grainType === "corrugated") {
    ctx.fillStyle = "rgba(92, 62, 30, 0.07)";
    for (let x = 0; x < 256; x += 6) {
      ctx.fillRect(x, 0, 2, 256);
    }
  } else if (spec.grainType === "diamond-plate") {
    ctx.strokeStyle = "rgba(100, 116, 139, 0.18)";
    ctx.lineWidth = 1.5;
    for (let y = 0; y < 256; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    for (let x = 0; x < 256; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
  } else if (spec.grainType === "ribbed") {
    for (let x = 0; x < 256; x += 16) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
      ctx.fillRect(x, 0, 5, 256);
      ctx.fillStyle = "rgba(15, 23, 42, 0.12)";
      ctx.fillRect(x + 8, 0, 5, 256);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function buildPbrMaterial(
  presetId: PbrMaterialPresetId,
  options?: { tintHex?: string; opacity?: number; transparent?: boolean },
): THREE.MeshStandardMaterial {
  const spec = PBR_MATERIAL_SPECS[presetId];
  const map = createProceduralSurfaceTexture(spec, options?.tintHex);
  return new THREE.MeshStandardMaterial({
    color: map ? "#ffffff" : (options?.tintHex ?? spec.baseColor),
    ...(map ? { map } : {}),
    roughness: spec.roughness,
    metalness: spec.metalness,
    opacity: options?.opacity ?? 1,
    transparent: options?.transparent ?? (options?.opacity !== undefined && options.opacity < 1),
  });
}

export function disposePbrMaterial(material: THREE.MeshStandardMaterial | null | undefined): void {
  if (!material) return;
  material.map?.dispose();
  material.roughnessMap?.dispose();
  material.bumpMap?.dispose();
  material.dispose();
}
