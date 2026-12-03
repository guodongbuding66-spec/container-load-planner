"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { ArrowDown, ArrowUpRight, Box, DoorOpen, Focus, Pause, Play } from "lucide-react";
import * as THREE from "three";
import { PublicSiteFooter, PublicSiteHeader } from "./public-site-chrome";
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
    titleZh: "3ds Max 式 CAD 三维自由摆位",
    titleEn: "3ds Max Style CAD 3D Free Editing",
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

const HERO_VIEWS = [
  { id: "overview", zh: "全景", en: "Overview", icon: Box, yaw: -0.13, pitch: 0, scale: 1, viewBox: "0 0 560 220" },
  { id: "cargo", zh: "货物特写", en: "Cargo detail", icon: Focus, yaw: 0.17, pitch: -0.14, scale: 1.28, viewBox: "88 26 375 156" },
  { id: "door", zh: "柜门", en: "Doors", icon: DoorOpen, yaw: -0.98, pitch: 0.04, scale: 1.13, viewBox: "315 18 240 174" },
] as const;
type HeroView = (typeof HERO_VIEWS)[number];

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
  useFrame(({ camera, size }, delta) => {
    const scene = groupRef.current;
    if (!scene) return;
    if (camera instanceof THREE.OrthographicCamera) {
      const zoom = Math.min(size.width / (L + W + 0.4), size.height / (L * 0.56 + H + 0.45));
      if (camera.zoom !== zoom) {
        camera.zoom = zoom;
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

  // CF-211: Render real solved placement coordinates directly from engine.ts (zero synthetic grid)
  const blocks = useMemo(() => {
    return placements.map((b) => ({
      id: b.id,
      pos: [
        -L / 2 + (b.x + b.dx / 2) * s,
        -H / 2 + (b.z + b.dz / 2) * s,
        -W / 2 + (b.y + b.dy / 2) * s,
      ] as [number, number, number],
      size: [
        Math.max(0.015, b.dx * s - 0.006),
        Math.max(0.015, b.dz * s - 0.006),
        Math.max(0.015, b.dy * s - 0.006),
      ] as [number, number, number],
      color: b.color || "#0f766e",
    }));
  }, [placements, L, W, H, s]);

  const doorAngle = doorOpen * (Math.PI * 0.62);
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

      <group position={[L / 2, 0, -W / 2]} rotation={[0, -doorAngle, 0]}>
        <mesh position={[0, 0, W / 4]}>
          <boxGeometry args={[0.04, H * 0.96, W / 2 - 0.02]} />
          <meshStandardMaterial color="#0f766e" metalness={0.45} roughness={0.45} />
        </mesh>
      </group>
      <group position={[L / 2, 0, W / 2]} rotation={[0, doorAngle, 0]}>
        <mesh position={[0, 0, -W / 4]}>
          <boxGeometry args={[0.04, H * 0.96, W / 2 - 0.02]} />
          <meshStandardMaterial color="#0d9488" metalness={0.45} roughness={0.45} />
        </mesh>
      </group>

      {blocks.map((b) => (
        <mesh key={b.id} position={b.pos} castShadow>
          <boxGeometry args={b.size} />
          <meshStandardMaterial color={b.color} roughness={0.62} metalness={0.12} />
        </mesh>
      ))}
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
        background: "#06101c",
        border: "1px solid rgba(56, 189, 248, 0.28)",
        fontVariantNumeric: "tabular-nums",
      }}
    >
      {actIndex === 0 && (
        <svg viewBox="0 0 360 120" width="100%" height="120" role="img" aria-label="ISO Container Door Bounds">
          <rect x="24" y="20" width="260" height="76" rx="4" fill="#0f233c" stroke="#38bdf8" strokeWidth="1.5" />
          <rect x="284" y="20" width="46" height="76" rx="2" fill="rgba(217,119,6,0.2)" stroke="#f59e0b" strokeDasharray="4 3" />
          <text x="32" y="42" fill="#e2e8f0" fontSize="11" fontWeight="700">{plan.container.name}</text>
          <text x="32" y="60" fill="#94a3b8" fontSize="10">L {plan.container.length} × W {plan.container.width} × H {plan.container.height} mm</text>
          <text x="32" y="78" fill="#5eead4" fontSize="10">Door: {plan.container.doorWidth} × {plan.container.doorHeight} mm · Max {plan.container.maxWeight.toLocaleString()} kg</text>
          <text x="290" y="62" fill="#fbbf24" fontSize="9">DOOR</text>
        </svg>
      )}
      {actIndex === 1 && (
        <div style={{ display: "grid", gap: 6, fontSize: 11 }}>
          <div style={{ color: "#5eead4", fontWeight: 700 }}>Excel / CSV → Physical SKU Entities ({solvedCase.presetKey})</div>
          {PUBLIC_WORKBENCH_CASES[solvedCase.presetKey].products.slice(0, 3).map((prod) => (
            <div key={prod.id} style={{ display: "flex", justifyContent: "space-between", padding: "5px 8px", borderRadius: 6, background: "rgba(30,58,95,0.45)", borderLeft: `4px solid ${prod.color || "#0f766e"}` }}>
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
          <rect x="80" y="34" width="44" height="52" fill="none" stroke="#38bdf8" strokeDasharray="4 3" strokeWidth="1.2" />
          <rect x="124" y="34" width="60" height="52" fill="none" stroke="#ef4444" strokeWidth="1.4" />
          <rect x="184" y="34" width="44" height="52" fill="none" stroke="#38bdf8" strokeDasharray="4 3" strokeWidth="1.2" />
          <rect x="20" y="14" width="60" height="20" fill="none" stroke="#ef4444" strokeWidth="1.2" />
          <rect x="124" y="14" width="60" height="20" fill="none" stroke="#ef4444" strokeWidth="1.2" />
          <rect x="252" y="22" width="90" height="74" rx="6" fill="#0f233c" stroke="#2dd4bf" />
          <text x="262" y="42" fill="#2dd4bf" fontSize="10" fontWeight="700">6-FACE MARK</text>
          <text x="262" y="58" fill="#cbd5e1" fontSize="9">Code 128 / ITF-14</text>
          <text x="262" y="74" fill="#94a3b8" fontSize="9">1:1 mm SVG/DXF/PDF</text>
        </svg>
      )}
      {actIndex === 3 && (
        <div style={{ display: "grid", gap: 8, fontSize: 11 }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "#94a3b8" }}>Real 3D Solver Output ({plan.container.name})</span>
            <strong style={{ color: "#2dd4bf" }}>{plan.validation.valid ? "0 Overlaps · Valid" : "Check Needed"}</strong>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
            <div style={{ padding: 8, borderRadius: 6, background: "rgba(15,118,110,0.22)" }}>
              <div style={{ fontSize: 10, color: "#94a3b8" }}>Loaded</div>
              <strong>{plan.metrics.loadedCount} / {plan.metrics.requestedCount}</strong>
            </div>
            <div style={{ padding: 8, borderRadius: 6, background: "rgba(2,132,199,0.2)" }}>
              <div style={{ fontSize: 10, color: "#94a3b8" }}>Volume Util</div>
              <strong>{(plan.metrics.volumeUtilization * 100).toFixed(1)}%</strong>
            </div>
            <div style={{ padding: 8, borderRadius: 6, background: "rgba(148,163,184,0.14)" }}>
              <div style={{ fontSize: 10, color: "#94a3b8" }}>Gross Mass</div>
              <strong>{Math.round(plan.metrics.grossWeight).toLocaleString()} kg</strong>
            </div>
          </div>
        </div>
      )}
      {actIndex === 4 && (
        <div style={{ display: "grid", gap: 6, fontSize: 11 }}>
          <div style={{ display: "flex", justifyContent: "space-between", color: "#5eead4", fontWeight: 700 }}>
            <span>CAD Transform Type-In</span>
            <span>Snap 30 mm · Pivot Min-Corner</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
            <div style={{ padding: "6px 8px", borderRadius: 6, border: "1px solid rgba(239,68,68,0.5)", background: "rgba(239,68,68,0.12)" }}>
              <span style={{ color: "#fca5a5" }}>X</span> <strong>{Math.round(plan.placements[0]?.x ?? 0)} mm</strong>
            </div>
            <div style={{ padding: "6px 8px", borderRadius: 6, border: "1px solid rgba(34,197,94,0.5)", background: "rgba(34,197,94,0.12)" }}>
              <span style={{ color: "#86efac" }}>Y</span> <strong>{Math.round(plan.placements[0]?.y ?? 0)} mm</strong>
            </div>
            <div style={{ padding: "6px 8px", borderRadius: 6, border: "1px solid rgba(56,189,248,0.5)", background: "rgba(56,189,248,0.12)" }}>
              <span style={{ color: "#7dd3fc" }}>Z</span> <strong>{Math.round(plan.placements[0]?.z ?? 0)} mm</strong>
            </div>
          </div>
        </div>
      )}
      {actIndex === 5 && (
        <div style={{ display: "grid", gap: 6, fontSize: 11 }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "#cbd5e1", fontWeight: 700 }}>Center of Gravity & Floor Load Review</span>
            <span style={{ color: cog.balanced ? "#2dd4bf" : "#fbbf24", fontWeight: 700 }}>
              {cog.balanced ? "Balanced" : "Check CoG"}
            </span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gap: 3 }}>
            {Array.from({ length: 16 }).map((_, i) => (
              <div key={i} style={{ height: 18, borderRadius: 3, background: i % 5 === 0 ? "#e4b649" : "#2b8d83", opacity: 0.85 }} />
            ))}
          </div>
          <div style={{ fontSize: 10, color: "#94a3b8" }}>
            CoG X {(cog.longitudinalRatio * 100).toFixed(1)}% · Y {(cog.lateralRatio * 100).toFixed(1)}% · Z {(cog.heightRatio * 100).toFixed(1)}%
          </div>
        </div>
      )}
      {actIndex === 6 && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 11 }}>
          <div style={{ padding: 8, borderRadius: 6, background: "rgba(15,118,110,0.2)", border: "1px solid rgba(45,212,191,0.35)" }}>
            <strong style={{ color: "#5eead4" }}>Exports Bundle</strong>
            <div style={{ color: "#cbd5e1", marginTop: 3 }}>PL (.xlsx) · PDF Guide · 3D CSV/JSON</div>
          </div>
          <div style={{ padding: 8, borderRadius: 6, background: "rgba(30,58,95,0.4)", border: "1px solid rgba(56,189,248,0.35)" }}>
            <strong style={{ color: "#7dd3fc" }}>Warehouse /crew</strong>
            <div style={{ color: "#cbd5e1", marginTop: 3 }}>Login-free QR Scan · Step Checklist</div>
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
  const [doorOpen, setDoorOpen] = useState(0.85);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [paused, setPaused] = useState(false);
  const [viewId, setViewId] = useState<HeroView["id"]>("overview");
  const view = HERO_VIEWS.find((option) => option.id === viewId) ?? HERO_VIEWS[0];
  const [visibleAct, setVisibleAct] = useState(0);
  const [selectedAct, setSelectedAct] = useState<number | null>(null);
  const selectedAtY = useRef<number | null>(null);
  const activeAct = selectedAct ?? visibleAct;
  const selectAct = (index: number) => {
    selectedAtY.current = window.scrollY;
    setSelectedAct(index);
  };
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
        if (selectedAtY.current !== null && Math.abs(window.scrollY - selectedAtY.current) > 24) {
          selectedAtY.current = null;
          setSelectedAct(null);
        }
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

  const actRefs = useRef<Array<HTMLElement | null>>([]);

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

  // Scroll-driven 7-act storytelling observer (CF-164)
  useEffect(() => {
    const nodes = actRefs.current.filter((n): n is HTMLElement => Boolean(n));
    if (!nodes.length || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute("data-act-index"));
            if (Number.isFinite(idx)) setVisibleAct(idx);
          }
        }
      },
      { rootMargin: "-30% 0px -45% 0px", threshold: 0.1 },
    );
    nodes.forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, []);

  const currentCase = useMemo(
    () => solvedCases.find((c) => c.id === selectedCaseId) ?? solvedCases[0],
    [selectedCaseId],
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
        background: "#07111c",
        color: "#f1f5f9",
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
      <PublicSiteHeader dark />

      <main style={{ flex: 1 }}>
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
              <a href="#replayable-cases" className="cargofit-hero-secondary">
                {tr("查看演示", "Explore examples")} <ArrowDown size={16} aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="cargofit-hero-stage" data-testid="hero-3d-stage">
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
                      border: selectedCaseId === c.id ? "1px solid #2dd4bf" : "1px solid rgba(148,163,184,0.28)",
                      background: selectedCaseId === c.id ? "rgba(20, 184, 166, 0.2)" : "rgba(15, 23, 42, 0.6)",
                      color: selectedCaseId === c.id ? "#5eead4" : "#cbd5e1",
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
                  background: "rgba(30, 41, 59, 0.8)",
                  border: "1px solid rgba(148,163,184,0.3)",
                  color: "#e2e8f0",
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
                background: `radial-gradient(circle at ${spotlightPos.x.toFixed(1)}% ${spotlightPos.y.toFixed(1)}%, rgba(56,189,248,0.16), rgba(6,13,23,0.98) 62%)`,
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
                  color: "#cbd5e1",
                  background: "rgba(15, 23, 42, 0.78)",
                  padding: "4px 8px",
                  borderRadius: 6,
                  pointerEvents: "none",
                }}
              >
                {tr(currentCase.containerZh, currentCase.containerEn)} · {tr("真实求解器实时计算坐标", "Live Solver Coordinates")}
              </div>
              {webglSupported === true && !reducedMotion ? (
                <Canvas orthographic camera={{ position: [3.4, 3.9, 8.2], near: 0.1, far: 80 }}>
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
                  <OrbitControls enableZoom={false} makeDefault />
                </Canvas>
              ) : (
                <div style={{ height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: "28px 16px 12px" }}>
                  <svg viewBox={view.viewBox} width="100%" height="220" role="img" aria-label={tr(currentCase.containerZh, currentCase.containerEn)}>
                    <defs>
                      <linearGradient id="cfSteel" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#1e3a5f" />
                        <stop offset="100%" stopColor="#0f233c" />
                      </linearGradient>
                    </defs>
                    {/* Container outer corrugated frame */}
                    <polygon points="48,68 410,36 492,62 130,98" fill="#132944" stroke="#38bdf8" strokeWidth="1.2" opacity="0.55" />
                    <polygon points="48,68 48,176 130,204 130,98" fill="url(#cfSteel)" stroke="#38bdf8" strokeWidth="1.4" />
                    <polygon points="48,176 410,144 492,170 130,204" fill="#6b4f31" stroke="#94a3b8" strokeWidth="1" />
                    <polygon points="48,68 410,36 410,144 48,176" fill="url(#cfSteel)" opacity="0.55" stroke="#38bdf8" strokeWidth="1.2" />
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
                      return stepPlacements.map((b) => {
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
                            <polygon points={`${tx0},${ty0} ${tx1},${ty1} ${tx2},${ty2} ${tx3},${ty3}`} fill={col} opacity="0.96" stroke="#e2e8f0" strokeWidth="0.45" />
                            <polygon points={`${x3},${y3} ${x2},${y2} ${tx2},${ty2} ${tx3},${ty3}`} fill={col} opacity="0.78" stroke="#0f172a" strokeWidth="0.4" />
                            <polygon points={`${x1},${y1} ${x2},${y2} ${tx2},${ty2} ${tx1},${ty1}`} fill={col} opacity="0.62" stroke="#0f172a" strokeWidth="0.4" />
                          </g>
                        );
                      });
                    })()}
                    {/* Rear doors driven by doorOpen scrubber */}
                    <polygon
                      points={`410,36 ${451 - 19 * doorOpen},${49 - 31 * doorOpen} ${451 - 19 * doorOpen},${157 - 31 * doorOpen} 410,144`}
                      fill="#0f766e"
                      stroke="#5eead4"
                      strokeWidth="1.3"
                      opacity="0.88"
                    />
                    <polygon
                      points={`492,62 ${451 + 80 * doorOpen},${49 + 29 * doorOpen} ${451 + 80 * doorOpen},${157 + 29 * doorOpen} 492,170`}
                      fill="#0d9488"
                      stroke="#5eead4"
                      strokeWidth="1.3"
                      opacity="0.88"
                    />
                    <text x="52" y="214" fill="#94a3b8" fontSize="11">
                      L {currentCase.dimsMm[0]} × W {currentCase.dimsMm[1]} × H {currentCase.dimsMm[2]} mm · {progress}% {tr("进度", "loaded")}
                    </text>
                  </svg>
                </div>
              )}
            </div>

            <div className="cargofit-hero-views" role="group" aria-label={tr("演示视角", "Demo viewpoints")}>
              {HERO_VIEWS.map(({ id, icon: Icon, zh, en }) => (
                <button key={id} type="button" className="cargofit-hero-control" data-testid={`hero-view-${id}`} aria-pressed={id === viewId} onClick={() => setViewId(id)}>
                  <Icon size={15} aria-hidden="true" />{tr(zh, en)}
                </button>
              ))}
              <Link href="/cases" className="cargofit-hero-case-link" data-testid="hero-cta-cases">
                {tr("全部案例", "All cases")} <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>

            {/* Interactive Scrubbers: Loading Step + Door Angle */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, fontSize: 12 }}>
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ display: "flex", justifyContent: "space-between", color: "#94a3b8" }}>
                  <span>{tr("装柜进度", "Load Progress")}</span>
                  <strong style={{ color: "#f8fafc", fontVariantNumeric: "tabular-nums" }}>{progress}%</strong>
                </span>
                <input type="range" min={10} max={100} value={progress} onChange={(e) => setProgress(Number(e.target.value))} />
              </label>
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ display: "flex", justifyContent: "space-between", color: "#94a3b8" }}>
                  <span>{tr("集装箱门开合", "Container Doors")}</span>
                  <strong style={{ color: "#f8fafc", fontVariantNumeric: "tabular-nums" }}>{Math.round(doorOpen * 100)}%</strong>
                </span>
                <input type="range" min={0} max={100} value={Math.round(doorOpen * 100)} onChange={(e) => setDoorOpen(Number(e.target.value) / 100)} />
              </label>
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
                <div style={{ fontSize: 11, color: "#94a3b8" }}>{tr("当前进度装量", "Loaded at Step")}</div>
                <strong style={{ fontSize: 13 }}>
                  {stepPlacements.length} / {currentCase.plan.metrics.requestedCount} {tr("箱", "pcs")}
                </strong>
              </div>
              <div>
                <div style={{ fontSize: 11, color: "#94a3b8" }}>{tr("当前容积率", "Step Vol Util")}</div>
                <strong style={{ fontSize: 14, color: "#2dd4bf" }}>
                  {stepUtilization.toFixed(1)}%
                </strong>
              </div>
              <div>
                <div style={{ fontSize: 11, color: "#94a3b8" }}>{tr("当前毛重", "Step Gross Mass")}</div>
                <strong style={{ fontSize: 13 }}>
                  {stepTotals.kg.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg
                </strong>
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================
            SEVEN-ACT SCROLL STORYTELLING (Sticky Stage + Editorial Chapters, CF-164)
           ============================================================ */}
        <section
          aria-label={tr("七幕滚动叙事", "Seven-Act Scroll Storytelling")}
          style={{
            background: "#0b1624",
            borderTop: "1px solid rgba(148,163,184,0.14)",
            borderBottom: "1px solid rgba(148,163,184,0.14)",
            padding: "56px 20px",
          }}
        >
          <div style={{ maxWidth: 1200, margin: "0 auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap", marginBottom: 32 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#2dd4bf", letterSpacing: "0.08em", marginBottom: 6 }}>
                  SEVEN-ACT CONTINUOUS WORKFLOW
                </div>
                <h2 style={{ margin: 0, fontSize: "clamp(24px, 3.2vw, 36px)" }}>
                  {tr("从订单表到集装箱锁门，七幕数据同源", "Seven Acts from Order Sheet to Sealed Container")}
                </h2>
              </div>
              <a href="#replayable-cases" style={{ color: "#94a3b8", fontSize: 13, textDecoration: "none" }}>
                {tr("跳过叙事，直达实战案例 ↓", "Skip to Replayable Cases ↓")}
              </a>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))",
                gap: 28,
                alignItems: "start",
              }}
            >
              {/* Left Sticky Telemetry Stage */}
              <div
                style={{
                  position: "sticky",
                  top: 84,
                  padding: 24,
                  borderRadius: 16,
                  background: "linear-gradient(145deg, #102033 0%, #09131f 100%)",
                  border: "1px solid rgba(45, 212, 191, 0.3)",
                  display: "grid",
                  gap: 14,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: "#2dd4bf" }}>
                    ACT {currentAct.no} / 07 · {currentAct.range}
                  </span>
                  <div style={{ display: "flex", gap: 4 }}>
                    {SEVEN_ACTS.map((a, i) => (
                      <button
                        key={a.no}
                        type="button"
                        aria-label={`Act ${a.no}`}
                        onClick={() => selectAct(i)}
                        style={{
                          width: i === activeAct ? 22 : 8,
                          height: 8,
                          borderRadius: 999,
                          border: "none",
                          background: i === activeAct ? "#2dd4bf" : "rgba(148,163,184,0.35)",
                          cursor: "pointer",
                          transition: "width 0.2s ease",
                        }}
                      />
                    ))}
                  </div>
                </div>
                <h3 style={{ margin: 0, fontSize: 22 }}>{tr(currentAct.titleZh, currentAct.titleEn)}</h3>
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.65, color: "#cbd5e1" }}>
                  {tr(currentAct.descZh, currentAct.descEn)}
                </p>
                <SevenActVisualStage actIndex={activeAct} solvedCase={currentCase} />
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: 10,
                    background: "rgba(15, 118, 110, 0.14)",
                    border: "1px solid rgba(45, 212, 191, 0.25)",
                    fontSize: 12,
                    color: "#99f6e4",
                    fontWeight: 600,
                  }}
                >
                  {tr(currentAct.metricZh, currentAct.metricEn)}
                </div>
                <Link href="/app" className="button primary" style={{ width: "fit-content" }}>
                  {tr("在真实工作台体验此步骤 →", "Try This Step in /app →")}
                </Link>
              </div>

              {/* Right Scrollable Act Chapters */}
              <div style={{ display: "grid", gap: 14 }}>
                {SEVEN_ACTS.map((act, idx) => (
                  <article
                    key={act.no}
                    ref={(el) => {
                      actRefs.current[idx] = el;
                    }}
                    data-act-index={idx}
                    onClick={() => selectAct(idx)}
                    style={{
                      padding: "18px 20px",
                      borderRadius: 14,
                      cursor: "pointer",
                      border: idx === activeAct ? "1.5px solid #2dd4bf" : "1px solid rgba(148,163,184,0.18)",
                      background: idx === activeAct ? "rgba(20, 184, 166, 0.08)" : "rgba(15, 23, 42, 0.45)",
                      transition: "border-color 0.2s ease, background 0.2s ease",
                    }}
                  >
                    <div style={{ fontSize: 11, fontWeight: 700, color: "#5eead4", marginBottom: 4 }}>
                      ACT {act.no} · {act.range}
                    </div>
                    <strong style={{ display: "block", fontSize: 16, marginBottom: 6 }}>
                      {tr(act.titleZh, act.titleEn)}
                    </strong>
                    <p style={{ margin: 0, fontSize: 13, color: "#94a3b8", lineHeight: 1.55 }}>
                      {tr(act.descZh, act.descEn)}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================
            THREE REPLAYABLE REAL CASES (CF-165)
           ============================================================ */}
        <section id="replayable-cases" style={{ maxWidth: 1200, margin: "0 auto", padding: "56px 20px" }}>
          <div style={{ marginBottom: 24 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#2dd4bf", letterSpacing: "0.08em", marginBottom: 6 }}>
              REPLAYABLE ENGINEERING CASES
            </div>
            <h2 style={{ margin: "0 0 8px", fontSize: "clamp(24px, 3vw, 34px)" }}>
              {tr("三个可重放实战案例，用数据而非口号验证", "Three Replayable Cases — Verified by Real Coordinates")}
            </h2>
            <p style={{ margin: 0, color: "#94a3b8", fontSize: 14 }}>
              {tr("以下案例均基于内置确定性算例，支持一键载入工作台复算并核对未装余货与复核状态。", "All cases replay deterministically in /app with full unloaded counts and audit transparency.")}
            </p>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 18 }}>
            {solvedCases.map((c) => (
              <article
                key={c.id}
                style={{
                  padding: 22,
                  borderRadius: 14,
                  background: "#0d1b2c",
                  border: "1px solid rgba(148,163,184,0.22)",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: 14,
                }}
              >
                <div>
                  <div style={{ fontSize: 12, color: "#5eead4", fontWeight: 700, marginBottom: 6 }}>
                    {tr(c.containerZh, c.containerEn)}
                  </div>
                  <h3 style={{ margin: "0 0 8px", fontSize: 18 }}>{tr(c.labelZh, c.labelEn)}</h3>
                  <div style={{ display: "grid", gap: 6, fontSize: 13, color: "#cbd5e1", fontVariantNumeric: "tabular-nums" }}>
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
            background: "#0b1624",
            borderTop: "1px solid rgba(148,163,184,0.14)",
            padding: "56px 20px",
          }}
        >
          <div style={{ maxWidth: 1200, margin: "0 auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, flexWrap: "wrap", marginBottom: 24 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#2dd4bf", letterSpacing: "0.08em", marginBottom: 6 }}>
                  PROFESSIONAL PACKAGING STUDIOS &amp; 12 TOOLS
                </div>
                <h2 style={{ margin: 0, fontSize: "clamp(24px, 3vw, 34px)" }}>
                  {tr("三大专业包装工作室 + 9 项外贸工程速算", "3 Packaging Studios + 9 Export Calculators")}
                </h2>
              </div>
              <Link href="/tools" className="button ghost" style={{ color: "#5eead4", borderColor: "rgba(45,212,191,0.4)" }}>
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
                  descZh: "六面物理毫米画板与 Three.js 箱体实时联动，Code 128-B / ITF-14 / QR 编码与 Worker 批量预检导出 ZIP。",
                  descEn: "6-face physical mm boards synced with Three.js, vector barcodes/QR, Worker batch validation & ZIP.",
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
                    background: "#0f1e30",
                    border: "1px solid rgba(45, 212, 191, 0.25)",
                    textDecoration: "none",
                    color: "inherit",
                    display: "grid",
                    gap: 8,
                  }}
                >
                  <span style={{ fontSize: 11, fontWeight: 700, color: "#5eead4" }}>{st.code}</span>
                  <strong style={{ fontSize: 17 }}>{tr(st.titleZh, st.titleEn)}</strong>
                  <p style={{ margin: 0, fontSize: 13, color: "#94a3b8", lineHeight: 1.55 }}>
                    {tr(st.descZh, st.descEn)}
                  </p>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "#2dd4bf", marginTop: 4 }}>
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
