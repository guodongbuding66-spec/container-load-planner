"use client";
import { useEffect, useRef, useState } from "react";
import { NumericInput } from "./numeric-input";
import { tr, useLanguage } from "./language";
import {
  MAX_SITE_EXCLUSIONS,
  parseSiteExclusions,
  siteExcludedVolume,
  type SiteExclusion,
} from "../lib/packing/site-exclusions";
import type { ContainerSpec } from "../lib/packing/types";

const axes = ["x", "y", "z", "dx", "dy", "dz"] as const;
type ViewPlane = "iso" | "top" | "side" | "front";

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function snap(v: number, step: number): number {
  return step > 0 ? Math.round(v / step) * step : Math.round(v);
}

export function SiteExclusionSettings({
  container,
  clearance,
  only = false,
  invalid = false,
  resetToken,
  onChange,
  onValidityChange,
}: {
  container: ContainerSpec;
  clearance: number;
  only?: boolean;
  invalid?: boolean;
  resetToken?: number;
  onChange: (v: ContainerSpec) => void;
  onValidityChange: (key: string, valid: boolean) => void;
}) {
  useLanguage();
  const zones = (container.exclusions ?? []).filter((z) => !z.accessory);
  const [selectedId, setSelectedId] = useState<string | null>(zones[0]?.id ?? null);
  const [view, setView] = useState<ViewPlane>("top");
  const [snapStep, setSnapStep] = useState<number>(50);
  const [history, setHistory] = useState<SiteExclusion[][]>([]);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{
    id: string;
    mode: "move" | "resize";
    startClientX: number;
    startClientY: number;
    orig: SiteExclusion;
  } | null>(null);

  let error = "";
  let reserved = 0;
  try {
    parseSiteExclusions(zones, container);
    reserved = siteExcludedVolume(container, clearance);
    if (
      zones.length &&
      reserved >=
        (container.length - 2 * clearance) *
          (container.width - 2 * clearance) *
          (container.height - clearance) -
          0.0001
    ) {
      error = tr("区域已占满有效空间。", "Regions occupy the entire usable space.");
    }
  } catch {
    error = tr("请检查区域名称、正尺寸和柜内位置。", "Check region names, positive sizes and interior bounds.");
  }
  if (zones.length && only) {
    error = tr(
      "只打托没有柜内坐标，请切换到装柜工作流或清除柜内区域。",
      "Pallet-only work has no vehicle coordinates. Choose a loading workflow or clear the site regions.",
    );
  }

  useEffect(() => {
    onValidityChange("site-exclusions-config", !error);
    return () => onValidityChange("site-exclusions-config", true);
  }, [error, onValidityChange]);

  const activeId = zones.some((z) => z.id === selectedId) ? selectedId : zones[0]?.id ?? null;

  const commit = (next: SiteExclusion[], pushUndo = true) => {
    if (pushUndo) {
      setHistory((h) => [...h.slice(-19), zones]);
    }
    onChange({
      ...container,
      exclusions: [...next, ...(container.exclusions?.filter((z) => z.accessory) ?? [])],
    });
  };

  const undo = () => {
    const prev = history.at(-1);
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    commit(prev, false);
  };

  const addPreset = (preset: "door" | "corner" | "wheel" | "sidewall" | "custom") => {
    if ((container.exclusions?.length ?? 0) >= MAX_SITE_EXCLUSIONS) return;
    const L = Math.max(100, container.length);
    const W = Math.max(100, container.width);
    const H = Math.max(100, container.height);
    const id = `r-${Date.now().toString(36)}-${zones.length}`;
    let zone: SiteExclusion;
    if (preset === "door") {
      const dx = Math.min(300, Math.round(L * 0.08));
      zone = {
        id,
        name: tr("门口操作预留区", "Door Reserve"),
        kind: "reserved",
        x: Math.max(0, L - dx),
        y: 0,
        z: 0,
        dx,
        dy: W,
        dz: H,
      };
    } else if (preset === "corner") {
      zone = {
        id,
        name: tr("左前角柱障碍", "Front-Left Corner Post"),
        kind: "obstacle",
        x: 0,
        y: 0,
        z: 0,
        dx: Math.min(200, Math.round(L * 0.06)),
        dy: Math.min(200, Math.round(W * 0.1)),
        dz: H,
      };
    } else if (preset === "wheel") {
      zone = {
        id,
        name: tr("轮包凸起", "Wheel Well"),
        kind: "obstacle",
        x: Math.round(L * 0.55),
        y: 0,
        z: 0,
        dx: Math.min(900, Math.round(L * 0.16)),
        dy: Math.min(320, Math.round(W * 0.15)),
        dz: Math.min(360, Math.round(H * 0.18)),
      };
    } else if (preset === "sidewall") {
      zone = {
        id,
        name: tr("侧壁通风/检修通道", "Sidewall Clearance"),
        kind: "reserved",
        x: 0,
        y: 0,
        z: 0,
        dx: L,
        dy: Math.min(180, Math.round(W * 0.08)),
        dz: H,
      };
    } else {
      zone = {
        id,
        name: `${tr("区域", "Region")} ${zones.length + 1}`,
        kind: "obstacle",
        x: 0,
        y: 0,
        z: 0,
        dx: Math.min(400, Math.round(L / 4)),
        dy: Math.min(400, Math.round(W / 4)),
        dz: Math.min(400, Math.round(H / 4)),
      };
    }
    commit([...zones, zone]);
    setSelectedId(id);
  };

  const duplicateZone = (z: SiteExclusion) => {
    if ((container.exclusions?.length ?? 0) >= MAX_SITE_EXCLUSIONS) return;
    const id = `r-${Date.now().toString(36)}-${zones.length}`;
    const nx = clamp(z.x + 100, 0, Math.max(0, container.length - z.dx));
    const copy: SiteExclusion = { ...z, id, name: `${z.name} (2)`, x: nx };
    commit([...zones, copy]);
    setSelectedId(id);
  };

  // Interactive SVG orthographic coordinate mapping
  const svgW = 500;
  const svgH = 290;
  const pad = 32;
  const L = Math.max(1, container.length);
  const W = Math.max(1, container.width);
  const H = Math.max(1, container.height);

  const planeDims =
    view === "top"
      ? { uMax: L, vMax: W, uKey: "x" as const, vKey: "y" as const, duKey: "dx" as const, dvKey: "dy" as const, uLabel: tr("长 X (柜头→柜门)", "Length X (Nose→Door)"), vLabel: tr("宽 Y (左→右)", "Width Y (Left→Right)") }
      : view === "side"
        ? { uMax: L, vMax: H, uKey: "x" as const, vKey: "z" as const, duKey: "dx" as const, dvKey: "dz" as const, uLabel: tr("长 X (柜头→柜门)", "Length X (Nose→Door)"), vLabel: tr("高 Z (地板→顶)", "Height Z (Floor→Roof)") }
        : { uMax: W, vMax: H, uKey: "y" as const, vKey: "z" as const, duKey: "dy" as const, dvKey: "dz" as const, uLabel: tr("宽 Y (左→右)", "Width Y (Left→Right)"), vLabel: tr("高 Z (地板→顶)", "Height Z (Floor→Roof)") };

  const scale2d = Math.min((svgW - pad * 2) / planeDims.uMax, (svgH - pad * 2) / planeDims.vMax);
  const originX = (svgW - planeDims.uMax * scale2d) / 2;
  const originY = (svgH - planeDims.vMax * scale2d) / 2;

  const startPointer = (e: React.PointerEvent, z: SiteExclusion, mode: "move" | "resize") => {
    if (view === "iso") return;
    e.stopPropagation();
    setSelectedId(z.id);
    setHistory((h) => [...h.slice(-19), zones]);
    dragRef.current = {
      id: z.id,
      mode,
      startClientX: e.clientX,
      startClientY: e.clientY,
      orig: { ...z },
    };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const movePointer = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || !svgRef.current || view === "iso") return;
    const rect = svgRef.current.getBoundingClientRect();
    const pxToSvgX = svgW / Math.max(1, rect.width);
    const pxToSvgY = svgH / Math.max(1, rect.height);
    const duMm = ((e.clientX - drag.startClientX) * pxToSvgX) / scale2d;
    const rawDvMm = ((e.clientY - drag.startClientY) * pxToSvgY) / scale2d;
    // In side/front view, Z increases upward (inverted SVG Y)
    const dvMm = view === "top" ? rawDvMm : -rawDvMm;

    const { uKey, vKey, duKey, dvKey, uMax, vMax } = planeDims;
    const updated = zones.map((z) => {
      if (z.id !== drag.id) return z;
      if (drag.mode === "move") {
        const nu = clamp(snap(drag.orig[uKey] + duMm, snapStep), 0, Math.max(0, uMax - drag.orig[duKey]));
        const nv = clamp(snap(drag.orig[vKey] + dvMm, snapStep), 0, Math.max(0, vMax - drag.orig[dvKey]));
        return { ...z, [uKey]: nu, [vKey]: nv };
      } else {
        const ndu = clamp(snap(drag.orig[duKey] + duMm, snapStep), 50, Math.max(50, uMax - drag.orig[uKey]));
        const ndv = clamp(snap(drag.orig[dvKey] + dvMm, snapStep), 50, Math.max(50, vMax - drag.orig[vKey]));
        return { ...z, [duKey]: ndu, [dvKey]: ndv };
      }
    });
    commit(updated, false);
  };

  const endPointer = () => {
    dragRef.current = null;
  };

  // Isometric projection helper for 3D visual preview
  const isoProject = (x: number, y: number, z: number): [number, number] => {
    const nx = x / L;
    const ny = y / W;
    const nz = z / H;
    const px = 250 + (nx - 0.5) * 240 - (ny - 0.5) * 120;
    const py = 205 + (nx - 0.5) * 65 + (ny - 0.5) * 65 - nz * 115;
    return [px, py];
  };

  const renderIsoBox = (
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    fill: string,
    stroke: string,
    opacity: number,
    key: string,
    onClick?: () => void,
  ) => {
    const p000 = isoProject(x, y, z);
    const p100 = isoProject(x + dx, y, z);
    const p110 = isoProject(x + dx, y + dy, z);
    const p010 = isoProject(x, y + dy, z);
    const p001 = isoProject(x, y, z + dz);
    const p101 = isoProject(x + dx, y, z + dz);
    const p111 = isoProject(x + dx, y + dy, z + dz);
    const p011 = isoProject(x, y + dy, z + dz);
    const pts = (arr: [number, number][]) => arr.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
    return (
      <g key={key} onClick={onClick} style={{ cursor: onClick ? "pointer" : "default" }}>
        <polygon points={pts([p001, p101, p111, p011])} fill={fill} fillOpacity={opacity} stroke={stroke} strokeWidth={1.2} />
        <polygon points={pts([p100, p110, p111, p101])} fill={fill} fillOpacity={opacity * 0.85} stroke={stroke} strokeWidth={1.2} />
        <polygon points={pts([p010, p110, p111, p011])} fill={fill} fillOpacity={opacity * 0.7} stroke={stroke} strokeWidth={1.2} />
        <polygon points={pts([p000, p100, p110, p010])} fill="none" stroke={stroke} strokeWidth={0.8} strokeDasharray="3 2" />
      </g>
    );
  };

  const totalInteriorCbm = (L * W * H) / 1e9;
  const excludedCbm = reserved / 1e9;
  const usablePct = totalInteriorCbm > 0 ? Math.max(0, 100 - (excludedCbm / totalInteriorCbm) * 100) : 100;

  return (
    <details className="panel site-exclusion-settings">
      <summary>
        {tr("柜内障碍与禁占区（3D / 三视图交互编辑）", "Obstacles and keep-clear regions")} · {zones.length}
      </summary>
      <p style={{ fontSize: 13, margin: "6px 0" }}>
        {tr(
          "坐标 mm 从柜头、左壁、地板起算。橙色为固定障碍，紫色为预留禁占区；右侧视图可直接拖动移动与缩放，并与左侧毫米输入双向同步。",
          "Coordinates in mm start at physical inner nose, left wall, and floor. Drag/resize orange obstacles or purple reserved zones directly on the right view with live mm sync.",
        )}
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", fontSize: 12, marginBottom: 10 }}>
        <span>
          {tr("有效区域占用", "Excluded volume")}: <strong>{excludedCbm.toFixed(3)} m³</strong>
        </span>
        <span>
          {tr("剩余可用容积", "Remaining usable")}: <strong>{usablePct.toFixed(1)}%</strong>
        </span>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginLeft: "auto" }}>
          <button type="button" className="button small" disabled={only || (container.exclusions?.length ?? 0) >= MAX_SITE_EXCLUSIONS} onClick={() => addPreset("door")}>
            + {tr("门口预留", "Door Reserve")}
          </button>
          <button type="button" className="button small" disabled={only || (container.exclusions?.length ?? 0) >= MAX_SITE_EXCLUSIONS} onClick={() => addPreset("corner")}>
            + {tr("角柱", "Corner Post")}
          </button>
          <button type="button" className="button small" disabled={only || (container.exclusions?.length ?? 0) >= MAX_SITE_EXCLUSIONS} onClick={() => addPreset("wheel")}>
            + {tr("轮包", "Wheel Well")}
          </button>
          <button type="button" className="button small" disabled={only || (container.exclusions?.length ?? 0) >= MAX_SITE_EXCLUSIONS} onClick={() => addPreset("sidewall")}>
            + {tr("侧壁通道", "Sidewall")}
          </button>
          <button type="button" className="button small primary" disabled={invalid || !!error || only || (container.exclusions?.length ?? 0) >= MAX_SITE_EXCLUSIONS} onClick={() => addPreset("custom")}>
            + {tr("新增柜内区域", "Add site region")}
          </button>
          {history.length > 0 && (
            <button type="button" className="button small ghost" onClick={undo}>
              {tr("撤销", "Undo")}
            </button>
          )}
        </div>
      </div>

      {error && <p role="alert">{error}</p>}

      {/* Split Layout: Left = Zone Properties & List, Right = Sticky Interactive 3D / Orthographic View */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))",
          gap: 16,
          alignItems: "start",
        }}
      >
        {/* Left Column: Zone Cards */}
        <div style={{ display: "grid", minWidth: 0, gap: 10 }}>
          {zones.length === 0 ? (
            <div style={{ padding: 16, borderRadius: 8, border: "1px dashed var(--line, #cbd5e1)", fontSize: 13, color: "var(--muted, #64748b)" }}>
              {tr("当前无柜内障碍或禁占区。点击上方预设按钮或「新增柜内区域」即可在右侧三维/平面视图中直观绘制。", "No obstacles or reserved zones yet. Click any preset above to place and drag visually on the right.")}
            </div>
          ) : (
            zones.map((z, index) => {
              const isSelected = z.id === activeId;
              const accent = z.kind === "reserved" ? "#7c3aed" : "#ea580c";
              return (
                <fieldset
                  key={z.id}
                  onClick={() => setSelectedId(z.id)}
                  style={{
                    minWidth: 0,
                    borderColor: isSelected ? accent : undefined,
                    boxShadow: isSelected ? `0 0 0 2px ${accent}25` : undefined,
                  }}
                >
                  <legend style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ width: 10, height: 10, borderRadius: 3, background: accent, display: "inline-block" }} />
                    {tr("区域", "Region")} {index + 1} · {z.name}
                  </legend>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
                    <label>
                      {tr("名称", "Name")}
                      <input
                        aria-label={`${tr("区域名称", "Region name")} ${index + 1}`}
                        maxLength={100}
                        value={z.name}
                        onChange={(e) => commit(zones.map((v) => (v.id === z.id ? { ...v, name: e.target.value } : v)))}
                      />
                    </label>
                    <label>
                      {tr("用途", "Purpose")}
                      <select
                        aria-label={`${tr("区域用途", "Region purpose")} ${index + 1}`}
                        value={z.kind}
                        onChange={(e) =>
                          commit(zones.map((v) => (v.id === z.id ? { ...v, kind: e.target.value as SiteExclusion["kind"] } : v)))
                        }
                      >
                        <option value="obstacle">{tr("固定障碍 (橙色)", "Fixed obstacle (Orange)")}</option>
                        <option value="reserved">{tr("禁止占用的预留区 (紫色)", "Keep-clear reservation (Purple)")}</option>
                      </select>
                    </label>
                  </div>
                  <div className="site-exclusion-grid">
                    {axes.map((axis, i) => (
                      <label key={axis}>
                        {["X", "Y", "Z", tr("长", "Length"), tr("宽", "Width"), tr("高", "Height")][i]} mm
                        <NumericInput
                          ariaLabel={`${tr("区域", "Region")} ${index + 1} ${axis}`}
                          value={z[axis]}
                          min={i < 3 ? 0 : 0.001}
                          max={1000000}
                          resetToken={resetToken}
                          onValidityChange={(valid) => onValidityChange(`site-${z.id}-${axis}`, valid)}
                          onValueChange={(n) => commit(zones.map((v) => (v.id === z.id ? { ...v, [axis]: n } : v)))}
                        />
                      </label>
                    ))}
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                    <button type="button" className="button small ghost" onClick={() => duplicateZone(z)}>
                      {tr("复制", "Duplicate")}
                    </button>
                    <button
                      type="button"
                      className="button small ghost"
                      onClick={() => {
                        axes.forEach((axis) => onValidityChange(`site-${z.id}-${axis}`, true));
                        commit(zones.filter((v) => v.id !== z.id));
                      }}
                    >
                      {tr("删除区域", "Remove region")} {index + 1}
                    </button>
                  </div>
                </fieldset>
              );
            })
          )}
        </div>

        {/* Right Column: Interactive 3D / Orthographic Visual Editor */}
        <div
          style={{
            position: "sticky",
            top: 16,
            borderRadius: 12,
            border: "1px solid var(--line, #cbd5e1)",
            background: "var(--surface, #fff)",
            padding: 12,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
              {(
                [
                  ["top", "俯视 X-Y", "Top X-Y"],
                  ["side", "侧视 X-Z", "Side X-Z"],
                  ["front", "正视 Y-Z", "Front Y-Z"],
                  ["iso", "立体 3D", "3D Iso"],
                ] as [ViewPlane, string, string][]
              ).map(([id, zh, en]) => (
                <button
                  key={id}
                  type="button"
                  className={`button small ${view === id ? "primary" : "ghost"}`}
                  aria-pressed={view === id}
                  onClick={() => setView(id)}
                >
                  {tr(zh, en)}
                </button>
              ))}
            </div>
            <label style={{ fontSize: 12, display: "inline-flex", alignItems: "center", gap: 4 }}>
              {tr("吸附", "Snap")}
              <select value={snapStep} onChange={(e) => setSnapStep(Number(e.target.value))} style={{ fontSize: 12 }}>
                <option value={0}>{tr("关闭", "Off")}</option>
                <option value={10}>10 mm</option>
                <option value={50}>50 mm</option>
                <option value={100}>100 mm</option>
              </select>
            </label>
          </div>

          <svg
            ref={svgRef}
            viewBox={`0 0 ${svgW} ${svgH}`}
            width="100%"
            role="img"
            aria-label={tr("柜内障碍与禁占区交互视图", "Interactive container exclusion zones view")}
            onPointerMove={movePointer}
            onPointerUp={endPointer}
            onPointerCancel={endPointer}
            style={{
              display: "block",
              background: "#0f172a",
              borderRadius: 8,
              touchAction: "none",
              userSelect: "none",
            }}
          >
            {view === "iso" ? (
              <g>
                {renderIsoBox(0, 0, 0, L, W, H, "#334155", "#64748b", 0.14, "container-iso")}
                {zones.map((z) => {
                  const isSel = z.id === activeId;
                  const fill = z.kind === "reserved" ? "#8b5cf6" : "#f97316";
                  const stroke = isSel ? "#ffffff" : z.kind === "reserved" ? "#c4b5fd" : "#fdba74";
                  return renderIsoBox(z.x, z.y, z.z, z.dx, z.dy, z.dz, fill, stroke, isSel ? 0.65 : 0.42, z.id, () =>
                    setSelectedId(z.id),
                  );
                })}
                <text x={14} y={20} fill="#cbd5e1" fontSize="11">
                  {tr("立体 3D 预览（切至俯视/侧视/正视可直接拖拽与拉伸）", "3D Isometric Preview (switch to Top/Side/Front to drag & resize)")}
                </text>
              </g>
            ) : (
              <g>
                {/* Container boundary */}
                <rect
                  x={originX}
                  y={originY}
                  width={planeDims.uMax * scale2d}
                  height={planeDims.vMax * scale2d}
                  fill="#1e293b"
                  stroke="#94a3b8"
                  strokeWidth={1.6}
                  rx={3}
                />
                {/* Door indicator on X views */}
                {view !== "front" && (
                  <line
                    x1={originX + planeDims.uMax * scale2d}
                    y1={originY}
                    x2={originX + planeDims.uMax * scale2d}
                    y2={originY + planeDims.vMax * scale2d}
                    stroke="#14b8a6"
                    strokeWidth={3}
                  />
                )}
                {/* Zones */}
                {zones.map((z) => {
                  const isSel = z.id === activeId;
                  const fill = z.kind === "reserved" ? "#8b5cf6" : "#f97316";
                  const stroke = isSel ? "#ffffff" : z.kind === "reserved" ? "#c4b5fd" : "#fdba74";
                  const rx = originX + z[planeDims.uKey] * scale2d;
                  const rw = Math.max(8, z[planeDims.duKey] * scale2d);
                  const rh = Math.max(8, z[planeDims.dvKey] * scale2d);
                  const ry =
                    view === "top"
                      ? originY + z[planeDims.vKey] * scale2d
                      : originY + (planeDims.vMax - z[planeDims.vKey] - z[planeDims.dvKey]) * scale2d;
                  return (
                    <g key={z.id}>
                      <rect
                        x={rx}
                        y={ry}
                        width={rw}
                        height={rh}
                        fill={fill}
                        fillOpacity={isSel ? 0.62 : 0.4}
                        stroke={stroke}
                        strokeWidth={isSel ? 2.2 : 1.2}
                        style={{ cursor: "grab" }}
                        onPointerDown={(e) => startPointer(e, z, "move")}
                      />
                      <text
                        x={rx + rw / 2}
                        y={ry + rh / 2 + 4}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize="10"
                        fontWeight="600"
                        style={{ pointerEvents: "none" }}
                      >
                        {z.name.slice(0, 10)}
                      </text>
                      {/* Resize handle */}
                      <rect
                        x={rx + rw - 7}
                        y={view === "top" ? ry + rh - 7 : ry - 3}
                        width={10}
                        height={10}
                        rx={2}
                        fill="#ffffff"
                        stroke={fill}
                        strokeWidth={2}
                        style={{ cursor: "nwse-resize" }}
                        onPointerDown={(e) => startPointer(e, z, "resize")}
                      />
                    </g>
                  );
                })}
                {/* Axis labels */}
                <text x={svgW / 2} y={svgH - 8} textAnchor="middle" fill="#cbd5e1" fontSize="11">
                  {planeDims.uLabel} · {Math.round(planeDims.uMax)} mm
                </text>
                <text x={14} y={18} fill="#94a3b8" fontSize="10">
                  {planeDims.vLabel} · {Math.round(planeDims.vMax)} mm
                </text>
              </g>
            )}
          </svg>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--muted, #64748b)", marginTop: 6 }}>
            <span>■ {tr("橙色：固定障碍", "Orange: Obstacle")} · ■ {tr("紫色：预留禁占", "Purple: Reserved")}</span>
            <span>{tr("拖动体块移动 · 拖动白角点缩放", "Drag block to move · drag corner handle to resize")}</span>
          </div>
        </div>
      </div>
    </details>
  );
}
