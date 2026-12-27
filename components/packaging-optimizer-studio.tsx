"use client";
import { useMemo, useState } from "react";
import {transferWarning} from "../lib/packing/transfer-notice";
import { writeToolTransfer } from "../lib/packing/tool-transfer";
import { CONTAINER_PRESETS } from "../lib/packing/presets";
import { pack } from "../lib/packing/engine";
import { tr, useLanguage, type UiLanguage } from "./language";

interface CandidateResult {
  id: string;
  labelZh: string;
  labelEn: string;
  length: number;
  width: number;
  height: number;
  dL: number;
  dW: number;
  dH: number;
  loadedPerContainer: number;
  volumeUtilPct: number;
  annualContainers: number | null;
  annualFreightUsd: number | null;
  annualBoardCostUsd: number;
  totalAnnualCostUsd: number | null;
  savingsVsBaselineUsd: number | null;
  isBaseline: boolean;
}

const availability: Record<UiLanguage, readonly [string,string,string]> = {
  "zh": [
    "选中的外箱无法装入当前柜型，不能估算运输成本或转入工作台。",
    "基线无法装入，不比较节省额。可选择能装入的方案复核。",
    "本轮已测试的方案里，没有比基线更省的。"
  ],
  "zh-TW": [
    "選中的外箱無法裝入目前櫃型，無法估算運輸成本或轉入工作區。",
    "基線無法裝入，不能比較節省額。可選擇能裝入的方案複核。",
    "這次測試的方案中，沒有比基線更省的。"
  ],
  "en": [
    "The selected carton does not fit this container. Shipping cost and workbench transfer are unavailable.",
    "The baseline does not fit, so savings cannot be compared. Select a feasible option to review.",
    "No cheaper option was found among the layouts tested."
  ],
  "de": [
    "Der gewählte Karton passt nicht in diesen Container. Frachtkosten und Übernahme sind nicht verfügbar.",
    "Die Ausgangsgröße passt nicht. Daher sind Einsparungen nicht vergleichbar. Wählen Sie eine passende Option.",
    "Unter den geprüften Varianten war keine günstiger."
  ],
  "fr": [
    "Le carton sélectionné n’entre pas dans ce conteneur. Le coût de transport et le transfert ne sont pas disponibles.",
    "Le carton de référence n’entre pas. Impossible de comparer les économies. Sélectionnez une option réalisable.",
    "Aucune des variantes testées n’est moins coûteuse."
  ],
  "es": [
    "La caja seleccionada no cabe en el contenedor. No es posible calcular el flete ni transferirla.",
    "La caja de referencia no cabe. No se pueden comparar ahorros. Seleccione una opción viable.",
    "Ninguna de las opciones probadas resultó más económica."
  ],
  "pt": [
    "A caixa selecionada não cabe no contêiner. O custo de frete e a transferência não estão disponíveis.",
    "A referência não cabe. Não é possível comparar a economia. Selecione uma opção viável.",
    "Nenhuma das opções testadas teve custo menor."
  ],
  "ja": [
    "選択した箱はこのコンテナに入りません。輸送費の見積もりや転送はできません。",
    "基準の箱が入らないため、削減額は比較できません。積載できる案を選んで確認してください。",
    "検証した案の中に、基準より安いものはありません。"
  ],
  "ko": [
    "선택한 상자가 이 컨테이너에 들어가지 않습니다. 운송비를 계산하거나 전송할 수 없습니다.",
    "기준 상자가 들어가지 않아 절감액을 비교할 수 없습니다. 가능한 안을 선택하세요.",
    "시험한 배치 중 기준보다 저렴한 안이 없습니다."
  ],
  "ar": [
    "الصندوق المحدد لا يتسع في هذه الحاوية. لا يمكن حساب تكلفة الشحن أو إجراء النقل.",
    "الصندوق المرجعي لا يتسع، لذا لا يمكن مقارنة الوفر. اختر خيارًا قابلًا للتحميل.",
    "لم يظهر خيار أقل تكلفة بين الترتيبات التي تم اختبارها."
  ],
  "ru": [
    "Выбранная коробка не помещается в контейнер. Расчёт доставки и перенос недоступны.",
    "Исходная коробка не помещается, поэтому сравнить экономию нельзя. Выберите допустимый вариант.",
    "Среди проверенных вариантов более дешёвых не найдено."
  ],
  "it": [
    "Il cartone selezionato non entra nel container. Il costo di trasporto e il trasferimento non sono disponibili.",
    "Il cartone di riferimento non entra, quindi non è possibile confrontare i risparmi. Seleziona un’opzione fattibile.",
    "Nessuna delle opzioni provate ha costi inferiori."
  ],
  "pl": [
    "Wybrany karton nie mieści się w kontenerze. Nie można obliczyć frachtu ani przesłać danych.",
    "Karton bazowy się nie mieści, więc nie można porównać oszczędności. Wybierz możliwy wariant.",
    "Żaden z przetestowanych wariantów nie był tańszy."
  ],
  "nl": [
    "De gekozen doos past niet in deze container. Vrachtkosten berekenen en overzetten zijn niet mogelijk.",
    "De uitgangsdoos past niet. Besparingen zijn niet vergelijkbaar. Kies een haalbare optie.",
    "De geteste varianten bevatten geen goedkopere optie."
  ]
};

export function PackagingOptimizerStudio() {
  const language=useLanguage();
  const [storageFailed,setStorageFailed]=useState(false);
  const [netL, setNetL] = useState(460);
  const [netW, setNetW] = useState(320);
  const [netH, setNetH] = useState(270);
  const [clearanceMm, setClearanceMm] = useState(10);
  const [wallMm, setWallMm] = useState(4);
  const [curL, setCurL] = useState(500);
  const [curW, setCurW] = useState(360);
  const [curH, setCurH] = useState(310);
  const [weightKg, setWeightKg] = useState(14.5);
  const [annualQty, setAnnualQty] = useState(12000);
  const [containerId, setContainerId] = useState("40hq");
  const [freightPerContainer, setFreightPerContainer] = useState(3500);
  const [boardPricePerM2, setBoardPricePerM2] = useState(0.85);
  const [stepMm, setStepMm] = useState(15);
  const [selectedId, setSelectedId] = useState<string>("baseline");

  const minL = netL + (clearanceMm + wallMm) * 2;
  const minW = netW + (clearanceMm + wallMm) * 2;
  const minH = netH + (clearanceMm + wallMm) * 2;

  const container = useMemo(
    () => CONTAINER_PRESETS.find((c) => c.id === containerId) ?? CONTAINER_PRESETS.find((c) => c.id === "40hq") ?? CONTAINER_PRESETS[0],
    [containerId],
  );

  const candidates = useMemo<CandidateResult[]>(() => {
    const safeCurL = Math.max(minL, curL);
    const safeCurW = Math.max(minW, curW);
    const safeCurH = Math.max(minH, curH);

    const rawSpecs: Array<{ id: string; zh: string; en: string; l: number; w: number; h: number; isBaseline: boolean }> = [
      { id: "baseline", zh: "当前外箱基线", en: "Current Baseline", l: curL, w: curW, h: curH, isBaseline: true },
      { id: "tight-all", zh: "三轴贴合净尺寸上限", en: "Tight Fit All Axes", l: minL, w: minW, h: minH, isBaseline: false },
      { id: "step-l", zh: `长度压缩 -${stepMm}mm`, en: `Length -${stepMm}mm`, l: Math.max(minL, safeCurL - stepMm), w: safeCurW, h: safeCurH, isBaseline: false },
      { id: "step-w", zh: `宽度压缩 -${stepMm}mm`, en: `Width -${stepMm}mm`, l: safeCurL, w: Math.max(minW, safeCurW - stepMm), h: safeCurH, isBaseline: false },
      { id: "step-h", zh: `高度压缩 -${stepMm}mm`, en: `Height -${stepMm}mm`, l: safeCurL, w: safeCurW, h: Math.max(minH, safeCurH - stepMm), isBaseline: false },
      { id: "step-wh", zh: `宽高联合 -${stepMm}mm`, en: `W & H -${stepMm}mm`, l: safeCurL, w: Math.max(minW, safeCurW - stepMm), h: Math.max(minH, safeCurH - stepMm), isBaseline: false },
      { id: "step-lw", zh: `长宽联合 -${stepMm}mm`, en: `L & W -${stepMm}mm`, l: Math.max(minL, safeCurL - stepMm), w: Math.max(minW, safeCurW - stepMm), h: safeCurH, isBaseline: false },
    ];

    // Deduplicate identical (l,w,h) except always keep baseline
    const seen = new Set<string>();
    const unique = rawSpecs.filter((s) => {
      const k = `${s.l}x${s.w}x${s.h}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });

    const evalOne = (spec: (typeof unique)[number]): CandidateResult => {
      const res = pack({
        mode: "single",
        strategy: "practical",
        container,
        clearance: 10,
        products: [
          {
            id: "opt-sku",
            sku: "OPT-CARTON",
            name: "Optimized Carton",
            length: spec.l,
            width: spec.w,
            height: spec.h,
            weight: Math.max(0.1, weightKg),
            quantity: 5000,
            priority: 100,
            rotationPolicy: "upright",
            stackable: true,
            maxStackLayers: 0,
            color: "#0f766e",
          },
        ],
      });
      const meetsMinimum = spec.l >= minL && spec.w >= minW && spec.h >= minH;
      const loaded = meetsMinimum && res.validation.valid && Number.isSafeInteger(res.metrics.loadedCount) ? res.metrics.loadedCount : 0;
      const annualContainers = loaded>0 && Number.isFinite(annualQty) ? Math.ceil(Math.max(1, annualQty) / loaded) : null;
      const annualFreightUsd = annualContainers===null ? null : annualContainers * Math.max(0, freightPerContainer);
      // RSC blank area approximation: (2*(L+W)+40) * (W+H) in m²
      const blankAreaM2 = ((2 * (spec.l + spec.w) + 40) * (spec.w + spec.h)) / 1e6;
      const annualBoardCostUsd = Math.round(blankAreaM2 * Math.max(0, boardPricePerM2) * Math.max(1, annualQty));
      return {
        id: spec.id,
        labelZh: spec.zh,
        labelEn: spec.en,
        length: spec.l,
        width: spec.w,
        height: spec.h,
        dL: Number((spec.l - curL).toFixed(8)),
        dW: Number((spec.w - curW).toFixed(8)),
        dH: Number((spec.h - curH).toFixed(8)),
        loadedPerContainer: loaded,
        volumeUtilPct: loaded > 0 ? Number((res.metrics.volumeUtilization * 100).toFixed(1)) : 0,
        annualContainers,
        annualFreightUsd,
        annualBoardCostUsd,
        totalAnnualCostUsd: annualFreightUsd===null || !Number.isFinite(annualFreightUsd+annualBoardCostUsd) ? null : annualFreightUsd + annualBoardCostUsd,
        savingsVsBaselineUsd: null,
        isBaseline: spec.isBaseline,
      };
    };

    const evaluated = unique.map(evalOne);
    const baseline = evaluated.find((c) => c.isBaseline) ?? evaluated[0];
    return evaluated
      .map((c) => ({ ...c, savingsVsBaselineUsd: baseline.totalAnnualCostUsd===null || c.totalAnnualCostUsd===null ? null : baseline.totalAnnualCostUsd - c.totalAnnualCostUsd }))
      .sort((a, b) => a.isBaseline ? -1 : b.isBaseline ? 1 : (a.totalAnnualCostUsd??Number.MAX_VALUE)-(b.totalAnnualCostUsd??Number.MAX_VALUE));
  }, [minL, minW, minH, curL, curW, curH, stepMm, container, weightKg, annualQty, freightPerContainer, boardPricePerM2]);

  const bestCandidate = candidates.find((c) => !c.isBaseline && c.savingsVsBaselineUsd!==null && c.savingsVsBaselineUsd > 0) ?? null;
  const chosen = candidates.find((c) => c.id === selectedId) ?? candidates[0];
  const [unavailable, baselineUnavailable, noCheaper] = availability[language];
  const savings = bestCandidate?.savingsVsBaselineUsd;
  const shortfall=[minL-curL,minW-curW,minH-curH].map(n=>Number(Math.max(0,n).toFixed(8)));
  const deltaLabel=(c:CandidateResult)=> c.id.startsWith("step-")
    ? [c.dL,c.dW,c.dH].map((n,i)=>n ? "LWH"[i]+" "+(n>0?"+":"")+n.toLocaleString(language,{maximumFractionDigits:8})+" mm" : "").filter(Boolean).join(" · ")
    : tr(c.labelZh,c.labelEn);
  // Keep length × width × height in that order inside an RTL sentence.
  const dimensions = (value: string) => language === "ar" ? `\u2066${value}\u2069` : value;

  return (
    <div data-testid="packaging-optimizer-studio" style={{ display: "grid", gap: 16 }}>
      {/* Engineering Input Grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))",
          gap: 12,
          padding: 14,
          borderRadius: 10,
          background: "var(--bg-subtle)",
          border: "1px solid #e2e8f0",
          fontSize: 12,
        }}
      >
        <div style={{ display: "grid", gap: 6 }}>
          <strong>{tr("1. 产品净尺寸与保护下限 (mm)", "1. Product Net Size & Min Guard (mm)")}</strong>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 5 }}>
            <label>L<input type="number" min={10} value={netL} onChange={(e) => setNetL(Math.max(10, Number(e.target.value) || 10))} style={{ width: "100%", height: 32 }} /></label>
            <label>W<input type="number" min={10} value={netW} onChange={(e) => setNetW(Math.max(10, Number(e.target.value) || 10))} style={{ width: "100%", height: 32 }} /></label>
            <label>H<input type="number" min={10} value={netH} onChange={(e) => setNetH(Math.max(10, Number(e.target.value) || 10))} style={{ width: "100%", height: 32 }} /></label>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5 }}>
            <label>{tr("单侧保护间隙", "Clearance/side")}<input type="number" min={0} value={clearanceMm} onChange={(e) => setClearanceMm(Math.max(0, Number(e.target.value) || 0))} style={{ width: "100%", height: 32 }} /></label>
            <label>{tr("纸板厚", "Board mm")}<input type="number" min={1} value={wallMm} onChange={(e) => setWallMm(Math.max(1, Number(e.target.value) || 1))} style={{ width: "100%", height: 32 }} /></label>
          </div>
          <div style={{ fontSize: 11, color: "#0f766e", fontWeight: 600 }}>
            {tr("硬性可制造下限：{0}", "Hard manufacturable floor: {0}", [dimensions(`${minL} × ${minW} × ${minH} mm`)])}
          </div>
        </div>

        <div style={{ display: "grid", gap: 6 }}>
          <strong>{tr("2. 当前外箱尺寸与步长 (mm)", "2. Current Outer Carton & Step (mm)")}</strong>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 5 }}>
            <label>L<input type="number" min={1} step="any" aria-invalid={curL < minL} value={curL} onChange={(e) => setCurL(Math.max(1, Number(e.target.value) || 1))} style={{ width: "100%", height: 32 }} /></label>
            <label>W<input type="number" min={1} step="any" aria-invalid={curW < minW} value={curW} onChange={(e) => setCurW(Math.max(1, Number(e.target.value) || 1))} style={{ width: "100%", height: 32 }} /></label>
            <label>H<input type="number" min={1} step="any" aria-invalid={curH < minH} value={curH} onChange={(e) => setCurH(Math.max(1, Number(e.target.value) || 1))} style={{ width: "100%", height: 32 }} /></label>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5 }}>
            <label>{tr("单箱毛重 kg", "Gross kg")}<input type="number" step={0.5} min={0.1} value={weightKg} onChange={(e) => setWeightKg(Math.max(0.1, Number(e.target.value) || 0.1))} style={{ width: "100%", height: 32 }} /></label>
            <label>{tr("搜索步长 mm", "Step mm")}<input type="number" min={5} max={100} value={stepMm} onChange={(e) => setStepMm(Math.min(100, Math.max(5, Number(e.target.value) || 5)))} style={{ width: "100%", height: 32 }} /></label>
          </div>
        </div>

        <div style={{ display: "grid", gap: 6 }}>
          <strong>{tr("3. 柜型与年度成本假设", "3. Container & Annual Cost")}</strong>
          <select value={containerId} onChange={(e) => setContainerId(e.target.value)} style={{ height: 32 }}>
            {CONTAINER_PRESETS.filter((c) => ["20gp", "40gp", "40hq", "45hq"].includes(c.id)).map((c) => (
              <option key={c.id} value={c.id}>
                {c.id.toUpperCase()} ({c.length}×{c.width}×{c.height} mm)
              </option>
            ))}
          </select>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 5 }}>
            <label>{tr("年出货箱", "Annual ctns")}<input type="number" min={10} value={annualQty} onChange={(e) => setAnnualQty(Math.max(10, Number(e.target.value) || 10))} style={{ width: "100%", height: 32 }} /></label>
            <label>{tr("单柜运费$", "Freight $")}<input type="number" min={0} value={freightPerContainer} onChange={(e) => setFreightPerContainer(Math.max(0, Number(e.target.value) || 0))} style={{ width: "100%", height: 32 }} /></label>
            <label>{tr("纸板$/m²", "Board $/m²")}<input type="number" step={0.05} min={0} value={boardPricePerM2} onChange={(e) => setBoardPricePerM2(Math.max(0, Number(e.target.value) || 0))} style={{ width: "100%", height: 32 }} /></label>
          </div>
        </div>
      </div>

      {/* Verdict Summary */}
      <div
        style={{
          padding: "10px 14px",
          borderRadius: 10,
          background: bestCandidate ? "#ecfdf5" : "#f8fafc",
          border: bestCandidate ? "1px solid #6ee7b7" : "1px solid #cbd5e1",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
          fontSize: 13,
        }}
      >
        <div>
          {bestCandidate && savings != null ? (
            <>
              <strong>{tr("真实 3D 求解推荐候选", "Recommended 3D-Solved Candidate")}:</strong>{" "}
              <bdi dir="ltr">{bestCandidate.length}×{bestCandidate.width}×{bestCandidate.height} mm</bdi> ·{" "}
              {tr("单柜 {0} 箱 · 预计年省 ${1}", "{0} ctns/container · Est. ${1}/yr saved",
                [bestCandidate.loadedPerContainer, savings.toLocaleString(language)])}
            </>
          ) : (
            <strong>{candidates[0].loadedPerContainer===0 && candidates.some(candidate=>candidate.loadedPerContainer>0) ? baselineUnavailable : chosen.loadedPerContainer>0 ? noCheaper : null}</strong>
          )}
        </div>
        <button
          type="button"
          className="button small primary"
          data-testid="apply-opt-candidate-to-app"
          disabled={chosen.loadedPerContainer<=0}
          aria-describedby={chosen.loadedPerContainer<=0?"optimizer-fit-warning":undefined}
          onClick={() => {
            if (chosen.loadedPerContainer<=0) return;
            const { url, stored } = writeToolTransfer({
              sourceTool: "packaging-size-optimizer",
              containerId,
              length: chosen.length,
              width: chosen.width,
              height: chosen.height,
              weight: Math.max(0.01, weightKg),
              quantity: chosen.loadedPerContainer,
              sku: `OPT-${chosen.id.toUpperCase()}`,
              name: deltaLabel(chosen),
            });
            setStorageFailed(!stored);
            if (stored) window.location.assign(url);
          }}
        >
          {tr("选用 {0} 进入 3D 装柜 →", "Open {0} in 3D Planner →", [dimensions(`${chosen.length}×${chosen.width}×${chosen.height}`)])}
        </button>
      </div>

      {storageFailed&&<p role="alert">{transferWarning("storage",language)}</p>}
      {shortfall.some(Boolean)&&<p role="alert" data-testid="optimizer-baseline-shortfall" style={{color:"var(--status-fail-fg)",background:"var(--status-fail-bg)",padding:10}}>
        {baselineUnavailable} · <bdi dir="ltr">Δ L/W/H = {shortfall.map(n=>n.toLocaleString(language,{maximumFractionDigits:8})).join(" / ")} mm</bdi>
      </p>}
      {chosen.loadedPerContainer<=0 && <p id="optimizer-fit-warning" role="status">{unavailable}</p>}

      {/* Candidate Comparison Table */}
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, fontVariantNumeric: "tabular-nums" }}>
          <thead>
            <tr style={{ background: "#f1f5f9", textAlign: "start" }}>
              <th style={{ padding: "8px 10px" }}>{tr("候选方案", "Candidate")}</th>
              <th style={{ padding: "8px 10px" }}>{tr("外箱 L×W×H (mm)", "Outer mm")}</th>
              <th style={{ padding: "8px 10px" }}>{tr("变化 (mm)", "Delta")}</th>
              <th style={{ padding: "8px 10px" }}>{tr("单柜装量", "Loaded/Ctr")}</th>
              <th style={{ padding: "8px 10px" }}>{tr("容积率", "Vol %")}</th>
              <th style={{ padding: "8px 10px" }}>{tr("年整柜数", "Annual Ctrs")}</th>
              <th style={{ padding: "8px 10px" }}>{tr("年综合成本 (运费+纸板)", "Annual Total")}</th>
              <th style={{ padding: "8px 10px" }}>{tr("相对基线节省", "Savings")}</th>
            </tr>
          </thead>
          <tbody>
            {candidates.map((c) => (
              <tr
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                style={{
                  cursor: "pointer",
                  borderBottom: "1px solid #e2e8f0",
                  background: chosen.id === c.id ? "rgba(15,118,110,0.08)" : "transparent",
                }}
              >
                <td style={{ padding: "8px 10px", fontWeight: c.isBaseline ? 700 : 500 }}>
                  <input type="radio" name="opt-candidate" aria-label={deltaLabel(c)} checked={chosen.id === c.id} onChange={() => setSelectedId(c.id)} style={{ marginInlineEnd: 6 }} />
                  <bdi dir={c.id.startsWith("step-") ? "ltr" : "auto"}>{deltaLabel(c)}</bdi>
                </td>
                <td dir="ltr" style={{ padding: "8px 10px" }}>{c.length}×{c.width}×{c.height}</td>
                <td dir="ltr" style={{ padding: "8px 10px" }}>{c.dL}/{c.dW}/{c.dH}</td>
                <td style={{ padding: "8px 10px", fontWeight: 700 }}>{c.loadedPerContainer}</td>
                <td style={{ padding: "8px 10px" }}>{c.volumeUtilPct}%</td>
                <td style={{ padding: "8px 10px" }}>{c.annualContainers??"—"}</td>
                <td style={{ padding: "8px 10px" }}>{c.totalAnnualCostUsd===null ? "—" : "$"+c.totalAnnualCostUsd.toLocaleString(language)}</td>
                <td style={{ padding: "8px 10px", fontWeight: 700, color: (c.savingsVsBaselineUsd??0) > 0 ? "#047857" : "#475569" }}>
                  <bdi dir="ltr">{c.isBaseline || c.savingsVsBaselineUsd===null ? "—" : c.savingsVsBaselineUsd > 0 ? `+$${c.savingsVsBaselineUsd.toLocaleString(language)}` : `$${c.savingsVsBaselineUsd.toLocaleString(language)}`}</bdi>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
