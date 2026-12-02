"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { PublicSiteFooter, PublicSiteHeader } from "./public-site-chrome";
import { tr, useLanguage } from "./language";
import { BUILD_METADATA } from "../lib/packing/version-meta";
import { GLOBAL_SEO_TOOLS } from "../lib/packing/seo-tools-engine";

type DemoPresetId = "20gp-loose" | "40hq-kit" | "20gp-crate";

interface DemoBox {
  id: string;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  color: string;
  sku: string;
}

interface DemoPreset {
  id: DemoPresetId;
  labelZh: string;
  labelEn: string;
  containerZh: string;
  containerEn: string;
  L: number;
  W: number;
  H: number;
  loadedLabelZh: string;
  loadedLabelEn: string;
  utilPct: number;
  grossKg: number;
  boxes: DemoBox[];
}

function buildGridBoxes(
  nx: number,
  ny: number,
  nz: number,
  dx: number,
  dy: number,
  dz: number,
  palette: string[],
  skuPrefix: string,
): DemoBox[] {
  const out: DemoBox[] = [];
  let idx = 0;
  for (let ix = 0; ix < nx; ix++) {
    for (let iz = 0; iz < nz; iz++) {
      for (let iy = 0; iy < ny; iy++) {
        out.push({
          id: `${skuPrefix}-${idx + 1}`,
          x: ix * dx,
          y: iy * dy,
          z: iz * dz,
          dx: dx - 12,
          dy: dy - 12,
          dz: dz - 10,
          color: palette[(ix + iz) % palette.length],
          sku: `${skuPrefix}-${(idx % 3) + 1}`,
        });
        idx++;
      }
    }
  }
  return out;
}

const DEMO_PRESETS: Record<DemoPresetId, DemoPreset> = {
  "40hq-kit": {
    id: "40hq-kit",
    labelZh: "40HQ · 多箱套装混装",
    labelEn: "40HQ · Multi-Box Kits",
    containerZh: "40HQ 高柜 (12032×2352×2698 mm)",
    containerEn: "40HQ High Cube (12032×2352×2698 mm)",
    L: 12032,
    W: 2352,
    H: 2698,
    loadedLabelZh: "36 组示例单元 (合成演示)",
    loadedLabelEn: "36 Sample Units (Synthetic Demo)",
    utilPct: 84.6,
    grossKg: 14820,
    boxes: buildGridBoxes(6, 2, 3, 1920, 1140, 820, ["#14b8a6", "#0284c7", "#d97706"], "SHED"),
  },
  "20gp-crate": {
    id: "20gp-crate",
    labelZh: "20GP · 木箱与整托装载",
    labelEn: "20GP · Wooden Crates & Pallets",
    containerZh: "20GP 标准柜 (5898×2352×2393 mm)",
    containerEn: "20GP Standard (5898×2352×2393 mm)",
    L: 5898,
    W: 2352,
    H: 2393,
    loadedLabelZh: "12 托定制木箱 (合成演示)",
    loadedLabelEn: "12 Custom Crates (Synthetic Demo)",
    utilPct: 78.4,
    grossKg: 8640,
    boxes: buildGridBoxes(3, 2, 2, 1880, 1120, 1080, ["#c28e5c", "#a87646", "#d4a373"], "CRATE"),
  },
  "20gp-loose": {
    id: "20gp-loose",
    labelZh: "20GP · 标准纸箱直装",
    labelEn: "20GP · Direct Cartons",
    containerZh: "20GP 标准柜 (5898×2352×2393 mm)",
    containerEn: "20GP Standard (5898×2352×2393 mm)",
    L: 5898,
    W: 2352,
    H: 2393,
    loadedLabelZh: "48 箱分层排布 (合成演示)",
    loadedLabelEn: "48 Layered Cartons (Synthetic Demo)",
    utilPct: 81.2,
    grossKg: 6240,
    boxes: buildGridBoxes(4, 3, 4, 1420, 760, 560, ["#0d9488", "#38bdf8", "#f59e0b"], "CTN"),
  },
};

const SEVEN_ACTS = [
  {
    num: "01",
    id: "act-hero",
    zh: "工业级 3D 数字孪生首屏",
    en: "Industrial 3D Digital Twin",
    descZh: "真实集装箱净尺寸与门洞边界，逐箱/逐托实时可视化，所见即所装。",
    descEn: "True interior and door-clearance dimensions with live carton and pallet visualization.",
  },
  {
    num: "02",
    id: "act-order",
    zh: "从 Excel 订单到真实尺寸实体",
    en: "Excel Orders to Physical Cargo",
    descZh: "直接粘贴客户表格或导入 CSV，自动校验单位、长宽高、毛重、朝向与多箱成套比例。",
    descEn: "Paste spreadsheets or import CSV with instant unit, dimension, weight, and kit-ratio checks.",
  },
  {
    num: "03",
    id: "act-packaging",
    zh: "智能包装工程、打托与木箱",
    en: "Packaging, Pallets & Wooden Crates",
    descZh: "一套一托配置、底座+净高+箱盖尺寸链、外壳透明度滑条与六面独立唛头 3D 联动。",
    descEn: "One-kit-per-pallet rules, full dimensional chain, shell opacity slider, and 6-face 3D shipping marks.",
  },
  {
    num: "04",
    id: "act-solver",
    zh: "双策略求解与门洞/承重硬校验",
    en: "Dual-Strategy Solver & Hard Oracle",
    descZh: "现场易执行与高密度参考同口径冻结对比，独立几何与承重校验杜绝悬空、穿模与越界。",
    descEn: "Frozen-request Practical vs High-Density comparison backed by an independent geometric & load oracle.",
  },
  {
    num: "05",
    id: "act-cad",
    zh: "3ds Max / Blender 式 CAD 自由试摆",
    en: "3ds Max / Blender Style CAD Editing",
    descZh: "实时实体拖拽跟随、绝对坐标与相对偏移即时提交、整托刚体移动、未装池补货与 A/B/C 分支对比。",
    descEn: "Live entity drag preview, absolute & offset Type-In, rigid-body pallet moves, unloaded pool & A/B/C branches.",
  },
  {
    num: "06",
    id: "act-engineering",
    zh: "诚实的工程复核与风险透明",
    en: "Honest Engineering Review",
    descZh: "轴荷配重、多站 LIFO、BCT 承压与 CTU 固缚清晰区分实测与估算，缺实测数据以灰色标注未核验。",
    descEn: "Axle balance, multi-stop LIFO, BCT, and CTU checks separate measured compliance from estimates honestly.",
  },
  {
    num: "07",
    id: "act-delivery",
    zh: "从计算到仓库现场交付",
    en: "From Plan to Warehouse Handover",
    descZh: "一键导出装箱坐标表、逐托指导书、六面印刷唛头与免登录手机扫码装柜页 (/crew)。",
    descEn: "Export coordinate sheets, pallet guides, printable 6-face marks, and mobile /crew loading checklists.",
  },
];

const ROLE_STORIES = [
  {
    roleZh: "外贸业务员",
    roleEn: "Export Sales",
    painZh: "报价时靠经验拍脑袋估柜型，客户临时加单或换箱规不敢立刻报单套海运费。",
    painEn: "Guessing container capacity during quoting risks under-quoting ocean freight when specs change.",
    actionZh: "选柜型 + 录尺寸 1 分钟出装量，直接用免费单套运费工具与多箱套装器给出可复算报价。",
    actionEn: "Pick container, enter dimensions, and quote per-set ocean freight with reproducible load counts.",
  },
  {
    roleZh: "外贸跟单",
    roleEn: "Merchandiser",
    painZh: "多 SKU 混装订单反复修改，手工画图和改装箱单耗时且容易漏算门洞与尾柜余量。",
    painEn: "Mixed-SKU orders shift constantly; manual packing lists miss door limits and tail shortages.",
    actionZh: "粘贴 Excel 订单自动对账（已装 + 未装 = 订单总数），保存 A/B/C 方案一键导出交付资料。",
    actionEn: "Paste Excel orders with strict quantity conservation, branch A/B/C layouts, and export handover kits.",
  },
  {
    roleZh: "包装工程师",
    roleEn: "Packaging Engineer",
    painZh: "木箱外尺寸、底座、盖厚换算麻烦，纸箱改小 10mm 能否多装一排难以量化，唛头和刀模分散在多个软件。",
    painEn: "Crate dimensional chains, ±20mm carton tuning, 6-face marks, and FEFCO dielines are scattered across tools.",
    actionZh: "在统一工作台完成包装尺寸链、FEFCO 刀模展开、六面 3D 实时唛头与不透明木箱外壳透视检查。",
    actionEn: "Unify crate dimension chains, FEFCO dielines, 6-face 3D shipping marks, and X-ray shell inspection.",
  },
  {
    roleZh: "仓库装柜主管",
    roleEn: "Warehouse Lead",
    painZh: "办公室算出的纸面方案现场工人看不懂，整托装车顺序乱、找货慢、易超重偏载。",
    painEn: "Office spreadsheets are hard to follow on the loading dock, causing wrong order and weight imbalance.",
    actionZh: "手机免登录打开 /crew 逐排逐托指引，按步骤勾选打卡，现场异常即时留档。",
    actionEn: "Open /crew on any phone for step-by-step pallet & row guidance with offline-friendly confirmation.",
  },
];

export function CinematicLanding() {
  useLanguage();
  const [presetId, setPresetId] = useState<DemoPresetId>("40hq-kit");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(100);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const heroRef = useRef<HTMLDivElement | null>(null);

  const preset = DEMO_PRESETS[presetId];

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timer = window.setTimeout(() => {
      setReducedMotion(mq.matches);
      setPlaying(!mq.matches);
    }, 0);
    const listener = (e: MediaQueryListEvent) => {
      setReducedMotion(e.matches);
      if (e.matches) {
        setPlaying(false);
        setProgress(100);
      }
    };
    mq.addEventListener("change", listener);
    return () => {
      window.clearTimeout(timer);
      mq.removeEventListener("change", listener);
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setProgress((p) => (p >= 100 ? 12 : p + 4));
    }, 180);
    return () => window.clearInterval(timer);
  }, [playing]);

  const visibleBoxCount = Math.max(1, Math.round((preset.boxes.length * progress) / 100));
  const visibleBoxes = useMemo(() => preset.boxes.slice(0, visibleBoxCount), [preset.boxes, visibleBoxCount]);

  // Isometric projection with subtle damped pointer parallax
  const project = (x: number, y: number, z: number): [number, number] => {
    const nx = x / preset.L - 0.5;
    const ny = y / preset.W - 0.5;
    const nz = z / preset.H;
    const yawShift = reducedMotion ? 0 : tilt.ry * 16;
    const pitchShift = reducedMotion ? 0 : tilt.rx * 12;
    const px = 310 + nx * 290 - ny * 118 + yawShift * (nz + 0.3);
    const py = 235 + nx * 72 + ny * 68 - nz * 125 + pitchShift * (nx + 0.2);
    return [px, py];
  };

  const renderBox = (b: DemoBox, opacity = 0.92) => {
    const p000 = project(b.x, b.y, b.z);
    const p100 = project(b.x + b.dx, b.y, b.z);
    const p110 = project(b.x + b.dx, b.y + b.dy, b.z);
    const p010 = project(b.x, b.y + b.dy, b.z);
    const p001 = project(b.x, b.y, b.z + b.dz);
    const p101 = project(b.x + b.dx, b.y, b.z + b.dz);
    const p111 = project(b.x + b.dx, b.y + b.dy, b.z + b.dz);
    const p011 = project(b.x, b.y + b.dy, b.z + b.dz);
    const pts = (arr: [number, number][]) => arr.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
    return (
      <g key={b.id}>
        <polygon points={pts([p001, p101, p111, p011])} fill={b.color} fillOpacity={opacity} stroke="#0f172a" strokeWidth={0.7} />
        <polygon points={pts([p100, p110, p111, p101])} fill={b.color} fillOpacity={opacity * 0.78} stroke="#0f172a" strokeWidth={0.7} />
        <polygon points={pts([p010, p110, p111, p011])} fill={b.color} fillOpacity={opacity * 0.62} stroke="#0f172a" strokeWidth={0.7} />
        <polygon points={pts([p000, p100, p110, p010])} fill="none" stroke="rgba(15,23,42,0.2)" strokeWidth={0.4} />
      </g>
    );
  };

  const c000 = project(0, 0, 0);
  const c100 = project(preset.L, 0, 0);
  const c110 = project(preset.L, preset.W, 0);
  const c010 = project(0, preset.W, 0);
  const c001 = project(0, 0, preset.H);
  const c101 = project(preset.L, 0, preset.H);
  const c111 = project(preset.L, preset.W, preset.H);
  const c011 = project(0, preset.W, preset.H);
  const poly = (arr: [number, number][]) => arr.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");

  return (
    <div style={{ minHeight: "100vh", background: "#090e16", color: "#f8fafc", fontFamily: "system-ui, -apple-system, sans-serif" }}>
      <PublicSiteHeader dark />

      {/* ACT 01: CINEMATIC INDUSTRIAL HERO */}
      <section
        id="act-hero"
        ref={heroRef}
        onPointerMove={(e) => {
          if (reducedMotion || e.pointerType === "touch" || !heroRef.current) return;
          const r = heroRef.current.getBoundingClientRect();
          const nx = ((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * 2;
          const ny = ((e.clientY - r.top) / Math.max(1, r.height) - 0.5) * 2;
          setTilt({ rx: Math.max(-1, Math.min(1, ny)), ry: Math.max(-1, Math.min(1, nx)) });
        }}
        onPointerLeave={() => setTilt({ rx: 0, ry: 0 })}
        style={{
          position: "relative",
          overflow: "hidden",
          borderBottom: "1px solid rgba(148,163,184,0.14)",
          background:
            "radial-gradient(ellipse 80% 60% at 72% 38%, rgba(20, 184, 166, 0.14), transparent 65%), linear-gradient(180deg, #090e16 0%, #0d1522 100%)",
        }}
      >
        <div
          style={{
            maxWidth: 1240,
            margin: "0 auto",
            padding: "56px 20px 64px",
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 420px), 1fr))",
            gap: 36,
            alignItems: "center",
          }}
        >
          {/* Left Narrative */}
          <div>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "5px 12px",
                borderRadius: 99,
                background: "rgba(20, 184, 166, 0.12)",
                border: "1px solid rgba(20, 184, 166, 0.35)",
                color: "#5eead4",
                fontSize: 12,
                fontWeight: 600,
                marginBottom: 18,
              }}
            >
              <span>CARGOFIT v{BUILD_METADATA.appVersion}</span>
              <span>·</span>
              <span>{tr("工业级 3D 装柜与包装数字孪生", "Industrial 3D Loading Digital Twin")}</span>
            </div>

            <h1
              style={{
                fontSize: "clamp(34px, 5vw, 58px)",
                lineHeight: 1.08,
                letterSpacing: "-0.03em",
                margin: "0 0 18px",
                fontWeight: 800,
              }}
            >
              {tr("每一寸空间，", "Every Millimeter,")}
              <br />
              <span style={{ color: "#2dd4bf" }}>{tr("都有可验证的答案。", "Engineered & Verified.")}</span>
            </h1>

            <p style={{ fontSize: 16, lineHeight: 1.68, color: "#cbd5e1", margin: "0 0 26px", maxWidth: 540 }}>
              {tr(
                "从 Excel 订单导入、多箱套装与打托木箱、双策略求解、3ds Max 式 3D 自由拖移，到六面唛头与仓库现场扫码装柜——让外贸业务、跟单、包装工程与工厂用同一套三维真实数据协作。",
                "From Excel import, multi-box kits and pallets, dual-strategy solving, and 3ds Max-style 3D editing to 6-face shipping marks and mobile warehouse loading.",
              )}
            </p>

            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 24 }}>
              <Link
                href="/app"
                style={{
                  background: "#14b8a6",
                  color: "#042f2e",
                  padding: "13px 24px",
                  borderRadius: 10,
                  textDecoration: "none",
                  fontWeight: 800,
                  fontSize: 15,
                }}
              >
                {tr("免费开始装柜 →", "Start Loading Free →")}
              </Link>
              <Link
                href="/cases"
                style={{
                  background: "rgba(255,255,255,0.06)",
                  color: "#f8fafc",
                  border: "1px solid rgba(148,163,184,0.3)",
                  padding: "13px 22px",
                  borderRadius: 10,
                  textDecoration: "none",
                  fontWeight: 600,
                  fontSize: 15,
                }}
              >
                {tr("体验可复算案例", "Explore Sample Cases")}
              </Link>
              <Link
                href="/tools"
                style={{
                  color: "#94a3b8",
                  padding: "13px 14px",
                  textDecoration: "none",
                  fontWeight: 600,
                  fontSize: 14,
                }}
              >
                {tr("12 个免费外贸工具 →", "12 Free Tools →")}
              </Link>
            </div>

            <div style={{ display: "flex", gap: 20, flexWrap: "wrap", fontSize: 12, color: "#94a3b8" }}>
              <span>✓ {tr("纯本地默认不上传数据", "Local-first privacy")}</span>
              <span>✓ {tr("独立几何/门洞/承重校验", "Independent geometry oracle")}</span>
              <span>✓ {tr("支持 14 种界面语言", "14 UI languages")}</span>
            </div>
          </div>

          {/* Right Interactive 3D Digital Twin Stage */}
          <div
            style={{
              background: "rgba(15, 23, 42, 0.78)",
              border: "1px solid rgba(148, 163, 184, 0.22)",
              borderRadius: 16,
              padding: 18,
              boxShadow: "0 24px 60px rgba(0, 0, 0, 0.45)",
            }}
          >
            {/* Preset Tabs */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {(Object.values(DEMO_PRESETS) as DemoPreset[]).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={presetId === p.id}
                    onClick={() => {
                      setPresetId(p.id);
                      setProgress(100);
                    }}
                    style={{
                      padding: "6px 10px",
                      borderRadius: 7,
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer",
                      border: presetId === p.id ? "1px solid #2dd4bf" : "1px solid rgba(148,163,184,0.22)",
                      background: presetId === p.id ? "rgba(20, 184, 166, 0.18)" : "transparent",
                      color: presetId === p.id ? "#5eead4" : "#cbd5e1",
                    }}
                  >
                    {tr(p.labelZh, p.labelEn)}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPlaying((v) => !v)}
                style={{
                  padding: "5px 10px",
                  borderRadius: 7,
                  fontSize: 12,
                  border: "1px solid rgba(148,163,184,0.28)",
                  background: "transparent",
                  color: "#e2e8f0",
                  cursor: "pointer",
                }}
              >
                {playing ? tr("暂停演示", "Pause") : tr("播放装柜", "Play")}
              </button>
            </div>

            {/* Interactive Isometric 3D Container Canvas (zero-crash, WebGL-independent, reduced-motion safe) */}
            <svg
              viewBox="0 0 620 320"
              width="100%"
              role="img"
              aria-label={tr("CargoFit 3D 集装箱装载交互演示", "CargoFit 3D container loading interactive demo")}
              style={{ display: "block", background: "#070c14", borderRadius: 10 }}
            >
              {/* Subtle industrial floor grid */}
              <polygon points={poly([c000, c100, c110, c010])} fill="rgba(30, 41, 59, 0.55)" stroke="#334155" strokeWidth={1.2} />
              {/* Back walls */}
              <polygon points={poly([c000, c100, c101, c001])} fill="rgba(15, 23, 42, 0.45)" stroke="#334155" strokeWidth={1} />
              <polygon points={poly([c000, c010, c011, c001])} fill="rgba(15, 23, 42, 0.65)" stroke="#334155" strokeWidth={1} />

              {/* Cargo units */}
              {visibleBoxes.map((b) => renderBox(b))}

              {/* Front wireframe & Teal door frame */}
              <polygon points={poly([c001, c101, c111, c011])} fill="none" stroke="#64748b" strokeWidth={1} strokeDasharray="4 3" />
              <polygon points={poly([c100, c110, c111, c101])} fill="none" stroke="#2dd4bf" strokeWidth={2} />
              <text x={16} y={24} fill="#94a3b8" fontSize="11" fontWeight="600">
                {tr(preset.containerZh, preset.containerEn)}
              </text>
              <text x={604} y={24} textAnchor="end" fill="#5eead4" fontSize="11" fontWeight="600">
                {tr("合成预计算示例 · 进工作台可实算", "Precomputed demo · real solver in app")}
              </text>
            </svg>

            {/* Playback scrubber & truthful KPI strip */}
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12 }}>
              <span style={{ fontSize: 12, color: "#94a3b8", whiteSpace: "nowrap" }}>{tr("装载步骤", "Load Step")}</span>
              <input
                type="range"
                min={5}
                max={100}
                value={progress}
                aria-label={tr("装柜演示进度", "Loading demo progress")}
                onChange={(e) => {
                  setPlaying(false);
                  setProgress(Number(e.target.value));
                }}
                style={{ flex: 1 }}
              />
              <span style={{ fontSize: 12, fontVariantNumeric: "tabular-nums", color: "#5eead4", minWidth: 48, textAlign: "right" }}>
                {visibleBoxCount}/{preset.boxes.length}
              </span>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gap: 8,
                marginTop: 12,
                paddingTop: 12,
                borderTop: "1px solid rgba(148,163,184,0.16)",
                fontSize: 12,
              }}
            >
              <div>
                <div style={{ color: "#94a3b8" }}>{tr("示例装量", "Demo Units")}</div>
                <strong style={{ fontSize: 14, color: "#f8fafc" }}>{tr(preset.loadedLabelZh, preset.loadedLabelEn)}</strong>
              </div>
              <div>
                <div style={{ color: "#94a3b8" }}>{tr("示例容积率", "Demo Util.")}</div>
                <strong style={{ fontSize: 14, color: "#2dd4bf", fontVariantNumeric: "tabular-nums" }}>{preset.utilPct}%</strong>
              </div>
              <div>
                <div style={{ color: "#94a3b8" }}>{tr("示例毛重", "Demo Mass")}</div>
                <strong style={{ fontSize: 14, color: "#f8fafc", fontVariantNumeric: "tabular-nums" }}>{preset.grossKg.toLocaleString()} kg</strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ACT 02-07: SEVEN-ACT STORYBOARD INDEX */}
      <section style={{ maxWidth: 1240, margin: "0 auto", padding: "64px 20px" }}>
        <div style={{ maxWidth: 680, marginBottom: 32 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#2dd4bf", letterSpacing: "0.08em", textTransform: "uppercase" }}>
            {tr("七幕端到端工程链路", "7-ACT END-TO-END WORKFLOW")}
          </span>
          <h2 style={{ fontSize: "clamp(26px, 3.5vw, 38px)", margin: "8px 0 12px", letterSpacing: "-0.02em" }}>
            {tr("从订单表到集装箱锁门，全流程数据一致", "One Unified Geometry Source From Order Sheet to Container Seal")}
          </h2>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 16 }}>
          {SEVEN_ACTS.map((act) => (
            <article
              key={act.num}
              style={{
                background: "rgba(15, 23, 42, 0.65)",
                border: "1px solid rgba(148, 163, 184, 0.16)",
                borderRadius: 14,
                padding: 20,
                display: "grid",
                gap: 8,
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 800, color: "#2dd4bf", fontVariantNumeric: "tabular-nums" }}>ACT {act.num}</span>
              <h3 style={{ margin: 0, fontSize: 17, color: "#f8fafc" }}>{tr(act.zh, act.en)}</h3>
              <p style={{ margin: 0, fontSize: 14, color: "#94a3b8", lineHeight: 1.6 }}>{tr(act.descZh, act.descEn)}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ROLE PAIN POINTS & WORKFLOWS */}
      <section style={{ background: "#0d1522", borderTop: "1px solid rgba(148,163,184,0.12)", borderBottom: "1px solid rgba(148,163,184,0.12)", padding: "64px 20px" }}>
        <div style={{ maxWidth: 1240, margin: "0 auto" }}>
          <div style={{ maxWidth: 680, marginBottom: 32 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: "#2dd4bf", letterSpacing: "0.08em", textTransform: "uppercase" }}>
              {tr("按业务角色解决真实痛点", "BUILT FOR EVERY TEAM ROLE")}
            </span>
            <h2 style={{ fontSize: "clamp(26px, 3.5vw, 38px)", margin: "8px 0 12px" }}>
              {tr("不为炫技堆按钮，只解决装柜现场真正卡壳的事", "Zero Clutter — Built Around Real Export & Loading Bottlenecks")}
            </h2>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: 16 }}>
            {ROLE_STORIES.map((r) => (
              <div
                key={r.roleEn}
                style={{
                  background: "rgba(9, 14, 22, 0.72)",
                  border: "1px solid rgba(148, 163, 184, 0.18)",
                  borderRadius: 14,
                  padding: 20,
                  display: "grid",
                  gap: 10,
                }}
              >
                <div style={{ fontSize: 14, fontWeight: 800, color: "#5eead4" }}>{tr(r.roleZh, r.roleEn)}</div>
                <p style={{ margin: 0, fontSize: 13, color: "#fca5a5", lineHeight: 1.55 }}>
                  <strong>{tr("痛点：", "Pain: ")}</strong>
                  {tr(r.painZh, r.painEn)}
                </p>
                <p style={{ margin: 0, fontSize: 13, color: "#cbd5e1", lineHeight: 1.6 }}>
                  <strong>{tr("解法：", "How: ")}</strong>
                  {tr(r.actionZh, r.actionEn)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 12 FREE TOOLS QUICK ENTRY + FINAL CTA */}
      <section style={{ maxWidth: 1240, margin: "0 auto", padding: "64px 20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 16, marginBottom: 24 }}>
          <div>
            <span style={{ fontSize: 12, fontWeight: 700, color: "#2dd4bf", letterSpacing: "0.08em", textTransform: "uppercase" }}>
              {tr("12 个独立外贸免费工具", "12 FREE LOGISTICS CALCULATORS")}
            </span>
            <h2 style={{ fontSize: "clamp(24px, 3vw, 34px)", margin: "8px 0 0" }}>
              {tr("即开即算，一键带参数进入 3D 装柜工作台", "Instant Calculations with Direct Parameter Transfer to 3D Workbench")}
            </h2>
          </div>
          <Link href="/tools" style={{ color: "#5eead4", fontWeight: 700, fontSize: 14, textDecoration: "none" }}>
            {tr("查看全部 12 工具目录 →", "Browse All 12 Tools →")}
          </Link>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 220px), 1fr))", gap: 12 }}>
          {GLOBAL_SEO_TOOLS.slice(0, 8).map((tool, i) => (
            <Link
              key={tool.slug}
              href={`/tools/${tool.slug}`}
              style={{
                padding: 16,
                borderRadius: 12,
                background: "rgba(15, 23, 42, 0.7)",
                border: "1px solid rgba(148, 163, 184, 0.18)",
                color: "#f8fafc",
                textDecoration: "none",
                display: "grid",
                gap: 6,
              }}
            >
              <span style={{ fontSize: 11, fontWeight: 700, color: "#2dd4bf" }}>{String(i + 1).padStart(2, "0")} · {tool.category.toUpperCase()}</span>
              <strong style={{ fontSize: 15 }}>{tr(tool.titleZh, tool.titleEn)}</strong>
              <span style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.5 }}>{tr(tool.shortDescZh, tool.shortDescEn)}</span>
            </Link>
          ))}
        </div>

        {/* Final Action Banner */}
        <div
          style={{
            marginTop: 48,
            padding: "36px 28px",
            borderRadius: 16,
            background: "linear-gradient(135deg, rgba(15, 118, 110, 0.25), rgba(2, 132, 199, 0.16))",
            border: "1px solid rgba(45, 212, 191, 0.35)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 20,
          }}
        >
          <div>
            <h2 style={{ margin: "0 0 8px", fontSize: 26 }}>{tr("准备好验证您的下一批外贸订单了吗？", "Ready to Verify Your Next Export Shipment?")}</h2>
            <p style={{ margin: 0, fontSize: 14, color: "#cbd5e1" }}>
              {tr("无需注册，纯浏览器本地运行；打开工作台即可体验三步算柜、CAD 自由编辑与公开基准核验。", "No signup required. Runs locally in your browser with 3-step planning and CAD 3D editing.")}
            </p>
          </div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Link
              href="/app"
              style={{
                background: "#14b8a6",
                color: "#042f2e",
                padding: "12px 24px",
                borderRadius: 10,
                textDecoration: "none",
                fontWeight: 800,
                fontSize: 15,
              }}
            >
              {tr("免费进入 3D 工作台 →", "Open 3D Workbench →")}
            </Link>
            <Link
              href="/benchmarks"
              style={{
                background: "rgba(9, 14, 22, 0.65)",
                color: "#f8fafc",
                border: "1px solid rgba(148,163,184,0.3)",
                padding: "12px 20px",
                borderRadius: 10,
                textDecoration: "none",
                fontWeight: 600,
                fontSize: 14,
              }}
            >
              {tr("查看公开测试基准", "View Benchmarks")}
            </Link>
          </div>
        </div>
      </section>

      <PublicSiteFooter dark />
    </div>
  );
}
