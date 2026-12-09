"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { calculateCbmManifest } from "../lib/packing/cbm-manifest";
import { computeMcKeeLabBctKgf } from "../lib/packing/bct-estimator";
import {
  computeQuickContainerLoad,
  quickContainer,
  type QuickContainerId,
  type SeoToolDefinition,
} from "../lib/packing/seo-tools-engine";
import {
  buildDielineDxf,
  buildDielineSvg,
  computeFefcoDieline,
  FLUTE_SPECS,
  type FefcoStyle,
  type FluteType,
} from "../lib/packing/fefco-dieline";
import { fromKilograms, toMillimeters, type LengthUnit } from "../lib/packing/units";
import { TOOL_TRANSFER_KEY, type ToolTransfer } from "../lib/packing/tool-transfer";
import type { PackingRequest, ProductInput, WorkerResponse } from "../lib/packing/types";
import { tr, useLanguage } from "./language";
import { ShippingMarkEditor } from "./shipping-mark-editor";
import { PublicSiteFooter, PublicSiteHeader } from "./public-site-chrome";
import { CartonDesignStudio } from "./carton-design-studio";
import { PackagingOptimizerStudio } from "./packaging-optimizer-studio";
import type { ShippingMark } from "../lib/packing/shipping-mark";

type Labels = readonly [string, string];
type Field = { key: string; label: Labels; initial: number; min?: number; max?: number; integer?: boolean };
type Calculator = {
  fields: Field[];
  container?: boolean;
  note?: Labels;
  evaluate: (values: Record<string, number>, container: QuickContainerId, unit: LengthUnit) => [Labels, number, string][];
};

const dimensions: Field[] = [
  { key: "l", label: ["外箱长", "Carton length"], initial: 600, min: 0.01 },
  { key: "w", label: ["外箱宽", "Carton width"], initial: 400, min: 0.01 },
  { key: "h", label: ["外箱高", "Carton height"], initial: 350, min: 0.01 },
];
const weight: Field = { key: "kg", label: ["单箱毛重 (kg)", "Gross weight per carton (kg)"], initial: 18, min: 0.01 };
const quantity: Field = { key: "qty", label: ["箱数", "Cartons"], initial: 200, min: 1, integer: true };
const items = [...dimensions, weight];
const volume = (l: number, w: number, h: number) => (l * w * h) / 1e9;
const format = (n: number) => new Intl.NumberFormat("en", { maximumFractionDigits: 5 }).format(n);
const gridNote = [
  "按直立纸箱的两种整齐排法估算，考虑门洞和载重。混排及现场装卸请在工作台复核。",
  "Estimates two upright grid layouts with door and payload limits. Review mixed layouts and handling in the workbench.",
] as const;
const field = (key: string, zh: string, en: string, initial: number, min = 0, max?: number): Field => ({
  key,
  label: [zh, en],
  initial,
  min,
  max,
});

const calculators: Record<string, Calculator> = {
  "container-load-calculator": {
    fields: items,
    container: true,
    note: gridNote,
    evaluate: ({ l, w, h, kg }, c) => {
      const fit = computeQuickContainerLoad(l, w, h, kg, c);
      return [
        [["可装箱数估计", "Estimated cartons"], fit.maxCartons, ""],
        [["几何上限（受门洞约束）", "Geometry max (door-checked)"], fit.geomMax, ""],
        [["载重上限", "Payload limit cartons"], fit.weightMax, ""],
        [["容积利用率", "Volume utilization"], fit.utilPct, "%"],
        [["净载重利用率", "Payload utilization"], fit.weightUtilPct, "%"],
      ];
    },
  },
  "pallet-stacking-calculator": {
    fields: [
      ...items,
      field("pl", "托盘长 (mm)", "Pallet length (mm)", 1200, 1),
      field("pw", "托盘宽 (mm)", "Pallet width (mm)", 800, 1),
      field("ph", "托盘高度 (mm)", "Pallet height (mm)", 150),
      field("max", "含托总限高 (mm)", "Total height limit (mm)", 2200, 1),
      field("capacity", "托盘净载重 (kg)", "Pallet payload (kg)", 1000),
      field("tare", "托盘自重 (kg)", "Pallet tare (kg)", 25),
    ],
    note: [
      "按整齐排法估算，不含抗压、悬挑和运输固定验证。无法放入时严格返回 0。",
      "Grid estimate without compression/overhang certification. Returns 0 when no carton fits.",
    ],
    evaluate: ({ l, w, h, kg, pl, pw, ph, max, capacity, tare }) => {
      const ti = Math.max(Math.floor(pl / l) * Math.floor(pw / w), Math.floor(pl / w) * Math.floor(pw / l));
      const layersByH = Math.max(0, Math.floor((max - ph) / h));
      const cartons = Math.min(ti * layersByH, Math.floor(capacity / kg));
      const hi = cartons && ti ? Math.ceil(cartons / ti) : 0;
      return [
        [["整层箱数 (Ti)", "Cartons per layer (Ti)"], ti, ""],
        [["实际用层数 (Hi)", "Layers used (Hi)"], hi, ""],
        [["可装箱数", "Cartons per pallet"], cartons, ""],
        [["含托总高", "Stack height incl. pallet"], ph + hi * h, "mm"],
        [["含托总重", "Stack gross incl. pallet"], tare + cartons * kg, "kg"],
      ];
    },
  },
  "vgm-weight-calculator": {
    fields: [
      weight,
      quantity,
      field("pack", "另计托盘和垫料总重 (kg)", "Additional pallets and dunnage (kg)", 0),
      field("tare", "实测/铭牌柜皮重 (kg)", "Measured or plate container tare (kg)", 3900),
      field("limit", "铭牌最大总重 (kg)", "Plate maximum gross (kg)", 30480, 1),
    ],
    note: [
      "按 SOLAS Method 2 估算，不替代正式 VGM 签发。请使用实测重量或柜体铭牌皮重。",
      "SOLAS Method 2 estimate only; not a certified VGM filing. Use actual plate tare weight.",
    ],
    evaluate: ({ kg, qty, pack, tare, limit }) => {
      const gross = kg * qty + pack + tare;
      return [
        [["货物净/毛重小计", "Cargo subtotal"], kg * qty, "kg"],
        [["估计 VGM 总重", "Estimated VGM gross mass"], gross, "kg"],
        [["距最大总重差额（负数为超限）", "Gross mass margin (negative = over)"], limit - gross, "kg"],
      ];
    },
  },
  "truck-axle-load-calculator": {
    fields: [
      field("front", "空载前轴组 (kg)", "Unladen front axle group (kg)", 4800),
      field("rear", "空载后轴组 (kg)", "Unladen rear axle group (kg)", 3200),
      field("payload", "货物总重 (kg)", "Cargo mass (kg)", 8000),
      field("span", "前后轴组中心距 (mm)", "Distance between axle groups (mm)", 4500, 1),
      field("cg", "货物重心距前轴组 (mm)", "Cargo center behind front group (mm)", 3000),
    ],
    note: [
      "按双承重点静力平衡计算。多轴半挂、道路法规和车辆极限需以实际车型与实测复核为准。",
      "Static two-support equilibrium estimate. Check vehicle-specific ratings for multi-axle trailers.",
    ],
    evaluate: ({ front, rear, payload, span, cg }) => {
      const loadRear = (payload * cg) / span;
      return [
        [["前轴组静载", "Front group static load"], front + payload - loadRear, "kg"],
        [["后轴组静载", "Rear group static load"], rear + loadRear, "kg"],
        [["整车总重", "Total gross"], front + rear + payload, "kg"],
      ];
    },
  },
  "packaging-size-optimizer": {
    fields: [
      ...items,
      field("dl", "长调整 (mm)", "Length adjustment (mm)", -20, -50, 50),
      field("dw", "宽调整 (mm)", "Width adjustment (mm)", 0, -50, 50),
      field("dh", "高调整 (mm)", "Height adjustment (mm)", 0, -50, 50),
      field("annual", "年出货箱数", "Annual cartons", 36000),
      field("freight", "每柜运费", "Freight per container", 4000),
    ],
    container: true,
    note: gridNote,
    evaluate: ({ l, w, h, kg, dl, dw, dh, annual, freight }, c) => {
      const prior = computeQuickContainerLoad(l, w, h, kg, c).maxCartons;
      const after = computeQuickContainerLoad(l + dl, w + dw, h + dh, kg, c).maxCartons;
      const results: ReturnType<Calculator["evaluate"]> = [
        [["原箱规预计箱数", "Original cartons"], prior, ""],
        [["调整后预计箱数", "Adjusted cartons"], after, ""],
        [["单柜增量", "Delta per container"], after - prior, ""],
      ];
      if (prior && after) {
        results.push([
          ["年运费差额（正数为节省，负数为增支）", "Annual freight diff (+ = savings)"],
          (Math.ceil(annual / prior) - Math.ceil(annual / after)) * freight,
          "",
        ]);
      }
      return results;
    },
  },
  "space-utilization-calculator": {
    fields: [field("used", "实际装入容积 (m³)", "Loaded volume (m³)", 26)],
    container: true,
    note: [
      "余量为容积账面差值。异形间隙、门洞和尺寸方向需要查看实际 3D 装柜方案。",
      "Volume margin alone does not prove remaining cartons physically fit.",
    ],
    evaluate: ({ used }, c) => {
      const { length, width, height } = quickContainer(c);
      const capacity = volume(length, width, height);
      return [
        [["柜内有效容积", "Interior volume"], capacity, "m³"],
        [["账面剩余容积（负数为超出）", "Volume margin (negative = over)"], capacity - used, "m³"],
        [["体积利用率", "Volume utilization"], (used / capacity) * 100, "%"],
      ];
    },
  },
  "unit-freight-calculator": {
    fields: [
      field("ocean", "海运费", "Ocean freight", 4000),
      field("port", "港杂费", "Port charges", 500),
      field("local", "本地费用", "Local charges", 300),
      { ...quantity, label: ["装入箱数或套数", "Loaded cartons or sets"] },
    ],
    note: ["所有费用使用同一币种，仅分摊已填运费与杂费，不代表完整 FOB/CIF 总成本。", "Enter all costs in one currency. Allocates freight/fees only, not full FOB/CIF cost."],
    evaluate: ({ ocean, port, local, qty }) => [
      [["费用合计", "Total freight and charges"], ocean + port + local, ""],
      [["单位分摊", "Cost per carton or set"], (ocean + port + local) / qty, ""],
    ],
  },
  "logistics-unit-converter": {
    fields: [
      field("length", "长度 (mm)", "Length (mm)", 1000),
      field("mass", "重量 (kg)", "Mass (kg)", 100),
      field("volume", "容积 (m³)", "Volume (m³)", 1),
    ],
    evaluate: ({ length, mass, volume: cbm }) => [
      [["厘米", "Centimeters"], length / 10, "cm"],
      [["米", "Meters"], length / 1000, "m"],
      [["英寸", "Inches"], length / 25.4, "in"],
      [["英尺", "Feet"], length / 304.8, "ft"],
      [["磅", "Pounds"], fromKilograms(mass, "lb"), "lb"],
      [["公吨", "Metric tons"], mass / 1000, "t"],
      [["立方英尺", "Cubic feet"], cbm / 0.028316846592, "ft³"],
    ],
  },
};

function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function ContainerField({ value, onChange }: { value: QuickContainerId; onChange: (value: QuickContainerId) => void }) {
  return (
    <label>
      {tr("柜型", "Container")}
      <select value={value} onChange={(e) => onChange(e.target.value as QuickContainerId)}>
        {(["20GP", "40GP", "40HQ", "45HQ"] as const).map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
    </label>
  );
}

function NumericFields({
  fields,
  drafts,
  onChange,
  dimensionUnit,
}: {
  fields: Field[];
  drafts: Record<string, string>;
  onChange: (key: string, value: string) => void;
  dimensionUnit?: LengthUnit;
}) {
  return fields.map((f) => (
    <label key={f.key}>
      {tr(...f.label)}
      {dimensions.some((dimension) => dimension.key === f.key) ? " (" + (dimensionUnit ?? "mm") + ")" : ""}
      <input
        type="number"
        min={f.min ?? 0}
        max={f.max}
        step={f.integer ? 1 : "any"}
        value={drafts[f.key] ?? String(f.initial)}
        onChange={(e) => onChange(f.key, e.target.value)}
      />
    </label>
  ));
}

function validDraft(f: Field, input: string) {
  const n = Number(input);
  return input.trim() !== "" && Number.isFinite(n) && n >= (f.min ?? 0) && n <= (f.max ?? 1e9) && (!f.integer || Number.isInteger(n));
}

type CbmDraft = { id: number; unit: LengthUnit; inputs: Record<string, string> };
const newCbmLine = (id: number): CbmDraft => ({ id, unit: "mm", inputs: id === 0 ? {} : { l: "", w: "", h: "", kg: "", qty: "" } });
const cbmFields = [...items, quantity].map((f) => ({ ...f, max: f.key === "qty" ? 1e6 : 1e5 }));

function CbmCalculator() {
  const router = useRouter();
  const [drafts, setDrafts] = useState<CbmDraft[]>(() => [newCbmLine(0)]);
  const [divisor, setDivisor] = useState("6000");
  const [feedback, setFeedback] = useState("");
  const nextId = useRef(1);
  const rows = drafts.map((draft) => {
    const entries = cbmFields.map((f) => [f.key, Number(draft.inputs[f.key] ?? f.initial)]);
    const { l, w, h, kg, qty } = Object.fromEntries(entries);
    return { length: l, width: w, height: h, weightPerCartonKg: kg, cartons: qty, unit: draft.unit };
  });
  const sum = calculateCbmManifest(rows, Number(divisor));
  const results: [Labels, number, string][] = sum ? [
    [["总箱数", "Total cartons"], sum.cartons, ""],
    [["总容积", "Total volume"], sum.volumeM3, "m³"],
    [["立方英尺", "Cubic feet"], sum.volumeM3 / 0.028316846592, "ft³"],
    [["实际毛重", "Actual gross weight"], sum.actualKg, "kg"],
    [["空运体积重", "Volumetric weight"], sum.dimensionalKg, "kg"],
    [["理论计费重", "Chargeable weight before rounding"], sum.chargeableKg, "kg"],
  ] : [];
  const update = (id: number, updater: (row: CbmDraft) => CbmDraft) => setDrafts((all) => all.map((row) => row.id === id ? updater(row) : row));
  const list = results.map(([label, value, unit]) => [tr(...label), String(value), unit]);
  const transfer = () => {
    if (!sum || rows.length !== 1) return;
    const r = rows[0];
    const payload: ToolTransfer = {
      version: 1, sourceTool: "cbm-calculator", containerId: "40hq",
      length: toMillimeters(r.length, r.unit), width: toMillimeters(r.width, r.unit),
      height: toMillimeters(r.height, r.unit), weight: r.weightPerCartonKg, quantity: r.cartons,
    };
    try { window.sessionStorage.setItem(TOOL_TRANSFER_KEY, JSON.stringify(payload)); }
    catch { setFeedback(tr("浏览器无法保存本次导入参数。", "The browser could not save the parameters for this import.")); return; }
    router.push("/app?transfer=cbm-calculator");
  };
  return (
    <div className="public-tool-split">
      <section aria-label={tr("计算参数", "Calculation inputs")}>
        <p className="public-tool-note">{tr("同一票货可添加多个箱型。系统先换算每行单位，再分别汇总容积和重量。", "Add every carton type in one shipment. Each row is converted before volume and weight are totalled.")}</p>
        {drafts.map((draft, i) => (
          <fieldset key={draft.id} className="public-cbm-line">
            <legend>{tr("箱型", "Carton type")} {i + 1}</legend>
            <div className="public-tool-fields">
              <label>{tr("尺寸单位", "Dimension unit")}
                <select value={draft.unit} onChange={(e) => update(draft.id, (d) => ({ ...d, unit: e.target.value as LengthUnit }))}>
                  <option>mm</option><option>cm</option><option>in</option>
                </select>
              </label>
              <NumericFields fields={cbmFields} drafts={draft.inputs} dimensionUnit={draft.unit}
                onChange={(key, value) => update(draft.id, (d) => ({ ...d, inputs: { ...d.inputs, [key]: value } }))} />
            </div>
            {sum && <p className="public-tool-note">{tr("本行", "Line")} {format(sum.rows[i].volumeM3)} m³ · {format(sum.rows[i].actualKg)} kg</p>}
            {drafts.length > 1 && <button type="button" className="button ghost" onClick={() => setDrafts((all) => all.filter((d) => d.id !== draft.id))}>{tr("移除此箱型", "Remove this carton type")}</button>}
          </fieldset>
        ))}
        <div className="public-tool-fields">
          <label>{tr("空运体积除数 (cm³/kg)", "Air divisor (cm³/kg)")}
            <input type="number" min="1" max="1000000" value={divisor} onChange={(e) => setDivisor(e.target.value)} />
          </label>
        </div>
        <button type="button" className="button" disabled={drafts.length >= 100}
          onClick={() => { const id = nextId.current++; setDrafts((all) => [...all, newCbmLine(id)]); }}>{tr("添加箱型", "Add carton type")}</button>
        {" "}
        <button type="button" className="button ghost" onClick={() => { setDrafts([newCbmLine(0)]); setDivisor("6000"); setFeedback(""); }}>{tr("重置默认", "Reset")}</button>
      </section>
      <section className="public-tool-output" aria-label={tr("实时结果", "Live results")}>
        {sum ? <>
          <dl className="public-tool-results">{results.map(([label, value, unit]) => <div key={label[1]}><dt>{tr(...label)}</dt><dd>{format(value)} {unit}</dd></div>)}</dl>
          <p className="public-tool-note">{tr("理论计费重取整票实重与体积重较大值，未计承运商逐件取整或最低收费。", "Chargeable weight uses the greater of shipment gross and volumetric weight before carrier rounding and minimum charges.")}</p>
          <div className="public-cbm-actions">
            {rows.length === 1 && <button type="button" className="button primary" onClick={transfer}>{tr("带以上参数进入 3D 装柜工作台 →", "Transfer Parameters to 3D Workbench →")}</button>}
            <button type="button" className="button" onClick={() => {
              const data = rows.map((row, i) => [String(i + 1), String(row.length), String(row.width), String(row.height), row.unit, String(row.cartons), String(row.weightPerCartonKg), String(sum.rows[i].volumeM3), String(sum.rows[i].actualKg)]);
              const csv = [["Line","Length","Width","Height","Unit","Cartons","kg/carton","m³","Actual kg"], ...data, [], ["Metric","Value","Unit"], ...list]
                .map((row) => row.map((cell) => '"' + cell.replace(/"/g, '""') + '"').join(",")).join("\r\n");
              downloadText("cargofit-cbm-calculator.csv", "\uFEFF" + csv, "text/csv;charset=utf-8");
            }}>{tr("导出 CSV", "Export CSV")}</button>
            <button type="button" className="button ghost" onClick={async () => {
              try { await navigator.clipboard.writeText(list.map((r) => r.join(" ")).join("\n")); setFeedback(tr("已复制", "Copied")); }
              catch { setFeedback(tr("无法访问剪贴板，请导出 CSV。", "Clipboard unavailable; export the CSV instead.")); }
            }}>{tr("复制结果", "Copy Summary")}</button>
          </div>
        </> : <p role="alert">{tr("请补齐所有箱型。尺寸和重量须为有效正数，箱数须为正整数。", "Complete every carton type with positive dimensions and weight, and a whole carton count.")}</p>}
        {feedback && <p role="status">{feedback}</p>}
      </section>
    </div>
  );
}

/** Interactive visual diagram for Pallet Stacking & Truck Axle calculators */
function CalculatorVisual({ slug, values }: { slug: string; values: Record<string, number> }) {
  if (slug === "pallet-stacking-calculator") {
    const { l, w, pl, pw } = values;
    const colsA = Math.floor(pl / l);
    const rowsA = Math.floor(pw / w);
    const colsB = Math.floor(pl / w);
    const rowsB = Math.floor(pw / l);
    const useB = colsB * rowsB > colsA * rowsA;
    const cols = useB ? colsB : colsA;
    const rows = useB ? rowsB : rowsA;
    const cw = useB ? w : l;
    const ch = useB ? l : w;
    const scale = Math.min(280 / Math.max(1, pl), 180 / Math.max(1, pw));
    return (
      <div style={{ marginTop: 16, padding: 14, borderRadius: 12, background: "#0f172a", color: "#e2e8f0" }}>
        <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8, color: "#5eead4" }}>
          {tr("单层托盘俯视排布图", "Single-Layer Pallet Top View")} ({cols}×{rows} = {cols * rows} {tr("箱/层", "ctns/layer")})
        </div>
        <svg viewBox="0 0 340 210" width="100%" style={{ maxHeight: 200, display: "block" }}>
          <rect x={30} y={15} width={pl * scale} height={pw * scale} fill="#78350f" stroke="#d97706" strokeWidth={2} rx={3} />
          {Array.from({ length: cols }).map((_, ix) =>
            Array.from({ length: rows }).map((__, iy) => (
              <rect
                key={`${ix}-${iy}`}
                x={30 + ix * cw * scale + 1}
                y={15 + iy * ch * scale + 1}
                width={Math.max(2, cw * scale - 2)}
                height={Math.max(2, ch * scale - 2)}
                fill="#14b8a6"
                fillOpacity={0.82}
                stroke="#042f2e"
                strokeWidth={1}
              />
            )),
          )}
        </svg>
      </div>
    );
  }
  if (slug === "truck-axle-load-calculator") {
    const { front, rear, payload, span, cg } = values;
    const loadRear = (payload * cg) / Math.max(1, span);
    const fLoad = front + payload - loadRear;
    const rLoad = rear + loadRear;
    const ratio = Math.max(0, Math.min(1, cg / Math.max(1, span)));
    const cgX = 60 + ratio * 220;
    return (
      <div style={{ marginTop: 16, padding: 14, borderRadius: 12, background: "#0f172a", color: "#e2e8f0" }}>
        <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8, color: "#5eead4" }}>
          {tr("双支点静力平衡示意图", "Two-Support Static Equilibrium Diagram")}
        </div>
        <svg viewBox="0 0 340 120" width="100%" style={{ maxHeight: 130, display: "block" }}>
          <rect x={45} y={36} width={250} height={24} rx={4} fill="#1e293b" stroke="#94a3b8" strokeWidth={1.6} />
          <circle cx={60} cy={72} r={11} fill="#334155" stroke="#cbd5e1" strokeWidth={2} />
          <circle cx={280} cy={72} r={11} fill="#334155" stroke="#cbd5e1" strokeWidth={2} />
          <line x1={cgX} y1={16} x2={cgX} y2={62} stroke="#f59e0b" strokeWidth={2} strokeDasharray="3 2" />
          <circle cx={cgX} cy={48} r={6} fill="#f59e0b" />
          <text x={cgX} y={12} textAnchor="middle" fill="#fcd34d" fontSize="10" fontWeight="700">
            CoG ({cg} mm)
          </text>
          <text x={60} y={102} textAnchor="middle" fill="#5eead4" fontSize="10" fontWeight="700">
            {tr("前轴", "Front")}: {Math.round(fLoad)} kg
          </text>
          <text x={280} y={102} textAnchor="middle" fill="#38bdf8" fontSize="10" fontWeight="700">
            {tr("后轴", "Rear")}: {Math.round(rLoad)} kg
          </text>
        </svg>
      </div>
    );
  }
  return null;
}

/** Parametric FEFCO 0201 / 0203 / 0427 Carton Box & Dieline Studio (T11 + V3 Dieline) */
function CartonDielineStudio() {
  useLanguage();
  const [style, setStyle] = useState<FefcoStyle>("0201");
  const [flute, setFlute] = useState<FluteType>("C");
  const [innerL, setInnerL] = useState(500);
  const [innerW, setInnerW] = useState(350);
  const [innerH, setInnerH] = useState(300);
  const [glueTab, setGlueTab] = useState(35);
  const [costPerM2, setCostPerM2] = useState(2.2);
  const [ect, setEct] = useState(7.0);
  const [ectVerified, setEctVerified] = useState(false);
  const [foldPct, setFoldPct] = useState(0); // 0 = flat 2D sheet, 100 = folded 3D box

  const caliper = FLUTE_SPECS[flute].caliperMm;
  const valid = innerL > 10 && innerW > 10 && innerH > 10 && glueTab >= 15 && costPerM2 >= 0;

  const { geo, dielineError } = useMemo(() => {
    if (!valid) return { geo: null, dielineError: "Dimensions must be positive and within valid range." };
    try {
      return {
        geo: computeFefcoDieline({ style, innerL, innerW, innerH, caliperMm: caliper, glueTabMm: glueTab }),
        dielineError: "",
      };
    } catch (err) {
      return {
        geo: null,
        dielineError: err instanceof Error ? err.message : String(err),
      };
    }
  }, [valid, style, innerL, innerW, innerH, caliper, glueTab]);

  const bct = geo && ect > 0 ? computeMcKeeLabBctKgf(ect, caliper, geo.outerL, geo.outerW) : null;

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <p style={{ margin: 0, fontSize: 14, color: "#475569" }}>
        {tr(
          "参数化 FEFCO 瓦楞纸箱结构制版与刀模工作台：实时联算内外尺寸、切线（红实线）/压痕折线（蓝虚线）/出血线、3D 折叠展开预览，并可导出标准毫米 SVG 与 CAD DXF 刀模文件。",
          "Parametric FEFCO corrugated box & dieline studio: live inner/outer dimensions, red cut / blue crease lines, 3D fold preview, and real millimeter SVG & CAD DXF exports.",
        )}
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", gap: 18, alignItems: "start", width: "100%" }}>
        {/* Left: Parametric Inputs */}
        <div style={{ display: "grid", gap: 10, padding: 16, borderRadius: 12, border: "1px solid #e2e8f0", background: "#ffffff", minWidth: 0, boxSizing: "border-box" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 150px), 1fr))", gap: 10, minWidth: 0 }}>
            <label style={{ display: "grid", gap: 4, fontSize: 13, minWidth: 0 }}>
              <span>{tr("FEFCO 箱型", "FEFCO Style")}</span>
              <select style={{ width: "100%", minWidth: 0, maxWidth: "100%" }} value={style} onChange={(e) => setStyle(e.target.value as FefcoStyle)}>
                <option value="0201">FEFCO 0201 ({tr("标准对口箱 RSC", "RSC Standard")})</option>
                <option value="0203">FEFCO 0203 ({tr("全重叠摇盖箱 FOL", "Full Overlap")})</option>
                <option value="0427">FEFCO 0427 ({tr("飞机盒/折盖结构参考", "Mailer Tuck Ref")})</option>
              </select>
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: 13, minWidth: 0 }}>
              <span>{tr("瓦楞楞型与板厚", "Flute & Caliper")}</span>
              <select style={{ width: "100%", minWidth: 0, maxWidth: "100%" }} value={flute} onChange={(e) => setFlute(e.target.value as FluteType)}>
                {(Object.keys(FLUTE_SPECS) as FluteType[]).map((k) => (
                  <option key={k} value={k}>
                    {tr(FLUTE_SPECS[k].labelZh, FLUTE_SPECS[k].labelEn)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, minWidth: 0 }}>
            <label style={{ display: "grid", gap: 4, fontSize: 13, minWidth: 0 }}>
              <span>{tr("内长 L (mm)", "Inner L")}</span>
              <input style={{ width: "100%", minWidth: 0 }} type="number" min={20} value={innerL} onChange={(e) => setInnerL(Number(e.target.value))} />
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: 13, minWidth: 0 }}>
              <span>{tr("内宽 W (mm)", "Inner W")}</span>
              <input style={{ width: "100%", minWidth: 0 }} type="number" min={20} value={innerW} onChange={(e) => setInnerW(Number(e.target.value))} />
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: 13, minWidth: 0 }}>
              <span>{tr("内高 H (mm)", "Inner H")}</span>
              <input style={{ width: "100%", minWidth: 0 }} type="number" min={20} value={innerH} onChange={(e) => setInnerH(Number(e.target.value))} />
            </label>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, minWidth: 0 }}>
            <label style={{ display: "grid", gap: 4, fontSize: 13, minWidth: 0 }}>
              <span>{tr("接舌 (mm)", "Glue Tab")}</span>
              <input style={{ width: "100%", minWidth: 0 }} type="number" min={15} value={glueTab} onChange={(e) => setGlueTab(Number(e.target.value))} />
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: 13, minWidth: 0 }}>
              <span>{tr("纸板单价 / m²", "Board Cost/m²")}</span>
              <input style={{ width: "100%", minWidth: 0 }} type="number" min={0} step={0.1} value={costPerM2} onChange={(e) => setCostPerM2(Number(e.target.value))} />
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: 13, minWidth: 0 }}>
              <span>ECT (kN/m)</span>
              <input style={{ width: "100%", minWidth: 0 }} type="number" min={0} step={0.5} value={ect} onChange={(e) => setEct(Number(e.target.value))} />
            </label>
          </div>
          {dielineError && (
            <p role="alert" style={{ margin: 0, padding: "8px 10px", borderRadius: 8, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: 12 }}>
              {dielineError}
            </p>
          )}

          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "#475569" }}>
            <input type="checkbox" checked={ectVerified} onChange={(e) => setEctVerified(e.target.checked)} />
            {tr("已使用实验室实测 ECT 数据（未勾选则 BCT 仅作理论参考，不判定承压合格）", "ECT from lab certificate (unchecked = theoretical estimate only)")}
          </label>

          {geo && (
            <dl style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 140px), 1fr))", gap: 8, margin: "8px 0 0", padding: 12, background: "#f8fafc", borderRadius: 8, fontSize: 13, minWidth: 0 }}>
              <div><dt style={{ color: "#64748b", fontSize: 11 }}>{tr("外箱尺寸 (L×W×H)", "Outer Dims")}</dt><dd style={{ margin: 0, fontWeight: 700 }}>{geo.outerL}×{geo.outerW}×{geo.outerH} mm</dd></div>
              <div><dt style={{ color: "#64748b", fontSize: 11 }}>{tr("展开刀版尺寸", "Blank Size")}</dt><dd style={{ margin: 0, fontWeight: 700 }}>{geo.blankWidthMm}×{geo.blankHeightMm} mm</dd></div>
              <div><dt style={{ color: "#64748b", fontSize: 11 }}>{tr("用料面积 / 纸板成本", "Blank Area / Cost")}</dt><dd style={{ margin: 0, fontWeight: 700 }}>{geo.blankAreaM2} m² · {(geo.blankAreaM2 * costPerM2).toFixed(2)}</dd></div>
              <div>
                <dt style={{ color: "#64748b", fontSize: 11 }}>{tr("McKee 理论 BCT", "McKee Lab BCT")}</dt>
                <dd style={{ margin: 0, fontWeight: 700, color: ectVerified ? "#0f766e" : "#64748b" }}>
                  {bct ? `${bct.toFixed(1)} kgf` : "—"} {ectVerified ? tr("(实测输入)", "(Lab input)") : tr("(未核验)", "(Unverified)")}
                </dd>
              </div>
            </dl>
          )}

          {geo && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
              <button
                type="button"
                className="button primary small"
                onClick={() => downloadText(`FEFCO-${geo.style}-${geo.innerL}x${geo.innerW}x${geo.innerH}.svg`, buildDielineSvg(geo), "image/svg+xml;charset=utf-8")}
              >
                {tr("导出 1:1 毫米刀模 SVG", "Export 1:1 SVG Dieline")}
              </button>
              <button
                type="button"
                className="button small"
                onClick={() => downloadText(`FEFCO-${geo.style}-${geo.innerL}x${geo.innerW}x${geo.innerH}.dxf`, buildDielineDxf(geo), "application/dxf;charset=utf-8")}
              >
                {tr("导出 CAD 刀模 DXF", "Export CAD DXF")}
              </button>
            </div>
          )}
        </div>

        {/* Right: 2D Dieline + 3D Fold/Unfold Interactive Preview */}
        {geo && (
          <div style={{ padding: 16, borderRadius: 12, background: "#0f172a", color: "#e2e8f0", minWidth: 0, boxSizing: "border-box", overflow: "hidden" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
              <strong style={{ fontSize: 13, color: "#5eead4" }}>
                {foldPct < 15
                  ? tr("2D 参数化刀版展开图 (红=切线 · 蓝=压痕折线)", "2D Parametric Dieline (Red=Cut · Blue=Crease)")
                  : tr(`3D 折叠成形预览 (${foldPct}%)`, `3D Folding Preview (${foldPct}%)`)}
              </strong>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                <span>{tr("展开 ↔ 折叠", "Flat ↔ Folded")}</span>
                <input type="range" min={0} max={100} value={foldPct} onChange={(e) => setFoldPct(Number(e.target.value))} style={{ width: 110 }} />
              </label>
            </div>

            {foldPct < 15 ? (
              <svg
                viewBox={`-30 -30 ${geo.blankWidthMm + 60} ${geo.blankHeightMm + 60}`}
                width="100%"
                role="img"
                aria-label={tr("FEFCO 2D 参数化刀模图", "FEFCO 2D parametric dieline")}
                style={{ display: "block", maxHeight: 320, background: "#070c14", borderRadius: 8 }}
              >
                {geo.segments.map((s, idx) => (
                  <line
                    key={idx}
                    x1={s.x1}
                    y1={s.y1}
                    x2={s.x2}
                    y2={s.y2}
                    stroke={s.kind === "cut" ? "#f87171" : s.kind === "crease" ? "#60a5fa" : "#475569"}
                    strokeWidth={s.kind === "cut" ? Math.max(4, geo.blankWidthMm * 0.003) : Math.max(3, geo.blankWidthMm * 0.0022)}
                    strokeDasharray={s.kind === "crease" ? "18 10" : s.kind === "bleed" ? "8 8" : undefined}
                  />
                ))}
              </svg>
            ) : (
              (() => {
                // Smooth 3D folded carton isometric visualization driven by foldPct (15..100)
                const t = foldPct / 100;
                const scale = 150 / Math.max(geo.outerL, geo.outerW, geo.outerH);
                const dx = geo.outerL * scale;
                const dy = geo.outerW * scale * 0.6;
                const dz = geo.outerH * scale * t;
                const cx = 240;
                const cy = 220;
                const p000: [number, number] = [cx - dx / 2, cy];
                const p100: [number, number] = [cx + dx / 2, cy - dx * 0.14];
                const p110: [number, number] = [cx + dx / 2 - dy * 0.6, cy - dx * 0.14 - dy * 0.45];
                const p010: [number, number] = [cx - dx / 2 - dy * 0.6, cy - dy * 0.45];
                const lift = (p: [number, number]): [number, number] => [p[0], p[1] - dz];
                const p001 = lift(p000);
                const p101 = lift(p100);
                const p111 = lift(p110);
                const p011 = lift(p010);
                const pts = (arr: [number, number][]) => arr.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
                return (
                  <svg viewBox="0 0 480 270" width="100%" style={{ display: "block", maxHeight: 320, background: "#070c14", borderRadius: 8 }}>
                    <polygon points={pts([p000, p100, p101, p001])} fill="#c28e5c" stroke="#78350f" strokeWidth={1.5} />
                    <polygon points={pts([p100, p110, p111, p101])} fill="#a87646" stroke="#78350f" strokeWidth={1.5} />
                    <polygon points={pts([p001, p101, p111, p011])} fill="#d4a373" fillOpacity={0.35 + t * 0.6} stroke="#f59e0b" strokeWidth={1.5} />
                    <text x={240} y={252} textAnchor="middle" fill="#cbd5e1" fontSize="12">
                      FEFCO {geo.style} · {geo.outerL} × {geo.outerW} × {geo.outerH} mm ({tr("折合度", "Fold")} {foldPct}%)
                    </text>
                  </svg>
                );
              })()
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function MeasurementCalculator({ tool, calculator }: { tool: SeoToolDefinition; calculator: Calculator }) {
  const router = useRouter();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [container, setContainer] = useState<QuickContainerId>("40HQ");
  const [copied, setCopied] = useState(false);
  const [transferError, setTransferError] = useState(false);
  const valid = calculator.fields.every((f) => validDraft(f, drafts[f.key] ?? String(f.initial)));
  const values = Object.fromEntries(calculator.fields.map((f) => [f.key, Number(drafts[f.key] ?? f.initial)]));
  const results = valid ? calculator.evaluate(values, container, "mm") : [];
  const carton = {
    length: values.l + (values.dl ?? 0),
    width: values.w + (values.dw ?? 0),
    height: values.h + (values.dh ?? 0),
  };
  const canTransfer = values.kg > 0 && Object.values(carton).every(value => Number.isFinite(value) && value > 0);

  const handleReset = () => {
    setDrafts({});
    setContainer("40HQ");
  };

  const handleExportCsv = () => {
    const rows = [
      ["Metric", "Value", "Unit"],
      ...results.map(([label, val, u]) => [tr(...label), String(val), u]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    downloadText(`cargofit-${tool.slug}.csv`, csv, "text/csv;charset=utf-8");
  };

  const handleCopy = async () => {
    const txt = results.map(([label, val, u]) => `${tr(...label)}: ${format(val)} ${u}`.trim()).join("\n");
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in insecure context
    }
  };

  const handleTransferToWorkbench = () => {
    if (!valid || !canTransfer) return;
    const payload: ToolTransfer = {
      version: 1,
      sourceTool: tool.slug,
      containerId: container.toLowerCase(),
      ...carton,
      weight: values.kg,
      quantity: values.qty ?? 100,
    };
    try {
      window.sessionStorage.setItem(TOOL_TRANSFER_KEY, JSON.stringify(payload));
    } catch {
      setTransferError(true);
      return;
    }
    router.push(`/app?transfer=${encodeURIComponent(tool.slug)}`);
  };

  return (
    <div className="public-tool-split">
      <section aria-label={tr("计算参数","Calculation inputs")}>
      {calculator.note && <p className="public-tool-note">{tr(...calculator.note)}</p>}
      <div className="public-tool-fields">
        {calculator.container && <ContainerField value={container} onChange={setContainer} />}
        <NumericFields
          fields={calculator.fields}
          drafts={drafts}
          onChange={(key, value) => setDrafts((d) => ({ ...d, [key]: value }))}
        />
      </div>

      </section>
      <section className="public-tool-output" aria-label={tr("实时结果","Live results")}>
      {valid ? (
        <>
          <dl className="public-tool-results">
            {results.map(([label, value, u], i) => (
              <div key={i}>
                <dt>{tr(...label)}</dt>
                <dd style={{ fontVariantNumeric: "tabular-nums" }}>
                  {format(value)} {u}
                </dd>
              </div>
            ))}
          </dl>
          <CalculatorVisual slug={tool.slug} values={values} />
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 18 }}>
            {canTransfer && <button type="button" className="button primary" onClick={handleTransferToWorkbench}>
              {tr("带以上参数进入 3D 装柜工作台 →", "Transfer Parameters to 3D Workbench →")}
            </button>}
            <button type="button" className="button" onClick={handleExportCsv}>
              {tr("导出 CSV", "Export CSV")}
            </button>
            <button type="button" className="button ghost" onClick={() => void handleCopy()}>
              {copied ? tr("已复制", "Copied") : tr("复制结果", "Copy Summary")}
            </button>
            <button type="button" className="button ghost" onClick={handleReset}>
              {tr("重置默认", "Reset")}
            </button>
          </div>
          {transferError && <p role="alert">{tr("浏览器无法保存本次导入参数。", "The browser could not save the parameters for this import.")}</p>}
        </>
      ) : (
        <p role="alert" style={{ color: "#b91c1c", fontWeight: 600 }}>
          {tr("请填写大于 0 的有效数值并检查各项允许范围（负数或非法值已被拦截）。", "Check each numeric value and allowed range (negative or invalid inputs are blocked).")}
        </p>
      )}
      </section>
    </div>
  );
}

function MarkCalculator() {
  const [sku, setSku] = useState("CARGOFIT-001");
  const [l, setL] = useState(600);
  const [w, setW] = useState(400);
  const [h, setH] = useState(350);
  const [mark, setMark] = useState<ShippingMark>();
  return (
    <>
      <div className="public-tool-fields">
        <label>
          SKU
          <input value={sku} maxLength={80} onChange={(e) => setSku(e.target.value)} />
        </label>
        <label>
          {tr("外箱长 (mm)", "Length (mm)")}
          <input type="number" min={50} value={l} onChange={(e) => setL(Math.max(50, Number(e.target.value) || 50))} />
        </label>
        <label>
          {tr("外箱宽 (mm)", "Width (mm)")}
          <input type="number" min={50} value={w} onChange={(e) => setW(Math.max(50, Number(e.target.value) || 50))} />
        </label>
        <label>
          {tr("外箱高 (mm)", "Height (mm)")}
          <input type="number" min={50} value={h} onChange={(e) => setH(Math.max(50, Number(e.target.value) || 50))} />
        </label>
      </div>
      <ShippingMarkEditor mark={mark} product={{ sku, length: l, width: w, height: h, weight: 18 }} onChange={setMark} />
    </>
  );
}

function KitCalculator() {
  const [container, setContainer] = useState<QuickContainerId>("40HQ");
  const [count, setCount] = useState(2);
  const [sets, setSets] = useState("48");
  const [drafts, setDrafts] = useState<Record<string, string>[]>(() =>
    Array.from({ length: 5 }, (_, i) => ({ l: String(600 - i * 60), w: "400", h: "350", kg: "18" })),
  );
  const [result, setResult] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const [running, setRunning] = useState(false);
  const worker = useRef<Worker | null>(null);
  useEffect(() => () => worker.current?.terminate(), []);
  const setField: Field = { ...quantity, key: "sets", label: ["订单套数", "Ordered kits"], max: 1000 };
  const boxTypes = drafts.slice(0, count);
  const valid = validDraft(setField, sets) && boxTypes.every((d) => items.every((f) => validDraft(f, d[f.key])));

  function calculate() {
    if (worker.current || !valid) return;
    setResult(null);
    setError(false);
    const products: ProductInput[] = boxTypes.map((d, i) => ({
      id: String(i),
      sku: "BOX-" + (i + 1),
      name: "Carton " + (i + 1),
      length: Number(d.l),
      width: Number(d.w),
      height: Number(d.h),
      weight: Number(d.kg),
      quantity: Number(sets),
      priority: 50,
      rotationPolicy: "upright",
      stackable: true,
      maxStackLayers: 0,
      color: "#2a7f77",
      setCode: "KIT",
      unitsPerSet: 1,
    }));
    const payload: PackingRequest = {
      container: quickContainer(container),
      products,
      mode: "mixed",
      workflow: "direct",
      strategy: "maximum",
      clearance: 0,
    };
    try {
      const instance = new Worker(new URL("../lib/packing/packing.worker.ts", import.meta.url), { type: "module" });
      worker.current = instance;
      setRunning(true);
      const finish = (complete: number | null) => {
        if (worker.current !== instance) return;
        instance.terminate();
        worker.current = null;
        setRunning(false);
        setError(complete === null);
        setResult(complete);
      };
      instance.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const msg = event.data;
        if (msg.type === "error") finish(null);
        if (msg.type === "result")
          finish(
            msg.payload.validation.valid
              ? Math.min(...products.map((p) => msg.payload.summaries.find((s) => s.productId === p.id)?.loaded ?? 0))
              : null,
          );
      };
      instance.onerror = () => finish(null);
      instance.onmessageerror = () => finish(null);
      try {
        instance.postMessage({ type: "pack-strategy", requestId: "seo-kit", strategy: "maximum", payload });
      } catch {
        finish(null);
      }
    } catch {
      setError(true);
    }
  }

  return (
    <>
      <p>
        {tr(
          "每种箱型每套一箱。输入 2～5 个箱型，调用真实装载求解器计算当前订单预计可装的完整套数。",
          "Each kit has one carton per type. Uses the real packing engine to compute complete kits loaded.",
        )}
      </p>
      <fieldset disabled={running}>
        <div className="public-tool-fields">
          <ContainerField
            value={container}
            onChange={(c) => {
              setContainer(c);
              setResult(null);
            }}
          />
          <label>
            {tr("每套箱型数", "Types per kit")}
            <select
              value={count}
              onChange={(e) => {
                setCount(Number(e.target.value));
                setResult(null);
              }}
            >
              {[2, 3, 4, 5].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <NumericFields
            fields={[setField]}
            drafts={{ sets }}
            onChange={(_key, value) => {
              setSets(value);
              setResult(null);
            }}
          />
        </div>
        {boxTypes.map((d, i) => (
          <fieldset key={i}>
            <legend>
              {tr("箱型", "Carton type")} {i + 1}
            </legend>
            <div className="public-tool-fields">
              <NumericFields
                fields={items}
                drafts={d}
                onChange={(key, value) => {
                  setDrafts((rows) => rows.map((row, j) => (i === j ? { ...row, [key]: value } : row)));
                  setResult(null);
                }}
              />
            </div>
          </fieldset>
        ))}
      </fieldset>
      <button type="button" className="button primary" disabled={running || !valid} onClick={calculate}>
        {running ? tr("计算中…", "Calculating…") : tr("计算完整套数", "Calculate complete kits")}
      </button>
      {error && <p role="alert">{tr("本次计算未返回有效方案。", "The calculation did not return a valid plan.")}</p>}
      {result !== null && (
        <p role="status">
          {tr("预计可装完整套数", "Estimated complete kits loaded")} <strong>{result}</strong>
        </p>
      )}
    </>
  );
}

export function SeoToolInteractiveClient({ tool }: { tool: SeoToolDefinition }) {
  useLanguage();
  let content: ReactNode;
  const matchedCalc = calculators[tool.slug];
  if (tool.slug === "cbm-calculator") content = <CbmCalculator />;
  else if (tool.slug === "shipping-mark-generator") content = <MarkCalculator />;
  else if (tool.slug === "multi-carton-kit-calculator") content = <KitCalculator />;
  else if (tool.slug === "carton-box-designer") content = <CartonDesignStudio />;
  else if (tool.slug === "packaging-size-optimizer") content = <PackagingOptimizerStudio />;
  else if (matchedCalc) content = <MeasurementCalculator tool={tool} calculator={matchedCalc} />;
  else content = (
    <div role="alert" data-testid="unknown-tool-error" style={{ padding: 16, borderRadius: 10, background: "#fef2f2", border: "1px solid #fecaca", color: "#991b1b" }}>
      <strong>{tr(`未找到工具计算器配置：${tool.slug}`, `Unknown tool calculator schema: ${tool.slug}`)}</strong>
      <p style={{ margin: "6px 0 0", fontSize: 13 }}>
        {tr("为防止误算，系统已禁止回退到默认装柜计算器。请返回工具目录选择有效工具。", "Silent fallback to the container calculator is disabled to prevent wrong calculations.")}
      </p>
    </div>
  );

  return (
    <div className="public-tools-surface">
      <PublicSiteHeader />
      <main className="public-tools-main public-tool-page">
        <nav className="public-tool-breadcrumb" aria-label={tr("当前位置","Breadcrumb")}>
          <Link href="/tools">
            ← {tr("全部工具", "All tools")}
          </Link>
          <span style={{ margin: "0 8px" }}>/</span>
          <span>{tr(tool.titleZh, tool.titleEn)}</span>
        </nav>

        <header className="public-tools-heading">
          <div>
            <h1>{tr(tool.titleZh, tool.titleEn)}</h1>
            <p>{tr(tool.shortDescZh, tool.shortDescEn)}</p>
          </div>
        </header>

        <section className="public-tool-panel">
          {content}
        </section>
      </main>
      <PublicSiteFooter />
    </div>
  );
}
