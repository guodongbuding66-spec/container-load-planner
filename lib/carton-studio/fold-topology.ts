import { computeFefcoDieline, type FefcoStyle } from "../packing/fefco-dieline";

export type UnifiedBoxType = FefcoStyle | "US_SIDE_SEAL";

export type PanelRole =
  | "base"
  | "wall"
  | "flap-inner"
  | "flap-outer"
  | "lid"
  | "tuck"
  | "glue"
  | "wing"
  | "lock-tab";

export type HingeEdge = "left" | "right" | "top" | "bottom";

export interface PanelSlotCutout {
  /** Local offset from panel center along panel U axis (mm) */
  uMm: number;
  /** Local offset from panel center along panel V axis (mm) */
  vMm: number;
  widthMm: number;
  heightMm: number;
}

export interface CartonPanelNode {
  id: string;
  role: PanelRole;
  parentId: string | null;
  /** Which edge of the parent panel this panel hinges from */
  hingeEdge: HingeEdge | null;
  /** Exact 2D flat die-line bounding box (mm, origin at root panel center) */
  flatX: number;
  flatY: number;
  widthMm: number;
  heightMm: number;
  /** Fold sign (+1 bends toward +Y upward, -1 bends toward -Y) */
  foldSign: 1 | -1;
  /** Target fold angle at 100% (radians) */
  maxAngleRad: number;
  /** Normalized fold progress [0..1] when this hinge starts and finishes folding */
  stageStart: number;
  stageEnd: number;
  /** Physical board thickness compensation offset along hinge normal (mm) */
  thicknessOffsetMm: number;
  /** Offset along the edge from its midpoint (mm). */
  hingeAlongMm?: number;
  /** Optional lock slots / cutouts on this panel */
  slots?: PanelSlotCutout[];
}

export interface CartonFoldTopology {
  boxType: UnifiedBoxType;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  glueTabMm: number;
  slotWidthMm: number;
  flapHeightMm: number;
  /** Unfolded 2D sheet bounds derived directly from panels (mm) */
  flatBoundsMm: { minX: number; maxX: number; minY: number; maxY: number; widthMm: number; heightMm: number };
  panels: CartonPanelNode[];
}

export interface EvaluatedCartonPanel3D {
  id: string;
  role: PanelRole;
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  /** Current hinge bend angle (radians) */
  angleRad: number;
  /** 3D center in mm (X = sheet X, Y = vertical up, Z = sheet Y) */
  centerMm: [number, number, number];
  /** XYZ Euler rotation matching the 3x3 world basis */
  rotationRad: [number, number, number];
  /** 4 corner vertices in 3D world space (mm) for exact 0%/25%/50%/75%/100% verification */
  cornersMm: [
    [number, number, number],
    [number, number, number],
    [number, number, number],
    [number, number, number],
  ];
  slots?: PanelSlotCutout[];
}

export interface EvaluatedCarton3D {
  boxType: UnifiedBoxType;
  foldPct: number;
  thicknessMm: number;
  panels: EvaluatedCartonPanel3D[];
}

type Vec3 = [number, number, number];
type Mat3 = [Vec3, Vec3, Vec3]; // columns: [uAxis, normalY, vAxis]

function add3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
function mulMatVec(m: Mat3, v: Vec3): Vec3 {
  return [
    m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2],
    m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2],
    m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2],
  ];
}
function mulMat3(a: Mat3, b: Mat3): Mat3 {
  return [mulMatVec(a, b[0]), mulMatVec(a, b[1]), mulMatVec(a, b[2])];
}
function rotX(angle: number): Mat3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [
    [1, 0, 0],
    [0, c, s],
    [0, -s, c],
  ];
}
function rotZ(angle: number): Mat3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [
    [c, s, 0],
    [-s, c, 0],
    [0, 0, 1],
  ];
}

/** Convert 3x3 column-major orthonormal matrix to Three.js XYZ Euler angles. */
function mat3ToEulerXYZ(m: Mat3): [number, number, number] {
  const m11 = m[0][0], m12 = m[1][0], m13 = m[2][0];
  const m22 = m[1][1], m23 = m[2][1];
  const m32 = m[1][2], m33 = m[2][2];
  const sy = Math.max(-1, Math.min(1, m13));
  const y = Math.asin(sy);
  let x = 0;
  let z = 0;
  if (Math.abs(sy) < 0.999999) {
    x = Math.atan2(-m23, m33);
    z = Math.atan2(-m12, m11);
  } else {
    x = Math.atan2(m32, m22);
    z = 0;
  }
  return [x, y, z];
}

/**
 * Build the unified parametric carton topology shared by 2D die-line checks and 3D folding (CF-224).
 * Uses exact millimeter dimensions and physical board thickness (no arbitrary clamping).
 */
const VALID_FOLD_BOX_TYPES: ReadonlySet<string> = new Set(["0201", "0203", "0427", "US_SIDE_SEAL"]);

export function buildCartonFoldTopology(params: {
  boxType: UnifiedBoxType;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  slotWidthMm?: number;
}): CartonFoldTopology {
  const { boxType, lengthMm: L, widthMm: W, heightMm: H, thicknessMm: t } = params;
  if (!VALID_FOLD_BOX_TYPES.has(String(boxType))) {
    throw new RangeError(`Unsupported carton boxType "${String(boxType)}". Expected 0201, 0203, 0427, or US_SIDE_SEAL.`);
  }
  for (const [name, val] of [["lengthMm", L], ["widthMm", W], ["heightMm", H], ["thicknessMm", t]] as const) {
    if (typeof val !== "number" || !Number.isFinite(val) || val <= 0) {
      throw new RangeError(`Invalid fold topology parameter "${name}": must be a finite positive number, got ${String(val)}.`);
    }
  }
  if (L < 20 || L > 4000 || W < 20 || W > 4000 || H < 15 || H > 4000) {
    throw new RangeError(`Out-of-range carton dimensions (${L}x${W}x${H} mm): must be within manufacturable bounds.`);
  }
  if (t < 0.2 || t > 25 || t * 2 >= Math.min(L, W, H)) {
    throw new RangeError(`Invalid board thickness (${t} mm) for carton dimensions (${L}x${W}x${H} mm).`);
  }

  // Query real FEFCO dieline geometry strictly (no silent fallback) so 2D & 3D share identical blank/crease geometry (CF-230, CF-232)
  const fefcoStyle: FefcoStyle = boxType === "US_SIDE_SEAL" ? "0201" : boxType;
  const geo = computeFefcoDieline({ style: fefcoStyle, innerL: L, innerW: W, innerH: H, caliperMm: t, slotWidthMm: params.slotWidthMm });
  const glueTabMm = geo.glueTabMm;
  const slotWidthMm = geo.slotWidthMm;
  const flapHeightMm = geo.flapHeightMm;

  const panels: CartonPanelNode[] = [];
  const addChild = (
    parent: CartonPanelNode,
    spec: {
      id: string;
      role: PanelRole;
      hingeEdge: HingeEdge;
      widthMm: number;
      heightMm: number;
      foldSign: 1 | -1;
      maxAngleRad: number;
      stageStart: number;
      stageEnd: number;
      thicknessOffsetMm?: number;
      hingeAlongMm?: number;
      slots?: PanelSlotCutout[];
    },
  ): CartonPanelNode => {
    let flatX = parent.flatX;
    let flatY = parent.flatY;
    if (spec.hingeEdge === "right") {
      flatX = parent.flatX + parent.widthMm;
      flatY = parent.flatY + (parent.heightMm - spec.heightMm) / 2;
    } else if (spec.hingeEdge === "left") {
      flatX = parent.flatX - spec.widthMm;
      flatY = parent.flatY + (parent.heightMm - spec.heightMm) / 2;
    } else if (spec.hingeEdge === "bottom") {
      flatX = parent.flatX + (parent.widthMm - spec.widthMm) / 2;
      flatY = parent.flatY + parent.heightMm;
    } else if (spec.hingeEdge === "top") {
      flatX = parent.flatX + (parent.widthMm - spec.widthMm) / 2;
      flatY = parent.flatY - spec.heightMm;
    }
    if (spec.hingeEdge === "left" || spec.hingeEdge === "right") flatY += spec.hingeAlongMm ?? 0;
    else flatX += spec.hingeAlongMm ?? 0;
    const node: CartonPanelNode = {
      id: spec.id,
      role: spec.role,
      parentId: parent.id,
      hingeEdge: spec.hingeEdge,
      flatX,
      flatY,
      widthMm: spec.widthMm,
      heightMm: spec.heightMm,
      foldSign: spec.foldSign,
      maxAngleRad: spec.maxAngleRad,
      stageStart: spec.stageStart,
      stageEnd: spec.stageEnd,
      thicknessOffsetMm: spec.thicknessOffsetMm ?? 0,
      ...(spec.hingeAlongMm === undefined ? {} : { hingeAlongMm: spec.hingeAlongMm }),
      ...(spec.slots ? { slots: spec.slots } : {}),
    };
    panels.push(node);
    return node;
  };

  if (boxType === "0427") {
    // FEFCO 0427 Roll-End Tuck-Front Mailer: unified with buildFefco0427Topology exact caliper-compensated sheet dimensions (CF-232)
    const baseL = L + 2 * t;
    const baseW = W + t;
    const wallH = H + t;
    const rollWallH = Math.max(12, H - t);
    const lockTabH = Math.min(18, Math.max(8, t * 3.5));
    const tuckLen = Math.max(14, Math.min(wallH * 0.88, H - 2 * t));
    const slots = geo.mailerLockSlots ?? [];
    const base: CartonPanelNode = {
      id: "base",
      role: "base",
      parentId: null,
      hingeEdge: null,
      flatX: -baseL / 2,
      flatY: -baseW / 2,
      widthMm: baseL,
      heightMm: baseW,
      foldSign: 1,
      maxAngleRad: 0,
      stageStart: 0,
      stageEnd: 0,
      thicknessOffsetMm: 0,
      slots,
    };
    panels.push(base);
    addChild(base, {
      id: "front-wall",
      role: "wall",
      hingeEdge: "bottom",
      widthMm: baseL,
      heightMm: wallH,
      foldSign: 1,
      maxAngleRad: Math.PI / 2,
      stageStart: 0,
      stageEnd: 0.48,
    });
    const backWall = addChild(base, {
      id: "back-wall",
      role: "wall",
      hingeEdge: "top",
      widthMm: baseL,
      heightMm: wallH,
      foldSign: 1,
      maxAngleRad: Math.PI / 2,
      stageStart: 0,
      stageEnd: 0.48,
    });
    const lid = addChild(backWall, {
      id: "top-lid",
      role: "lid",
      hingeEdge: "top",
      widthMm: baseL,
      heightMm: baseW,
      foldSign: 1,
      maxAngleRad: Math.PI / 2,
      stageStart: 0.5,
      stageEnd: 0.82,
      thicknessOffsetMm: t,
    });
    addChild(lid, {
      id: "front-tuck",
      role: "tuck",
      hingeEdge: "top",
      widthMm: Math.max(8, baseL - 2 * t),
      heightMm: tuckLen,
      foldSign: 1,
      maxAngleRad: Math.PI / 2,
      stageStart: 0.78,
      stageEnd: 1.0,
      thicknessOffsetMm: t,
    });
    const leftWall = addChild(base, {
      id: "left-wall",
      role: "wall",
      hingeEdge: "left",
      widthMm: wallH,
      heightMm: baseW,
      foldSign: 1,
      maxAngleRad: Math.PI / 2,
      stageStart: 0,
      stageEnd: 0.48,
    });
    const leftSlots = slots.filter((slot) => slot.uMm < 0);
    const leftRollWall = addChild(leftWall, {
      id: "left-dust-wing",
      role: "wing",
      hingeEdge: "left",
      widthMm: rollWallH,
      heightMm: baseW,
      foldSign: 1,
      maxAngleRad: Math.PI,
      stageStart: 0.48,
      stageEnd: 0.82,
      thicknessOffsetMm: t + (leftSlots[0]?.widthMm ?? 0) / 2,
    });
    leftSlots.forEach((slot, index) => addChild(leftRollWall, {
      id: `left-lock-tab-${index + 1}`,
      role: "lock-tab",
      hingeEdge: "left",
      hingeAlongMm: slot.vMm,
      widthMm: lockTabH,
      heightMm: slot.heightMm,
      foldSign: 1,
      maxAngleRad: 0,
      stageStart: 0.7,
      stageEnd: 0.92,
    }));
    const rightWall = addChild(base, {
      id: "right-wall",
      role: "wall",
      hingeEdge: "right",
      widthMm: wallH,
      heightMm: baseW,
      foldSign: 1,
      maxAngleRad: Math.PI / 2,
      stageStart: 0,
      stageEnd: 0.48,
    });
    const rightSlots = slots.filter((slot) => slot.uMm > 0);
    const rightRollWall = addChild(rightWall, {
      id: "right-dust-wing",
      role: "wing",
      hingeEdge: "right",
      widthMm: rollWallH,
      heightMm: baseW,
      foldSign: 1,
      maxAngleRad: Math.PI,
      stageStart: 0.48,
      stageEnd: 0.82,
      thicknessOffsetMm: t + (rightSlots[0]?.widthMm ?? 0) / 2,
    });
    rightSlots.forEach((slot, index) => addChild(rightRollWall, {
      id: `right-lock-tab-${index + 1}`,
      role: "lock-tab",
      hingeEdge: "right",
      hingeAlongMm: slot.vMm,
      widthMm: lockTabH,
      heightMm: slot.heightMm,
      foldSign: 1,
      maxAngleRad: 0,
      stageStart: 0.7,
      stageEnd: 0.92,
    }));
  } else if (boxType === "US_SIDE_SEAL") {
    // US Side-Seal Wrap-Around Folder: base + front/back walls + hinged top lid + left/right side seal flaps
    const sideSealLen = Math.max(15, Math.min(H, L * 0.35));
    const base: CartonPanelNode = {
      id: "base",
      role: "base",
      parentId: null,
      hingeEdge: null,
      flatX: -L / 2,
      flatY: -W / 2,
      widthMm: L,
      heightMm: W,
      foldSign: 1,
      maxAngleRad: 0,
      stageStart: 0,
      stageEnd: 0,
      thicknessOffsetMm: 0,
    };
    panels.push(base);
    addChild(base, {
      id: "front-wall",
      role: "wall",
      hingeEdge: "bottom",
      widthMm: L,
      heightMm: H,
      foldSign: 1,
      maxAngleRad: Math.PI / 2,
      stageStart: 0,
      stageEnd: 0.48,
    });
    const backWall = addChild(base, {
      id: "back-wall",
      role: "wall",
      hingeEdge: "top",
      widthMm: L,
      heightMm: H,
      foldSign: 1,
      maxAngleRad: Math.PI / 2,
      stageStart: 0,
      stageEnd: 0.48,
    });
    addChild(backWall, {
      id: "top-lid",
      role: "lid",
      hingeEdge: "top",
      widthMm: L,
      heightMm: W,
      foldSign: 1,
      maxAngleRad: Math.PI / 2,
      stageStart: 0.5,
      stageEnd: 0.85,
      thicknessOffsetMm: t,
    });
    const leftWall = addChild(base, {
      id: "left-wall",
      role: "wall",
      hingeEdge: "left",
      widthMm: H,
      heightMm: W,
      foldSign: 1,
      maxAngleRad: Math.PI / 2,
      stageStart: 0,
      stageEnd: 0.48,
    });
    addChild(leftWall, {
      id: "left-side-seal",
      role: "flap-outer",
      hingeEdge: "left",
      widthMm: sideSealLen,
      heightMm: Math.max(8, W - slotWidthMm),
      foldSign: 1,
      maxAngleRad: Math.PI / 2,
      stageStart: 0.72,
      stageEnd: 1.0,
      thicknessOffsetMm: t,
    });
    const rightWall = addChild(base, {
      id: "right-wall",
      role: "wall",
      hingeEdge: "right",
      widthMm: H,
      heightMm: W,
      foldSign: 1,
      maxAngleRad: Math.PI / 2,
      stageStart: 0,
      stageEnd: 0.48,
    });
    addChild(rightWall, {
      id: "right-side-seal",
      role: "flap-outer",
      hingeEdge: "right",
      widthMm: sideSealLen,
      heightMm: Math.max(8, W - slotWidthMm),
      foldSign: 1,
      maxAngleRad: Math.PI / 2,
      stageStart: 0.72,
      stageEnd: 1.0,
      thicknessOffsetMm: t,
    });
  } else {
    // FEFCO 0201 (RSC) & 0203 (Full Overlap): unified with buildSlottedBoxTopology caliper-compensated blank dimensions (CF-232)
    const pL = L + t;
    const pW = W + t;
    const pH = H + 2 * t;
    const outerFlapH = boxType === "0203" ? pW : pW / 2;
    const innerFlapH = pW / 2;
    const flapClearance = slotWidthMm;

    const front: CartonPanelNode = {
      id: "front-wall",
      role: "wall",
      parentId: null,
      hingeEdge: null,
      flatX: -pL / 2,
      flatY: -pH / 2,
      widthMm: pL,
      heightMm: pH,
      foldSign: 1,
      maxAngleRad: 0,
      stageStart: 0,
      stageEnd: 0,
      thicknessOffsetMm: 0,
    };
    panels.push(front);

    // Glue tab on left of front wall
    addChild(front, {
      id: "glue-tab",
      role: "glue",
      hingeEdge: "left",
      widthMm: glueTabMm,
      heightMm: Math.max(8, pH - 2 * t),
      foldSign: 1,
      maxAngleRad: Math.PI / 2,
      stageStart: 0.0,
      stageEnd: 0.48,
    });

    // Wall chain: front (pL) -> right (pW) -> back (pL) -> left (pW)
    const right = addChild(front, {
      id: "right-wall",
      role: "wall",
      hingeEdge: "right",
      widthMm: pW,
      heightMm: pH,
      foldSign: 1,
      maxAngleRad: Math.PI / 2,
      stageStart: 0.0,
      stageEnd: 0.5,
    });
    const back = addChild(right, {
      id: "back-wall",
      role: "wall",
      hingeEdge: "right",
      widthMm: pL,
      heightMm: pH,
      foldSign: 1,
      maxAngleRad: Math.PI / 2,
      stageStart: 0.0,
      stageEnd: 0.5,
    });
    const left = addChild(back, {
      id: "left-wall",
      role: "wall",
      hingeEdge: "right",
      widthMm: pW,
      heightMm: pH,
      foldSign: 1,
      maxAngleRad: Math.PI / 2,
      stageStart: 0.0,
      stageEnd: 0.5,
    });

    // Inner flaps (right & left walls, top & bottom) fold before outer flaps
    for (const [wall, name] of [
      [right, "right"],
      [left, "left"],
    ] as const) {
      addChild(wall, {
        id: `${name}-top-flap`,
        role: "flap-inner",
        hingeEdge: "top",
        widthMm: Math.max(6, pW - flapClearance),
        heightMm: innerFlapH,
        foldSign: 1,
        maxAngleRad: Math.PI / 2,
        stageStart: 0.48,
        stageEnd: 0.74,
      });
      addChild(wall, {
        id: `${name}-bottom-flap`,
        role: "flap-inner",
        hingeEdge: "bottom",
        widthMm: Math.max(6, pW - flapClearance),
        heightMm: innerFlapH,
        foldSign: 1,
        maxAngleRad: Math.PI / 2,
        stageStart: 0.48,
        stageEnd: 0.74,
      });
    }

    // Outer flaps (front & back walls, top & bottom) with physical thickness offset for full-overlap 0203 & RSC 0201
    for (const [wall, name, extraLayer] of [
      [front, "front", 1],
      [back, "back", boxType === "0203" ? 2 : 1],
    ] as const) {
      addChild(wall, {
        id: `${name}-top-flap`,
        role: "flap-outer",
        hingeEdge: "top",
        widthMm: Math.max(6, pL - flapClearance),
        heightMm: outerFlapH,
        foldSign: 1,
        maxAngleRad: Math.PI / 2,
        stageStart: 0.68,
        stageEnd: 1.0,
        thicknessOffsetMm: t * extraLayer,
      });
      addChild(wall, {
        id: `${name}-bottom-flap`,
        role: "flap-outer",
        hingeEdge: "bottom",
        widthMm: Math.max(6, pL - flapClearance),
        heightMm: outerFlapH,
        foldSign: 1,
        maxAngleRad: Math.PI / 2,
        stageStart: 0.68,
        stageEnd: 1.0,
        thicknessOffsetMm: t * extraLayer,
      });
    }
  }

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of panels) {
    minX = Math.min(minX, p.flatX);
    maxX = Math.max(maxX, p.flatX + p.widthMm);
    minY = Math.min(minY, p.flatY);
    maxY = Math.max(maxY, p.flatY + p.heightMm);
  }

  return {
    boxType,
    lengthMm: L,
    widthMm: W,
    heightMm: H,
    thicknessMm: t,
    glueTabMm,
    slotWidthMm,
    flapHeightMm,
    flatBoundsMm: { minX, maxX, minY, maxY, widthMm: maxX - minX, heightMm: maxY - minY },
    panels,
  };
}

/**
 * Evaluate exact 3D panel transforms at any fold percentage (0..100%) by walking the hinge tree.
 * At foldPct = 0, every panel's 3D (x, z) corners match its 2D flat die-line (flatX, flatY) identically.
 */
export function evaluateFoldedCarton3D(topology: CartonFoldTopology, foldPct: number): EvaluatedCarton3D {
  const f = Math.max(0, Math.min(1, Number.isFinite(foldPct) ? foldPct / 100 : 0));
  const worldTransforms = new Map<string, { center: Vec3; basis: Mat3; widthMm: number; heightMm: number }>();
  const evaluated: EvaluatedCartonPanel3D[] = [];

  for (const node of topology.panels) {
    let center: Vec3;
    let basis: Mat3;
    let angleRad = 0;

    if (!node.parentId || !node.hingeEdge) {
      center = [node.flatX + node.widthMm / 2, 0, node.flatY + node.heightMm / 2];
      basis = [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ];
    } else {
      const parent = worldTransforms.get(node.parentId);
      if (!parent) throw new Error(`Missing parent panel ${node.parentId} for ${node.id}`);
      const span = Math.max(1e-6, node.stageEnd - node.stageStart);
      const localProgress = Math.max(0, Math.min(1, (f - node.stageStart) / span));
      angleRad = localProgress * node.maxAngleRad * node.foldSign;

      // Hinge point in parent local coordinates (u, n, v)
      let hingeLocal: Vec3 = [0, 0, 0];
      let childCenterFromHinge: Vec3 = [0, 0, 0];
      let localRot: Mat3 = [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ];
      const lift = localProgress * node.thicknessOffsetMm;
      const along = node.hingeAlongMm ?? 0;

      if (node.hingeEdge === "right") {
        hingeLocal = [parent.widthMm / 2, lift, along];
        childCenterFromHinge = [node.widthMm / 2, 0, 0];
        localRot = rotZ(angleRad);
      } else if (node.hingeEdge === "left") {
        hingeLocal = [-parent.widthMm / 2, lift, along];
        childCenterFromHinge = [-node.widthMm / 2, 0, 0];
        localRot = rotZ(-angleRad);
      } else if (node.hingeEdge === "bottom") {
        hingeLocal = [along, lift, parent.heightMm / 2];
        childCenterFromHinge = [0, 0, node.heightMm / 2];
        localRot = rotX(-angleRad);
      } else {
        // top
        hingeLocal = [along, lift, -parent.heightMm / 2];
        childCenterFromHinge = [0, 0, -node.heightMm / 2];
        localRot = rotX(angleRad);
      }

      const hingeWorld = add3(parent.center, mulMatVec(parent.basis, hingeLocal));
      basis = mulMat3(parent.basis, localRot);
      center = add3(hingeWorld, mulMatVec(basis, childCenterFromHinge));
    }

    worldTransforms.set(node.id, { center, basis, widthMm: node.widthMm, heightMm: node.heightMm });

    const hw = node.widthMm / 2;
    const hh = node.heightMm / 2;
    const localCorners: Vec3[] = [
      [-hw, 0, -hh],
      [hw, 0, -hh],
      [hw, 0, hh],
      [-hw, 0, hh],
    ];
    const cornersMm = localCorners.map((lc) => add3(center, mulMatVec(basis, lc))) as EvaluatedCartonPanel3D["cornersMm"];

    evaluated.push({
      id: node.id,
      role: node.role,
      widthMm: node.widthMm,
      heightMm: node.heightMm,
      thicknessMm: topology.thicknessMm,
      angleRad,
      centerMm: center,
      rotationRad: mat3ToEulerXYZ(basis),
      cornersMm,
      ...(node.slots ? { slots: node.slots } : {}),
    });
  }

  return {
    boxType: topology.boxType,
    foldPct: f * 100,
    thicknessMm: topology.thicknessMm,
    panels: evaluated,
  };
}

export interface ArtworkRectBlock {
  id: string;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

/**
 * Verify that barcode / QR / shipping mark text blocks stay within panel safe margins
 * and do not overlap one another (CF-224).
 */
export function checkCartonArtworkOverlap(params: {
  panelWidthMm: number;
  panelHeightMm: number;
  safeMarginMm: number;
  blocks: ArtworkRectBlock[];
}): { valid: boolean; outOfBoundsIds: string[]; overlappingPairs: Array<[string, string]>; invalidIds?: string[] } {
  const { panelWidthMm, panelHeightMm, safeMarginMm, blocks } = params;
  const outOfBoundsIds: string[] = [];
  const overlappingPairs: Array<[string, string]> = [];
  const invalidIds: string[] = [];

  const panelInvalid =
    !Number.isFinite(panelWidthMm) ||
    !Number.isFinite(panelHeightMm) ||
    !Number.isFinite(safeMarginMm) ||
    panelWidthMm <= 0 ||
    panelHeightMm <= 0 ||
    safeMarginMm < 0 ||
    safeMarginMm * 2 >= Math.min(panelWidthMm, panelHeightMm);

  if (panelInvalid || !Array.isArray(blocks)) {
    return {
      valid: false,
      outOfBoundsIds: ["__panel__"],
      overlappingPairs: [],
      invalidIds: ["__panel__"],
    };
  }

  const seenIds = new Set<string>();
  const validBlocks: ArtworkRectBlock[] = [];

  for (let idx = 0; idx < blocks.length; idx++) {
    const b = blocks[idx];
    const id = typeof b?.id === "string" && b.id.trim().length > 0 ? b.id : `__invalid_${idx}__`;
    const isDuplicate = seenIds.has(id);
    seenIds.add(id);

    const finite =
      b &&
      typeof b.xMm === "number" &&
      typeof b.yMm === "number" &&
      typeof b.widthMm === "number" &&
      typeof b.heightMm === "number" &&
      Number.isFinite(b.xMm) &&
      Number.isFinite(b.yMm) &&
      Number.isFinite(b.widthMm) &&
      Number.isFinite(b.heightMm) &&
      b.widthMm > 0 &&
      b.heightMm > 0;

    if (!finite || isDuplicate || typeof b?.id !== "string" || !b.id.trim()) {
      invalidIds.push(id);
      outOfBoundsIds.push(id);
      continue;
    }

    if (
      b.xMm < safeMarginMm - 1e-6 ||
      b.yMm < safeMarginMm - 1e-6 ||
      b.xMm + b.widthMm > panelWidthMm - safeMarginMm + 1e-6 ||
      b.yMm + b.heightMm > panelHeightMm - safeMarginMm + 1e-6
    ) {
      outOfBoundsIds.push(b.id);
    }
    validBlocks.push(b);
  }

  for (let i = 0; i < validBlocks.length; i++) {
    const a = validBlocks[i];
    for (let j = i + 1; j < validBlocks.length; j++) {
      const b = validBlocks[j];
      const ox = Math.min(a.xMm + a.widthMm, b.xMm + b.widthMm) - Math.max(a.xMm, b.xMm);
      const oy = Math.min(a.yMm + a.heightMm, b.yMm + b.heightMm) - Math.max(a.yMm, b.yMm);
      if (ox > 1e-6 && oy > 1e-6) {
        overlappingPairs.push([a.id, b.id]);
      }
    }
  }

  return {
    valid: invalidIds.length === 0 && outOfBoundsIds.length === 0 && overlappingPairs.length === 0,
    outOfBoundsIds,
    overlappingPairs,
    ...(invalidIds.length > 0 ? { invalidIds } : {}),
  };
}
