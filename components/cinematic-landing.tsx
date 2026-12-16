"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { ArrowDown, ArrowUpRight, Box, ClipboardList, DoorOpen, Focus, Move3D, PackageCheck, Pause, Play, RotateCcw, ScanLine } from "lucide-react";
import * as THREE from "three";
import { PublicSiteFooter, PublicSiteHeader } from "./public-site-chrome";
import { boxFaceTexture } from "./scene-details";
import { tr, useLanguage } from "./language";
import { useWebGLSupport } from "./use-webgl-support";
import { pack } from "../lib/packing/engine";
import { PUBLIC_WORKBENCH_CASES } from "../lib/packing/industry-cases";
import type { PackingResult, PlacedBox } from "../lib/packing/types";

interface HeroCaseConfig {
  id: string;
  presetKey: keyof typeof PUBLIC_WORKBENCH_CASES;
  labelZh: string;
  labelEn: string;
  appQuery: string;
}

const HERO_CASE_CONFIGS: readonly HeroCaseConfig[] = [
  {
    id: "shed-kit-40hq",
    presetKey: "shed-kit",
    labelZh: "40HQ · 工具房多箱套装混装",
    labelEn: "40HQ · Multi-Carton Kit Load",
    appQuery: "/app?preset=shed-kit",
  },
  {
    id: "crate-pallet-20gp",
    presetKey: "pallet-crate",
    labelZh: "20GP · 预装木箱",
    labelEn: "20GP · Prepacked Crates",
    appQuery: "/app?preset=pallet-crate",
  },
  {
    id: "loose-mixed-40hq",
    presetKey: "mixed-loose",
    labelZh: "40HQ · 外贸散箱多 SKU 混装",
    labelEn: "40HQ · Mixed Loose Cartons",
    appQuery: "/app?preset=mixed-loose",
  },
];

interface SolvedHeroCase extends HeroCaseConfig {
  containerZh: string;
  containerEn: string;
  dimsMm: [number, number, number];
  plan: PackingResult;
  colors: string[];
  loadedSummaryZh: string;
  loadedSummaryEn: string;
  utilPct: string;
  grossKg: string;
}

function buildSolvedHeroCases(): SolvedHeroCase[] {
  return HERO_CASE_CONFIGS.map((cfg) => {
    const def = PUBLIC_WORKBENCH_CASES[cfg.presetKey];
    const plan = pack({
      container: def.container,
      products: def.products,
      mode: "mixed",
      clearance: 10,
      strategy: "practical",
    });
    const util = (plan.metrics.volumeUtilization * 100).toFixed(1) + "%";
    const gross = `${Math.round(plan.metrics.grossWeight).toLocaleString()} kg`;
    const colors = Array.from(new Set(def.products.map((p) => p.color || "#0f766e")));
    return {
      ...cfg,
      containerZh: `${def.container.name} (${def.container.length}×${def.container.width}×${def.container.height} mm)`,
      containerEn: `${def.container.name} (${def.container.length}×${def.container.width}×${def.container.height} mm)`,
      dimsMm: [def.container.length, def.container.width, def.container.height],
      plan,
      colors: colors.length ? colors : ["#0f766e", "#0284c7", "#d97706"],
      loadedSummaryZh: `${plan.metrics.loadedCount} / ${plan.metrics.requestedCount} 箱 · 实算坐标`,
      loadedSummaryEn: `${plan.metrics.loadedCount} / ${plan.metrics.requestedCount} units · Solved`,
      utilPct: util,
      grossKg: gross,
    };
  });
}

const SEVEN_ACTS = [
  {
    no: "01",
    range: "0–12%",
    titleZh: "真实工业柜体与门洞约束",
    titleEn: "True Industrial Container & Door Bounds",
    descZh: "按 ISO 真实内径、波纹侧壁、门框净高宽与柜内障碍禁占区建立数字孪生基线，拒绝理想化立方体估算。",
    descEn: "Built from true ISO interior geometry, corrugated walls, door frame limits, and 3D keep-clear obstacles.",
    metricZh: "门洞净高宽 · 柜内 3D 禁占区 · 实时标尺",
    metricEn: "Door clearance · 3D obstacles · Live mm rulers",
  },
  {
    no: "02",
    range: "12–24%",
    titleZh: "从 Excel 订单到真实尺寸实体",
    titleEn: "Excel Order Lines to Physical Cargo Entities",
    descZh: "直接粘贴客户装箱表或导入 CSV/XLSX，自动校验毫米/厘米/英寸单位、单箱毛重、堆叠朝向与多箱成套比例。",
    descEn: "Paste customer tables or import CSV/XLSX with automatic unit validation, gross weight, and kit ratios.",
    metricZh: "多箱套装守恒 · 负尺寸与超门洞硬拦截",
    metricEn: "Kit conservation · Negative & over-door guards",
  },
  {
    no: "03",
    range: "24–38%",
    titleZh: "专业包装工程、刀模与六面唛头",
    titleEn: "Packaging Engineering, Dielines & 6-Face Marks",
    descZh: "完整集成 Carton Artwork Studio v2.0.0 与 FEFCO 0201/0203/0427 刀模、3D 折叠预览、六面真实 3D 唛头与 1:1 mm PDF。",
    descEn: "Unified Carton Artwork Studio v2.0.0 & FEFCO 0201/0203/0427 dielines, 3D folding, 6-face marks, and 1:1 mm PDF.",
    metricZh: "0 奇度切线顶点 · Code 128-B / ITF-14 / QR 矢量",
    metricEn: "0 odd-degree vertices · Vector Code128 / ITF-14 / QR",
  },
  {
    no: "04",
    range: "38–55%",
    titleZh: "双策略求解与门洞/承重硬校验",
    titleEn: "Dual-Strategy Solver & Independent Verification",
    descZh: "现场易执行与高密度参考同源求解，独立校验器逐箱核查越界、碰撞、底面承托与整柜载重上限。",
    descEn: "Practical and high-density strategies run side-by-side with an independent coordinate, overlap, and support auditor.",
    metricZh: "现场易执行 × 高密度参考 · 零重叠坐标",
    metricEn: "Practical × High-Density · Zero-overlap coordinates",
  },
  {
    no: "05",
    range: "55–70%",
    titleZh: "手动摆位与精确坐标",
    titleEn: "Manual placement and exact coordinates",
    descZh: "紧凑属性检查器 + 三轴手柄实时实体跟随，支持绝对坐标/相对偏移、Pivot 基准点、整托刚体、余货池与 A/B/C 分支对比。",
    descEn: "Compact inspector + live 3-axis entity drag, absolute/offset Type-In, pivot modes, full-pallet rigid move, and A/B/C branches.",
    metricZh: "实体实时跟随 · 错误箱位一键定位修复",
    metricEn: "Live entity follow · Click-to-locate error repair",
  },
  {
    no: "06",
    range: "70–85%",
    titleZh: "诚实工程复核与风险分层",
    titleEn: "Honest Engineering Review & Risk Stratification",
    descZh: "轴荷配重、重心分布、多站 LIFO 与压溃热力图直达独立复核页；区分试算草稿与正式签发，0 实装样本绝不虚标 100%。",
    descEn: "Axle load, CoG, LIFO, and heatmaps live in a dedicated Review view; draft vs. executable release gates stay strictly separated.",
    metricZh: "复核失败阻断正式签发 · 0 样本标未评估",
    metricEn: "Failed checks block formal release · Honest N/A on 0 samples",
  },
  {
    no: "07",
    range: "85–100%",
    titleZh: "从计算到仓库现场扫码交付",
    titleEn: "From Calculation to Warehouse Crew Handover",
    descZh: "纯净清单与导出中心一键输出外贸装箱单 PL、PDF、三维坐标 CSV/JSON、逐托指导书与免登录 `/crew` 手机扫码装柜页。",
    descEn: "Dedicated Exports view delivers Packing Lists, PDFs, 3D coordinate CSV/JSON, and login-free `/crew` mobile scan handover.",
    metricZh: "纯净导出中心 · /crew 现场扫码 · /integrations API",
    metricEn: "Clean Exports · /crew Mobile Scan · /integrations API",
  },
];

const WORKFLOW_LABELS = [
  ["柜型与门洞","Container"], ["导入订单","Order"], ["包装与打托","Packaging"], ["装柜试算","Solve"],
  ["三维摆位","3D position"], ["工程复核","Review"], ["清单与交付","Handover"],
] as const;
const WORKFLOW_NEEDS = [
  ["柜内放得下，货也得过得了门。先确认柜体、门框和障碍占了多少空间。","Check that cartons clear the door as well as fit inside. Record wall clearance and obstacles before loading."],
  ["一份订单常混用不同单位，同一套产品也可能拆成多种箱型。先把每箱尺寸、重量和数量对齐。","Orders often mix units and split a kit across several carton types. Confirm dimensions, weight and quantity first."],
  ["别等到打样才发现木箱过高或唛头印错面。先看外尺寸、底座和真实折叠位置。","Catch an oversized crate or a mark placed on the wrong face before making the first sample."],
  ["装得多和好装卸是两个问题。先比较可装箱数与余货，再选择现场可执行的方案。","Compare how many units fit and what stays behind before choosing a layout the crew can actually load."],
  ["给重货留出位置或纠正几毫米偏差时，可直接拖动，也可输入准确坐标。支持吸附、防撞和一键复位。","Drag cartons or enter exact coordinates to reserve space or correct small offsets. Face snapping, collision checks, and reset are available."],
  ["总重合格仍可能偏载或出现承托不足。把重心、层间承重和装卸顺序一起复核。","A load within the total weight limit can still be unbalanced or under-supported. Check distribution, support and unloading order together."],
  ["把最终箱位、装柜顺序和清单交给现场人员，让仓库按同一版本操作。","Give the crew one version of the packing list, coordinates and loading sequence."],
] as const;
const HERO_VIEWS = [
  { id: "overview", zh: "全景", en: "Overview", icon: Box, yaw: -0.13, pitch: 0, scale: 1, viewBox: "0 0 590 225" },
  { id: "cargo", zh: "货物特写", en: "Cargo detail", icon: Focus, yaw: 0.17, pitch: -0.14, scale: 1.28, viewBox: "88 26 375 156" },
  { id: "door", zh: "柜门", en: "Doors", icon: DoorOpen, yaw: -0.98, pitch: 0.04, scale: 1.13, viewBox: "340 14 242 188" },
] as const;
type HeroView = (typeof HERO_VIEWS)[number];

const DEMO_DOOR_MAX_ANGLE = Math.PI * 0.62;

function DemoCartonBatch({ cartons, length, width, height, scale }: {
  cartons: readonly PlacedBox[];
  length: number;
  width: number;
  height: number;
  scale: number;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const { sku, color, dx, dy, dz, orientation } = cartons[0];
  const up = orientation[2];
  const materials = useMemo(() => {
    const surface = (w: number, h: number, verticalAxis?: string) => new THREE.MeshStandardMaterial({
      map: boxFaceTexture(sku, color, w, h, { up: verticalAxis, seam: !verticalAxis, maxTextureEdge: 256 }),
      roughness: .75,
    });
    const end = surface(dy, dz, up);
    const side = surface(dx, dz, up);
    const top = surface(dx, dy);
    return [end, end, top, top, side, side];
  }, [sku, color, dx, dy, dz, up]);
  useEffect(() => () => {
    for (const material of new Set(materials)) {
      material.map?.dispose();
      material.dispose();
    }
  }, [materials]);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const pose = new THREE.Object3D();
    pose.scale.set(
      Math.max(.015, dx * scale - .006),
      Math.max(.015, dz * scale - .006),
      Math.max(.015, dy * scale - .006),
    );
    cartons.forEach((box, index) => {
      pose.position.set(
        -length / 2 + (box.x + box.dx / 2) * scale,
        -height / 2 + (box.z + box.dz / 2) * scale,
        -width / 2 + (box.y + box.dy / 2) * scale,
      );
      pose.updateMatrix();
      mesh.setMatrixAt(index, pose.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [cartons, length, width, height, scale, dx, dy, dz]);
  return <instancedMesh ref={ref} args={[undefined, materials, cartons.length]} name={`demo-cartons:${sku}`}>
    <boxGeometry args={[1, 1, 1]}/>
  </instancedMesh>;
}

function IndustrialContainer3D({
  dimsMm,
  placements,
  paused,
  reducedMotion,
  view,
  doorOpen,
  cursorParallax = { x: 0, y: 0 },
}: {
  dimsMm: [number, number, number];
  placements: readonly PlacedBox[];
  paused: boolean;
  reducedMotion: boolean;
  view: HeroView;
  doorOpen: number;
  cursorParallax?: { x: number; y: number };
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const s = 0.00055;
  const L = dimsMm[0] * s;
  const W = dimsMm[1] * s;
  const H = dimsMm[2] * s;

  const timeRef = useRef(0);
  const lastFit = useRef("");
  useFrame(({ camera, size }, delta) => {
    const scene = groupRef.current;
    if (!scene) return;
    if (camera instanceof THREE.OrthographicCamera) {
      const fitKey = [size.width,size.height,L,W,H].join("/");
      if (lastFit.current !== fitKey) {
        lastFit.current = fitKey;
        camera.zoom = Math.min(size.width / (L + W + 0.3), size.height / (L * .33 + H + W * .75));
        camera.updateProjectionMatrix();
      }
    }
    if (!paused && !reducedMotion) timeRef.current += delta;
    const idleYaw = Math.sin(timeRef.current * 0.65) * 0.28;
    const targetY = view.yaw + idleYaw + cursorParallax.x * 0.12;
    const targetX = view.pitch + cursorParallax.y * 0.07;
    const ease = reducedMotion ? 1 : Math.min(1, delta * 4);
    scene.rotation.y = THREE.MathUtils.lerp(scene.rotation.y, targetY, ease);
    scene.rotation.x = THREE.MathUtils.lerp(scene.rotation.x, targetX, ease);
    scene.scale.setScalar(THREE.MathUtils.lerp(scene.scale.x, view.scale, ease));
  });

  const batches = useMemo(() => {
    const grouped = new Map<string, PlacedBox[]>();
    for (const carton of placements) {
      const key = JSON.stringify([carton.sku, carton.color, carton.dx, carton.dy, carton.dz, carton.orientation]);
      const batch = grouped.get(key) ?? [];
      batch.push(carton);
      grouped.set(key, batch);
    }
    return [...grouped.entries()];
  }, [placements]);

  const doorAngle = doorOpen * DEMO_DOOR_MAX_ANGLE;
  const outline = useMemo(() => new THREE.BoxGeometry(L, H, W), [L, H, W]);
  useEffect(() => () => outline.dispose(), [outline]);

  return (
    <group ref={groupRef} position={[0, -0.1, 0]}>
      <mesh position={[0, -H / 2, 0]} receiveShadow>
        <boxGeometry args={[L, 0.04, W]} />
        <meshStandardMaterial color="#8b6944" roughness={0.85} />
      </mesh>
      <mesh position={[-L / 2, 0, 0]}>
        <boxGeometry args={[0.04, H, W]} />
        <meshStandardMaterial color="#1e3a5f" metalness={0.45} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0, -W / 2]}>
        <boxGeometry args={[L, H, 0.03]} />
        <meshStandardMaterial color="#1e3a5f" metalness={0.4} roughness={0.55} transparent opacity={0.42} />
      </mesh>
      <mesh position={[0, 0, W / 2]}>
        <boxGeometry args={[L, H, 0.03]} />
        <meshStandardMaterial color="#1e3a5f" metalness={0.4} roughness={0.55} transparent opacity={0.14} />
      </mesh>
      <mesh position={[0, H / 2, 0]}>
        <boxGeometry args={[L, 0.03, W]} />
        <meshStandardMaterial color="#0f172a" metalness={0.5} roughness={0.5} transparent opacity={0.28} />
      </mesh>
      <lineSegments>
        <edgesGeometry args={[outline]} />
        <lineBasicMaterial color="#38bdf8" />
      </lineSegments>
      {/* ISO corner castings & industrial steel frame posts */}
      {([-1, 1] as const).flatMap((sx) =>
        ([-1, 1] as const).flatMap((sy) =>
          ([-1, 1] as const).map((sz) => (
            <mesh key={`corner-${sx}-${sy}-${sz}`} position={[(sx * L) / 2, (sy * H) / 2, (sz * W) / 2]}>
              <boxGeometry args={[0.11, 0.11, 0.11]} />
              <meshStandardMaterial color="#38bdf8" metalness={0.75} roughness={0.28} />
            </mesh>
          )),
        ),
      )}
      {/* Corrugated steel side ribs for authentic industrial silhouette */}
      {Array.from({ length: 11 }).map((_, idx) => {
        const rx = -L / 2 + ((idx + 1) / 12) * L;
        return (
          <mesh key={`rib-${idx}`} position={[rx, 0, -W / 2 - 0.015]}>
            <boxGeometry args={[0.028, H * 0.94, 0.025]} />
            <meshStandardMaterial color="#254c78" metalness={0.55} roughness={0.4} transparent opacity={0.62} />
          </mesh>
        );
      })}

      {[-1, 1].map(side => <group key={side} position={[L / 2, 0, side * W / 2]} rotation={[0, -side * doorAngle, 0]}>
        <mesh position={[0, 0, -side * W / 4]}>
          <boxGeometry args={[.04, H * .96, W / 2 - .02]}/>
          <meshStandardMaterial color="#356c74" metalness={.5} roughness={.48}/>
        </mesh>
        {[.16, .34].map(offset => <mesh key={offset} position={[.028, 0, -side * W * offset]}>
          <boxGeometry args={[.027, H * .89, .022]}/>
          <meshStandardMaterial color="#162e40" metalness={.55} roughness={.48}/>
        </mesh>)}
      </group>)}

      {batches.map(([key, cartons]) => <DemoCartonBatch key={key} cartons={cartons} length={L} width={W} height={H} scale={s}/>)}
    </group>
  );
}

/**
 * CF-211: Seven genuinely distinct visual stage diagrams driven by real solved case data
 * (replaces text-only card switching in the sticky 7-act storytelling stage).
 */
function SevenActVisualStage({
  actIndex,
  solvedCase,
}: {
  actIndex: number;
  solvedCase: SolvedHeroCase;
}) {
  const plan = solvedCase.plan;
  const cog = plan.metrics.centerOfGravity;

  return (
    <div
      data-testid={`act-visual-stage-${actIndex + 1}`}
      style={{
        borderRadius: 12,
        padding: 12,
        background: "var(--bg-subtle)",
        border: "1px solid rgba(56, 189, 248, 0.28)",
        fontVariantNumeric: "tabular-nums",
      }}
    >
      {actIndex === 0 && (
        <svg viewBox="0 0 360 120" width="100%" height="120" role="img" aria-label="ISO Container Door Bounds">
          <rect x="24" y="20" width="260" height="76" rx="4" fill="#d8e9ec" stroke="#2d81a2" strokeWidth="1.5" />
          <rect x="284" y="20" width="46" height="76" rx="2" fill="rgba(217,119,6,0.2)" stroke="#f59e0b" strokeDasharray="4 3" />
          <text x="32" y="42" fill="#284359" fontSize="11" fontWeight="700">{plan.container.name}</text>
          <text x="32" y="60" fill="#526578" fontSize="10">L {plan.container.length} × W {plan.container.width} × H {plan.container.height} mm</text>
          <text x="32" y="78" fill="#0f766e" fontSize="10">Door: {plan.container.doorWidth} × {plan.container.doorHeight} mm · Max {plan.container.maxWeight.toLocaleString()} kg</text>
          <text x="290" y="62" fill="#9e5e14" fontSize="9">DOOR</text>
        </svg>
      )}
      {actIndex === 1 && (
        <div style={{ display: "grid", gap: 6, fontSize: 11 }}>
          <div style={{ color: "#0f766e", fontWeight: 700 }}>Excel / CSV → Physical SKU Entities ({solvedCase.presetKey})</div>
          {PUBLIC_WORKBENCH_CASES[solvedCase.presetKey].products.slice(0, 3).map((prod) => (
            <div key={prod.id} style={{ display: "flex", justifyContent: "space-between", padding: "5px 8px", borderRadius: 6, background: "#e2edf2", borderLeft: `4px solid ${prod.color || "#0f766e"}` }}>
              <strong>{prod.sku}</strong>
              <span>{prod.length}×{prod.width}×{prod.height} mm</span>
              <span>{prod.weight} kg × {prod.quantity}</span>
            </div>
          ))}
        </div>
      )}
      {actIndex === 2 && (
        <svg viewBox="0 0 360 120" width="100%" height="120" role="img" aria-label="FEFCO Dieline and 6-Face Mark">
          <rect x="20" y="34" width="60" height="52" fill="none" stroke="#ef4444" strokeWidth="1.4" />
          <rect x="80" y="34" width="44" height="52" fill="none" stroke="#2d81a2" strokeDasharray="4 3" strokeWidth="1.2" />
          <rect x="124" y="34" width="60" height="52" fill="none" stroke="#ef4444" strokeWidth="1.4" />
          <rect x="184" y="34" width="44" height="52" fill="none" stroke="#2d81a2" strokeDasharray="4 3" strokeWidth="1.2" />
          <rect x="20" y="14" width="60" height="20" fill="none" stroke="#ef4444" strokeWidth="1.2" />
          <rect x="124" y="14" width="60" height="20" fill="none" stroke="#ef4444" strokeWidth="1.2" />
          <rect x="252" y="22" width="90" height="74" rx="6" fill="#d8e9ec" stroke="#0f766e" />
          <text x="262" y="42" fill="#0f766e" fontSize="10" fontWeight="700">6-FACE MARK</text>
          <text x="262" y="58" fill="var(--text-secondary)" fontSize="9">Code 128 / ITF-14</text>
          <text x="262" y="74" fill="#526578" fontSize="9">1:1 mm SVG/DXF/PDF</text>
        </svg>
      )}
      {actIndex === 3 && (
        <div style={{ display: "grid", gap: 8, fontSize: 11 }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "#526578" }}>Real 3D Solver Output ({plan.container.name})</span>
            <strong style={{ color: "#0f766e" }}>{plan.validation.valid ? "0 Overlaps · Valid" : "Check Needed"}</strong>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
            <div style={{ padding: 8, borderRadius: 6, background: "rgba(15,118,110,0.22)" }}>
              <div style={{ fontSize: 10, color: "#526578" }}>Loaded</div>
              <strong>{plan.metrics.loadedCount} / {plan.metrics.requestedCount}</strong>
            </div>
            <div style={{ padding: 8, borderRadius: 6, background: "rgba(2,132,199,0.2)" }}>
              <div style={{ fontSize: 10, color: "#526578" }}>Volume Util</div>
              <strong>{(plan.metrics.volumeUtilization * 100).toFixed(1)}%</strong>
            </div>
            <div style={{ padding: 8, borderRadius: 6, background: "rgba(148,163,184,0.14)" }}>
              <div style={{ fontSize: 10, color: "#526578" }}>Gross Mass</div>
              <strong>{Math.round(plan.metrics.grossWeight).toLocaleString()} kg</strong>
            </div>
          </div>
        </div>
      )}
      {actIndex === 4 && (
        <div style={{ display: "grid", gap: 6, fontSize: 11 }}>
          <div style={{ display: "flex", justifyContent: "space-between", color: "#0f766e", fontWeight: 700 }}>
            <span>CAD Transform Type-In</span>
            <span>Snap 30 mm · Pivot Min-Corner</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
            <div style={{ padding: "6px 8px", borderRadius: 6, border: "1px solid rgba(239,68,68,0.5)", background: "rgba(239,68,68,0.12)" }}>
              <span style={{ color: "#9f2440" }}>X</span> <strong>{Math.round(plan.placements[0]?.x ?? 0)} mm</strong>
            </div>
            <div style={{ padding: "6px 8px", borderRadius: 6, border: "1px solid rgba(34,197,94,0.5)", background: "rgba(34,197,94,0.12)" }}>
              <span style={{ color: "#17694d" }}>Y</span> <strong>{Math.round(plan.placements[0]?.y ?? 0)} mm</strong>
            </div>
            <div style={{ padding: "6px 8px", borderRadius: 6, border: "1px solid rgba(56,189,248,0.5)", background: "rgba(56,189,248,0.12)" }}>
              <span style={{ color: "#1b627c" }}>Z</span> <strong>{Math.round(plan.placements[0]?.z ?? 0)} mm</strong>
            </div>
          </div>
        </div>
      )}
      {actIndex === 5 && (
        <div style={{ display: "grid", gap: 6, fontSize: 11 }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "var(--text-secondary)", fontWeight: 700 }}>Center of Gravity & Floor Load Review</span>
            <span style={{ color: cog.balanced ? "#0f766e" : "#9e5e14", fontWeight: 700 }}>
              {cog.balanced ? "Balanced" : "Check CoG"}
            </span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gap: 3 }}>
            {Array.from({ length: 16 }).map((_, i) => (
              <div key={i} style={{ height: 18, borderRadius: 3, background: i % 5 === 0 ? "#e4b649" : "#2b8d83", opacity: 0.85 }} />
            ))}
          </div>
          <div style={{ fontSize: 10, color: "#526578" }}>
            CoG X {(cog.longitudinalRatio * 100).toFixed(1)}% · Y {(cog.lateralRatio * 100).toFixed(1)}% · Z {(cog.heightRatio * 100).toFixed(1)}%
          </div>
        </div>
      )}
      {actIndex === 6 && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 11 }}>
          <div style={{ padding: 8, borderRadius: 6, background: "rgba(15,118,110,0.2)", border: "1px solid rgba(45,212,191,0.35)" }}>
            <strong style={{ color: "#0f766e" }}>Exports Bundle</strong>
            <div style={{ color: "var(--text-secondary)", marginTop: 3 }}>PL (.xlsx) · PDF Guide · 3D CSV/JSON</div>
          </div>
          <div style={{ padding: 8, borderRadius: 6, background: "#e2edf2", border: "1px solid rgba(56,189,248,0.35)" }}>
            <strong style={{ color: "#1b627c" }}>Warehouse /crew</strong>
            <div style={{ color: "var(--text-secondary)", marginTop: 3 }}>Login-free QR Scan · Step Checklist</div>
          </div>
        </div>
      )}
    </div>
  );
}

export function CinematicLanding() {
  useLanguage();
  const webglSupported = useWebGLSupport();
  const solvedCases = useMemo(() => buildSolvedHeroCases(), []);
  const [selectedCaseId, setSelectedCaseId] = useState(HERO_CASE_CONFIGS[0].id);
  const [progress, setProgress] = useState(82);
  const [playbackRequested,setPlaybackRequested]=useState(false);
  const playbackStarted=useRef(false);
  const playing=playbackRequested&&progress<100;
  useEffect(()=>{
    if(!playing)return;
    const timer=window.setTimeout(()=>setProgress(value=>Math.min(100,value+2)),55);
    return ()=>window.clearTimeout(timer);
  },[playing,progress]);
  const playLoad=()=>{
    if(playing){setPlaybackRequested(false);return;}
    if(!playbackStarted.current||progress>=100)setProgress(0);
    playbackStarted.current=true;
    setPlaybackRequested(true);
  };
  const [doorOpen, setDoorOpen] = useState(0.85);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [paused, setPaused] = useState(false);
  const [viewId, setViewId] = useState<HeroView["id"]>("overview");
  const [viewRevision, setViewRevision] = useState(0);
  const [inspectScene, setInspectScene] = useState(false);
  const [demoVisible,setDemoVisible]=useState(true);
  const demoRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const stage=demoRef.current;
    if(!stage)return;
    const observer=new IntersectionObserver(([entry])=>setDemoVisible(entry.isIntersecting));
    observer.observe(stage);
    return ()=>observer.disconnect();
  },[]);
  const inspect = () => { setInspectScene(true); setPaused(true); };
  const fit = (next:HeroView["id"])=>{
    setViewId(next);
    setViewRevision(value=>value+1);
    setCursorParallax({x:0,y:0});
  };
  const view = HERO_VIEWS.find((option) => option.id === viewId) ?? HERO_VIEWS[0];
  const [activeAct, setActiveAct] = useState(0);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [cursorParallax, setCursorParallax] = useState({ x: 0, y: 0 });
  const [spotlightPos, setSpotlightPos] = useState({ x: 50, y: 35 });

  useEffect(() => {
    if (typeof window === "undefined") return;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        setScrollProgress(Math.max(0, Math.min(1, window.scrollY / maxScroll)));
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq?.addEventListener) return;
    const onChange = () => {
      setReducedMotion(mq.matches);
      setPaused(mq.matches);
      if (mq.matches) {
        setCursorParallax({ x: 0, y: 0 });
        setSpotlightPos({ x: 50, y: 35 });
      }
    };
    const initialPreference = window.setTimeout(onChange, 0);
    mq.addEventListener("change", onChange);
    return () => {
      window.clearTimeout(initialPreference);
      mq.removeEventListener("change", onChange);
    };
  }, []);

  const currentCase = useMemo(
    () => solvedCases.find((c) => c.id === selectedCaseId) ?? solvedCases[0],
    [selectedCaseId, solvedCases],
  );
  const currentAct = SEVEN_ACTS[activeAct] ?? SEVEN_ACTS[0];
  const loadedStepCount = Math.round((progress / 100) * currentCase.plan.placements.length);
  const stepPlacements = useMemo(
    () => currentCase.plan.placements.slice(0, loadedStepCount),
    [currentCase, loadedStepCount],
  );
  const stepTotals = useMemo(() => stepPlacements.reduce(
    (totals, b) => ({ kg: totals.kg + b.weight, mm3: totals.mm3 + b.dx * b.dy * b.dz }),
    { kg: 0, mm3: 0 },
  ), [stepPlacements]);
  const stepUtilization = currentCase.plan.metrics.effectiveVolume > 0
    ? stepTotals.mm3 / currentCase.plan.metrics.effectiveVolume * 100
    : 0;

  return (
    <div
      data-testid="v7-cinematic-landing"
      className="cargofit-landing"
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        background: "var(--bg-canvas)",
        color: "var(--text-primary)",
      }}
    >
      <div
        aria-hidden="true"
        data-testid="landing-scroll-progress"
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          height: 3,
          zIndex: 60,
          background: "linear-gradient(90deg, #14b8a6 0%, #38bdf8 55%, #818cf8 100%)",
          transformOrigin: "0% 50%",
          transform: `scaleX(${scrollProgress.toFixed(4)})`,
          pointerEvents: "none",
        }}
      />
      <PublicSiteHeader />

      <main className="cargofit-landing-content">
        {/* ============================================================
            ACT 01 HERO: Full-Bleed Industrial 3D Digital Twin (CF-161, CF-163)
           ============================================================ */}
        <section
          aria-label={tr("工业 3D 数字孪生首屏", "Industrial 3D Digital Twin Hero")}
          className="cargofit-hero"
        >
          <div className="cargofit-hero-copy">
            <h1 className="cargofit-hero-title">
              <span>{tr("把装柜方案", "Plan the load.")}</span>
              <span>{tr("摆给你看。", "See it fit.")}</span>
            </h1>

            <p>
              {tr(
                "导入订单，自动计算装柜。直接在三维场景里拖动纸箱或整托，预演不同摆法，复核后把方案交给仓库。",
                "Import orders and calculate your load. Move cartons or whole pallets in 3D, compare layouts, and send the checked plan to your warehouse.",
              )}
            </p>

            <div className="cargofit-hero-actions">
              <Link href="/app" className="cargofit-hero-cta" data-testid="hero-cta-app">
                {tr("打开 3D 装柜工作台", "Launch 3D Planner")} <ArrowUpRight size={17} aria-hidden="true" />
              </Link>
              <a href="#cargofit-live-demo" className="cargofit-hero-secondary">
                {tr("查看演示", "Explore examples")} <ArrowDown size={16} aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="cargofit-hero-stage" id="cargofit-live-demo" data-testid="hero-3d-stage">
            {/* Case Selector Tabs */}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {solvedCases.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="cargofit-hero-control"
                    aria-pressed={selectedCaseId === c.id}
                    data-testid={`hero-case-${c.id}`}
                    onClick={() => setSelectedCaseId(c.id)}
                    style={{
                      padding: "6px 10px",
                      borderRadius: 8,
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer",
                      border: selectedCaseId === c.id ? "1px solid #0f766e" : "1px solid rgba(148,163,184,0.28)",
                      background: selectedCaseId === c.id ? "rgba(20, 184, 166, 0.2)" : "#f7fafb",
                      color: selectedCaseId === c.id ? "#0f766e" : "var(--text-secondary)",
                    }}
                  >
                    {tr(c.labelZh, c.labelEn)}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="cargofit-hero-control cargofit-hero-pause"
                data-testid="hero-pause-btn"
                aria-pressed={paused}
                hidden={webglSupported === false || reducedMotion}
                onClick={() => setPaused((p) => !p)}
                style={{
                  padding: "5px 10px",
                  borderRadius: 8,
                  fontSize: 11,
                  background: "#f7fafb",
                  border: "1px solid rgba(148,163,184,0.3)",
                  color: "#284359",
                  cursor: "pointer",
                }}
              >
                {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
                {paused ? tr("继续旋转", "Resume") : tr("暂停旋转", "Pause")}
              </button>
            </div>

            {/* Real WebGL 3D Container Canvas with Clean Poster Fallback */}
            <div
              className="cargofit-hero-viewport"
              ref={demoRef}
              data-inspecting={inspectScene}
              data-playing={playing}
              onPointerDown={event=>{if(event.pointerType!=="touch" && event.target instanceof Element && !event.target.closest(".cargofit-viewport-help"))inspect();}}
              onPointerMove={(e) => {
                if (reducedMotion || paused || e.pointerType === "touch") return;
                const r = e.currentTarget.getBoundingClientRect();
                const nx = ((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * 2;
                const ny = ((e.clientY - r.top) / Math.max(1, r.height) - 0.5) * 2;
                setCursorParallax({ x: Math.max(-1, Math.min(1, nx)), y: Math.max(-1, Math.min(1, ny)) });
                setSpotlightPos({ x: ((e.clientX - r.left) / Math.max(1, r.width)) * 100, y: ((e.clientY - r.top) / Math.max(1, r.height)) * 100 });
              }}
              onPointerLeave={() => setCursorParallax({ x: 0, y: 0 })}
              style={{
                borderRadius: 12,
                overflow: "hidden",
                background: `radial-gradient(circle at ${spotlightPos.x.toFixed(1)}% ${spotlightPos.y.toFixed(1)}%, rgba(56,189,248,0.16), #edf4f6 62%)`,
                position: "relative",
                border: "1px solid rgba(56, 189, 248, 0.22)",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  top: 10,
                  left: 12,
                  zIndex: 3,
                  fontSize: 11,
                  color: "var(--text-secondary)",
                  background: "rgba(255,255,255,0.88)",
                  padding: "4px 8px",
                  borderRadius: 6,
                  pointerEvents: "none",
                }}
              >
                {tr(currentCase.containerZh, currentCase.containerEn)} · {tr("真实求解器实时计算坐标", "Live Solver Coordinates")}
              </div>
              {webglSupported === true ? (
                <Canvas key={viewRevision} orthographic frameloop={demoVisible?"always":"never"}
                  camera={{ position: [3.4, 3.9, 8.2], near: 0.1, far: 80 }}
                  dpr={[1,1.5]}>

                  <ambientLight intensity={0.7} />
                  <directionalLight position={[8, 10, 6]} intensity={1.15} color="#f8fafc" />
                  <directionalLight position={[-6, 4, -6]} intensity={0.45} color="#38bdf8" />
                  <IndustrialContainer3D
                    dimsMm={currentCase.dimsMm}
                    placements={stepPlacements}
                    paused={paused}
                    reducedMotion={reducedMotion}
                    view={view}
                    doorOpen={doorOpen}
                    cursorParallax={reducedMotion ? { x: 0, y: 0 } : cursorParallax}
                  />
                  <OrbitControls makeDefault enableDamping={!reducedMotion}
                    minZoom={10} maxZoom={260} enableZoom={inspectScene} enablePan={inspectScene} onStart={inspect} />
                </Canvas>
              ) : (
                <div style={{ height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: "28px 16px 12px" }}>
                  <svg viewBox={view.viewBox} width="100%" height="220" role="img" data-testid="landing-projected-load" aria-label={tr(currentCase.containerZh, currentCase.containerEn)}>
                    <defs>
                      <linearGradient id="cfSteel" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#e4eff4" />
                        <stop offset="100%" stopColor="#d8e9ec" />
                      </linearGradient>
                    </defs>
                    {/* Container outer corrugated frame */}
                    <polygon points="48,68 410,36 492,62 130,98" fill="#d7e7ef" stroke="#2d81a2" strokeWidth="1.2" opacity="0.55" />
                    <polygon points="48,68 48,176 130,204 130,98" fill="url(#cfSteel)" stroke="#2d81a2" strokeWidth="1.4" />
                    <polygon points="48,176 410,144 492,170 130,204" fill="#6b4f31" stroke="#526578" strokeWidth="1" />
                    <polygon points="48,68 410,36 410,144 48,176" fill="url(#cfSteel)" opacity="0.55" stroke="#2d81a2" strokeWidth="1.2" />
                    {/* Real solved placement coordinates projected into isometric container view */}
                    {(() => {
                      const [cL, cW, cH] = currentCase.dimsMm;
                      const proj = (xMm: number, yMm: number, zMm: number) => {
                        const ux = xMm / Math.max(1, cL);
                        const uy = yMm / Math.max(1, cW);
                        const uz = zMm / Math.max(1, cH);
                        const sx = 54 + ux * 354 + uy * 78;
                        const sy = 172 - ux * 30 + uy * 26 - uz * 102;
                        return [sx, sy] as const;
                      };
                      const labels = new Map<string, PlacedBox>();
                      for (const carton of stepPlacements) {
                        const previous = labels.get(carton.sku);
                        if (!previous || carton.z + carton.dz >= previous.z + previous.dz) labels.set(carton.sku, carton);
                      }
                      const cartons = stepPlacements.map((b) => {
                        const [x1, y1] = proj(b.x + b.dx, b.y, b.z);
                        const [x2, y2] = proj(b.x + b.dx, b.y + b.dy, b.z);
                        const [x3, y3] = proj(b.x, b.y + b.dy, b.z);
                        const [tx0, ty0] = proj(b.x, b.y, b.z + b.dz);
                        const [tx1, ty1] = proj(b.x + b.dx, b.y, b.z + b.dz);
                        const [tx2, ty2] = proj(b.x + b.dx, b.y + b.dy, b.z + b.dz);
                        const [tx3, ty3] = proj(b.x, b.y + b.dy, b.z + b.dz);
                        const col = b.color || "#0f766e";
                        return (
                          <g key={b.id}>
                            <polygon points={`${tx0},${ty0} ${tx1},${ty1} ${tx2},${ty2} ${tx3},${ty3}`} fill={col} opacity="0.96" stroke="#284359" strokeWidth="0.45" />
                            <polygon points={`${x3},${y3} ${x2},${y2} ${tx2},${ty2} ${tx3},${ty3}`} fill={col} opacity="0.78" stroke="#0f172a" strokeWidth="0.4" />
                            <polygon points={`${x1},${y1} ${x2},${y2} ${tx2},${ty2} ${tx1},${ty1}`} fill={col} opacity="0.62" stroke="#0f172a" strokeWidth="0.4" />
                            {labels.get(b.sku) === b && <g
                              transform={`matrix(${tx1 - tx0} ${ty1 - ty0} ${tx3 - tx0} ${ty3 - ty0} ${tx0} ${ty0})`}
                              data-testid="landing-carton-mark">
                              <rect x=".09" y=".28" width=".82" height=".44" rx=".05" fill="#fffdf4"/>
                              <text x=".5" y=".55" textAnchor="middle" fill="#18323a"
                                fontSize={Math.min(.35, 1.45 / b.sku.length)} fontWeight="700">{b.sku}</text>
                            </g>}
                          </g>
                        );
                      });
                      const angle = doorOpen * DEMO_DOOR_MAX_ANGLE;
                      const doors = [0, cW].map((hingeWidth, index) => {
                        const leafWidth = cW / 2;
                        const direction = index === 0 ? 1 : -1;
                        const across = (ratio: number, z: number) => proj(
                          cL + Math.sin(angle) * leafWidth * ratio,
                          hingeWidth + direction * Math.cos(angle) * leafWidth * ratio,
                          z,
                        );
                        return <g key={hingeWidth}>
                          <polygon data-testid="landing-door-leaf" points={[across(0, cH), across(1, cH), across(1, 0), across(0, 0)].join(" ")}
                            fill={index === 0 ? "#356c74" : "#4a8790"} stroke="#214953" strokeWidth="1.1"/>
                          {[.32, .68].map(ratio => <polyline key={ratio} points={[across(ratio, .94 * cH), across(ratio, .06 * cH)].join(" ")}
                            stroke="#254451" strokeWidth="1.5"/>)}
                        </g>;
                      });
                      return <>{cartons}{doors}</>;
                    })()}
                    <text x="52" y="214" fill="#526578" fontSize="11">
                      L {currentCase.dimsMm[0]} × W {currentCase.dimsMm[1]} × H {currentCase.dimsMm[2]} mm · {progress}% {tr("进度", "loaded")}
                    </text>
                  </svg>
                </div>
              )}
              {webglSupported===true&&<div className="cargofit-viewport-help">
                <button type="button" className="cargofit-hero-control" aria-pressed={inspectScene}
                  onClick={()=>inspectScene?setInspectScene(false):inspect()}>
                  <ScanLine size={15} aria-hidden="true"/>
                  {inspectScene?tr("退出交互","Exit interaction"):tr("操作三维模型","Explore 3D")}
                </button>
                <span>{inspectScene?tr("拖动旋转 · 滚轮缩放 · 右键平移","Orbit · scroll to zoom · right-drag to pan"):tr("可旋转、缩放和查看柜门","Rotate, zoom and inspect the doors")}</span>
              </div>}
            </div>

            <div className="cargofit-hero-views" role="group" aria-label={tr("演示视角", "Demo viewpoints")}>
              {HERO_VIEWS.map(({ id, icon: Icon, zh, en }) => (
                <button key={id} type="button" className="cargofit-hero-control" data-testid={`hero-view-${id}`} aria-pressed={id === viewId} onClick={() => fit(id)}>
                  <Icon size={15} aria-hidden="true" />{tr(zh, en)}
                </button>
              ))}
              {webglSupported===true&&<button type="button" className="cargofit-hero-control" onClick={()=>fit("overview")}>
                <RotateCcw size={15} aria-hidden="true"/>{tr("适配视图","Fit view")}
              </button>}
              <Link href="/cases" className="cargofit-hero-case-link" data-testid="hero-cta-cases">
                {tr("全部案例", "All cases")} <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>

            <div className="cargofit-playback-controls">
              <button type="button" className="cargofit-hero-control button small" onClick={playLoad}>
                {playing?<Pause size={14} aria-hidden="true"/>:<Play size={14} aria-hidden="true"/>}
                {playing?tr("暂停装柜","Pause loading"):tr("播放装柜","Play loading")}
              </button>
              <div className="cargofit-hero-scrubbers">
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ display: "flex", justifyContent: "space-between", color: "#526578" }}>
                  <span>{tr("装柜进度", "Load Progress")}</span>
                  <strong style={{ color: "#164f5d", fontVariantNumeric: "tabular-nums" }}>{progress}%</strong>
                </span>
                <input type="range" min={0} max={100} value={progress} onChange={(e) => {setPlaybackRequested(false);setProgress(Number(e.target.value));}} />
              </label>
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ display: "flex", justifyContent: "space-between", color: "#526578" }}>
                  <span>{tr("集装箱门开合", "Container Doors")}</span>
                  <strong style={{ color: "#164f5d", fontVariantNumeric: "tabular-nums" }}>{Math.round(doorOpen * 100)}%</strong>
                </span>
                <input type="range" min={0} max={100} value={Math.round(doorOpen * 100)} onChange={(e) => setDoorOpen(Number(e.target.value) / 100)} />
              </label>
              </div>
            </div>

            {/* Traceable Case KPIs */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gap: 8,
                paddingTop: 8,
                borderTop: "1px solid rgba(148,163,184,0.18)",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              <div>
                <div style={{ fontSize: 11, color: "#526578" }}>{tr("当前进度装量", "Loaded at Step")}</div>
                <strong style={{ fontSize: 13 }}>
                  {stepPlacements.length} / {currentCase.plan.metrics.requestedCount} {tr("箱", "pcs")}
                </strong>
              </div>
              <div>
                <div style={{ fontSize: 11, color: "#526578" }}>{tr("当前容积率", "Step Vol Util")}</div>
                <strong style={{ fontSize: 14, color: "#0f766e" }}>
                  {stepUtilization.toFixed(1)}%
                </strong>
              </div>
              <div>
                <div style={{ fontSize: 11, color: "#526578" }}>{tr("当前毛重", "Step Gross Mass")}</div>
                <strong style={{ fontSize: 13 }}>
                  {stepTotals.kg.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg
                </strong>
              </div>
            </div>
          </div>
        </section>

        <section className="landing-workflow" aria-labelledby="landing-workflow-title">
          <div className="landing-section-inner">
            <header className="landing-section-heading">
              <h2 id="landing-workflow-title">{tr("从客户订单到仓库装柜","From the order sheet to the loading dock")}</h2>
              <p>{tr("选择一个环节，查看现场难点、操作方式和实际案例数据。","Choose a step to see the problem, the workflow and data from the live example.")}</p>
            </header>
            <div className="landing-workflow-steps" role="group" aria-label={tr("装柜流程","Loading workflow")}>
              {SEVEN_ACTS.map((act, index) => <button key={act.no} type="button" data-act-index={index}
                aria-pressed={index === activeAct} aria-label={tr(act.titleZh,act.titleEn)}
                onClick={()=>setActiveAct(index)}>
                <span>{act.no}</span>{tr(WORKFLOW_LABELS[index][0],WORKFLOW_LABELS[index][1])}
              </button>)}
            </div>
            <article className="landing-workflow-detail" key={currentAct.no} aria-live="polite">
              <div className="landing-workflow-copy">
                <h3>{tr(currentAct.titleZh,currentAct.titleEn)}</h3>
                <p>{tr(WORKFLOW_NEEDS[activeAct][0],WORKFLOW_NEEDS[activeAct][1])}</p>
                <p>{tr(currentAct.descZh,currentAct.descEn)}</p>
                <strong>{tr(currentAct.metricZh,currentAct.metricEn)}</strong>
              </div>
              <SevenActVisualStage actIndex={activeAct} solvedCase={currentCase}/>
            </article>
          </div>
        </section>
        <section className="landing-capabilities landing-section-inner" aria-labelledby="landing-capabilities-title">
          <header className="landing-section-heading">
            <h2 id="landing-capabilities-title">{tr("三个容易返工的环节，先在屏幕上确认","Check three common sources of rework")}</h2>
            <p>{tr("从能不能装、怎么改，到现场照哪一份方案装。","Check what fits, what to adjust and which plan the crew should follow.")}</p>
          </header>
          <div className="landing-capabilities-grid">
            {[
              {icon:PackageCheck,title:tr("过门洞，再核对能装多少","Check the doors and usable capacity"),
                points:[
                  tr("选柜型或录入自定义净尺寸。把门框、轮包、固定件和预留区加入布局。","Choose a container or enter measured dimensions. Include doors, wheel arches, fittings and reserved space."),
                  tr("导入订单并核对箱规、自重与朝向。设置整套、散箱混装、整托堆叠与承载上下限。","Import orders, check weights and orientations, and set kits, pallets, loose cartons and load limits."),
                  tr("比较现场易执行与高密度方案。看已装、未装和空隙，确认再补哪些货。","Compare practical and high-density plans, then review loaded quantities, leftovers and gaps."),
                ],link:"/cases",action:tr("用真实算例比较","Compare worked examples")},
              {icon:Move3D,title:tr("把包装与摆位改动直接试出来","Try packaging and placement changes"),
                points:[
                  tr("托盘和木箱在填写时实时预览。按每托箱数试排并对照模型尺寸。","Preview pallets and crates while editing. Size by carton count and check the model dimensions."),
                  tr("在三维里拖动散箱、整托或输入毫米坐标，开吸附、防撞和一键复位。","Drag cartons or whole pallets, enter exact coordinates, and use snapping, collision checks and reset."),
                  tr("在纸箱制版和唛头工具里检查开合与印刷面的方向，再导出刀模和图稿。","Check how the carton folds and where marks print, then export dielines and artwork."),
                ],link:"/tools/carton-box-designer",action:tr("打开纸箱制版","Open carton dielines")},
              {icon:ClipboardList,title:tr("把复核和交付接到同一份方案","Review and hand off the same plan"),
                points:[
                  tr("复核重心、承载、装卸方向与多站顺序，定位具体箱位。","Review balance, support and unloading order with links to specific cargo positions."),
                  tr("对照箱型改尺寸、补单、分摊运费和耗材用量，再按实际资料核对。","Compare carton trims, top-up quantities, freight allocation and consumables against shipment data."),
                  tr("导出外贸装箱单、箱位 CSV/JSON、装柜指导书。正式签发需要通过方案复核。","Export the packing list, coordinates and loading guide. Formal release requires completed review."),
                ],link:"/help",action:tr("看复核与交付流程","See the handoff workflow")},
            ].map(({icon:Icon,title,points,link,action})=><article key={link} className="landing-capability">
              <Icon size={23} aria-hidden="true"/><h3>{title}</h3>
              <ul>{points.map(point=><li key={point}>{point}</li>)}</ul>
              <Link href={link}>{action}<ArrowUpRight size={16} aria-hidden="true"/></Link>
            </article>)}
          </div>
        </section>
        {/* ============================================================
            THREE REPLAYABLE REAL CASES (CF-165)
           ============================================================ */}
        <section id="replayable-cases" style={{ maxWidth: 1200, margin: "0 auto", padding: "56px 20px" }}>
          <div style={{ marginBottom: 24 }}>
            <h2 style={{ margin: "0 0 8px", fontSize: "clamp(24px, 3vw, 34px)" }}>
              {tr("用真实坐标比较三种装柜方式", "Three Replayable Cases — Verified by Real Coordinates")}
            </h2>
            <p style={{ margin: 0, color: "#526578", fontSize: 14 }}>
              {tr("比较散箱、木箱和多箱套装。每个案例都可载入工作台，核对能装多少、余货有多少，再试自己的摆法。", "All cases replay deterministically in /app with full unloaded counts and audit transparency.")}
            </p>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 18 }}>
            {solvedCases.map((c) => (
              <article
                key={c.id}
                style={{
                  padding: 22,
                  borderRadius: 14,
                  background: "var(--bg-surface)",
                  border: "1px solid rgba(148,163,184,0.22)",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: 14,
                }}
              >
                <div>
                  <div style={{ fontSize: 12, color: "#0f766e", fontWeight: 700, marginBottom: 6 }}>
                    {tr(c.containerZh, c.containerEn)}
                  </div>
                  <h3 style={{ margin: "0 0 8px", fontSize: 18 }}>{tr(c.labelZh, c.labelEn)}</h3>
                  <div style={{ display: "grid", gap: 6, fontSize: 13, color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums" }}>
                    <div>• {tr(c.loadedSummaryZh, c.loadedSummaryEn)}</div>
                    <div>• {tr("容积利用率", "Volume Utilization")}: <strong>{c.utilPct}</strong></div>
                    <div>• {tr("整柜毛重", "Gross Weight")}: <strong>{c.grossKg}</strong></div>
                  </div>
                </div>
                <Link href={c.appQuery} className="button primary" style={{ textAlign: "center", justifyContent: "center" }}>
                  {tr("在工作台重放此案例 →", "Replay in /app →")}
                </Link>
              </article>
            ))}
          </div>
        </section>

        {/* ============================================================
            THREE PROFESSIONAL PACKAGING STUDIOS + TOOLS LINK (CF-166)
           ============================================================ */}
        <section
          style={{
            background: "var(--bg-subtle)",
            borderTop: "1px solid rgba(148,163,184,0.14)",
            padding: "56px 20px",
          }}
        >
          <div style={{ maxWidth: 1200, margin: "0 auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, flexWrap: "wrap", marginBottom: 24 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: "clamp(24px, 3vw, 34px)" }}>
                  {tr("三大专业包装工作室 + 9 项外贸工程速算", "3 Packaging Studios + 9 Export Calculators")}
                </h2>
              </div>
              <Link href="/tools" className="button ghost" style={{ color: "#0f766e", borderColor: "rgba(45,212,191,0.4)" }}>
                {tr("查看全部 12 项免费工具目录 →", "View All 12 Tools →")}
              </Link>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 16 }}>
              {[
                {
                  slug: "carton-box-designer",
                  code: "T11 · Carton Artwork Studio v2.0.0",
                  titleZh: "纸箱设计与真实刀模工作台",
                  titleEn: "Carton Dieline & 3D Fold Studio",
                  descZh: "FEFCO 0201 / 0203 / 0427 + 美线侧封箱，实时 3D 折叠、拓扑校验与 SVG / DXF / 1:1 mm Proof PDF 输出。",
                  descEn: "FEFCO 0201/0203/0427 + US Side-Seal, live 3D fold, topology audit, SVG/DXF/1:1 mm PDF.",
                },
                {
                  slug: "shipping-mark-generator",
                  code: "T10 · 6-Face Live 3D",
                  titleZh: "六面专业唛头与批量制版工作台",
                  titleEn: "6-Face Shipping Mark & Batch Studio",
                  descZh: "六面物理毫米画板与三维箱体实时联动，Code 128-B / ITF-14 / QR 编码与 Worker 批量预检导出 ZIP。",
                  descEn: "6-face physical mm boards synced with the 3D carton, vector barcodes/QR, Worker batch validation & ZIP.",
                },
                {
                  slug: "packaging-size-optimizer",
                  code: "T06 · Multi-Axis 3D Solver",
                  titleZh: "多轴包装尺寸工程优化器",
                  titleEn: "Multi-Axis Packaging Size Optimizer",
                  descZh: "按净尺寸+保护间隙下限独立搜索多轴步长，真实 3D 求解比选 ≥3 候选并核算年整柜运费与纸板成本。",
                  descEn: "Multi-axis step search bounded by net+guard limits with real 3D solving and annual freight+board ROI.",
                },
              ].map((st) => (
                <Link
                  key={st.slug}
                  href={`/tools/${st.slug}`}
                  style={{
                    padding: 20,
                    borderRadius: 14,
                    background: "var(--bg-surface)",
                    border: "1px solid rgba(45, 212, 191, 0.25)",
                    textDecoration: "none",
                    color: "inherit",
                    display: "grid",
                    gap: 8,
                  }}
                >
                  <strong style={{ fontSize: 17 }}>{tr(st.titleZh, st.titleEn)}</strong>
                  <p style={{ margin: 0, fontSize: 13, color: "#526578", lineHeight: 1.55 }}>
                    {tr(st.descZh, st.descEn)}
                  </p>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "#0f766e", marginTop: 4 }}>
                    {tr("进入专业工作台 →", "Open Studio →")}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      </main>

      <PublicSiteFooter />
    </div>
  );
}
