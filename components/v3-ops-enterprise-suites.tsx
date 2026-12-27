"use client";

import { useMemo, useState } from "react";
import { useLanguage } from "./language";
import { approvalDemoCopy } from "../lib/packing/approval-demo-copy";
import { TRANSPORT_PRESETS } from "../lib/packing/transport-library";
import {
  estimateProgressiveUnloadingAxleLoads,
  estimateThreeAxleTractorTrailerLoad,
} from "../lib/packing/axle-load-estimator";
import { auditPostUnloadSupportStability } from "../lib/packing/multi-stop-auditor";
import {
  analyzeCtuSecuring,
  estimateCtuSecuringAccessoryKit,
  type CtuTransportMode,
} from "../lib/packing/securing-void-analyzer";
import {
  createGovernedPlanRecord,
  diffGovernedPlans,
  transitionApprovalStatus,
  type ApprovalStatus,
  type GovernedPlanRecord,
} from "../lib/packing/enterprise-governance";
import { computePackingRoi } from "../lib/packing/multi-objective-roi";
import type { ContainerSpec, PackingResult, ProductInput } from "../lib/packing/types";
import type { RoleWorkbenchPreset } from "./v3-visual-suites";

interface V3OpsEnterpriseSuitesProps {
  result: PackingResult;
  products: readonly ProductInput[];
  rolePreset?: RoleWorkbenchPreset;
  onSelectContainerPreset?: (spec: ContainerSpec) => void;
  focusSection?: "engineering" | "governance" | "roi" | "calibration" | "all";
  tr: (zh: string, en?: string) => string;
}

const transportTags: Record<string, Record<ReturnType<typeof useLanguage>, string>> = {
  "标准干货": {"zh": "标准干货", "en": "Dry freight", "zh-TW": "標準乾貨", "de": "Trockenfracht", "fr": "Fret sec", "es": "Carga seca", "pt": "Carga seca", "ja": "一般ドライ貨物", "ko": "일반 건화물", "ar": "بضائع جافة", "ru": "Сухой груз", "it": "Carico secco", "pl": "Ładunek suchy", "nl": "Droge lading"},
  "顶部吊装": {"zh": "顶部吊装", "en": "Lift from above", "zh-TW": "頂部吊裝", "de": "Kranbeladung von oben", "fr": "Levage par le haut", "es": "Izado desde arriba", "pt": "Içamento por cima", "ja": "上から吊り込む", "ko": "상부 인양", "ar": "الرفع من الأعلى", "ru": "Погрузка краном сверху", "it": "Sollevamento dall’alto", "pl": "Załadunek dźwigiem od góry", "nl": "Van bovenaf hijsen"},
  "超宽超高": {"zh": "超宽超高", "en": "Overwidth and overheight", "zh-TW": "超寬超高", "de": "Überbreite und Überhöhe", "fr": "Hors gabarit en largeur et hauteur", "es": "Exceso de ancho y alto", "pt": "Excesso de largura e altura", "ja": "幅・高さ超過", "ko": "폭·높이 초과", "ar": "تجاوز العرض والارتفاع", "ru": "Превышение ширины и высоты", "it": "Larghezza e altezza fuori sagoma", "pl": "Przekroczenie szerokości i wysokości", "nl": "Te breed of te hoog"},
  "真实障碍区": {"zh": "真实障碍区", "en": "Physical obstructions", "zh-TW": "實際障礙區", "de": "Bauliche Hindernisse", "fr": "Obstacles physiques", "es": "Obstáculos físicos", "pt": "Obstáculos físicos", "ja": "実際の障害物", "ko": "실제 장애물", "ar": "عوائق فعلية", "ru": "Физические препятствия", "it": "Ostacoli fisici", "pl": "Przeszkody fizyczne", "nl": "Fysieke obstakels"},
  "鹅颈阶梯": {"zh": "鹅颈阶梯", "en": "Gooseneck step", "zh-TW": "鵝頸階梯", "de": "Schwanenhalsstufe", "fr": "Décrochement du col de cygne", "es": "Escalón del cuello de cisne", "pt": "Degrau do pescoço de ganso", "ja": "グースネック段差", "ko": "구즈넥 단차", "ar": "درجة العنق الإوزي", "ru": "Ступень гуська", "it": "Gradino del collo d’oca", "pl": "Stopień gęsiej szyi", "nl": "Zwanenhals met opstap"},
  "45°切角包络": {"zh": "45°切角包络", "en": "45° bevel envelope", "zh-TW": "45° 切角外廓", "de": "Kontur mit 45°-Schräge", "fr": "Gabarit avec chanfrein à 45°", "es": "Contorno biselado a 45°", "pt": "Contorno chanfrado a 45°", "ja": "45° 面取り外形", "ko": "45° 모따기 외형", "ar": "حدود مشطوفة بزاوية 45°", "ru": "Контур со скосом 45°", "it": "Sagoma con smusso a 45°", "pl": "Obrys ze skosem 45°", "nl": "Contour met afschuining van 45°"},
  "专业铁路模块": {"zh": "专业铁路模块", "en": "Rail freight", "zh-TW": "鐵路貨運", "de": "Schienengüterverkehr", "fr": "Fret ferroviaire", "es": "Carga ferroviaria", "pt": "Carga ferroviária", "ja": "鉄道貨物", "ko": "철도 화물", "ar": "الشحن بالسكك الحديدية", "ru": "Железнодорожные перевозки", "it": "Trasporto ferroviario", "pl": "Transport kolejowy", "nl": "Goederenvervoer per spoor"},
  "商超周转": {"zh": "商超周转", "en": "Retail distribution", "zh-TW": "商超配送", "de": "Einzelhandelslogistik", "fr": "Distribution en magasin", "es": "Distribución minorista", "pt": "Distribuição varejista", "ja": "店舗向け配送", "ko": "소매점 배송", "ar": "التوزيع لمتاجر التجزئة", "ru": "Доставка в магазины", "it": "Distribuzione al dettaglio", "pl": "Dystrybucja detaliczna", "nl": "Winkeldistributie"},
  "专业散杂模块": {"zh": "专业散杂模块", "en": "Breakbulk cargo", "zh-TW": "散雜貨運輸", "de": "Stückgut", "fr": "Marchandises conventionnelles", "es": "Carga fraccionada", "pt": "Carga geral solta", "ja": "在来貨物", "ko": "비컨테이너 일반 화물", "ar": "بضائع عامة غير محوّاة", "ru": "Генеральный груз", "it": "Merce varia non containerizzata", "pl": "Drobnica", "nl": "Stukgoed"},
};

const NINE_TRANSPORT_CARDS = [
  { id: "40hq", labelZh: "标准集装箱 (20/40/40HQ)", labelEn: "Standard Dry Container", tagZh: "标准干货" },
  { id: "40ot", labelZh: "开顶柜 (20OT/40OT)", labelEn: "Open Top Container", tagZh: "顶部吊装" },
  { id: "40fr", labelZh: "框架柜 (20FR/40FR)", labelEn: "Flat Rack Container", tagZh: "超宽超高" },
  { id: "40rh", labelZh: "冷藏柜 (含冷机与回风红线)", labelEn: "Reefer (Airflow Exclusions)", tagZh: "真实障碍区" },
  { id: "truck-step-deck-13.6", labelZh: "阶梯式车厢 (Step-Deck)", labelEn: "Step-Deck Trailer", tagZh: "鹅颈阶梯" },
  { id: "air-ld3-ake", labelZh: "航空集装器 LD3 (AKE)", labelEn: "Air ULD LD3 (AKE)", tagZh: "45°切角包络" },
  { id: "rail-boxcar-60", labelZh: "铁路货运车厢 (P70/60ft)", labelEn: "Rail Freight Boxcar", tagZh: "专业铁路模块" },
  { id: "roll-cage-std", labelZh: "仓储笼车 (Roll Cage)", labelEn: "Warehouse Roll Cage", tagZh: "商超周转" },
  { id: "bulk-cargo-hold", labelZh: "散杂货船舱 (Breakbulk)", labelEn: "Breakbulk Vessel Hold", tagZh: "专业散杂模块" },
];

export function V3OpsEnterpriseSuites({
  result,
  products,
  rolePreset = "pro",
  onSelectContainerPreset,
  focusSection = "all",
  tr,
}: V3OpsEnterpriseSuitesProps) {
  // D13: live switch feedback
  const [switchedNotice, setSwitchedNotice] = useState<string>("");

  // D14: 3-Axle Semi-Trailer Custom Parameters
  const [tractorWb, setTractorWb] = useState<number>(3800);
  const [steerTare, setSteerTare] = useState<number>(4600);
  const [driveTare, setDriveTare] = useState<number>(3200);
  const [trailerTare, setTrailerTare] = useState<number>(5200);
  const [unloadedStep, setUnloadedStep] = useState<number>(0);

  // D16: CTU Securing Mode
  const [ctuMode, setCtuMode] = useState<CtuTransportMode>("sea-area-c");
  const [frictionMu, setFrictionMu] = useState<number>(0.35);

  // D21: Enterprise Plan Governance State Machine
  const [govRecord, setGovRecord] = useState<GovernedPlanRecord>(() =>
    createGovernedPlanRecord(
      `PLAN-${result.container.id.toUpperCase()}`,
      `${result.container.name} (${products.length} SKUs)`,
      {
        loadedCartons: result.metrics.loadedCount,
        volumeUtilPct: Number((result.metrics.volumeUtilization * 100).toFixed(1)),
        totalWeightKg: Number(result.metrics.grossWeight.toFixed(1)),
      },
      "planner@company.com",
    ),
  );
  const language = useLanguage();
  const [govError, setGovError] = useState<ApprovalStatus | null>(null);
  const [localDemoOpen, setLocalDemoOpen] = useState(false);

  // D24: Economic ROI Calculator
  const liveOptUnits = Math.max(1, result.metrics.loadedCount || 450);
  const [annualUnits, setAnnualUnits] = useState<number>(10000);
  const [freightPerCtn, setFreightPerCtn] = useState<number>(3500);
  const [baseUnits, setBaseUnits] = useState<number>(400);
  const [optUnits, setOptUnits] = useState<number>(450);

  const threeAxle = useMemo(
    () =>
      estimateThreeAxleTractorTrailerLoad(
        result,
        {
          tractorWheelbaseMm: tractorWb,
          tractorSteerTareKg: steerTare,
          tractorDriveTareKg: driveTare,
          trailerAxleTareKg: trailerTare,
        },
        unloadedStep,
      ),
    [driveTare, result, steerTare, tractorWb, trailerTare, unloadedStep],
  );

  const progressiveAxle = useMemo(
    () => estimateProgressiveUnloadingAxleLoads(result, "container-chassis"),
    [result],
  );
  const postUnloadRisks = useMemo(() => auditPostUnloadSupportStability(result), [result]);

  // Real placements remaining after unloadedStep for authentic side-profile trailer rendering
  const remainingSideBoxes = useMemo(() => {
    const cLen = Math.max(1, result.container.length);
    const cH = Math.max(1, result.container.height);
    return result.placements
      .filter((box) => {
        const raw = result.delivery?.[box.productId]?.stop;
        const stop = typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 1;
        return stop > unloadedStep;
      })
      .slice(0, 120)
      .map((box) => ({
        id: box.id,
        x: 84 + (box.x / cLen) * 232,
        w: Math.max(3, (box.dx / cLen) * 232),
        y: 80 - ((box.z + box.dz) / cH) * 60,
        h: Math.max(3, (box.dz / cH) * 60),
        color: box.color || "#3b82f6",
      }));
  }, [result.container.height, result.container.length, result.delivery, result.placements, unloadedStep]);

  // D15: Live data-driven Multi-Stop LIFO zones
  const liveStops = useMemo(() => {
    const map = new Map<number, { stop: number; count: number; weightKg: number; minX: number; maxX: number }>();
    for (const box of result.placements) {
      const raw = result.delivery?.[box.productId]?.stop;
      const stop = typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 1;
      const cur = map.get(stop) ?? { stop, count: 0, weightKg: 0, minX: box.x, maxX: box.x + box.dx };
      cur.count += 1;
      cur.weightKg += box.weight;
      cur.minX = Math.min(cur.minX, box.x);
      cur.maxX = Math.max(cur.maxX, box.x + box.dx);
      map.set(stop, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.stop - a.stop);
  }, [result.delivery, result.placements]);

  // D16: Full CTU Securing Kit
  const ctuReport = useMemo(
    () => analyzeCtuSecuring(result, { mode: ctuMode, frictionMu, strapLcDan: 2000, certifiedLashingDataProvided: false }),
    [ctuMode, frictionMu, result],
  );
  const ctuKit = useMemo(() => estimateCtuSecuringAccessoryKit(result, ctuReport), [ctuReport, result]);

  // D21: Transition handler
  const handleGovTransition = (next: ApprovalStatus) => {
    const roleMap: Record<ApprovalStatus, "planner" | "manager" | "admin"> = {
      draft: "planner",
      pending_review: "planner",
      approved: "manager",
      rejected: "manager",
      issued: "admin",
    };
    const res = transitionApprovalStatus(
      govRecord,
      next,
      next === "approved" || next === "rejected" ? "ops-manager@company.com" : "planner@company.com",
      roleMap[next],
      tr(`工作台审批状态变更为 ${next}`, `Workflow transitioned to ${next}`),
    );
    if (!res.ok) {
      setGovError(next);
    } else {
      setGovError(null);
      setGovRecord(res.record);
    }
  };

  const versionDiff = useMemo(() => {
    const nextSnap: GovernedPlanRecord = {
      ...govRecord,
      revision: govRecord.revision + 1,
      loadedCartons: result.metrics.loadedCount,
      volumeUtilPct: Number((result.metrics.volumeUtilization * 100).toFixed(1)),
      totalWeightKg: Number(result.metrics.grossWeight.toFixed(1)),
    };
    return diffGovernedPlans(govRecord, nextSnap);
  }, [govRecord, result.metrics.grossWeight, result.metrics.loadedCount, result.metrics.volumeUtilization]);

  // D24: Live ROI
  const roi = useMemo(
    () =>
      computePackingRoi({
        annualUnits,
        freightPerContainer: freightPerCtn,
        baselineUnitsPerContainer: baseUnits,
        optimizedUnitsPerContainer: optUnits,
      }),
    [annualUnits, baseUnits, freightPerCtn, optUnits],
  );
  const maxRoiBar = Math.max(1, roi.baselineContainers, roi.optimizedContainers);

  const showLogistics = focusSection === "all" && (rolePreset === "pro" || rolePreset === "packaging" || rolePreset === "field");
  const showEnterprise = process.env.NEXT_PUBLIC_CARGOFIT_APPROVAL_DEMO === "1"
    && (focusSection === "governance" || (focusSection === "all" && (rolePreset === "enterprise" || rolePreset === "pro")));
  const approval = showEnterprise ? approvalDemoCopy[language] : null;
  const formatDelta = (n: number) => n.toLocaleString(language, { signDisplay: "exceptZero", maximumFractionDigits: 2 });
  const showRoi = focusSection === "roi" || (focusSection === "all" && (rolePreset === "quick" || rolePreset === "pro" || rolePreset === "enterprise"));
  const showFlywheel = focusSection === "calibration" || (focusSection === "all" && (rolePreset === "pro" || rolePreset === "enterprise" || rolePreset === "field"));

  if (!result.placements.length || !result.validation.valid) {
    return null;
  }
  return (
    <div className="v3-ops-enterprise-suites" style={{ display: "grid", gap: 14 }}>
      {/* D13: 3×3 九宫格装载空间库（真实可点击一键切换载具与内置障碍边界） */}
      {showLogistics && (
        <section className="analytics-card" aria-label={tr("3×3 装载空间库浏览器", "3x3 Transport Space Library")}>
          <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
            <h4 style={{ margin: 0 }}>{tr("全场景装载空间库（点击切换 3×3 海陆空/仓配载具与真实障碍边界）", "3×3 Transport Space Library (Click to Switch)")}</h4>
            {switchedNotice && <span style={{ fontSize: 11, color: "#15803d", fontWeight: 600 }}>✓ {switchedNotice}</span>}
          </header>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 195px), 1fr))", gap: 8, fontSize: 11 }}>
            {NINE_TRANSPORT_CARDS.map((card) => {
              const spec = TRANSPORT_PRESETS.find((p) => p.id === card.id);
              const isCurrent = result.container.id === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  aria-pressed={isCurrent}
                  onClick={() => {
                    if (spec && onSelectContainerPreset) {
                      onSelectContainerPreset(spec);
                      setSwitchedNotice(
                        tr(`已切换为「${spec.name}」，点击重新计算即可按新空间边界排柜。`, `Switched container to ${spec.name}; recalculate to apply.`),
                      );
                    }
                  }}
                  style={{
                    textAlign: "left",
                    cursor: onSelectContainerPreset ? "pointer" : "default",
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: isCurrent ? "2px solid #2563eb" : "1px solid rgba(148,163,184,0.28)",
                    background: isCurrent ? "rgba(37,99,235,0.08)" : "transparent",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 4, fontWeight: 600 }}>
                    <span>{tr(card.labelZh, card.labelEn)}</span>
                    <span style={{ fontSize: 10, color: "#1d4ed8" }}>{transportTags[card.tagZh][language]}</span>
                  </div>
                  {spec && (
                    <>
                      <div style={{ opacity: 0.8, marginTop: 3 }}>
                        {spec.length}×{spec.width}×{spec.height} mm · {spec.maxWeight.toLocaleString()} kg
                      </div>
                      <div style={{ fontSize: 10, opacity: 0.72, marginTop: 2 }}>
                        {spec.exclusions && spec.exclusions.length > 0
                          ? `✓ ${tr(`内置 ${spec.exclusions.length} 处真实障碍/切角禁区`, `${spec.exclusions.length} geometric exclusions`)}`
                          : tr("标准净空边界", "Standard clear interior")}
                      </div>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* D14 三轴半挂车轴荷分析图（实时投影当前真实货箱 + 分段卸货动态消失） + D15 多目的地卸货顺序图 */}
      {showLogistics && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 310px), 1fr))", gap: 12 }}>
          <section className="analytics-card" aria-label={tr("三轴半挂车轴荷与动态配重", "3-Axle Tractor-Trailer Axle Load")}>
            <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <h4 style={{ margin: 0 }}>{tr("车辆轴荷与动态配重（前轴 / 驱动轴 / 挂车轴组）", "3-Axle Vehicle Load & Dynamic Balance")}</h4>
              <select
                aria-label={tr("卸货阶段", "Unloading Stage")}
                value={unloadedStep}
                onChange={(e) => setUnloadedStep(Number(e.target.value))}
                style={{ fontSize: 11 }}
              >
                {progressiveAxle.steps.map((st) => (
                  <option key={st.unloadedUpToStop} value={st.unloadedUpToStop}>
                    {tr(st.stepLabelZh, st.stepLabelEn)}
                  </option>
                ))}
              </select>
            </header>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(128px, 1fr))", gap: 10, marginTop: 10, fontSize: 12 }}>
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ color: "var(--muted, #475569)", fontWeight: 600 }}>{tr("牵引车轴距 (mm)", "Wheelbase (mm)")}</span>
                <input type="number" min={0} step={50} value={tractorWb} onChange={(e) => { const v = e.target.value; setTractorWb(v === "" ? 0 : Math.max(0, Number(v))); }} style={{ width: "100%", minWidth: 116, padding: "6px 8px", fontSize: 13, fontVariantNumeric: "tabular-nums" }} />
              </label>
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ color: "var(--muted, #475569)", fontWeight: 600 }}>{tr("前轴空载皮重 (kg)", "Steer Tare (kg)")}</span>
                <input type="number" min={0} step={50} value={steerTare} onChange={(e) => { const v = e.target.value; setSteerTare(v === "" ? 0 : Math.max(0, Number(v))); }} style={{ width: "100%", minWidth: 116, padding: "6px 8px", fontSize: 13, fontVariantNumeric: "tabular-nums" }} />
              </label>
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ color: "var(--muted, #475569)", fontWeight: 600 }}>{tr("驱动轴皮重 (kg)", "Drive Tare (kg)")}</span>
                <input type="number" min={0} step={50} value={driveTare} onChange={(e) => { const v = e.target.value; setDriveTare(v === "" ? 0 : Math.max(0, Number(v))); }} style={{ width: "100%", minWidth: 116, padding: "6px 8px", fontSize: 13, fontVariantNumeric: "tabular-nums" }} />
              </label>
              <label style={{ display: "grid", gap: 4 }}>
                <span style={{ color: "var(--muted, #475569)", fontWeight: 600 }}>{tr("挂车空载皮重 (kg)", "Trailer Tare (kg)")}</span>
                <input type="number" min={0} step={50} value={trailerTare} onChange={(e) => { const v = e.target.value; setTrailerTare(v === "" ? 0 : Math.max(0, Number(v))); }} style={{ width: "100%", minWidth: 116, padding: "6px 8px", fontSize: 13, fontVariantNumeric: "tabular-nums" }} />
              </label>
            </div>

            {(() => {
              const cogSvgX = Math.round(92 + Math.max(0.05, Math.min(0.95, threeAxle.cogRatio)) * 212);
              return (
                <svg viewBox="0 0 340 132" width="100%" role="img" aria-label={tr("三轴半挂车轴荷重心图", "3-axle semi-trailer CoG diagram")} style={{ maxHeight: 145, display: "block", marginTop: 6 }}>
                  <rect x="14" y="42" width="60" height="40" rx="6" fill="#475569" />
                  <rect x="22" y="48" width="26" height="16" rx="2" fill="#cbd5e1" />
                  <rect x="82" y="18" width="236" height="64" rx="4" fill="#f8fafc" stroke="#475569" strokeWidth="2" />
                  {/* Authentic side-profile projection of remaining loaded placements */}
                  {remainingSideBoxes.map((b) => (
                    <rect
                      key={b.id}
                      x={b.x}
                      y={b.y}
                      width={b.w}
                      height={b.h}
                      rx="1.5"
                      fill={b.color}
                      stroke="#ffffff"
                      strokeWidth="0.6"
                      opacity="0.86"
                    />
                  ))}
                  <circle cx="34" cy="88" r="10" fill="#1e293b" />
                  <circle cx="92" cy="88" r="10" fill="#1e293b" />
                  <circle cx="246" cy="88" r="9" fill="#1e293b" />
                  <circle cx="268" cy="88" r="9" fill="#1e293b" />
                  <circle cx="290" cy="88" r="9" fill="#1e293b" />
                  <line x1={cogSvgX} y1="12" x2={cogSvgX} y2="80" stroke="#dc2626" strokeDasharray="3 2" strokeWidth="1.5" />
                  <line x1={cogSvgX - 10} y1="50" x2={cogSvgX + 10} y2="50" stroke="#dc2626" strokeWidth="1.5" />
                  <circle cx={cogSvgX} cy="50" r="7" fill="none" stroke="#dc2626" strokeWidth="2" />
                  <text x={cogSvgX} y="10" textAnchor="middle" fontSize="9" fontWeight="700" fill="#dc2626">{tr("货物重心", "Cargo CoG")}</text>
                  <text x="34" y="112" textAnchor="middle" fontSize="9" fill="#334155">{tr("前轴", "Steer")} {threeAxle.steerUtilPct}%</text>
                  <text x="98" y="112" textAnchor="middle" fontSize="9" fill="#334155">{tr("驱动轴", "Drive")} {threeAxle.driveUtilPct}%</text>
                  <text x="268" y="112" textAnchor="middle" fontSize="9" fill="#334155">{tr("挂车轴组", "Trailer")} {threeAxle.trailerUtilPct}%</text>
                  <text x="170" y="127" textAnchor="middle" fontSize="8" fill="#64748b">
                    {threeAxle.steerAxleKg}kg / {threeAxle.driveAxleKg}kg / {threeAxle.trailerGroupKg}kg ({threeAxle.status.toUpperCase()})
                  </text>
                </svg>
              );
            })()}
            <div style={{ fontSize: 10, opacity: 0.75 }}>{tr(threeAxle.disclaimerZh, threeAxle.disclaimerEn)}</div>
          </section>

          <section className="analytics-card" aria-label={tr("多目的地卸货顺序实时分布图", "Live Multi-Stop LIFO Zone Diagram")}>
            <h4 style={{ margin: "0 0 8px" }}>{tr("多目的地卸货顺序实时分区（后进先出 LIFO）", "Live Multi-Stop LIFO Unloading Zones")}</h4>
            <svg viewBox="0 0 330 116" width="100%" role="img" aria-label={tr("实时多站卸货分区图", "Live multi-stop zones")} style={{ maxHeight: 132, display: "block" }}>
              <rect x="14" y="16" width="296" height="58" rx="6" fill="#f8fafc" stroke="#475569" strokeWidth="2" />
              {(() => {
                const stops = liveStops.length > 0 ? liveStops : [{ stop: 1, count: result.metrics.loadedCount, weightKg: result.metrics.grossWeight, minX: 0, maxX: result.container.length }];
                const palette = ["#3b82f6", "#10b981", "#f97316", "#8b5cf6", "#06b6d4"];
                const segW = 282 / stops.length;
                return stops.map((st, idx) => (
                  <g key={st.stop}>
                    <rect
                      x={21 + idx * segW + 2}
                      y={23}
                      width={Math.max(20, segW - 4)}
                      height={44}
                      rx={4}
                      fill={palette[idx % palette.length]}
                    />
                    <text x={21 + idx * segW + segW / 2} y={42} textAnchor="middle" fontSize="10" fontWeight="600" fill="#ffffff">
                      {tr(`第 ${st.stop} 站`, `Stop ${st.stop}`)}
                    </text>
                    <text x={21 + idx * segW + segW / 2} y={57} textAnchor="middle" fontSize="9" fill="#f8fafc">
                      {st.count} {tr("箱", "ctns")} · {Math.round(st.weightKg)}kg
                    </text>
                  </g>
                ));
              })()}
              <text x="18" y="94" fontSize="10" fill="#475569">{tr("车厢前部 (最先装)", "Nose (Load First)")}</text>
              <text x="304" y="94" textAnchor="end" fontSize="10" fill="#475569">{tr("尾门卸货方向 →", "Rear Door Unload →")}</text>
            </svg>
            <div style={{ fontSize: 11, marginTop: 4 }}>
              {tr("卸货后残余悬空/塌垛风险件", "Post-unload support risks")}:{" "}
              <strong style={{ color: postUnloadRisks.length > 0 ? "#b91c1c" : "#15803d" }}>{postUnloadRisks.length}</strong>
            </div>
          </section>
        </div>
      )}

      {/* D16: 运输安全与 CTU Code 全套固缚辅材清单 */}
      {showLogistics && (
        <section className="analytics-card" aria-label={tr("CTU Code 完整加固辅材规划", "CTU Code Full Securing Kit")}>
          <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <h4 style={{ margin: 0 }}>{tr("运输安全与 CTU Code 全套加固辅材规划", "Transport Safety & CTU Code Full Securing Kit")}</h4>
            <div style={{ display: "flex", gap: 6 }}>
              <select value={ctuMode} onChange={(e) => setCtuMode(e.target.value as CtuTransportMode)} style={{ fontSize: 11 }}>
                <option value="sea-area-c">{tr("海运远洋 (0.8g)", "Sea Area C (0.8g)")}</option>
                <option value="sea-area-b">{tr("海运近海 (0.7g)", "Sea Area B (0.7g)")}</option>
                <option value="road">{tr("公路运输 (0.8g)", "Road (0.8g)")}</option>
                <option value="rail">{tr("铁路运输 (1.0g)", "Rail (1.0g)")}</option>
              </select>
              <select value={String(frictionMu)} onChange={(e) => setFrictionMu(Number(e.target.value))} style={{ fontSize: 11 }}>
                <option value="0.25">μ=0.25</option>
                <option value="0.35">μ=0.35</option>
                <option value="0.6">μ=0.60 ({tr("防滑垫", "Anti-slip")})</option>
              </select>
            </div>
          </header>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 135px), 1fr))", gap: 8, marginTop: 8, fontSize: 11 }}>
            <div>{tr("绑带 (LC 2000 daN)", "Lashing Straps")}: <strong>{ctuKit.strapsCount} {tr("根", "pcs")}</strong></div>
            <div>{tr("充气缓冲气袋", "Dunnage Airbags")}: <strong>{ctuKit.airbagsCount} {tr("个", "pcs")}</strong></div>
            <div>{tr("木方斜撑/垫木", "Timber Bracing")}: <strong>{ctuKit.woodenBracingBeamsCount} {tr("根", "beams")}</strong></div>
            <div>{tr("挡货杆", "Blocking Bars")}: <strong>{ctuKit.blockingBarsCount} {tr("根", "bars")}</strong></div>
            <div>{tr("防滑垫面积", "Anti-Slip Mat")}: <strong>{ctuKit.antiSlipMatAreaM2} m²</strong></div>
            <div>{tr("护角 / 隔板", "Corners / Dividers")}: <strong>{ctuKit.cornerProtectorsCount} / {ctuKit.dividerBoardsCount}</strong></div>
            <div>{tr("集装箱干燥剂挂袋", "Desiccant Strips")}: <strong>{ctuKit.desiccantStripsCount} {tr("条", "strips")}</strong></div>
          </div>
          {ctuReport.dataCompletenessWarningsZh.map((w, i) => (
            <div key={i} style={{ fontSize: 11, color: "#b45309", marginTop: 4 }}>⚠ {tr(w, ctuReport.dataCompletenessWarningsEn[i])}</div>
          ))}
        </section>
      )}

      {/* D21: 企业级数据治理、审批状态机、不可变审计日志与 4 级商业化方案 */}
      {showEnterprise && approval && (
        <section className="analytics-card" aria-label={approval.title}>
          <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <h4 style={{ margin: 0 }}>{approval.title}</h4>
            <span className="pill-badge">
              {approval.status} · <strong>{approval.states[govRecord.status]}</strong> ({govRecord.revision.toLocaleString(language)})
            </span>
          </header>

          <div role="status" style={{ fontSize: 12, padding: "8px 10px", borderRadius: 8, background: "rgba(245,158,11,0.10)", border: "1px solid rgba(245,158,11,0.35)", marginTop: 8 }}>
            <strong>{approval.offline}</strong>
            <div style={{ marginTop: 3, opacity: 0.88 }}>
              {approval.unavailable}
            </div>
            {!result.validation.valid && (
              <div style={{ marginTop: 4, color: "#b91c1c", fontWeight: 600 }}>
                {approval.blocked}
              </div>
            )}
          </div>
          <div style={{ marginTop: 8 }}>
            <button type="button" className="button small ghost" data-testid="toggle-local-approval-demo" aria-expanded={localDemoOpen} onClick={() => setLocalDemoOpen((v) => !v)}>
              {localDemoOpen ? approval.close : approval.open}
            </button>
          </div>
          {localDemoOpen && (
            <div style={{ marginTop: 8, padding: "8px 10px", borderRadius: 8, border: "1px dashed rgba(148,163,184,0.55)" }}>
              <p role="note" style={{ fontSize: 11, margin: "0 0 8px", opacity: 0.85 }}>{approval.note}</p>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {(["pending_review", "approved", "rejected", "issued"] as const).map(next => (
                  <button key={next} type="button"
                    className={next === "approved" || next === "issued" ? "button small" : "button small ghost"}
                    disabled={next === "issued" && !result.validation.valid}
                    title={next === "issued" && !result.validation.valid ? approval.blocked : undefined}
                    onClick={() => handleGovTransition(next)}>
                    {approval.simulate} · {approval.commands[next]}
                  </button>
                ))}
              </div>
            </div>
          )}
          {govError && <div role="alert" style={{ color: "#b91c1c", fontSize: 11, marginTop: 6 }}>
            ⚠ {approval.invalid} <bdi dir="ltr">{approval.states[govRecord.status]} → {approval.states[govError]}</bdi>
            {govRecord.status === "issued" && <> {approval.locked}</>}
          </div>}

          <div style={{ fontSize: 11, marginTop: 8, padding: "6px 8px", borderRadius: 6, background: "rgba(15,23,42,0.04)" }}>
            <strong>{approval.compare}</strong> <bdi dir="ltr">{versionDiff.fromRevision.toLocaleString(language)} → {versionDiff.toRevision.toLocaleString(language)}</bdi>
            {" · "}{approval.cartons} <bdi>{formatDelta(versionDiff.cartonsDelta)}</bdi>
            {" · "}{approval.utilization} <bdi>{formatDelta(versionDiff.volumeUtilDeltaPct)}</bdi>
            {" · "}{approval.weight} <bdi>{formatDelta(versionDiff.weightDeltaKg)} kg</bdi>
          </div>

          <div style={{ marginTop: 8, fontSize: 11, display: "grid", gap: 3 }}>
            <strong>{approval.audit} ({govRecord.auditTrail.length.toLocaleString(language)})</strong>
            {govRecord.auditTrail.slice(-4).map(entry => (
              <div key={entry.id} style={{ opacity: 0.85 }}>
                • <bdi dir="ltr">[{entry.timestamp.slice(11, 19)}]</bdi> <bdi dir="ltr">{entry.actor}</bdi> (<strong>{approval.roles[entry.role]}</strong>)
                {" · "}{approval.actions[entry.action]} {entry.toStatus && <>({approval.states[entry.toStatus]})</>}
              </div>
            ))}
          </div>

        </section>
      )}

      {/* D23: 五节点顺时针持续校准闭环飞轮图 + D24: 高保真装柜优化经济收益计算器 */}
      {(showFlywheel || showRoi) && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 310px), 1fr))", gap: 12 }}>
          {showFlywheel && (
            <section className="analytics-card" aria-label={tr("装柜优化经济收益计算器", "Loading Optimization ROI Calculator")}>
              <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <h4 style={{ margin: 0 }}>{tr("装柜优化经济收益计算器 (ROI)", "Loading Optimization ROI Calculator")}</h4>
                <button
                  type="button"
                  className="button small ghost"
                  onClick={() => {
                    setOptUnits(liveOptUnits);
                    setBaseUnits(Math.max(1, Math.round(liveOptUnits * 0.89)));
                  }}
                >
                  {tr("同步当前实算装量", "Sync Live Plan")}
                </button>
              </header>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8, fontSize: 11 }}>
                <label style={{ display: "grid", gap: 2 }}>
                  {tr("年度出货量（套）", "Annual Volume")}
                  <input type="number" min={1} value={annualUnits} onChange={(e) => setAnnualUnits(Math.max(1, Number(e.target.value) || 1))} />
                </label>
                <label style={{ display: "grid", gap: 2 }}>
                  {tr("单柜运费（USD）", "Freight / Ctn (USD)")}
                  <input type="number" min={1} value={freightPerCtn} onChange={(e) => setFreightPerCtn(Math.max(1, Number(e.target.value) || 1))} />
                </label>
                <label style={{ display: "grid", gap: 2 }}>
                  {tr("原方案每柜套数", "Baseline / Ctn")}
                  <input type="number" min={1} value={baseUnits} onChange={(e) => setBaseUnits(Math.max(1, Number(e.target.value) || 1))} />
                </label>
                <label style={{ display: "grid", gap: 2 }}>
                  {tr("优化后每柜套数", "Optimized / Ctn")}
                  <input type="number" min={1} value={optUnits} onChange={(e) => setOptUnits(Math.max(1, Number(e.target.value) || 1))} />
                </label>
              </div>
              {roi.valid && (
                <div style={{ marginTop: 10, display: "grid", gap: 6, fontSize: 11 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "54px 1fr 48px", alignItems: "center", gap: 6 }}>
                    <span>{tr("原方案", "Base")}</span>
                    <div style={{ height: 12, borderRadius: 6, background: "rgba(148,163,184,0.2)", overflow: "hidden" }}>
                      <div style={{ width: `${(roi.baselineContainers / maxRoiBar) * 100}%`, height: "100%", background: "#64748b" }} />
                    </div>
                    <strong>{roi.baselineContainers} {tr("柜", "containers")}</strong>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "54px 1fr 48px", alignItems: "center", gap: 6 }}>
                    <span>{tr("优化后", "Opt")}</span>
                    <div style={{ height: 12, borderRadius: 6, background: "rgba(148,163,184,0.2)", overflow: "hidden" }}>
                      <div style={{ width: `${(roi.optimizedContainers / maxRoiBar) * 100}%`, height: "100%", background: "#2563eb" }} />
                    </div>
                    <strong>{roi.optimizedContainers} {tr("柜", "containers")}</strong>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 4 }}>
                    <div><small>{tr("年度运费节省额", "Annual Savings")}</small><div style={{ fontSize: 17, fontWeight: 700, color: "#15803d" }}>${roi.annualFreightSaved.toLocaleString()}</div></div>
                    <div><small>{tr("运费下降比例", "Freight Drop")}</small><div style={{ fontSize: 17, fontWeight: 700 }}>{roi.freightReductionPct}%</div></div>
                    <div><small>{tr("单柜容量提升", "Capacity Gain")}</small><div style={{ fontSize: 17, fontWeight: 700 }}>{roi.capacityGainPct}%</div></div>
                    <div><small>{tr("年度减少柜数", "Containers Saved")}</small><div style={{ fontSize: 17, fontWeight: 700 }}>{roi.containersSaved} {tr("柜", "containers")}</div></div>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
