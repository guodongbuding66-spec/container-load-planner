export type MeshSourceUnit = "mm" | "cm" | "m" | "in";

export interface RawTriangleMesh {
  positions: Float32Array | number[];
  indices?: Uint32Array | number[];
  unit?: MeshSourceUnit;
}

export interface PreprocessedMeshResult {
  positionsMm: Float32Array;
  triangleCount: number;
  vertexCount: number;
  boundsMm: { length: number; width: number; height: number };
  centerOfMassMm: { x: number; y: number; z: number };
  volumeMm3: number;
  fillRatio: number;
  watertightHint: boolean;
  decimated: boolean;
  warnings: string[];
}

const UNIT_SCALE_TO_MM: Record<MeshSourceUnit, number> = {
  mm: 1,
  cm: 10,
  m: 1000,
  in: 25.4,
};

export function preprocessCadMesh(
  mesh: RawTriangleMesh,
  options?: { maxPreviewTriangles?: number },
): PreprocessedMeshResult {
  const warnings: string[] = [];
  const scale = UNIT_SCALE_TO_MM[mesh.unit ?? "mm"];
  const maxTris = Math.max(100, options?.maxPreviewTriangles ?? 24_000);

  const rawPos = mesh.positions;
  const triCountRaw = mesh.indices ? Math.floor(mesh.indices.length / 3) : Math.floor(rawPos.length / 9);
  if (triCountRaw <= 0) {
    return {
      positionsMm: new Float32Array(0),
      triangleCount: 0,
      vertexCount: 0,
      boundsMm: { length: 0, width: 0, height: 0 },
      centerOfMassMm: { x: 0, y: 0, z: 0 },
      volumeMm3: 0,
      fillRatio: 0,
      watertightHint: false,
      decimated: false,
      warnings: ["网格不包含有效三角形面片。 / Mesh contains no valid triangles."],
    };
  }

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  const getCoord = (tri: number, v: number): [number, number, number] => {
    const idx = mesh.indices ? mesh.indices[tri * 3 + v] * 3 : (tri * 3 + v) * 3;
    return [rawPos[idx] * scale, rawPos[idx + 1] * scale, rawPos[idx + 2] * scale];
  };

  for (let t = 0; t < triCountRaw; t++) {
    for (let v = 0; v < 3; v++) {
      const [x, y, z] = getCoord(t, v);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;
    }
  }

  const length = Math.max(0, maxX - minX);
  const width = Math.max(0, maxY - minY);
  const height = Math.max(0, maxZ - minZ);

  let signedVol6 = 0;
  let cxAcc = 0, cyAcc = 0, czAcc = 0;
  for (let t = 0; t < triCountRaw; t++) {
    const a = getCoord(t, 0);
    const b = getCoord(t, 1);
    const c = getCoord(t, 2);
    const ax = a[0] - minX, ay = a[1] - minY, az = a[2] - minZ;
    const bx = b[0] - minX, by = b[1] - minY, bz = b[2] - minZ;
    const cx = c[0] - minX, cy = c[1] - minY, cz = c[2] - minZ;

    const v6 =
      ax * (by * cz - bz * cy) +
      ay * (bz * cx - bx * cz) +
      az * (bx * cy - by * cx);
    signedVol6 += v6;
    cxAcc += v6 * (ax + bx + cx) * 0.25;
    cyAcc += v6 * (ay + by + cy) * 0.25;
    czAcc += v6 * (az + bz + cz) * 0.25;
  }

  const absVol = Math.abs(signedVol6) / 6;
  const bboxVol = Math.max(1e-6, length * width * height);
  const fillRatio = Number(Math.min(1, absVol / bboxVol).toFixed(4));
  const watertightHint = absVol > 1e-3 && fillRatio >= 0.02 && fillRatio <= 1.001;

  const centerOfMassMm =
    Math.abs(signedVol6) > 1e-6
      ? {
          x: Number((cxAcc / signedVol6).toFixed(2)),
          y: Number((cyAcc / signedVol6).toFixed(2)),
          z: Number((czAcc / signedVol6).toFixed(2)),
        }
      : {
          x: Number((length / 2).toFixed(2)),
          y: Number((width / 2).toFixed(2)),
          z: Number((height / 2).toFixed(2)),
        };

  const decimated = triCountRaw > maxTris;
  const step = decimated ? Math.ceil(triCountRaw / maxTris) : 1;
  const keptTris = Math.ceil(triCountRaw / step);
  const positionsMm = new Float32Array(keptTris * 9);

  let out = 0;
  for (let t = 0; t < triCountRaw; t += step) {
    for (let v = 0; v < 3; v++) {
      const [x, y, z] = getCoord(t, v);
      positionsMm[out++] = x - minX;
      positionsMm[out++] = y - minY;
      positionsMm[out++] = z - minZ;
    }
  }

  if (decimated) {
    warnings.push(`原始网格共 ${triCountRaw} 个三角面，已按步长 ${step} 抽稀至 ${keptTris} 面以保证 3D 流畅渲染。`);
  }

  return {
    positionsMm,
    triangleCount: keptTris,
    vertexCount: keptTris * 3,
    boundsMm: {
      length: Number(length.toFixed(2)),
      width: Number(width.toFixed(2)),
      height: Number(height.toFixed(2)),
    },
    centerOfMassMm,
    volumeMm3: Number(absVol.toFixed(2)),
    fillRatio,
    watertightHint,
    decimated,
    warnings,
  };
}
