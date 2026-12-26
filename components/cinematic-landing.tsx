"use client";

import { isWorkbenchFragment, workbenchLink } from "../lib/cloud/workbench-link";
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowDown, ArrowUpRight, Box, DoorOpen, Focus, Pause, Play, RotateCcw, ScanLine } from "lucide-react";
import { PublicSiteFooter, PublicSiteHeader } from "./public-site-chrome";
import { tr, useLanguage } from "./language";
import { landingHeroText, type LandingHeroKey } from "../lib/packing/landing-hero-locales";
import { CUTAWAY_DEFAULT_DOOR } from "../lib/packing/landing-cutaway-scene";
import { demoBoxFaces, demoPoint, orderDemoBoxes } from "../lib/packing/landing-projection";
import { supportsWebGL } from "../lib/packing/webgl-support";
import { DEMO_DOOR_MAX_ANGLE, HERO_CASE_CONFIGS, SOLVED_HERO_CASES, type DemoPlacement, type SolvedHeroCase } from "./landing-scenarios";
import { LandingCapabilityMap, LandingToolIndex } from "./landing-capability-map";
import { LandingPalletSpecimen } from "./landing-pallet-specimen";
import { LandingFieldGuide } from "./landing-field-guide";
import { LandingNightRail } from "./landing-night-rail";
import { landingPhoto, type NightShot } from "./landing-night-media";
const GpuPreview=dynamic(()=>import("./landing-gpu"),{ssr:false});
class GpuBoundary extends Component<{children:ReactNode;onFailure:()=>void}, {failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError() {return {failed:true};}
  componentDidCatch() {this.props.onFailure();}
  render(){return this.state.failed?null:this.props.children;}
}
const SEVEN_ACTS = [
  {
    no: "01",
    range: "0–12%",
    titleZh: "先量柜内净尺寸和门洞",
    titleEn: "Start with the interior and doorway",
    descZh: "选用预设或自定义柜体，按实测数据调整净尺寸和门宽门高。为门端、固定件或障碍物预留不能占用的空间。",
    descEn: "Start with a preset or enter measured interior and doorway dimensions. Reserve space for fittings, obstacles and the door end.",
    metricZh: "门洞净高宽 · 柜内 3D 禁占区 · 实时标尺",
    metricEn: "Door clearance · 3D obstacles · Live mm rulers",
  },
  {
    no: "02",
    range: "12–24%",
    titleZh: "把订单换成可核对的箱数",
    titleEn: "Reconcile the order by carton type",
    descZh: "直接粘贴客户装箱表或导入 CSV/XLSX，自动校验毫米/厘米/英寸单位、单箱毛重、堆叠朝向与多箱成套比例。",
    descEn: "Paste customer tables or import CSV/XLSX with automatic unit validation, gross weight, and kit ratios.",
    metricZh: "多箱套装守恒 · 箱规、重量与数量",
    metricEn: "Kit conservation · Dimensions, mass and quantity",
  },
  {
    no: "03",
    range: "24–38%",
    titleZh: "打托前核对外尺寸和标签",
    titleEn: "Check dimensions and marks before packing",
    descZh: "先区分散箱、已包装件、打托和混装，再用纸箱与唛头工具检查折叠方向和贴标面。",
    descEn: "Distinguish loose, prepacked, palletised and mixed loads. Use the carton and marking tools to check folds and label faces.",
    metricZh: "刀模与折叠预览 · 六面唛头 · 工程图导出",
    metricEn: "Dielines and folds · Six-face marks · Artwork export",
  },
  {
    no: "04",
    range: "38–55%",
    titleZh: "比较可装数量、余货和箱位",
    titleEn: "Compare quantities, leftovers and positions",
    descZh: "现场易执行与高密度参考同源求解，独立校验器逐箱核查越界、碰撞、底面承托与整柜载重上限。",
    descEn: "Practical and high-density strategies run side-by-side with an independent coordinate, overlap, and support auditor.",
    metricZh: "现场易执行 × 高密度参考 · 箱位校验",
    metricEn: "Practical × High-Density · Placement checks",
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
    titleZh: "查看哪些条件仍需现场确认",
    titleEn: "See what still needs field review",
    descZh: "重心、轴荷、装卸顺序和堆叠检查帮助发现风险。缺失的纸箱抗压、承载或系固资料，需要现场补充，不能当作合格。",
    descEn: "Review centre of mass, axle loads, unloading order and stacking. Missing strength or securing evidence needs field review, not an automatic pass.",
    metricZh: "区分数字复核、实测和签发",
    metricEn: "Keep digital review, measurements and sign-off separate",
  },
  {
    no: "07",
    range: "85–100%",
    titleZh: "给仓库同一版清单和装柜顺序",
    titleEn: "Hand the crew one version of the plan",
    descZh: "导出装箱单、箱位坐标和装柜指导书，或用现场手机页面查看清单。草稿和正式签发的文件不要混用。",
    descEn: "Export packing lists, placement coordinates and a loading guide, or view the list on a crew phone. Keep drafts separate from issued documents.",
    metricZh: "清单导出 · 手机交接 · 集成接口",
    metricEn: "Exports · Crew handover · Integration API",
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
  { id: "cargo", zh: "货物特写", en: "Cargo detail", icon: Focus, yaw: 0.17, pitch: -0.14, scale: 1, viewBox: "0 0 590 225" },
  { id: "door", zh: "柜门", en: "Doors", icon: DoorOpen, yaw: -0.98, pitch: 0.04, scale: 1, viewBox: "0 0 590 225" },
] as const;
type HeroView = (typeof HERO_VIEWS)[number];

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
        <svg viewBox="0 0 360 120" width="100%" height="120" role="img" aria-label={tr("柜体与门洞尺寸示意","Container and doorway dimensions")}>
          <rect x="24" y="20" width="260" height="76" rx="4" fill="#d8e9ec" stroke="#2d81a2" strokeWidth="1.5" />
          <rect x="284" y="20" width="46" height="76" rx="2" fill="rgba(217,119,6,0.2)" stroke="#f59e0b" strokeDasharray="4 3" />
          <text x="32" y="42" fill="#284359" fontSize="11" fontWeight="700">{solvedCase.box}</text>
          <text x="32" y="60" fill="#526578" fontSize="10">L {plan.container.length} × W {plan.container.width} × H {plan.container.height} mm</text>
          <text x="32" y="78" fill="#0f766e" fontSize="10">{tr("门洞", "Door")}: {plan.container.doorWidth} × {plan.container.doorHeight} mm · {tr("限载","Payload limit")} {plan.container.maxWeight.toLocaleString("en-US")} kg</text>
          <text x="290" y="62" fill="#9e5e14" fontSize="9">{tr("门","Door")}</text>
        </svg>
      )}
      {actIndex === 1 && (
        <div style={{ display: "grid", gap: 6, fontSize: 11 }}>
          <div style={{ color: "#0f766e", fontWeight: 700 }}>{tr("示例订单行 · 尺寸 / 箱重 × 数量","Sample lines · dimensions / mass × count")}</div>
          {solvedCase.products.slice(0, 3).map((prod) => (
            <div key={prod.id} style={{ display: "flex", justifyContent: "space-between", padding: "5px 8px", borderRadius: 6, background: "#e2edf2", borderLeft: `4px solid ${prod.color || "#0f766e"}` }}>
              <strong>{prod.sku}</strong>
              <span>{prod.length}×{prod.width}×{prod.height} mm</span>
              <span>{prod.weight} kg × {prod.quantity}</span>
            </div>
          ))}
        </div>
      )}
      {actIndex === 2 && (
        <svg viewBox="0 0 360 120" width="100%" height="120" role="img" aria-label={tr("纸箱展开与唛头示意","Carton dieline and shipping mark illustration")}>
          <rect x="20" y="34" width="60" height="52" fill="none" stroke="#ef4444" strokeWidth="1.4" />
          <rect x="80" y="34" width="44" height="52" fill="none" stroke="#2d81a2" strokeDasharray="4 3" strokeWidth="1.2" />
          <rect x="124" y="34" width="60" height="52" fill="none" stroke="#ef4444" strokeWidth="1.4" />
          <rect x="184" y="34" width="44" height="52" fill="none" stroke="#2d81a2" strokeDasharray="4 3" strokeWidth="1.2" />
          <rect x="20" y="14" width="60" height="20" fill="none" stroke="#ef4444" strokeWidth="1.2" />
          <rect x="124" y="14" width="60" height="20" fill="none" stroke="#ef4444" strokeWidth="1.2" />
          <rect x="252" y="22" width="90" height="74" rx="6" fill="#d8e9ec" stroke="#0f766e" />
          <text x="262" y="42" fill="#0f766e" fontSize="10" fontWeight="700">{tr("六面唛头","6-FACE MARK")}</text>
          <text x="262" y="58" fill="var(--text-secondary)" fontSize="9">Code 128 / ITF-14</text>
          <text x="262" y="74" fill="#526578" fontSize="9">1:1 mm SVG/DXF/PDF</text>
        </svg>
      )}
      {actIndex === 3 && (
        <div style={{ display: "grid", gap: 8, fontSize: 11 }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "#526578" }}>{tr("示例坐标复核","Sample geometry review")} ({solvedCase.box})</span>
            <strong style={{ color: "#0f766e" }}>{plan.geometryValid ? tr("几何检查通过","Geometry check passed") : tr("需复核","Needs review")}</strong>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
            <div style={{ padding: 8, borderRadius: 6, background: "rgba(15,118,110,0.22)" }}>
              <div style={{ fontSize: 10, color: "#526578" }}>{tr("已装 / 订单","Loaded / ordered")}</div>
              <strong>{plan.metrics.loadedCount} / {plan.metrics.requestedCount}</strong>
            </div>
            <div style={{ padding: 8, borderRadius: 6, background: "rgba(2,132,199,0.2)" }}>
              <div style={{ fontSize: 10, color: "#526578" }}>{tr("容积利用率","Volume used")}</div>
              <strong>{(plan.metrics.volumeUtilization * 100).toFixed(1)}%</strong>
            </div>
            <div style={{ padding: 8, borderRadius: 6, background: "rgba(148,163,184,0.14)" }}>
              <div style={{ fontSize: 10, color: "#526578" }}>{tr("已装货重","Cargo mass")}</div>
              <strong>{Math.round(plan.metrics.grossWeight).toLocaleString("en-US")} kg</strong>
            </div>
          </div>
        </div>
      )}
      {actIndex === 4 && (
        <div style={{ display: "grid", gap: 6, fontSize: 11 }}>
          <div style={{ display: "flex", justifyContent: "space-between", color: "#0f766e", fontWeight: 700 }}>
            <span>{tr("首件示例箱位", "First sample placement")}</span>
            <span>{tr("参考点：箱体最小角","Reference: minimum corner")}</span>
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
        <div className="landing-review-figure">
          <strong>{tr("根据箱重计算的货物重心","Calculated cargo centre of mass")}</strong>
          {[[tr("纵向","Length"),cog.longitudinalRatio],[tr("横向","Width"),cog.lateralRatio],[tr("高度","Height"),cog.heightRatio]].map(([axis,r])=>
            <div key={axis}><span>{axis}</span><meter min={0} max={100} value={Number(r)*100} aria-label={String(axis)}/><b>{(Number(r)*100).toFixed(1)}%</b></div>)}
          <small>{tr("比例由示例尺寸、箱重与坐标计算，不代表运输安全结论。","Ratios use sample masses and positions; they do not certify a load for transport.")}</small>
        </div>
      )}
      {actIndex === 6 && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 11 }}>
          <div style={{ padding: 8, borderRadius: 6, background: "rgba(15,118,110,0.2)", border: "1px solid rgba(45,212,191,0.35)" }}>
            <strong style={{ color: "#0f766e" }}>{tr("导出文件","Export files")}</strong>
            <div style={{ color: "var(--text-secondary)", marginTop: 3 }}>{tr("装箱单 · 指导书 · 箱位 CSV/JSON","Packing list · guide · coordinates CSV/JSON")}</div>
          </div>
          <div style={{ padding: 8, borderRadius: 6, background: "#e2edf2", border: "1px solid rgba(56,189,248,0.35)" }}>
            <strong style={{ color: "#1b627c" }}>{tr("仓库交接","Crew handoff")}</strong>
            <div style={{ color: "var(--text-secondary)", marginTop: 3 }}>{tr("扫码看装柜顺序与清单","Scan to view the sequence and checklist")}</div>
          </div>
        </div>
      )}
    </div>
  );
}

export function CinematicLanding() {
  useEffect(() => {
    // Links issued before the workbench moved off the landing page are still valid.
    const forward = () => {
      const { origin, hash } = window.location;
      if (isWorkbenchFragment(hash)) window.location.replace(workbenchLink(origin, hash));
    };
    forward();
    window.addEventListener("hashchange", forward);
    return () => window.removeEventListener("hashchange", forward);
  }, []);
  const language = useLanguage();
  const hero = (zh: string, en: LandingHeroKey) => landingHeroText(language, zh, en);
  const [gpuState,setGpuState]=useState<"projection"|"three"|"unavailable">("projection");
  const [gpuReady,setGpuReady]=useState(false);
  const [failedPosters,setFailedPosters]=useState<string[]>([]);
  const [loadedPoster,setLoadedPoster]=useState("");
  const posterImage=useRef<HTMLImageElement>(null);
  const markPosterFailed=useCallback((key:string)=>setFailedPosters(rows=>rows.includes(key)?rows:[...rows,key]),[]);
  const gpuDidRender=useCallback(()=>setGpuReady(true),[]);
  const restoreProjection=useCallback(()=>{setGpuReady(false);setGpuState("unavailable");},[]);
  const activateMaterialScene=(inspect=false)=>{
    if(!supportsWebGL()){restoreProjection();return;}
    setGpuState("three");
    if(inspect){setInspectScene(true);setPaused(true);}
  };
  // The poster only depicts the fully loaded default. A real input should
  // continue in material 3D, not select the optional coordinate drawing.
  const editMaterialScene=()=>{
    if(gpuState==="projection")activateMaterialScene();
  };
  const solvedCases=SOLVED_HERO_CASES;
  const [selectedCaseId, setSelectedCaseId] = useState<string>(HERO_CASE_CONFIGS[0].id);
  const [progress, setProgress] = useState(100);
  const [nightShot,setNightShot]=useState<NightShot>(0);
  const [playbackRequested,setPlaybackRequested]=useState(false);
  const playing=playbackRequested&&progress<100;
  useEffect(()=>{
    if(!playing)return;
    const timer=window.setTimeout(()=>setProgress(value=>Math.min(100,value+2)),55);
    return ()=>window.clearTimeout(timer);
  },[playing,progress]);
  const playLoad=()=>{
    if(playing){setPlaybackRequested(false);return;}
    editMaterialScene();
    if(progress>=100)setProgress(0);
    setPlaybackRequested(true);
  };
  const [doorOpen, setDoorOpen] = useState(CUTAWAY_DEFAULT_DOOR);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [paused, setPaused] = useState(true);
  const [viewId, setViewId] = useState<HeroView["id"]>("overview");
  const [viewRevision, setViewRevision] = useState(0);
  const [inspectScene, setInspectScene] = useState(false);
  const [demoVisible,setDemoVisible]=useState(true);
  const demoRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const stage=demoRef.current;
    if(!stage || typeof IntersectionObserver==="undefined")return;
    const observer=new IntersectionObserver(([entry])=>setDemoVisible(entry.isIntersecting));
    observer.observe(stage);
    return ()=>observer.disconnect();
  },[]);
  const inspect = () => { setInspectScene(true); setPaused(true); };
  const fit = (next:HeroView["id"])=>{
    setViewId(next);
    if(next!=="overview")editMaterialScene();
    setViewRevision(value=>value+1);
    setCursorParallax({x:0,y:0});
  };
  const view = HERO_VIEWS.find((option) => option.id === viewId) ?? HERO_VIEWS[0];
  const [activeAct, setActiveAct] = useState(0);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [cursorParallax, setCursorParallax] = useState({ x: 0, y: 0 });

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
      if(mq.matches){setPaused(true);setPlaybackRequested(false);}
      if (mq.matches) {
        setCursorParallax({ x: 0, y: 0 });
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
  const posterKey=currentCase.presetKey;
  const photo=landingPhoto(posterKey,nightShot);
  const fullOverview=progress===100 && doorOpen===CUTAWAY_DEFAULT_DOOR && viewId==="overview";
  const preparing=gpuState==="three"&&!gpuReady;
  // Use the still as a labeled cover until a real frame. Never pass it off as
  // the current slider state, and do not flash SVG while shaders/assets load.
  const showPoster=!failedPosters.includes(photo.key)&&(fullOverview&&(preparing||gpuState==="projection"));
  const shownView=gpuState==="three"?(gpuReady?"interactive":"preparing"):showPoster?"studio":"projection";
  const nightRail=photo.night&&fullOverview&&gpuState!=="three";
  useEffect(()=>{
    const img=posterImage.current;
    if(!showPoster||!img)return;
    // An eager image can fail before React hydrates and attaches onError.
    const check=()=>{
      if(!img.complete)return;
      if(img.naturalWidth===0)markPosterFailed(photo.key);
      else setLoadedPoster(photo.key);
    };
    const frame=requestAnimationFrame(check);
    img.addEventListener("error",check);
    return ()=>{cancelAnimationFrame(frame);img.removeEventListener("error",check);};
  },[showPoster,photo.key,markPosterFailed]);
  const currentAct = SEVEN_ACTS[activeAct] ?? SEVEN_ACTS[0];
  const loadedStepCount = Math.round((progress / 100) * currentCase.plan.placements.length);
  const stepPlacements = useMemo(
    () => currentCase.plan.placements.slice(0, loadedStepCount),
    [currentCase, loadedStepCount],
  );
  // The coordinate fallback has a fixed camera. Reuse the case-wide painter
  // order, then filter to the currently loaded prefix without re-sorting
  // all overlapping cartons on every native slider input.
  const projected=shownView==="projection";
  const fullProjectionOrder=useMemo(
    ()=>projected?orderDemoBoxes(currentCase.plan.placements,currentCase.dimsMm):[],
    [projected,currentCase],
  );
  const projectionBoxes=useMemo(()=>{
    if(!projected)return [];
    const ids=new Set(stepPlacements.map(p=>p.id));
    return fullProjectionOrder.filter(p=>ids.has(p.id));
  },[projected,fullProjectionOrder,stepPlacements]);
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
      <a className="landing-skip" href="#landing-main">{hero("跳到首页内容","Skip to main content")}</a>
      <PublicSiteHeader />

      <main id="landing-main" tabIndex={-1} className="cargofit-landing-content">
        {/* ============================================================
            ACT 01 HERO: Full-Bleed Industrial 3D Digital Twin (CF-161, CF-163)
           ============================================================ */}
        <section
          aria-labelledby="landing-main-title"
          className="cargofit-hero landing-hero-night"
        >
          <div className="cargofit-hero-copy">
            <div className="landing-eyebrow"><span aria-hidden="true"/>CargoFit · {hero("外贸装柜工作台","Load planning workspace")}</div>
            <h1 id="landing-main-title" className="cargofit-hero-title">
              <span>{hero("一眼看清，","See the order.")}</span>
              <span>{hero("这柜怎么装。","See how it fits.")}</span>
            </h1>

            <p>
              {hero(
                "把订单里的散箱、整套和托盘放进同一份装柜方案：看能装多少、哪里有空隙，再把箱位和装柜顺序交给仓库。",
                "Plan cartons, multi-box kits and pallets together. See what fits, inspect the gaps and give the warehouse a loading sequence.",
              )}
            </p>

            <div className="cargofit-hero-actions">
              <Link href="/app" prefetch={false} className="cargofit-hero-cta" data-testid="hero-cta-app">
                {hero("用自己的订单试算", "Plan my order")} <ArrowUpRight size={17} aria-hidden="true" />
              </Link>
              <a href="#cargofit-live-demo" className="cargofit-hero-secondary">
                {hero("先看装柜示例", "Explore the sample")} <ArrowDown size={16} aria-hidden="true" />
              </a>
              <a href="#feature-studio" className="cargofit-hero-secondary">{hero("按场景试功能","Explore workflows")} <ArrowDown size={15} aria-hidden="true"/></a>
            </div>
          </div>

          <div className="cargofit-hero-stage" id="cargofit-live-demo" data-testid="hero-3d-stage">
            <div className="landing-demo-title"><span>{hero("交互示例","Interactive sample")}</span><small>{hero("合成订单 · 已计算坐标","Synthetic order · precomputed coordinates")}</small></div>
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
                    onClick={() => {setSelectedCaseId(c.id);setNightShot(0);setPlaybackRequested(false);setProgress(100);}}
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
                    {hero(c.shortZh, c.shortEn)}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="cargofit-hero-control cargofit-hero-pause"
                data-testid="hero-pause-btn"
                aria-pressed={paused}
                hidden={gpuState !== "three" || reducedMotion}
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
                {paused ? hero("自动旋转", "Auto-rotate") : hero("暂停旋转", "Pause")}
              </button>
            </div>

            {/* Real WebGL 3D Container Canvas with Clean Poster Fallback */}
            <div
              className="cargofit-hero-viewport landing-studio-viewport" role="group" aria-label={hero("示例装柜图","Sample loading diagram")}
              data-demo-representation={shownView} data-night-art={photo.night&&showPoster&&!preparing}
              ref={demoRef}
              data-inspecting={inspectScene}
              data-playing={playing}
              onPointerDown={event=>{if(gpuState==="three" && event.pointerType!=="touch" && event.target instanceof Element && !event.target.closest(".cargofit-viewport-help"))inspect();}}
              onPointerMove={(e) => {
                if (gpuState !== "three" || reducedMotion || paused || e.pointerType === "touch") return;
                const r = e.currentTarget.getBoundingClientRect();
                const nx = ((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * 2;
                const ny = ((e.clientY - r.top) / Math.max(1, r.height) - 0.5) * 2;
                setCursorParallax({ x: Math.max(-1, Math.min(1, nx)), y: Math.max(-1, Math.min(1, ny)) });
              }}
              onPointerLeave={() => setCursorParallax({ x: 0, y: 0 })}
              style={{
                borderRadius: 12,
                overflow: "hidden",
                position: "relative",
                border: "1px solid rgba(56, 189, 248, 0.22)",
              }}
            >
              <div
                className="landing-demo-container-label"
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
                <bdi dir="ltr">{currentCase.containerEn}</bdi>
              </div>
              <span className="landing-studio-caption">{shownView==="projection"?hero("坐标投影","Coordinate projection"):
                preparing?(showPoster?hero("静态预览 · 非当前进度","Still preview · not the current step"):hero("正在加载材质","Loading materials")):
                hero("材质剖视 · 隐藏柜顶及近侧壁","Material cutaway · roof and near wall hidden")}</span>
              {showPoster&&<picture className="landing-studio-poster" key={photo.key}>
                <source media="(max-width: 600px)" srcSet={photo.small}/>
                {/* Native picture selects the original responsive WebP on either static export host. */}
                <img ref={posterImage} data-testid="landing-pbr-poster" src={photo.src} width={photo.width} height={photo.height}
                  alt={hero("按计算箱位渲染的剖视图，柜顶和近侧壁已隐藏。","Rendered from the calculated placements; roof and near wall removed for the cutaway.")}
                  fetchPriority={photo.night&&nightShot===0?"high":"auto"} loading="eager" decoding="async"
                  onLoad={()=>setLoadedPoster(photo.key)} onError={()=>markPosterFailed(photo.key)}/>
              </picture>}
              {gpuState==="three"&&(
                <div className="landing-pbr-layer" data-ready={gpuReady} aria-hidden={!gpuReady}>
                  <GpuBoundary onFailure={restoreProjection}>
                    <GpuPreview dimsMm={currentCase.dimsMm} placements={currentCase.plan.placements} visibleCount={loadedStepCount} caseKey={posterKey} paused={paused}
                      reducedMotion={reducedMotion} view={view} viewId={viewId} doorOpen={doorOpen} cursorParallax={cursorParallax}
                      revision={viewRevision} visible={demoVisible||!gpuReady} inspect={inspectScene} onInspect={inspect}
                      onReady={gpuDidRender} onContextLoss={restoreProjection}/>
                  </GpuBoundary>
                </div>
              )}
              {shownView==="projection"&&(
                <div style={{ height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: "28px 16px 12px" }}>
                  <svg viewBox={view.viewBox} width="100%" height="100%" role="img" data-testid="landing-projected-load" aria-label={currentCase.containerEn}>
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
                      const proj = (x:number,y:number,z:number) => demoPoint(currentCase.dimsMm,x,y,z);
                      const ordered=projectionBoxes;
                      const labels = new Map<string, DemoPlacement>();
                      for (const carton of ordered) {
                        const previous = labels.get(carton.sku);
                        if (!previous || carton.z + carton.dz >= previous.z + previous.dz) labels.set(carton.sku, carton);
                      }
                      const cartons = ordered.map((b) => {
                        const projected=demoBoxFaces(b,currentCase.dimsMm);
                        return (
                          <g key={b.id} data-carton={b.id}>
                            {projected.faces.map(face=><polygon key={face.kind} data-face={face.kind} points={face.points}
                              fill={face.fill} stroke="#3c3530" strokeWidth=".36" strokeLinejoin="round"/>)}
                            {labels.get(b.sku) === b && <g transform={`matrix(${projected.labelMatrix})`} data-testid="landing-carton-mark">
                              <rect x=".09" y=".28" width=".82" height=".44" rx=".05" fill="#fffdf4"/>
                              <text x=".5" y=".55" textAnchor="middle" fill="#18323a" fontSize={Math.min(.35,1.45/b.sku.length)} fontWeight="700">{b.sku}</text>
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
                      L {currentCase.dimsMm[0]} × W {currentCase.dimsMm[1]} × H {currentCase.dimsMm[2]} mm · {progress}% {hero("进度", "loaded")}
                    </text>
                  </svg>
                </div>
              )}
              {gpuState!=="three" && <div className="cargofit-viewport-help">
                {gpuState==="unavailable"?<span className="landing-gpu-notice" role="status">{hero("此设备的三维不可用；仍可操作坐标投影。","3D is unavailable on this device. The coordinate projection still works.")}</span>:
                  <button className="cargofit-hero-control" type="button" onClick={()=>activateMaterialScene(true)}><ScanLine size={15} aria-hidden="true"/>{hero("开启三维旋转","Enable 3D rotation")}</button>}
                {gpuState!=="unavailable"&&failedPosters.includes(photo.key)&&<span role="status" className="landing-gpu-notice">
                  {hero("材质图暂不可用，已显示坐标投影。","The material image could not load. Showing the coordinate projection.")}
                </span>}
                </div>}
              {gpuState==="three"&&<div className="cargofit-viewport-help">
                {!gpuReady&&<span className="landing-gpu-notice" role="status">{hero("正在准备实时材质，已记录你的操作…","Preparing live materials. Your input is saved…")}</span>}
                <button type="button" className="cargofit-hero-control" onClick={()=>{
                  setGpuReady(false);setGpuState("projection");setInspectScene(false);setPaused(true);
                  setPlaybackRequested(false);setProgress(100);setDoorOpen(CUTAWAY_DEFAULT_DOOR);
                  setViewId("overview");setCursorParallax({x:0,y:0});
                }}>
                  {hero("回到静态材质剖视","Return to still cutaway")}
                </button>
                {gpuReady&&<button type="button" className="cargofit-hero-control" aria-pressed={inspectScene}
                  onClick={()=>inspectScene?setInspectScene(false):inspect()}>
                  <ScanLine size={15} aria-hidden="true"/>
                  {inspectScene?hero("退出交互","Exit interaction"):hero("操作三维模型","Explore 3D")}
                </button>}
                {gpuReady&&inspectScene&&<span>{hero("拖动旋转 · 滚轮缩放 · 双指捏合","Drag to orbit · scroll or pinch to zoom")}</span>}
              </div>}
            </div>

            {posterKey==="shed-kit"&&<LandingPalletSpecimen/>}
            {nightRail&&<LandingNightRail shot={nightShot} onShot={setNightShot} reduced={reducedMotion} photoVisible={showPoster} photoReady={loadedPoster===photo.key}/>}
            <div className="cargofit-hero-views" role="group" aria-label={hero("演示视角", "Demo viewpoints")}>
              {HERO_VIEWS.map(({ id, icon: Icon, zh, en }) => (
                <button key={id} type="button" className="cargofit-hero-control" data-testid={`hero-view-${id}`}
                  aria-pressed={id === (projected?"overview":viewId)} disabled={projected&&id!=="overview"}
                  title={projected&&id!=="overview"?hero("切换此角度需开启实时三维","This angle requires live 3D"):undefined} onClick={() => fit(id)}>
                  <Icon size={15} aria-hidden="true" />{hero(zh, en)}
                </button>
              ))}
              {gpuState==="three"&&<button type="button" className="cargofit-hero-control" onClick={()=>fit("overview")}>
                <RotateCcw size={15} aria-hidden="true"/>{hero("适配视图","Fit view")}
              </button>}
              <Link prefetch={false} href="/cases" className="cargofit-hero-case-link" data-testid="hero-cta-cases">
                {hero("全部案例", "All cases")} <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>

            <div className="cargofit-playback-controls">
              <button type="button" className="cargofit-hero-control button small" onClick={()=>{if(reducedMotion){editMaterialScene();setPlaybackRequested(false);setProgress(n=>n>=100?0:Math.min(100,n+10));}else playLoad();}}>
                {playing?<Pause size={14} aria-hidden="true"/>:<Play size={14} aria-hidden="true"/>}
                {reducedMotion?hero("逐步查看","Step through load"):playing?hero("暂停装柜","Pause loading"):hero("播放装柜","Play loading")}
              </button>
              <div className="cargofit-hero-scrubbers">
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ display: "flex", justifyContent: "space-between", color: "#526578" }}>
                  <span>{hero("装柜进度", "Load Progress")}</span>
                  <strong style={{ color: "#164f5d", fontVariantNumeric: "tabular-nums" }}>{progress}%</strong>
                </span>
                <input type="range" min={0} max={100} value={progress} onChange={(e) => {editMaterialScene();setPlaybackRequested(false);setProgress(Number(e.target.value));}} />
              </label>
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ display: "flex", justifyContent: "space-between", color: "#526578" }}>
                  <span>{hero("集装箱门开合", "Container Doors")}</span>
                  <strong style={{ color: "#164f5d", fontVariantNumeric: "tabular-nums" }}>{Math.round(doorOpen * 100)}%</strong>
                </span>
                <input type="range" min={0} max={100} value={Math.round(doorOpen * 100)} onChange={(e) => {editMaterialScene();setDoorOpen(Number(e.target.value) / 100);}} />
              </label>
              </div>
            </div>

            {/* Traceable Case KPIs */}
            <div className="landing-demo-metrics"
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
                <div style={{ fontSize: 11, color: "#526578" }}>{hero("已显示 / 订单", "Shown / ordered")}</div>
                <strong style={{ fontSize: 13 }}>
                  <bdi dir="ltr">{stepPlacements.length} / {currentCase.plan.metrics.requestedCount}</bdi> {hero("箱", "pcs")}
                </strong>
              </div>
              <div>
                <div style={{ fontSize: 11, color: "#526578" }}>{hero("已显示容积率", "Shown volume")}</div>
                <strong style={{ fontSize: 14, color: "#0f766e" }}>
                  {stepUtilization.toFixed(1)}%
                </strong>
              </div>
              <div>
                <div style={{ fontSize: 11, color: "#526578" }}>{hero("已显示货重", "Shown cargo mass")}</div>
                <strong style={{ fontSize: 13 }}>
                  {stepTotals.kg.toLocaleString("en-US", { maximumFractionDigits: 1 })} kg
                </strong>
              </div>
            </div>
            <div className="landing-sample-screen" aria-live="polite" data-testid="hero-gap-readout">
              <strong>{hero("完整方案的余距","Full-layout clearances")}</strong>
              <span>{hero("柜头 / 柜门端","Front / door end")}: <bdi dir="ltr">{currentCase.geometryScreen.relativeToEnvelope.startFreeMm} / {currentCase.geometryScreen.relativeToEnvelope.endFreeMm} mm</bdi></span>
              <span>{hero("两侧","Sides")}: <bdi dir="ltr">{currentCase.geometryScreen.relativeToEnvelope.otherSideFreeMm} / {currentCase.geometryScreen.relativeToEnvelope.sideFreeMm} mm</bdi></span>
              <span>{hero("纵向重心","Longitudinal centre of mass")}: {(currentCase.plan.metrics.centerOfGravity.longitudinalRatio*100).toFixed(1)}%</span>
              <small>{!currentCase.geometryScreen.complete ? hero("空隙未完整核查，先人工复核。","Gap scan incomplete; review manually.") :
                currentCase.geometryScreen.wall || currentCase.geometryScreen.internal ? hero("该示例有大空隙需复核；不要作为发运方案。","Large voids need review. Do not use this example as a shipping plan.") :
                currentCase.presetKey==="pallet-crate" ? hero("此例未全装，不能因柜底排满就忽略余货或实际系固。","Some crates did not fit. Full floor coverage does not account for leftovers or securing.") :
                hero("示例采用规则箱型。余距按货物外沿到柜壁计算，不能代替抗压与系固确认。","Regular-carton example. Clearances are measured from the cargo envelope to the walls; verify strength and securing separately.")}</small>
            </div>
            <div className="landing-demo-next"><div><strong>{hero(currentCase.labelZh,currentCase.labelEn)}</strong><p>{hero(currentCase.purposeZh,currentCase.purposeEn)}</p></div>
              <Link href={currentCase.appQuery} prefetch={false}>{hero("在工作台试算此例","Try this order in the planner")} <ArrowUpRight size={15} aria-hidden="true"/></Link></div>
          </div>
        </section>
        <LandingCapabilityMap/>
        <section className="landing-workflow" aria-labelledby="landing-workflow-title">
          <div className="landing-section-inner">
            <header className="landing-section-heading">
              <h2 id="landing-workflow-title">{tr("从客户订单到仓库装柜","From the order sheet to the loading dock")}</h2>
              <p>{tr("选择一个环节，了解要准备什么，以及工作台会给出什么结果。","Choose a step to see what you need and what the planner produces.")}</p>
            </header>
            <div className="landing-workflow-steps" role="group" aria-label={tr("装柜流程","Loading workflow")}>
              {SEVEN_ACTS.map((act, index) => <button key={act.no} type="button" data-act-index={index}
                aria-pressed={index === activeAct} aria-label={tr("步骤","Step")+" "+act.no+": "+tr(act.titleZh,act.titleEn)}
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
        <LandingFieldGuide/>
        {/* ============================================================
            THREE REPLAYABLE REAL CASES (CF-165)
           ============================================================ */}
        <section id="replayable-cases" style={{ maxWidth: 1200, margin: "0 auto", padding: "56px 20px" }}>
          <div style={{ marginBottom: 24 }}>
            <h2 style={{ margin: "0 0 8px", fontSize: "clamp(24px, 3vw, 34px)" }}>
              {hero("用四份示例清单试算","Try four sample manifests")}
            </h2>
            <p style={{ margin: 0, color: "#526578", fontSize: 14 }}>
              {hero("下列结果来自四个合成示例，不是客户实单或实装记录。打开示例后先确认，再替换当前草稿；改动规则需重新计算。", "These four inputs are synthetic examples, not customer orders or field validation. The planner asks before replacing your draft. Recalculate after changing the rules.")}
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
                    <bdi dir="ltr">{c.containerEn}</bdi>
                  </div>
                  <h3 style={{ margin: "0 0 8px", fontSize: 18 }}>{hero(c.labelZh, c.labelEn)}</h3>
                  <p style={{margin:"0 0 10px",color:"var(--text-secondary)",fontSize:14,lineHeight:1.6}}>{hero(c.purposeZh,c.purposeEn)}</p>
                  <div style={{ display: "grid", gap: 6, fontSize: 13, color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums" }}>
                    <div>• {hero("已装 / 订单","Loaded / ordered")}：<bdi dir="ltr">{c.plan.metrics.loadedCount} / {c.plan.metrics.requestedCount}</bdi></div>
                    <div>• {hero("容积利用率", "Volume Utilization")}: <strong>{(c.plan.metrics.volumeUtilization*100).toFixed(1)}%</strong></div>
                    <div>• {hero("已装货重（不含柜重）", "Cargo mass (excluding tare)")}: <strong>{c.plan.metrics.grossWeight.toLocaleString("en-US")} kg</strong></div>
                  </div>
                </div>
                <Link prefetch={false} href={c.appQuery} className="button primary" style={{ textAlign: "center", justifyContent: "center" }}>
                  {hero("载入示例订单 →", "Load sample order →")}
                </Link>
              </article>
            ))}
          </div>
        </section>

        <LandingToolIndex/>
      </main>

      <PublicSiteFooter />
    </div>
  );
}
