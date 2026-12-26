"use client";
import { getPublicResultFormatter } from "../lib/packing/public-result-formatter";
import {fitsWorkspaceLine,MAX_WORKSPACE_LINE_CARTONS,workspaceLineLimitWarning} from "../lib/packing/order-quantity-limit";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  computeQuickContainerLoad,
  quickContainer,
  type QuickContainerId,
  type SeoToolDefinition,
} from "../lib/packing/seo-tools-engine";
import { fromKilograms, fromMillimeters, editableUnitValue, toMillimeters, type LengthUnit } from "../lib/packing/units";
import { TOOL_TRANSFER_KEY, createTransferToken, type ToolTransfer } from "../lib/packing/tool-transfer";
import type { PackingRequest, ProductInput, WorkerResponse } from "../lib/packing/types";
import { tr, useLanguage } from "./language";
import dynamic from "next/dynamic";
import {prepareBarcodeEncoder} from "../lib/packing/code-generator";
const ShippingMarkEditor = dynamic(() => Promise.all([import("./shipping-mark-editor"),prepareBarcodeEncoder()]).then(([m])=>m.ShippingMarkEditor),{ssr:false});
import { PublicSiteFooter, PublicSiteHeader } from "./public-site-chrome";
import { CartonDesignStudio } from "./carton-design-studio";
import { PackagingOptimizerStudio } from "./packaging-optimizer-studio";
import type { ShippingMark } from "../lib/packing/shipping-mark";

import {onePalletHandoff,onePalletLabel,onePalletProblem} from "../lib/packing/one-pallet-handoff";
import {quickPalletLayer, quickFloorRatio, quickLayersAvailable} from "../lib/packing/quick-pallet-layer";
// Invoked by the transfer click, not by calculation or render.
function newTransferStamp() {
  return {token:createTransferToken(),createdAt:Date.now()};
}
type Labels = readonly [string, string];
type Field = { key: string; label: Labels; initial: number; min?: number; max?: number; integer?: boolean; requiresInput?: boolean };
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
      if (fit.geomMax === null) return [];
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
      const ti = quickPalletLayer(pl,pw,l,w).count;
      const layersByH = quickLayersAvailable(max,ph,h);
      const cartons = Math.min(ti * layersByH, quickFloorRatio(capacity,kg));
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
  "cbm-calculator": {
    fields: [...items, quantity, field("divisor", "空运体积除数 (cm³/kg)", "Air divisor (cm³/kg)", 6000, 1)],
    evaluate: ({ l, w, h, kg, qty, divisor }, _c, unit) => {
      const total = volume(toMillimeters(l, unit), toMillimeters(w, unit), toMillimeters(h, unit)) * qty;
      const volumetric = (total * 1e6) / divisor;
      return [
        [["总容积", "Total volume"], total, "m³"],
        [["立方英尺", "Cubic feet"], total / 0.028316846592, "ft³"],
        [["实际毛重", "Actual gross weight"], kg * qty, "kg"],
        [["空运体积重", "Volumetric weight"], volumetric, "kg"],
        [["理论计费重", "Chargeable weight before rounding"], Math.max(kg * qty, volumetric), "kg"],
      ];
    },
  },
  "vgm-weight-calculator": {
    fields: [
      weight,
      quantity,
      field("pack", "另计托盘和垫料总重 (kg)", "Additional pallets and dunnage (kg)", 0),
      { ...field("tare", "实测/铭牌柜皮重 (kg)", "Measured or plate container tare (kg)", 0, 0.01), requiresInput: true },
      field("limit", "铭牌最大总重 (kg)", "Plate maximum gross (kg)", 30480, 1),
    ],
    note: [
      "仅按 SOLAS Method 2 估算，不构成正式 VGM 签发。请填写柜体铭牌皮重或实际称重值，并核对铭牌最大总重。",
      "SOLAS Method 2 estimate only; not a certified VGM filing. Enter the container plate or measured tare, and verify the plate maximum gross mass.",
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
      {dimensions.includes(f) ? " (" + (dimensionUnit ?? "mm") + ")" : ""}
      <input
        type="number"
        min={dimensionUnit && dimensions.includes(f) ? fromMillimeters(f.min ?? 0,dimensionUnit) : f.min ?? 0}
        max={dimensionUnit && dimensions.includes(f) ? fromMillimeters(f.max ?? 1e9,dimensionUnit) : f.max}
        step={f.integer ? 1 : "any"}
        value={drafts[f.key] ?? initialDraft(f)}
        onChange={(e) => onChange(f.key, e.target.value)}
      />
    </label>
  ));
}

function initialDraft(f: Field) {
  return f.requiresInput ? "" : String(f.initial);
}

function validDraft(f: Field, input: string) {
  const n = Number(input);
  return input.trim() !== "" && Number.isFinite(n) && n >= (f.min ?? 0) && n <= (f.max ?? 1e9) && (!f.integer || Number.isInteger(n));
}

const LAYER_PREVIEW_LABELS={
 zh:["首层摆放示意：绘制","满层几何容量"],"zh-TW":["首層擺放示意：繪製","滿層幾何容量"],en:["First-layer illustration: cartons shown","full-layer geometric capacity"],
 de:["Beispiel für die erste Lage: gezeigte Kartons","geometrische Kapazität einer vollen Lage"],fr:["Exemple de première couche : cartons représentés","capacité géométrique d’une couche complète"],
 es:["Ejemplo de primera capa: cajas mostradas","capacidad geométrica de una capa completa"],pt:["Exemplo da primeira camada: caixas exibidas","capacidade geométrica de uma camada completa"],
 ja:["1段目の配置例：表示箱数","1段に収まる最大箱数（この配列）"],ko:["첫 단 배치 예시: 표시된 상자 수","이 배열에서 한 단에 들어가는 상자 수"],
 ar:["مثال لترتيب الطبقة الأولى: عدد الصناديق المعروضة","السعة الهندسية للطبقة الكاملة"],ru:["Пример первого слоя: показано коробок","геометрическая вместимость полного слоя"],
 it:["Esempio del primo strato: cartoni mostrati","capacità geometrica di uno strato completo"],pl:["Przykład pierwszej warstwy: pokazane kartony","geometryczna pojemność pełnej warstwy"],
 nl:["Voorbeeld van de eerste laag: getoonde dozen","geometrische capaciteit van een volle laag"]
} as const;
/** Interactive visual diagram for Pallet Stacking & Truck Axle calculators */
function CalculatorVisual({ slug, values }: { slug: string; values: Record<string, number> }) {
  const previewLanguage = useLanguage();
  const tileId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  if (slug === "pallet-stacking-calculator") {
    const { l, w, pl, pw } = values;
    const fullLayer = quickPalletLayer(pl,pw,l,w);
    const count=fullLayer.count;
    const loaded = quickLayersAvailable(values.max,values.ph,values.h)>0
      ? Math.min(count, quickFloorRatio(values.capacity,values.kg)) : 0;
    // A prefix of the solver's two rectangular blocks. Full rows and at most
    // one partial row per block, never an element per carton. The occupied
    // positions illustrate a valid arrangement, not a load-securing plan.
    const groups=fullLayer.groups.flatMap((g,index,blocks)=>{
      const before=blocks.slice(0,index).reduce((sum,block)=>sum+block.cols*block.rows,0);
      const take=Math.min(Math.max(0,loaded-before),g.cols*g.rows);
      const rows=Math.floor(take/g.cols), extra=take-rows*g.cols;
      return [...(rows?[{...g,rows}]:[]),...(extra?[{...g,y:g.y+rows*g.dy,cols:extra,rows:1}]:[])];
    });
    const [shownText,capacityText]=LAYER_PREVIEW_LABELS[previewLanguage];
    const nf=new Intl.NumberFormat(previewLanguage);
    const title=shownText+" "+nf.format(loaded)+" / "+capacityText+" "+nf.format(count);

    const scale = Math.min(280 / Math.max(1, pl), 180 / Math.max(1, pw));
    return (
      <div style={{ marginTop: 16, padding: 14, borderRadius: 12, background: "#0f172a", color: "#e2e8f0" }}>
        <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8, color: "#5eead4" }}>
          {title}
        </div>
        <svg role="img" aria-label={title} viewBox="0 0 340 210" width="100%" style={{ maxHeight: 200, display: "block" }}>
          <rect x={30} y={15} width={pl * scale} height={pw * scale} fill="#78350f" stroke="#d97706" strokeWidth={2} rx={3} />
          <g transform="translate(30 15)">
            {groups.map(({x,y,dx,dy,cols,rows},i)=>{
              const w=dx*scale,h=dy*scale, gx=Math.min(1,w*.06),gy=Math.min(1,h*.06);
              const id=`pallet-tile-${tileId}-${i}`;
              return <g key={i} transform={`translate(${x*scale} ${y*scale})`}>
                <defs><pattern id={id} width={w} height={h} patternUnits="userSpaceOnUse">
                  <rect x={gx} y={gy} width={w-2*gx} height={h-2*gy} fill="#14b8a6" fillOpacity={0.82}
                    stroke="#042f2e" strokeWidth={Math.min(1,gx,gy)} />
                </pattern></defs>
                <rect width={cols*w} height={rows*h} fill={`url(#${id})`}/>
              </g>;
            })}
          </g>
        </svg>
      </div>
    );
  }
  if (slug === "truck-axle-load-calculator") {
    const { front, rear, payload, span, cg } = values;
    const loadRear = (payload * cg) / Math.max(1, span);
    const fLoad = front + payload - loadRear;
    const rLoad = rear + loadRear;
    const outside = cg > span;
    const cgX = 60 + (cg / span) * 220;
    const number = new Intl.NumberFormat(previewLanguage, {maximumFractionDigits:5});
    return (
      <figure style={{ margin: "16px 0 0", padding: 14, borderRadius: 12, background: "#0f172a", color: "#e2e8f0" }}>
        <figcaption style={{ fontSize: 12, fontWeight: 700, marginBottom: 8, color: "#5eead4" }}>
          {tr("双支点静力平衡示意图", "Two-Support Static Equilibrium Diagram")}
        </figcaption>
        <div data-axle-center style={{ color: "#fcd34d", overflowWrap:"anywhere" }}>
          {tr("货物重心", "Cargo center of gravity")}: <bdi>{number.format(cg)} mm</bdi>
        </div>
        {outside && <p data-axle-marker-hidden>
          {tr("货物重心在后轴组后方，不绘制在两个支点之间。", "The cargo center lies behind the rear axle group and is not shown between the supports.")}
        </p>}
        <svg aria-hidden="true" viewBox="0 0 340 92" width="100%" style={{ maxHeight: 105, display: "block" }}>
          <rect x={45} y={36} width={250} height={24} rx={4} fill="#1e293b" stroke="#94a3b8" strokeWidth={1.6} />
          <circle cx={60} cy={72} r={11} fill="#334155" stroke="#cbd5e1" strokeWidth={2} />
          <circle cx={280} cy={72} r={11} fill="#334155" stroke="#cbd5e1" strokeWidth={2} />
          {!outside && <g data-axle-marker>
            <line x1={cgX} y1={16} x2={cgX} y2={62} stroke="#f59e0b" strokeWidth={2} strokeDasharray="3 2" />
            <circle cx={cgX} cy={48} r={6} fill="#f59e0b" />
          </g>}
        </svg>
        <div dir="ltr" style={{display:"grid",gridTemplateColumns:"repeat(2, minmax(0,1fr))",gap:8,overflowWrap:"anywhere"}}>
          <span dir="auto" style={{color:"#5eead4"}}>{tr("前轴组", "Front axle group")}: <bdi>{number.format(fLoad)} kg</bdi></span>
          <span dir="auto" style={{color:"#38bdf8"}}>{tr("后轴组", "Rear axle group")}: <bdi>{number.format(rLoad)} kg</bdi></span>
        </div>
      </figure>
    );
  }
  return null;
}

const COUNT_RANGE_ERROR = {
  zh:"数量超出可精确表示的范围，未生成结果。","zh-TW":"數量超出可精確表示的範圍，未產生結果。",en:"The carton count exceeds the exact numeric range. No result was generated.",
  de:"Die Stückzahl ist für eine exakte Berechnung zu groß. Es wurde kein Ergebnis erzeugt.",fr:"Le nombre de colis dépasse la plage exacte. Aucun résultat n’a été généré.",
  es:"La cantidad de cajas supera el intervalo exacto. No se generó ningún resultado.",pt:"A quantidade de caixas excede o intervalo exato. Nenhum resultado foi gerado.",
  ja:"箱数が正確に表示できる範囲を超えています。結果は生成されませんでした。",ko:"상자 수가 정확하게 표시할 수 있는 범위를 초과했습니다. 결과를 생성하지 않았습니다.",
  ar:"يتجاوز عدد الصناديق نطاق التمثيل الدقيق. لم تُنشأ نتيجة.",ru:"Количество коробок превышает диапазон точного представления. Результат не сформирован.",
  it:"Il numero di cartoni supera l’intervallo esatto. Nessun risultato generato.",pl:"Liczba kartonów przekracza zakres dokładnego zapisu. Nie wygenerowano wyniku.",
  nl:"Het aantal dozen is te groot om exact weer te geven. Er is geen resultaat gegenereerd."
} as const;
function MeasurementCalculator({ tool, calculator }: { tool: SeoToolDefinition; calculator: Calculator }) {
  const router = useRouter();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [container, setContainer] = useState<QuickContainerId>("40HQ");
  const [unit, setUnit] = useState<LengthUnit>("mm");
  // Display drafts can be invalid. The physical dimensions never round-trip through display text on a unit switch.
  const [cbmMm,setCbmMm] = useState<Record<string,number>>(()=>Object.fromEntries(dimensions.map(f=>[f.key,f.initial])));
  const lang = useLanguage();
  const format = getPublicResultFormatter(lang);
  const [copied, setCopied] = useState(false);
  const [transferError, setTransferError] = useState(false);
  const cbm = tool.slug === "cbm-calculator";
  const vgm = tool.slug === "vgm-weight-calculator";
  const [tareSource, setTareSource] = useState<"" | "plate" | "weighed">("");
  const sourceLabel = tareSource === "plate"
    ? tr("柜体铭牌", "Container plate")
    : tr("实测称重", "Measured by weighing");
  const vgmExportRows = vgm ? [
    [tr("柜皮重来源", "Container tare source"), sourceLabel, ""],
    [tr("结果性质", "Result status"), tr("估算，非正式 VGM 签发", "Estimate, not a certified VGM filing"), ""],
  ] : [];
  const validField = (f: Field) => cbm && dimensions.includes(f)
    ? (drafts[f.key] ?? initialDraft(f)).trim() !== "" && validDraft(f,String(cbmMm[f.key]))
    : validDraft(f,drafts[f.key] ?? initialDraft(f));
  const validNumbers = calculator.fields.every(validField);
  const values = Object.fromEntries(calculator.fields.map(f=>[f.key, cbm && dimensions.includes(f) ? cbmMm[f.key] : Number(drafts[f.key] ?? f.initial)]));
  const unsafeLayer = tool.slug === "pallet-stacking-calculator" && validNumbers && !quickPalletLayer(values.pl,values.pw,values.l,values.w).safeCount;
  const inputsReady = validNumbers && !unsafeLayer && (!vgm || tareSource !== "");
  const results = inputsReady ? calculator.evaluate(values, container, "mm") : [];
  // The grid calculator returns no rows when its integer count is out of range.
  const unsafeGrid = tool.slug === "container-load-calculator" && inputsReady && results.length === 0;
  const valid = inputsReady && !unsafeGrid;
  function switchDimensionUnit(next: LengthUnit) {
    if(!dimensions.every(validField)) return;
    const replaced=Object.fromEntries(dimensions.map(f=>{const mm=cbmMm[f.key];return [f.key,String(editableUnitValue(mm,fromMillimeters(mm,next),v=>toMillimeters(v,next)))];}));
    setDrafts(d=>({...d,...replaced})); setUnit(next);
  }
  function editNumeric(key:string,raw:string){
    setDrafts(d=>({...d,[key]:raw}));
    if(cbm && dimensions.some(f=>f.key===key)) setCbmMm(d=>({...d,[key]:raw.trim()===""?NaN:toMillimeters(Number(raw),unit)}));
  }
  const unstableAxles = tool.slug === "truck-axle-load-calculator" &&
    results.slice(0, 2).some(([, load]) => load < 0);
  const carton = {
    length: values.l + (values.dl ?? 0),
    width: values.w + (values.dw ?? 0),
    height: values.h + (values.dh ?? 0),
  };
  const onePallet = tool.slug==="pallet-stacking-calculator" ? {length:values.pl,width:values.pw,height:values.ph,taresKg:values.tare,netLimitKg:values.capacity,totalHeight:values.max} : undefined;
  const transferCount = onePallet ? (results.find(([labels])=>labels[1]==="Cartons per pallet")?.[1]??0) : (values.qty??100);
  const transferTooLarge=transferCount>MAX_WORKSPACE_LINE_CARTONS;
  const supportedPallet = !onePallet || !!onePalletHandoff(onePallet,transferCount);
  const canTransfer = values.kg > 0 && Object.values(carton).every(value => Number.isFinite(value) && value > 0);

  const handleReset = () => {
    setDrafts({});
    setContainer("40HQ");
    setUnit("mm");
    setCbmMm(Object.fromEntries(dimensions.map(f=>[f.key,f.initial])));
    setTareSource("");
    setTransferError(false); setCopied(false);
  };

  const handleExportCsv = () => {
    const rows = [
      [tr("指标", "Metric"), tr("数值", "Value"), tr("单位", "Unit")],
      ...results.map(([label, val, u]) => [tr(...label), String(val), u]),
      ...vgmExportRows,
    ];
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    downloadText(`cargofit-${tool.slug}.csv`, csv, "text/csv;charset=utf-8");
  };

  const handleCopy = async () => {
    const txt = [
      ...results.map(([label, val, u]) => `${tr(...label)}: ${format(val)} ${u}`.trim()),
      ...vgmExportRows.map(([label, value]) => `${label}: ${value}`),
    ].join("\n");
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in insecure context
    }
  };

  const handleTransferToWorkbench = () => {
    if (!valid || !canTransfer || !supportedPallet || !fitsWorkspaceLine(transferCount)) return;
    const payload: ToolTransfer = {
      version: 1,
      sourceTool: tool.slug,
      containerId: container.toLowerCase(),
      ...carton,
      weight: values.kg,
      quantity: transferCount,
      ...(onePallet?{onePallet,...newTransferStamp()}:{}),
    };
    try {
      window.sessionStorage.setItem(TOOL_TRANSFER_KEY, JSON.stringify(payload));
    } catch {
      setTransferError(true);
      return;
    }
    router.push(`/app?transfer=${encodeURIComponent(tool.slug)}${payload.token?"&token="+encodeURIComponent(payload.token):""}`);
  };

  return (
    <div className="public-tool-split">
      <section aria-label={tr("计算参数","Calculation inputs")}>
      {calculator.note && <p className="public-tool-note">{tr(...calculator.note)}</p>}
      <div className="public-tool-fields">
        {calculator.container && <ContainerField value={container} onChange={setContainer} />}
        {cbm && (
          <label>
            {tr("尺寸单位", "Dimension unit")}
            <select value={unit} disabled={!dimensions.every(validField)} title={!dimensions.every(validField)?tr("请先完成数值输入再切换单位。","Complete numeric inputs before switching units."):undefined} onChange={(e) => switchDimensionUnit(e.target.value as LengthUnit)}>
              {["mm", "cm", "in"].map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </label>
        )}
        <NumericFields
          fields={calculator.fields}
          drafts={drafts}
          dimensionUnit={cbm ? unit : undefined}
          onChange={editNumeric}
        />
        {vgm && (
          <label>
            {tr("柜皮重来源", "Container tare source")}
            <select value={tareSource} onChange={(e) => setTareSource(e.target.value === "plate" ? "plate" : e.target.value === "weighed" ? "weighed" : "")}>
              <option value="">{tr("请选择皮重来源", "Select the tare source")}</option>
              <option value="plate">{tr("柜体铭牌", "Container plate")}</option>
              <option value="weighed">{tr("实测称重", "Measured by weighing")}</option>
            </select>
          </label>
        )}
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
          {unstableAxles ? <p role="alert" style={{ color: "#b91c1c", fontWeight: 600 }}>
            {tr(
              "计算得到负轴组支反力，说明双支点静力模型中至少一组失去支撑。这不是可用的车辆载重结果，不能导出或用于发车。",
              "A negative axle-group reaction means at least one group would lose support in this two-support model. This is not a usable load estimate and cannot be exported or used for dispatch.",
            )}
          </p> : <CalculatorVisual slug={tool.slug} values={values} />}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 18 }}>
            {canTransfer && <button type="button" className="button primary" disabled={!supportedPallet || !fitsWorkspaceLine(transferCount)} aria-describedby={transferTooLarge?"tool-line-limit-note":undefined} onClick={handleTransferToWorkbench}>
              {onePallet ? onePalletLabel[lang] : tr("带以上参数进入 3D 装柜工作台 →", "Transfer Parameters to 3D Workbench →")}
            </button>}
            {!unstableAxles && <button type="button" className="button" onClick={handleExportCsv}>
              {tr("导出 CSV", "Export CSV")}
            </button>}
            {!unstableAxles && <button type="button" className="button ghost" onClick={() => void handleCopy()}>
              {copied ? tr("已复制", "Copied") : tr("复制结果", "Copy Summary")}
            </button>}
            <button type="button" className="button ghost" onClick={handleReset}>
              {tr("重置默认", "Reset")}
            </button>
          </div>
          {transferTooLarge && <p id="tool-line-limit-note" role="status">{workspaceLineLimitWarning(lang)}</p>}
          {onePallet && !supportedPallet && !transferTooLarge && <p role="status">{onePalletProblem[lang]}</p>}
          {transferError && <p role="alert">{tr("浏览器无法保存本次导入参数。", "The browser could not save the parameters for this import.")}</p>}
        </>
      ) : (
        <><p role="alert" style={{ color: "#b91c1c", fontWeight: 600 }}>
          {unsafeLayer || unsafeGrid ? COUNT_RANGE_ERROR[lang] : vgm && (!(values.tare > 0) || tareSource === "")
            ? tr("请填写大于 0 的柜皮重并选择其来源，才能估算或导出 VGM。", "Enter a positive container tare and choose its source before estimating or exporting VGM.")
            : tr("请填写大于 0 的有效数值并检查各项允许范围（负数或非法值已被拦截）。", "Check each numeric value and allowed range (negative or invalid inputs are blocked).")}
        </p><button type="button" className="button ghost" onClick={handleReset}>{tr("重置默认", "Reset")}</button></>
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
  if (tool.slug === "shipping-mark-generator") content = <MarkCalculator />;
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
