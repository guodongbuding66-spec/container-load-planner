"use client";
import { scenePointerEvents } from "./scene-pointer-events";
import { useEffect, useMemo, useState } from "react";
import {transferWarning} from "../lib/packing/transfer-notice";
import { writeToolTransfer } from "../lib/packing/tool-transfer";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Path, Shape } from "three";
import {
  analyzeDielineTopology,
  buildDielineDxf,
  buildDielineSvg,
  computeFefcoDieline,
  type FefcoStyle,
} from "../lib/packing/fefco-dieline";
import {
  CartonBoxDesign,
  CartonCodes,
  CartonDomain,
  createArtworkFromMm,
  buildCartonFoldTopology,
  evaluateFoldedCarton3D,
  exportCartonProofPdf,
} from "../lib/carton-studio";
import { tr, useLanguage } from "./language";
import { translateUi } from "../lib/packing/translate-ui";
import { proofText, proofFailure } from "../lib/carton-studio/proof-text";
import { useWebGLSupport } from "./use-webgl-support";
import { NumericInput } from "./numeric-input";

type StudioBoxType = FefcoStyle | "US_SIDE_SEAL";

const boardNames: Record<string, string> = {
  E_FLUTE_WHITE: "E-flute white corrugated",
  B_FLUTE_KRAFT: "B-flute kraft corrugated",
  WHITE_CARD_350: "350 gsm white paperboard",
  KRAFT_BOARD_350: "350 gsm kraft paperboard",
};
const layerNames: Record<string, [string, string]> = {
  cut: ["裁切线", "Cut line"],
  crease: ["压痕线", "Crease line"],
  bleed: ["出血", "Bleed"],
  safe: ["安全区", "Safe zone"],
  dimension: ["尺寸标注", "Dimension line"],
};

function FoldingCarton3D({
  boxType,
  lengthMm,
  widthMm,
  heightMm,
  thicknessMm,
  slotWidthMm,
  foldPct,
  color,
}: {
  boxType: StudioBoxType;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  slotWidthMm: number;
  foldPct: number;
  color: string;
}) {
  // CF-224: Single unified parametric topology shared with 2D die-line (exact mm dimensions & physical board thickness)
  const topology = useMemo(
    () =>
      buildCartonFoldTopology({
        boxType,
        lengthMm,
        widthMm,
        heightMm,
        thicknessMm,
        slotWidthMm,
      }),
    [boxType, lengthMm, widthMm, heightMm, thicknessMm, slotWidthMm],
  );
  const evaluated = useMemo(() => evaluateFoldedCarton3D(topology, foldPct), [topology, foldPct]);

  const maxSpanMm = Math.max(
    topology.flatBoundsMm.widthMm,
    topology.flatBoundsMm.heightMm,
    lengthMm,
    widthMm,
    heightMm,
    1,
  );
  const scale = 2.4 / maxSpanMm;
  const t = Math.max(1e-4, topology.thicknessMm * scale);

  const cutPanels = useMemo(() => {
    const outline = (path: Path, x: number, y: number, w: number, h: number) => {
      path.moveTo(x, y);
      path.lineTo(x + w, y);
      path.lineTo(x + w, y + h);
      path.lineTo(x, y + h);
      path.closePath();
    };
    return new Map(topology.panels.filter(panel => panel.slots?.length).map(panel => {
      const shape = new Shape();
      outline(shape, -panel.widthMm * scale / 2, -panel.heightMm * scale / 2, panel.widthMm * scale, panel.heightMm * scale);
      for (const slot of panel.slots ?? []) {
        const hole = new Path();
        outline(hole, (slot.uMm - slot.widthMm / 2) * scale, (slot.vMm - slot.heightMm / 2) * scale, slot.widthMm * scale, slot.heightMm * scale);
        shape.holes.push(hole);
      }
      return [panel.id, shape] as const;
    }));
  }, [topology, scale]);
  const extrusion = useMemo(() => ({ depth: t, bevelEnabled: false }), [t]);

  // Center the evaluated panels around origin so OrbitControls frames cleanly at all fold angles
  const bounds = useMemo(() => {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of evaluated.panels) {
      for (const [cx, cy, cz] of p.cornersMm) {
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        if (cz < minZ) minZ = cz;
        if (cz > maxZ) maxZ = cz;
      }
    }
    return {
      cx: Number.isFinite(minX) ? (minX + maxX) / 2 : 0,
      cy: Number.isFinite(minY) ? (minY + maxY) / 2 : 0,
      cz: Number.isFinite(minZ) ? (minZ + maxZ) / 2 : 0,
    };
  }, [evaluated]);

  const roughnessForRole = (role: string) =>
    role === "base" ? 0.84 : role === "wall" ? 0.78 : role === "lid" || role === "tuck" ? 0.72 : 0.76;

  return (
    <group position={[-bounds.cx * scale, -bounds.cy * scale, -bounds.cz * scale]}>
      {evaluated.panels.map((panel) => {
        const cutShape = cutPanels.get(panel.id);
        return (
          <group
            key={panel.id}
            position={[panel.centerMm[0] * scale, panel.centerMm[1] * scale, panel.centerMm[2] * scale]}
            rotation={panel.rotationRad}
          >
            <mesh receiveShadow castShadow
              position={cutShape ? [0, t / 2, 0] : undefined}
              rotation={cutShape ? [Math.PI / 2, 0, 0] : undefined}>
              {cutShape
                ? <extrudeGeometry args={[cutShape, extrusion]} />
                : <boxGeometry args={[panel.widthMm * scale, t, panel.heightMm * scale]} />}
              <meshStandardMaterial color={color} roughness={roughnessForRole(panel.role)} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CartonDesignStudio({
  initialL = 500,
  initialW = 350,
  initialH = 300,
}: {
  initialL?: number;
  initialW?: number;
  initialH?: number;
}) {
  const language = useLanguage();
  const [storageFailed,setStorageFailed]=useState(false);
  const webglSupported = useWebGLSupport();

  const [boxType, setBoxType] = useState<StudioBoxType>("0201");
  const [lengthMm, setLengthMm] = useState(initialL);
  const [widthMm, setWidthMm] = useState(initialW);
  const [heightMm, setHeightMm] = useState(initialH);
  const [materialId, setMaterialId] = useState<string>("B_FLUTE_KRAFT");
  const [thicknessMm, setThicknessMm] = useState(() => CartonBoxDesign.MATERIALS.find(m=>m.id==="B_FLUTE_KRAFT")!.nominalThicknessMm);
  const [invalidFields,setInvalidFields]=useState<Record<string,boolean>>({});
  const hasInvalidFields=Object.values(invalidFields).some(Boolean);
  const numberField=(id:string,label:string,value:number,onValueChange:(value:number)=>void,min:number,max:number)=>
    <NumericInput key={id==="thickness"?`${id}-${materialId}`:id} ariaLabel={label} value={value} onValueChange={onValueChange} min={min} max={max} showError className="carton-numeric-input"
      onValidityChange={valid=>setInvalidFields(fields=>({...fields,[id]:!valid}))}/>;
  const [slotWidthMm, setSlotWidthMm] = useState(5.0);
  const [bleedMm, setBleedMm] = useState(3.0);
  const [safeMarginMm, setSafeMarginMm] = useState(18);
  const [showBleed, setShowBleed] = useState(true);
  const [showSafe, setShowSafe] = useState(true);
  const [foldPct, setFoldPct] = useState(88);
  const [folding,setFolding] = useState(false);
  useEffect(()=>{
    if(!folding)return;
    let frame = 0;
    const start=performance.now();
    const animate=(now:number)=>{
      const percent=Math.min(100,Math.round((now-start)/18));
      setFoldPct(percent);
      if(percent<100)frame=requestAnimationFrame(animate);
      else setFolding(false);
    };
    frame=requestAnimationFrame(animate);
    return ()=>cancelAnimationFrame(frame);
  },[folding]);
  const [sku, setSku] = useState("CF-BOX-001");
  const [barcode, setBarcode] = useState("10012345678902");
  const [ectKNm, setEctKNm] = useState(5.6);

  const selectedMat = useMemo(
    () => CartonBoxDesign.MATERIALS.find((m) => m.id === materialId) ?? CartonBoxDesign.MATERIALS[1],
    [materialId],
  );

  // Migrated Carton Artwork Studio v2.0.0 model
  const casArtwork = useMemo(
    () =>
      createArtworkFromMm({
        lengthMm,
        widthMm,
        heightMm,
        boxType,
        materialId,
        paperThicknessMm: thicknessMm,
        bleedMm,
        safeMarginMm,
        sku,
        barcode,
      }),
    [lengthMm, widthMm, heightMm, boxType, materialId, thicknessMm, bleedMm, safeMarginMm, sku, barcode],
  );

  const casMetrics = useMemo(() => CartonBoxDesign.metrics(casArtwork), [casArtwork]);
  const casSvg = useMemo(
    () => {
      const label = (zh: string, en: string) => translateUi(zh, language, en);
      return CartonBoxDesign.structureSvg(casArtwork, {
        showBleed,
        showSafe,
        showPanels: true,
        showDimensions: true,
        labels: {
          TOP_BAND: label("上边带", "Top band"),
          BOTTOM_FACE: label("底面", "Bottom panel"),
          MIDDLE_BAND: label("中间带", "Middle band"),
          TOP_FACE: label("顶面", "Top panel"),
          CLOSING_TAB: label("封口舌", "Closing tab"),
          SIDE_LEFT_BOTTOM: label("左下侧", "Lower left"),
          SIDE_RIGHT_BOTTOM: label("右下侧", "Lower right"),
          SIDE_LEFT_TOP: label("左上侧", "Upper left"),
          SIDE_RIGHT_TOP: label("右上侧", "Upper right"),
          style: label("美线侧封箱", "US Side-Seal"),
          material: label(selectedMat.label, boardNames[selectedMat.id]),
          bleed: label("出血", "Bleed"),
          preview: label("技术预览 · 采用美线侧封箱几何模型", "Technical preview · US side-seal geometry"),
          title: label("刀模展开", "Dieline"),
        },
      });
    },
    [casArtwork, showBleed, showSafe, language, selectedMat],
  );
  const casPreflight = useMemo(() => {
    try {
      return CartonDomain.runPreflight(casArtwork);
    } catch {
      return [];
    }
  }, [casArtwork]);

  // FEFCO 0201 / 0203 / 0427 topological dieline
  const fefcoResult = useMemo(() => {
    if (boxType === "US_SIDE_SEAL") return null;
    try {
      const dieline = computeFefcoDieline({
        style: boxType,
        innerL: lengthMm,
        innerW: widthMm,
        innerH: heightMm,
        caliperMm: thicknessMm,
        slotWidthMm,
      });
      const topology = analyzeDielineTopology(dieline.segments);
      const svg = buildDielineSvg(dieline).replace(" Dieline (", () => ` ${translateUi("刀模展开", language, "Dieline")} (`);
      const dxf = buildDielineDxf(dieline);
      return { dieline, topology, svg, dxf, error: null as string | null };
    } catch {
      return { dieline: null, topology: null, svg: "", dxf: "", error: proofFailure(language, boxType, lengthMm, widthMm, heightMm, thicknessMm, slotWidthMm) };
    }
  }, [boxType, lengthMm, widthMm, heightMm, thicknessMm, slotWidthMm, language]);

  // McKee BCT estimate (clearly labeled as estimate, never certification - CF-183)
  const bctEstimateKgf = useMemo(() => {
    const perimeterMm = 2 * (lengthMm + widthMm);
    if (perimeterMm <= 0 || thicknessMm <= 0 || ectKNm <= 0) return 0;
    const bctN = 5.87 * ectKNm * Math.sqrt(thicknessMm * perimeterMm);
    return Number((bctN / 9.80665).toFixed(1));
  }, [lengthMm, widthMm, thicknessMm, ectKNm]);

  // Barcode preview using migrated CartonCodes (ITF-14 or Code 128-B)
  const barcodePreviewSvg = useMemo(() => {
    try {
      const out = /^\d{13,14}$/.test(barcode.trim())
        ? CartonCodes.itf14Svg(barcode.trim(), { widthMm: 76, heightMm: 24, fontSizeMm: 3.4 })
        : CartonCodes.code128Svg(barcode.trim() || sku, { widthMm: 76, heightMm: 24, fontSizeMm: 3.4 });
      return typeof out === "string" ? out : (out?.svg ?? "");
    } catch {
      return "";
    }
  }, [barcode, sku]);

  const boardColor = materialId.includes("WHITE") ? "#f1f5f9" : "#c89f72";
  const paperLabels = proofText(language);
  const exportName = (suffix: string) => {
    const style = boxType === "US_SIDE_SEAL" ? tr("美线侧封箱", "US Side-Seal") : boxType;
    return `${sku}-${style}-${paperLabels.dieline}${suffix}`.replace(/[<>:"/\\|?*]/g, "_");
  };

  const handleExportSvg = () => {
    const svgText = boxType === "US_SIDE_SEAL" ? casSvg : fefcoResult?.svg ?? "";
    if (!svgText) return;
    downloadBlob(new Blob([svgText], { type: "image/svg+xml;charset=utf-8" }), exportName(".svg"));
  };

  const handleExportDxf = () => {
    if (!fefcoResult?.dxf) return;
    downloadBlob(new Blob([fefcoResult.dxf], { type: "application/dxf;charset=utf-8" }), exportName(".dxf"));
  };

  const handleExportProofPdf = () => {
    try {
      if (boxType !== "US_SIDE_SEAL" && !fefcoResult?.dieline) {
        alert(fefcoResult?.error || proofFailure(language));
        return;
      }
      const bytes: Uint8Array = exportCartonProofPdf(casArtwork, "proof", boxType === "US_SIDE_SEAL" ? null : fefcoResult?.dieline, paperLabels);
      downloadBlob(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }), exportName(`-${paperLabels.warning}-1_1mm.pdf`));
    } catch {
      alert(proofFailure(language));
    }
  };

  const handleTransferToPlanner = () => {
    const outerL = boxType !== "US_SIDE_SEAL" && fefcoResult?.dieline ? fefcoResult.dieline.outerL : lengthMm;
    const outerW = boxType !== "US_SIDE_SEAL" && fefcoResult?.dieline ? fefcoResult.dieline.outerW : widthMm;
    const outerH = boxType !== "US_SIDE_SEAL" && fefcoResult?.dieline ? fefcoResult.dieline.outerH : heightMm;
    const estimatedWeightKg = Math.max(0.5, Number((((outerL * outerW * outerH) / 1e9) * 180).toFixed(2)));
    const { url, stored } = writeToolTransfer({
      sourceTool: "carton-box-designer",
      containerId: "40hq",
      length: outerL,
      width: outerW,
      height: outerH,
      weight: estimatedWeightKg,
      quantity: 120,
      sku: sku.trim() || "CF-BOX-001",
      name: `${sku.trim() || "CF-BOX-001"} (${boxType})`,
      boxType,
    });
    setStorageFailed(!stored);
    if (stored) window.location.assign(url);
  };

  return (
    <div data-testid="carton-design-studio" className="carton-design-studio">
      {/* Top Studio Toolbar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
          padding: "10px 14px",
          borderRadius: 10,
          background: "#f8fafc",
          border: "1px solid #e2e8f0",
        }}
      >
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          {(
            [
              ["0201", "FEFCO 0201 标准开槽箱", "FEFCO 0201 RSC"],
              ["0203", "FEFCO 0203 全搭盖箱", "FEFCO 0203 FOL"],
              ["0427", "FEFCO 0427 飞机扣盖盒", "FEFCO 0427 Mailer"],
              ["US_SIDE_SEAL", "美线侧封箱", "US Side-Seal"],
            ] as [StudioBoxType, string, string][]
          ).map(([code, zh, en]) => (
            <button
              key={code}
              type="button"
              data-testid={`box-type-${code}`}
              className={`button small ${boxType === code ? "primary" : "ghost"}`}
              aria-pressed={boxType === code}
              onClick={() => {setFolding(false);setBoxType(code);}}
            >
              {tr(zh, en)}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button type="button" className="button small" data-testid="export-dieline-svg" disabled={hasInvalidFields||(boxType!=="US_SIDE_SEAL"&&!fefcoResult?.svg)} onClick={handleExportSvg}>
            {tr("导出 SVG 刀模", "Export SVG")}
          </button>
          {boxType !== "US_SIDE_SEAL" && (
            <button type="button" className="button small" data-testid="export-dieline-dxf" disabled={hasInvalidFields||!fefcoResult?.dxf} onClick={handleExportDxf}>
              {tr("导出 CAD DXF", "Export DXF")}
            </button>
          )}
          <button
            type="button"
            className="button small"
            data-testid="export-proof-pdf"
            disabled={hasInvalidFields||(boxType !== "US_SIDE_SEAL" && !fefcoResult?.dieline)}
            onClick={handleExportProofPdf}
          >
            {tr("导出 1:1 毫米校样 PDF", "Export 1:1 mm Proof PDF")}
          </button>
          <button
            type="button"
            className="button small primary"
            data-testid="import-carton-to-app"
            disabled={hasInvalidFields||(boxType!=="US_SIDE_SEAL"&&!fefcoResult?.dieline)}
            onClick={handleTransferToPlanner}
          >
            {tr("带参数进入 3D 装柜 →", "Open in 3D Planner →")}
          </button>
        </div>
      </div>

      {storageFailed&&<p role="alert">{transferWarning("storage",language)}</p>}
      {hasInvalidFields&&<p className="carton-input-error" role="status">{tr("请修正标红的数值，预览保留上次有效尺寸。", "Correct the highlighted values. The preview retains the last valid dimensions.")}</p>}
      <div className="carton-studio-grid">
        {/* Left: Box Dimensions, Material & Engineering Specs */}
        <div
          style={{
            display: "grid",
            gap: 10,
            padding: 12,
            borderRadius: 10,
            border: "1px solid #e2e8f0",
            background: "#ffffff",
            fontSize: 12,
          }}
        >
          <strong style={{ fontSize: 13 }}>{tr("尺寸与瓦楞板参数 (mm)", "Dimensions & Board Spec (mm)")}</strong>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>
            <label style={{ display: "grid", gap: 3 }}>
              <span>{tr("内长 L", "L")}</span>
              {numberField("length",tr("内长 L","Inner length L"),lengthMm,setLengthMm,20,2500)}
            </label>
            <label style={{ display: "grid", gap: 3 }}>
              <span>{tr("内宽 W", "W")}</span>
              {numberField("width",tr("内宽 W","Inner width W"),widthMm,setWidthMm,20,2500)}
            </label>
            <label style={{ display: "grid", gap: 3 }}>
              <span>{tr("内高 H", "H")}</span>
              {numberField("height",tr("内高 H","Inner height H"),heightMm,setHeightMm,20,2500)}
            </label>
          </div>

          <label style={{ display: "grid", gap: 3 }}>
            <span id="carton-board-label">{tr("纸板材质与标称厚度", "Board material and nominal thickness")}</span>
            <select
              value={materialId}
              aria-labelledby="carton-board-label"
              aria-describedby="carton-board-summary"
              onChange={(e) => {
                const nextId = e.target.value;
                setMaterialId(nextId);
                const mat = CartonBoxDesign.MATERIALS.find((m) => m.id === nextId);
                if (mat) setThicknessMm(mat.nominalThicknessMm);
                setInvalidFields(fields=>({...fields,thickness:false}));
              }}
              style={{ width: "100%", minWidth: 0, boxSizing: "border-box", height: 32, padding: "0 6px", border: "1px solid #cbd5e1", borderRadius: 6 }}
            >
              {CartonBoxDesign.MATERIALS.map((m) => (
                <option key={m.id} value={m.id}>
                  {tr(m.label, boardNames[m.id])} ({m.nominalThicknessMm} mm)
                </option>
              ))}
            </select>
            <small id="carton-board-summary" style={{ minWidth: 0, overflowWrap: "anywhere", lineHeight: 1.4, color: "#475569" }}>
              {tr(selectedMat.label, boardNames[selectedMat.id])} · <bdi dir="ltr">{selectedMat.nominalThicknessMm} mm</bdi>
            </small>
          </label>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            <label style={{ display: "grid", gap: 3 }}>
              <span>{tr("纸厚 mm", "Thickness")}</span>
              {numberField("thickness",tr("纸厚 mm","Board thickness mm"),thicknessMm,setThicknessMm,0.3,15)}
            </label>
            <label style={{ display: "grid", gap: 3 }}>
              <span>{tr("开槽宽 mm", "Slot mm")}</span>
              {numberField("slot",tr("开槽宽 mm","Slot width mm"),slotWidthMm,setSlotWidthMm,1,20)}
            </label>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            <label style={{ display: "grid", gap: 3 }}>
              <span>{tr("出血 mm", "Bleed")}</span>
              {numberField("bleed",tr("出血 mm","Bleed mm"),bleedMm,setBleedMm,0,15)}
            </label>
            <label style={{ display: "grid", gap: 3 }}>
              <span>{tr("安全边距 mm", "Safe margin")}</span>
              {numberField("safe",tr("安全边距 mm","Safe margin mm"),safeMarginMm,setSafeMarginMm,0,60)}
            </label>
          </div>

          <div style={{ display: "flex", gap: 10 }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <input type="checkbox" checked={showBleed} onChange={(e) => setShowBleed(e.target.checked)} />
              {tr("显示出血线", "Bleed")}
            </label>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <input type="checkbox" checked={showSafe} onChange={(e) => setShowSafe(e.target.checked)} />
              {tr("显示安全区", "Safe zone")}
            </label>
          </div>

          <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: 8, display: "grid", gap: 6 }}>
            <label style={{ display: "grid", gap: 3 }}>
              <span>SKU / {tr("条码 (Code128 / ITF-14)", "Barcode")}</span>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1.3fr", gap: 5 }}>
                <input type="text" aria-label="SKU" value={sku} onChange={(e) => setSku(e.target.value)} style={{ width: "100%", minWidth: 0, boxSizing: "border-box", height: 30, padding: "0 6px", border: "1px solid #cbd5e1", borderRadius: 6 }} />
                <input type="text" aria-label={tr("条码内容","Barcode content")} aria-invalid={!barcodePreviewSvg} value={barcode} onChange={(e) => setBarcode(e.target.value)} style={{ width: "100%", minWidth: 0, boxSizing: "border-box", height: 30, padding: "0 6px", border: "1px solid #cbd5e1", borderRadius: 6 }} />
              </div>
            </label>
            {barcodePreviewSvg && (
              <div
                data-testid="carton-barcode-preview"
                className="v7-svg-fit" style={{ padding: 6, borderRadius: 6, border: "1px solid #e2e8f0", background: "#ffffff", overflow: "hidden" }}
                dangerouslySetInnerHTML={{ __html: barcodePreviewSvg.replace(/<svg\b/, '<svg style="width:100%;height:auto;max-height:56px;display:block"') }}
              />
            )}
            {!barcodePreviewSvg&&<p className="numeric-error" role="alert">{tr("条码内容无效。Code 128-B 使用可打印英文字符；ITF-14 需要正确校验位。", "Invalid barcode. Use printable ASCII for Code 128-B or a valid ITF-14 check digit.")}</p>}
          </div>

          {/* Engineering Metrics & McKee BCT (Honest Estimate) */}
          <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: 8, display: "grid", gap: 4, fontVariantNumeric: "tabular-nums" }}>
            <div>
              {tr("刀模展开", "Dieline")}:{" "}
              <strong dir="ltr">
                {boxType === "US_SIDE_SEAL"
                  ? `${Math.round(casMetrics.dielineWidthMm)} × ${Math.round(casMetrics.dielineHeightMm)} mm`
                  : fefcoResult?.dieline
                    ? `${Math.round(fefcoResult.dieline.blankWidthMm)} × ${Math.round(fefcoResult.dieline.blankHeightMm)} mm`
                    : "—"}
              </strong>
            </div>
            <div>
              {tr("用料面积", "Sheet Area")}:{" "}
              <strong dir="ltr">
                {boxType === "US_SIDE_SEAL"
                  ? `${casMetrics.sheetAreaM2.toFixed(3)} m²`
                  : fefcoResult?.dieline
                    ? `${fefcoResult.dieline.blankAreaM2.toFixed(3)} m²`
                    : "—"}
              </strong>
            </div>
            <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
              <span>ECT (kN/m)</span>
              {numberField("ect",tr("ECT (kN/m)","ECT (kN/m)"),ectKNm,setEctKNm,1,25)}
            </label>
            <div>
              {tr("McKee 估算空箱抗压", "Est. McKee BCT")}: <strong>{bctEstimateKgf} kgf</strong>
            </div>
            <div style={{ fontSize: 11, color: "#64748b" }}>
              {tr("注：BCT 为理论估算，实际生产请以实验室空箱抗压实测为准。", "Note: Theoretical estimate only; verify with physical lab compression tests.")}
            </div>
          </div>
        </div>

        <div className="carton-preview-stack">
        {/* 2D Physical Millimeter Dieline Canvas + Topology Check */}
        <div
          style={{
            display: "grid",
            gap: 8,
            padding: 12,
            borderRadius: 10,
            border: "1px solid #e2e8f0",
            background: "#ffffff",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
            <strong style={{ fontSize: 13 }}>
              {tr("2D 物理毫米刀模画布", "2D Millimeter Dieline Canvas")} · {boxType === "US_SIDE_SEAL" ? tr("美线侧封箱", "US Side-Seal") : boxType}
            </strong>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, fontSize: 11 }}>
              {CartonBoxDesign.layerLegend().map((l) => (
                <span key={l.id} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <i style={{ width: 10, height: 3, background: l.color, display: "inline-block" }} />
                  {layerNames[l.id] ? tr(...layerNames[l.id]) : l.id}
                </span>
              ))}
            </div>
          </div>

          {fefcoResult?.error ? (
            <div role="alert" style={{ padding: 12, borderRadius: 8, background: "#fef2f2", color: "#991b1b", fontSize: 12 }}>
              {fefcoResult.error}
            </div>
          ) : (
            <div
              data-testid="dieline-svg-canvas"
              className="v7-svg-fit"
              style={{
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                background: "#fcfcfd",
                padding: 8,
                minHeight: 320,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
              }}
              dangerouslySetInnerHTML={{
                __html: (boxType === "US_SIDE_SEAL" ? casSvg : fefcoResult?.svg ?? "").replace(/<svg\b/, '<svg style="width:100%;height:auto;max-height:360px;display:block"'),
              }}
            />
          )}

          {/* Topological & Preflight Integrity Status */}
          <div
            data-testid="dieline-topology-status"
            style={{
              padding: "8px 10px",
              borderRadius: 8,
              background: "#f0fdf4",
              border: "1px solid #bbf7d0",
              fontSize: 12,
              display: "flex",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 6,
            }}
          >
            {boxType === "US_SIDE_SEAL" ? (
              <>
                <span>
                  {tr("刀模几何与印前检查", "Dieline geometry and preflight")}:{" "}
                  <strong>{tr(selectedMat.label, boardNames[selectedMat.id])}</strong>
                </span>
                <span>
                  {tr("检查项", "Checks")}: <strong>{Array.isArray(casPreflight) ? casPreflight.length : 0}</strong>
                </span>
              </>
            ) : fefcoResult?.topology ? (
              <>
                <span>
                  {tr("刀模拓扑校验", "Dieline Topology")}:{" "}
                  <strong>
                    {fefcoResult.topology.oddDegreeCutVertices === 0 && fefcoResult.topology.creaseOnCutOverlaps === 0
                      ? tr("通过（0 奇度切线顶点 · 0 压痕重叠 · 闭合外轮廓）", "PASS (0 odd-degree vertices · 0 crease overlaps · closed contour)")
                      : tr("存在拓扑异常", "Topology issue detected")}
                  </strong>
                </span>
                <span>
                  {tr("闭合环", "Closed loops")}: <strong>{fefcoResult.topology.closedCutContours ? tr("全部闭合", "Closed") : tr("未闭合", "Open contour")}</strong>
                </span>
              </>
            ) : null}
          </div>
        </div>

        {/* Right: Real 3D Folding Carton Preview */}
        <div
          style={{
            display: "grid",
            gap: 8,
            padding: 12,
            borderRadius: 10,
            border: "1px solid #e2e8f0",
            background: "#ffffff",
          }}
        >
          <div className="carton-fold-toolbar">
            <strong style={{ fontSize: 13 }}>{tr("实时 3D 折叠预览", "Live 3D Folding Preview")}</strong>
            <div>
              <button type="button" className="button small" onClick={()=>{if(!folding)setFoldPct(0);setFolding(value=>!value);}}>{folding?tr("停止演示","Stop fold demo"):tr("播放折叠","Play folding")}</button>
              <output>{foldPct}%</output>
            </div>
          </div>

          <input
            type="range"
            aria-label={tr("纸箱折叠进度", "Carton fold progress")}
            min={0}
            max={100}
            value={foldPct}
            onChange={(e) => {setFolding(false);setFoldPct(Number(e.target.value));}}
          />

          <div
            data-testid="carton-3d-fold-viewport"
            style={{
              height: 280,
              borderRadius: 8,
              overflow: "hidden",
              background: "#edf4f6",
              border: "1px solid #d1e0e5",
            }}
          >
            {fefcoResult?.error ? (
              <div style={{ padding: 16, color: "#991b1b", overflowWrap: "anywhere" }}>{fefcoResult.error}</div>
            ) : webglSupported === true ? (
              <Canvas events={scenePointerEvents} camera={{ position: [2.8, 2.2, 2.8], fov: 36 }}>
                <ambientLight intensity={0.78} />
                <directionalLight position={[4, 6, 4]} intensity={1.0} />
                <directionalLight position={[-4, 3, -3]} intensity={0.4} />
                <FoldingCarton3D
                  boxType={boxType}
                  lengthMm={lengthMm}
                  widthMm={widthMm}
                  heightMm={heightMm}
                  thicknessMm={thicknessMm}
                  slotWidthMm={slotWidthMm}
                  foldPct={foldPct}
                  color={boardColor}
                />
                <OrbitControls makeDefault />
              </Canvas>
            ) : (
              <div style={{ color: "#334155", padding: 16, fontSize: 12 }}>
                {tr("当前环境无 WebGL，已保留完整 2D 物理毫米刀模与折叠参数。", "WebGL unavailable; 2D physical millimeter dieline remains active.")}
              </div>
            )}
          </div>

          <div style={{ fontSize: 11, color: "#475569", lineHeight: 1.5 }}>
            {tr(
              "选择盒型和纸板后调整实际厚度，核对展开图、折叠方向和条码。打印 1:1 PDF 时请选择「实际大小」，关闭适合页面缩放。",
              "Choose a box and board, then enter the actual caliper. Check the dieline, folding direction and barcode. Print the 1:1 PDF at actual size with page fitting disabled.",
            )}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}
