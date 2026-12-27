"use client";
import { ULD_PREFIX, uldProfile } from "../lib/packing/uld-profile";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DimensionControls } from "./dimension-controls";
import { useTransportAppearance } from "./transport-appearance";
import { formatDimension, rulerGraduations } from "../lib/packing/dimension-ruler";
import { WorkbenchMeasureInput, useDisplayMeasures } from "./workbench-units";
import {displayContainer,displayZone} from "../lib/packing/display-examples";
import { tr, useLanguage } from "./language";
import {
  EXCLUSION_SHAPES,
  MAX_SITE_EXCLUSIONS,
  collidingSiteRegion,
  exclusionShapeVolumeMm3,
  exclusionVolumeBreakdown,
  parseSiteExclusions,
  snapSiteRegionAxis,
  siteExcludedVolume,
  type ExclusionShape,
  type SiteExclusion,
} from "../lib/packing/site-exclusions";
import type { ContainerSpec } from "../lib/packing/types";
import { useWebGLSupport } from "./use-webgl-support";
import { deferredPanel } from "./deferred-panel";
const SiteExclusion3DViewport = deferredPanel(() => import("./site-exclusion-3d-viewport").then(m=>m.SiteExclusion3DViewport),{loading:()=> <div role="status" className="scene-loading">{tr("正在准备三维视图…")}</div>});
import { WizardGpuSlot } from "./wizard-gpu-surfaces";

const axes = ["x", "y", "z", "dx", "dy", "dz"] as const;
type ViewPlane = "iso" | "top" | "side" | "front";

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function snap(v: number, step: number): number {
  return step > 0 ? Math.round(v / step) * step : Math.round(v);
}

const SHAPE_LABELS: Record<ExclusionShape, [string, string]> = {
  box: ["矩形立方体", "Box"],
  cylinder: ["圆柱体", "Cylinder"],
  wedge: ["斜楔体", "Wedge"],
  "l-shape": ["L 形组合", "L-Shape"],
  "u-shape": ["U 形组合", "U-Shape"],
};

// Drop a region's draft-validation entry when removed, locked, restored or unmounted.
function RegionMeasure({region, axis, index, disabled, resetToken, onValue, onValidityChange}: {
  region: SiteExclusion; axis: typeof axes[number]; index: number; disabled: boolean; resetToken?: number;
  onValue: (mm:number)=>void; onValidityChange: (key:string,valid:boolean)=>void;
}) {
  const key = `site:${region.id}:${axis}`;
  useEffect(()=>()=>onValidityChange(key,true), [key,resetToken,onValidityChange]);
  return <WorkbenchMeasureInput unit="mm" canonicalPrecision={3} resetToken={resetToken}
    ariaLabel={tr("区域 {0} {1}", "Region {0} {1}", [index + 1, axis])}
    value={region[axis]} min={axis.startsWith("d") ? 1 : 0} max={100000}
    disabled={disabled} showError onValueChange={onValue}
    onValidityChange={valid=>onValidityChange(key,valid)}/>;
}

export function SiteExclusionSettings({
  container,
  clearance,
  only = false,
  invalid = false,
  resetToken,
  accessoryEditor,
  activeAccessoryId,
  onSelectAccessory,
  onChange,
  onValidityChange,
}: {
  container: ContainerSpec;
  clearance: number;
  only?: boolean;
  invalid?: boolean;
  resetToken?: number;
  accessoryEditor?: ReactNode;
  activeAccessoryId?: string | null;
  onSelectAccessory?: (id: string | null) => void;
  onChange: (v: ContainerSpec) => void;
  onValidityChange: (key: string, valid: boolean) => void;
}) {
  const displayLocale=useLanguage();
  const appearance = useTransportAppearance();
  const units = useDisplayMeasures();
  const [previewRequested, setPreviewRequested] = useState(false);
  const allExclusions = useMemo(() => container.exclusions ?? [], [container.exclusions]);
  // Built-in ULD limits are already explained beside the preset selector.
  // Keep the advanced editor closed until there are user regions or errors.
  const hasRegions = !uldProfile(container) ? allExclusions.length>0 :
    allExclusions.some(z=>!z.id.startsWith(ULD_PREFIX));
  const zones = useMemo(() => allExclusions.filter((z) => !z.accessory), [allExclusions]);
  const accessories = useMemo(() => allExclusions.filter((z) => !!z.accessory), [allExclusions]);
  const accessoryWeightKg = useMemo(
    () => accessories.some(z => z.accessory?.unitWeightKg == null) ? null : accessories.reduce((sum, z) => sum + (((z.accessory?.unitWeightKg ?? 0) * (z.accessory?.quantity ?? 1))), 0),
    [accessories],
  );

  const [selectedId, setSelectedId] = useState<string | null>(zones[0]?.id ?? null);
  const [motionBlocked, setMotionBlocked] = useState(false);
  const selectRegion = (id: string) => {
    setSelectedId(id);
    if (activeAccessoryId !== id) onSelectAccessory?.(accessories.some(item => item.id === id) ? id : null);
    setMotionBlocked(false);
  };
  const [view, setView] = useState<ViewPlane>("iso");
  const [snapStep, setSnapStep] = useState<number>(50);
  const [history, setHistory] = useState<SiteExclusion[][]>([]);
  const [redoStack, setRedoStack] = useState<SiteExclusion[][]>([]);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{
    id: string;
    mode: "move" | "resize";
    pointer: number;
    startX: number;
    startY: number;
    orig: SiteExclusion;
    snapshot: SiteExclusion[];
    changed: boolean;
  } | null>(null);

  const outOfBoundsZones = useMemo(
    () =>
      zones.filter(
        (z) =>
          z.x < 0 ||
          z.y < 0 ||
          z.z < 0 ||
          z.x + z.dx > container.length + 0.0001 ||
          z.y + z.dy > container.width + 0.0001 ||
          z.z + z.dz > container.height + 0.0001,
      ),
    [zones, container.length, container.width, container.height],
  );

  let error = "";
  let reserved = 0;
  try {
    parseSiteExclusions(zones, container);
    try { reserved = siteExcludedVolume(container, clearance); }
    catch { reserved = siteExcludedVolume({ ...container, exclusions: zones }, clearance); }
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
    onValidityChange("site:exclusions", !error);
    return () => onValidityChange("site:exclusions", true);
  }, [error, onValidityChange]);

  // Native details hide their contents without unmounting them. Only start
  // the GPU editor when it opens, then retain its camera on later toggles.
  const autoOpen = hasRegions || invalid || Boolean(error);
  const webglSupported = useWebGLSupport(previewRequested || autoOpen);

  const writeExclusions = (next: SiteExclusion[]) => {
    onChange({ ...container, exclusions: next.length ? next : undefined });
  };
  const recordHistory = (snapshot: SiteExclusion[]) => {
    setHistory((prev) => [...prev.slice(-19), snapshot]);
    setRedoStack([]);
  };
  const commit = (next: SiteExclusion[], pushUndo = true) => {
    if (pushUndo) recordHistory(allExclusions);
    writeExclusions([...accessories, ...next]);
  };
  const undo = () => {
    const prev = history.at(-1);
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    setRedoStack((r) => [...r, allExclusions]);
    writeExclusions(prev);
  };
  const redo = () => {
    const next = redoStack.at(-1);
    if (!next) return;
    setRedoStack((r) => r.slice(0, -1));
    setHistory((h) => [...h.slice(-19), allExclusions]);
    writeExclusions(next);
  };

  const addZone = (preset?: {
    name: string;
    kind: "obstacle" | "reserved";
    shape?: ExclusionShape;
    x: number;
    y: number;
    z: number;
    dx: number;
    dy: number;
    dz: number;
  }) => {
    if (zones.length >= MAX_SITE_EXCLUSIONS || only) return;
    const id = `zone-${Date.now().toString(36)}-${zones.length + 1}`;
    const z: SiteExclusion = preset
      ? { id, ...preset }
      : {
          id,
          name: tr("障碍区域 {0}", "Region {0}", [zones.length + 1]),
          kind: "obstacle",
          shape: "box",
          x: 0,
          y: 0,
          z: 0,
          dx: Math.min(400, container.length),
          dy: Math.min(400, container.width),
          dz: Math.min(400, container.height),
        };
    commit([...zones, z]);
    selectRegion(id);
  };

  const updateZone = (id: string, patch: Partial<SiteExclusion>, pushUndo = false) => {
    commit(
      zones.map((z) => (z.id === id ? { ...z, ...patch } : z)),
      pushUndo,
    );
  };

  const updateAnyExclusion = (id: string, patch: Partial<SiteExclusion>, cancel = false) => {
    if (only) return false;
    const original = allExclusions.find(zone => zone.id === id);
    if (!original || (original.locked && !cancel)) return false;
    const next = { ...original, ...patch };
    const collides = !cancel && (!!collidingSiteRegion(next, allExclusions) || (!!next.accessory?.support && next.z !== 0));
    setMotionBlocked(collides);
    if (collides) return false;
    writeExclusions(allExclusions.map(zone => zone.id === id ? next : zone));
    return true;
  };

  const duplicateZone = (z: SiteExclusion) => {
    if (zones.length >= MAX_SITE_EXCLUSIONS) return;
    const id = `zone-${Date.now().toString(36)}-dup`;
    const copy: SiteExclusion = {
      ...z,
      id,
      name: `${displayZone(z,displayLocale)} (${tr("副本", "Copy")})`,
      x: clamp(z.x + 200, 0, Math.max(0, container.length - z.dx)),
    };
    commit([...zones, copy]);
    selectRegion(id);
  };

  const removeZone = (id: string) => {
    const next = zones.filter((z) => z.id !== id);
    commit(next);
    if (selectedId === id) setSelectedId(next[0]?.id ?? null);
  };

  const clipOutOfBounds = () => {
    const clipped = zones.map((z) => {
      const x = clamp(z.x, 0, Math.max(0, container.length - 50));
      const y = clamp(z.y, 0, Math.max(0, container.width - 50));
      const z0 = clamp(z.z, 0, Math.max(0, container.height - 50));
      return {
        ...z,
        x,
        y,
        z: z0,
        dx: clamp(z.dx, 50, Math.max(50, container.length - x)),
        dy: clamp(z.dy, 50, Math.max(50, container.width - y)),
        dz: clamp(z.dz, 50, Math.max(50, container.height - z0)),
      };
    });
    commit(clipped);
  };

  const removeOutOfBounds = () => {
    const kept = zones.filter((z) => !outOfBoundsZones.some((b) => b.id === z.id));
    commit(kept);
  };

  // Orthographic SVG pointer dragging (Top / Side / Front)
  const orthoDims =
    view === "top" || view === "iso"
      ? { uMax: container.length, vMax: container.width, uKey: "x" as const, vKey: "y" as const, duKey: "dx" as const, dvKey: "dy" as const, uLabel: "X (L)", vLabel: "Y (W)" }
      : view === "side"
        ? { uMax: container.length, vMax: container.height, uKey: "x" as const, vKey: "z" as const, duKey: "dx" as const, dvKey: "dz" as const, uLabel: "X (L)", vLabel: "Z (H)" }
        : { uMax: container.width, vMax: container.height, uKey: "y" as const, vKey: "z" as const, duKey: "dy" as const, dvKey: "dz" as const, uLabel: "Y (W)", vLabel: "Z (H)" };

  const svgW = 540;
  const svgH = 260;
  const pad = 42;
  const scale2d = Math.min((svgW - pad * 2) / Math.max(1, orthoDims.uMax), (svgH - pad * 2) / Math.max(1, orthoDims.vMax));
  const boxW = orthoDims.uMax * scale2d;
  const boxH = orthoDims.vMax * scale2d;
  const offX = (svgW - boxW) / 2;
  const offY = (svgH - boxH) / 2;

  const localPoint = (e: React.PointerEvent) => {
    const matrix = svgRef.current?.getScreenCTM();
    return matrix && new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
  };
  const startOrthoDrag = (e: React.PointerEvent, z: SiteExclusion, mode: "move" | "resize") => {
    if (z.locked || only || e.button !== 0 || dragRef.current) return;
    const point = localPoint(e);
    if (!point) return;
    e.stopPropagation();
    selectRegion(z.id);
    dragRef.current = { id: z.id, mode, pointer: e.pointerId, startX: point.x, startY: point.y, orig: z, snapshot: allExclusions, changed: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const moveOrthoDrag = (e: React.PointerEvent) => {
    const d = dragRef.current;
    const point = localPoint(e);
    if (!d || e.pointerId !== d.pointer || !point) return;
    const duMm = (point.x - d.startX) / scale2d;
    const dvMm = (point.y - d.startY) / scale2d;
    const dvSigned = view === "side" || view === "front" ? -dvMm : dvMm;
    const position = { ...d.orig, [orthoDims.uKey]: d.orig[orthoDims.uKey] + duMm, [orthoDims.vKey]: d.orig[orthoDims.vKey] + dvSigned };
    const patch: Partial<SiteExclusion> = d.mode === "move"
      ? {
          [orthoDims.uKey]: snapSiteRegionAxis(d.orig, position, orthoDims.uKey, orthoDims.uMax, snapStep, allExclusions),
          [orthoDims.vKey]: snapSiteRegionAxis(d.orig, position, orthoDims.vKey, orthoDims.vMax, snapStep, allExclusions),
        }
      : {
          [orthoDims.duKey]: clamp(snap(d.orig[orthoDims.duKey] + duMm, snapStep), 1, Math.max(1, orthoDims.uMax - d.orig[orthoDims.uKey])),
          [orthoDims.dvKey]: clamp(snap(d.orig[orthoDims.dvKey] + dvSigned, snapStep), 1, Math.max(1, orthoDims.vMax - d.orig[orthoDims.vKey])),
        };
    if (updateAnyExclusion(d.id, patch)) {
      d.changed = Object.entries(patch).some(([key, value]) => d.orig[key as keyof SiteExclusion] !== value);
    }
  };
  const endOrthoDrag = (e: React.PointerEvent, cancel = false) => {
    const drag = dragRef.current;
    if (!drag || drag.pointer !== e.pointerId) return;
    dragRef.current = null;
    if (cancel) writeExclusions(drag.snapshot);
    else if (drag.changed) recordHistory(drag.snapshot);
  };

  const innerVolM3 = (container.length * container.width * container.height) / 1e9;
  const reservedM3 = reserved / 1e9;
  const remainingPct = innerVolM3 > 0 ? Math.max(0, (1 - reservedM3 / innerVolM3) * 100) : 100;
  const selectedZone = allExclusions.find(z => z.id === activeAccessoryId || (!activeAccessoryId && z.id === selectedId)) ?? zones[0] ?? accessories[0] ?? null;

  return (
    <details className="stage-options space-advanced site-exclusion-panel" open={autoOpen} data-testid="site-exclusion-panel"
      onToggle={event => {
        if (event.target === event.currentTarget && event.currentTarget.open) setPreviewRequested(true);
      }}>
      <summary>
        {tr("柜内障碍与禁占区", "Obstacles and keep-clear regions")} {zones.length} · {tr("附件", "Accessories")} {accessories.length}
      </summary>

      <div className="site-exclusion-body">
        {/* Unified Container Sync Bar + Metrics + Quick Presets (CF-175, CF-176, CF-178) */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
            padding: "8px 10px",
            background: "var(--bg-subtle)",
            borderBlockEnd: "1px solid var(--border-divider)",
          }}
        >
          <div style={{ fontSize: 12, fontVariantNumeric: "tabular-nums" }}>
            <strong>{displayContainer(container,displayLocale)}</strong> ({units.dimensions(container.length,container.width,container.height)}) ·{" "}
            {tr("坐标起点为物理内壁柜头/左壁/地板", "Coordinates from physical inner nose / left / floor")} ({units.lengthUnit})
            <div style={{ marginTop: 2, opacity: 0.85 }}>
              {tr("并集占用", "Union occupied")}: <strong>{reservedM3.toFixed(4)} m³</strong> ·{" "}
              {tr("剩余有效容积", "Remaining usable volume")}: <strong>{remainingPct.toFixed(1)}%</strong>
              {accessories.length > 0 && (
                <>
                  {" "}
                  · {tr("附件重量", "Accessory mass")}: <strong>{accessoryWeightKg == null ? tr("未填写完整", "Incomplete") : `${units.weight(accessoryWeightKg)} ${units.weightUnit}`}</strong>
                </>
              )}
            </div>
          </div>

          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
            <button
              type="button"
              className="button small ghost"
              disabled={only || zones.length >= MAX_SITE_EXCLUSIONS}
              onClick={() =>
                addZone({
                  name: tr("门口预留区", "Door clearance"),
                  kind: "reserved",
                  shape: "box",
                  x: Math.max(0, container.length - 600),
                  y: 0,
                  z: 0,
                  dx: Math.min(600, container.length),
                  dy: container.width,
                  dz: container.height,
                })
              }
            >
              + {tr("门口预留", "Door zone")}
            </button>
            <button
              type="button"
              className="button small ghost"
              disabled={only || zones.length >= MAX_SITE_EXCLUSIONS}
              onClick={() =>
                addZone({
                  name: tr("角柱障碍", "Corner post"),
                  kind: "obstacle",
                  shape: "box",
                  x: 0,
                  y: 0,
                  z: 0,
                  dx: 220,
                  dy: 220,
                  dz: container.height,
                })
              }
            >
              + {tr("角柱", "Corner post")}
            </button>
            <button
              type="button"
              className="button small ghost"
              disabled={only || zones.length >= MAX_SITE_EXCLUSIONS}
              onClick={() =>
                addZone({
                  name: tr("圆柱轮包", "Wheel arch (Cylinder)"),
                  kind: "obstacle",
                  shape: "cylinder",
                  x: Math.round(container.length * 0.65),
                  y: 0,
                  z: 0,
                  dx: 900,
                  dy: 320,
                  dz: 380,
                })
              }
            >
              + {tr("轮包(圆柱)", "Wheel arch")}
            </button>
            <button
              type="button"
              className="button small ghost"
              disabled={only || zones.length >= MAX_SITE_EXCLUSIONS}
              onClick={() =>
                addZone({
                  name: tr("L形检修区", "L-Shape access"),
                  kind: "reserved",
                  shape: "l-shape",
                  x: 0,
                  y: Math.max(0, container.width - 500),
                  z: 0,
                  dx: Math.min(1800, container.length),
                  dy: Math.min(500, container.width),
                  dz: Math.min(1600, container.height),
                })
              }
            >
              + {tr("L形区域", "L-Shape")}
            </button>
            <button
              type="button"
              className="button small primary"
              data-testid="add-site-exclusion-btn"
              disabled={only || zones.length >= MAX_SITE_EXCLUSIONS}
              onClick={() => addZone()}
            >
              + {tr("新增柜内区域", "Add region")}
            </button>
          </div>
        </div>

        {/* Out-of-bounds container switch conflict resolver (CF-175) */}
        {outOfBoundsZones.length > 0 && (
          <div
            role="alert"
            data-testid="site-exclusion-oob-alert"
            style={{
              padding: "8px 10px",
              borderRadius: 8,
              background: "rgba(254, 242, 242, 0.92)",
              border: "1px solid rgba(220, 38, 38, 0.45)",
              color: "#991b1b",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
              flexWrap: "wrap",
              fontSize: 12,
            }}
          >
            <strong>
              {tr(
                `检测到 ${outOfBoundsZones.length} 个区域超出当前柜型 (${units.dimensions(container.length,container.width,container.height)}) 边界，已阻止求解。`,
                `${outOfBoundsZones.length} region(s) exceed current container bounds; solving is blocked.`,
              )}
            </strong>
            <div style={{ display: "flex", gap: 6 }}>
              <button type="button" className="button small" onClick={clipOutOfBounds}>
                {tr("裁剪至柜内", "Clip to bounds")}
              </button>
              <button type="button" className="button small ghost" onClick={removeOutOfBounds}>
                {tr("清除越界区", "Remove invalid")}
              </button>
            </div>
          </div>
        )}

        {error && outOfBoundsZones.length === 0 && (
          <p role="alert" style={{ margin: 0, color: "#b91c1c", fontSize: 12, fontWeight: 600 }}>
            {error}
          </p>
        )}

        {/* Compact 2-column layout: Left 320px list & inspector, Right flex:1 real 3D/Ortho viewport (CF-176) */}
        <div className="site-exclusion-editor-grid">
          {/* Left column: Compact Region List + Inline Property Inspector */}
          <div className="site-exclusion-properties">
            {zones.length === 0 ? (
              <div
                style={{
                  padding: "12px",
                  borderRadius: 8,
                  border: "1px dashed var(--line, #cbd5e1)",
                  fontSize: 12,
                  color: "var(--muted, #475569)",
                  display: "grid",
                  gap: 6,
                }}
              >
                <strong>{tr("当前无柜内障碍或禁占区", "No obstacles or keep-clear regions")}</strong>
                <span>
                  {tr(
                    "点击上方预设或「新增柜内区域」，即可在右侧真实 3D 集装箱中直接拖拽定位、拉伸高度并实时显示毫米标尺。",
                    "Click a preset or Add region above to place, drag, and resize directly inside the 3D container.",
                  )}
                </span>
              </div>
            ) : (
              <div style={{ display: "grid", gap: 6 }}>
                {zones.map((z, idx) => {
                  const isSel = selectedZone?.id === z.id;
                  const exactVolM3 = exclusionShapeVolumeMm3(z) / 1e9;
                  const isNonRect = z.shape && z.shape !== "box";
                  return (
                    <div
                      key={z.id}
                      className="site-exclusion-entry"
                      data-testid="site-exclusion-entry"
                      style={{
                        padding: "8px 10px",
                        borderRadius: 8,
                        border: isSel ? "2px solid var(--teal, #0f766e)" : "1px solid var(--line, #cbd5e1)",
                        background: isSel ? "rgba(15, 118, 110, 0.04)" : "var(--surface, #ffffff)",
                        display: "grid",
                        gap: 6,
                      }}
                    >
                      <div className="site-exclusion-entry-head">
                        <button
                          type="button"
                          onClick={() => selectRegion(z.id)}
                          style={{
                            border: "none",
                            background: "transparent",
                            padding: 0,
                            textAlign: "left",
                            fontWeight: 700,
                            fontSize: 12,
                            cursor: "pointer",
                            flex: 1,
                          }}
                        >
                          #{idx + 1} {displayZone(z,displayLocale) || tr("未命名区域", "Unnamed")}
                        </button>
                        <div className="site-exclusion-entry-actions">
                          <button type="button" className="button small ghost" onClick={() => updateZone(z.id, { locked: !z.locked })}>
                            {z.locked ? tr("解锁", "Unlock") : tr("锁定", "Lock")}
                          </button>
                          <button type="button" className="button small ghost" onClick={() => duplicateZone(z)}>
                            {tr("复制", "Dup")}
                          </button>
                          <button type="button" className="button small ghost" onClick={() => removeZone(z.id)}>
                            {tr("删除区域", "Remove region")}
                          </button>
                        </div>
                      </div>

                      <div className="site-exclusion-entry-fields">
                        <input
                          type="text"
                          aria-label={tr("区域 {0} 名称", "Region {0} name", [idx + 1])}
                          value={displayZone(z,displayLocale)}
                          onChange={(e) => updateZone(z.id, { name: e.target.value })}
                          style={{ height: 30, padding: "0 6px", fontSize: 12, minWidth: 0 }}
                        />
                        <select
                          aria-label={tr("区域 {0} 类型", "Region {0} purpose", [idx + 1])}
                          value={z.kind}
                          onChange={(e) => updateZone(z.id, { kind: e.target.value as "obstacle" | "reserved" })}
                          style={{ height: 30, fontSize: 12 }}
                        >
                          <option value="obstacle">{tr("固定障碍", "Obstacle")}</option>
                          <option value="reserved">{tr("预留禁占", "Reserved")}</option>
                        </select>
                        <select
                          aria-label={tr("区域 {0} 形状", "Region {0} shape", [idx + 1])}
                          value={z.shape ?? "box"}
                          onChange={(e) => updateZone(z.id, { shape: e.target.value as ExclusionShape })}
                          style={{ height: 30, fontSize: 12 }}
                        >
                          {EXCLUSION_SHAPES.map((sh) => (
                            <option key={sh} value={sh}>
                              {tr(SHAPE_LABELS[sh][0], SHAPE_LABELS[sh][1])}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* 3-col XYZ + 3-col dx/dy/dz compact grid */}
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 5 }}>
                        {axes.map((ax) => (
                          <label key={ax} style={{ display: "grid", gap: 2, fontSize: 11 }}>
                            <span>{ax.toUpperCase()}</span>
                            <RegionMeasure key={String(only || Boolean(z.locked))} region={z} axis={ax} index={idx} resetToken={resetToken}
                              disabled={only || Boolean(z.locked)} onValidityChange={onValidityChange}
                              onValue={val => { if (!only && !z.locked) updateZone(z.id, { [ax]: val }); }}/>
                          </label>
                        ))}
                      </div>

                      {/* 6-wall distance & conservative envelope note (CF-178, CF-179) */}
                      <div style={{ fontSize: 11, opacity: 0.82, fontVariantNumeric: "tabular-nums" }}>
                        {tr("距门", "Door")} {units.length(Math.max(0, container.length - (z.x + z.dx)))} {units.lengthUnit} ·{" "}
                        {tr("距右壁", "Right")} {units.length(Math.max(0, container.width - (z.y + z.dy)))} {units.lengthUnit} ·{" "}
                        {tr("距顶", "Roof")} {units.length(Math.max(0, container.height - (z.z + z.dz)))} {units.lengthUnit}
                      </div>
                      {isNonRect && (() => {
                        const bd = exclusionVolumeBreakdown(z);
                        const collM3 = bd.conservativeEnvelopeMm3 / 1e9;
                        const savedM3 = bd.recoveredFromAabbMm3 / 1e9;
                        const isExact = bd.collisionModel === "exact-subboxes";
                        return (
                          <div style={{ fontSize: 11, color: isExact ? "#065f46" : "#92400e", background: isExact ? "rgba(236,253,245,0.85)" : "rgba(254,243,199,0.65)", padding: "3px 6px", borderRadius: 5 }}>
                            {isExact
                              ? tr(
                                  "真实子盒几何碰撞（0% AABB 浪费）：实占 {0} m³，较整盒包络回收 +{1} m³ 可装空间。", "Exact sub-box collision (0% AABB waste): reserves {0} m³, reclaiming +{1} m³ usable recess.", [collM3.toFixed(4), savedM3.toFixed(4)],
                                )
                              : tr(
                                  "紧致阶梯几何碰撞：实占 {0} m³（实体几何 {1} m³，较整盒包络回收 +{2} m³）。", "Tight stepped collision: reserves {0} m³ (exact {1} m³, reclaiming +{2} m³ vs AABB).", [collM3.toFixed(4), exactVolM3.toFixed(4), savedM3.toFixed(4)],
                                )}
                          </div>
                        );
                      })()}
                    </div>
                  );
                })}
              </div>
            )}
            {accessoryEditor}
          </div>

          <div className="site-exclusion-preview" style={{ display: "grid", gap: 8 }}>
            <div className="site-exclusion-extents" aria-label={tr("柜内三轴尺寸","Container axes")}>
              {appearance.dimensions && [["X",container.length],["Y",container.width],["Z",container.height]].map(([axis,size])=>
                <span key={axis}><b>{axis}</b> {formatDimension(Number(size),appearance.dimensionUnit,appearance.dimensionPrecision)}</span>)}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <div className="site-exclusion-view-modes">
                {(
                  [
                    ["iso", "真实 3D", "Real 3D"],
                    ["top", "俯视 X-Y", "Top X-Y"],
                    ["side", "侧视 X-Z", "Side X-Z"],
                    ["front", "正视 Y-Z", "Front Y-Z"],
                  ] as [ViewPlane, string, string][]
                ).map(([v, zh, en]) => (
                  <button
                    key={v}
                    type="button"
                    className={`button small ${view === v ? "primary" : "ghost"}`}
                    aria-pressed={view === v}
                    onClick={() => setView(v)}
                  >
                    {tr(zh, en)}
                  </button>
                ))}
              </div>
              <div className="site-exclusion-view-actions">
                <button type="button" className="button small ghost" disabled={!history.length} onClick={undo}>
                  {tr("撤销", "Undo")}
                </button>
                <button type="button" className="button small ghost" disabled={!redoStack.length} onClick={redo}>
                  {tr("重做", "Redo")}
                </button>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12 }}>
                  <span>{tr("吸附", "Snap")}</span>
                  <select value={snapStep} onChange={(e) => setSnapStep(Number(e.target.value))} style={{ height: 28, fontSize: 12 }}>
                    <option value={0}>{tr("自由", "Free movement")}</option>
                    <option value={10}>{units.length(10)} {units.lengthUnit}</option>
                    <option value={25}>{units.length(25)} {units.lengthUnit}</option>
                    <option value={50}>{units.length(50)} {units.lengthUnit}</option>
                    <option value={100}>{units.length(100)} {units.lengthUnit}</option>
                  </select>
                </label>
              </div>
            </div>

            <DimensionControls />
            {motionBlocked && <p role="status" className="site-exclusion-feedback">{tr("发生实体碰撞或支承件离地，已保留最后有效的位置或尺寸。","Physical overlap or raised floor support. The last valid position or size has been kept.")}</p>}
            {view === "iso" && webglSupported === true ? (
              <WizardGpuSlot id="exclusions"><SiteExclusion3DViewport
                container={container}
                zones={allExclusions}
                selectedId={selectedZone?.id ?? null}
                snapStep={snapStep}
                onSelect={selectRegion}
                onMoveZone={updateAnyExclusion}
                onCommitDrag={(original) => {
                  recordHistory(allExclusions.map(zone => zone.id === original.id ? original : zone));
                }}
              /></WizardGpuSlot>
            ) : (
              <div
                style={{
                  borderRadius: 10,
                  background: "#ffffff",
                  border: "1px solid #d8e3e9",
                  padding: 8,
                }}
              >
                {view === "iso" && webglSupported === false && (
                  <div style={{ fontSize: 11, color: "#fbbf24", marginBottom: 4 }}>
                    {tr("当前浏览器未启用 WebGL，已降级为可拖拽正交平面编辑视图。", "WebGL unavailable; degraded to interactive orthographic plane editor.")}
                  </div>
                )}
                <svg
                  ref={svgRef}
                  role="img"
                  aria-label={tr("柜内禁占区正交编辑", "Interactive container exclusion zones view")}
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  width="100%"
                  style={{ display: "block", touchAction: "none", maxHeight: 320 }}
                  onPointerMove={moveOrthoDrag}
                  onPointerUp={event => endOrthoDrag(event)}
                  onPointerCancel={event => endOrthoDrag(event, true)}
                >
                  <rect x={offX} y={offY} width={boxW} height={boxH} fill="#f1f6f8" stroke="#7891a1" strokeWidth={1.5} />
                  {appearance.dimensions && <text x={offX} y={Math.max(18,offY-8)} fill="#315467" fontSize="11">
                    {orthoDims.uLabel} {formatDimension(orthoDims.uMax,appearance.dimensionUnit,appearance.dimensionPrecision)} · {orthoDims.vLabel} {formatDimension(orthoDims.vMax,appearance.dimensionUnit,appearance.dimensionPrecision)}
                  </text>}
                  {appearance.dimensions && appearance.dimensionStyle==="ruler" &&
                    <g data-testid="site-exclusion-ortho-ruler" stroke={appearance.dimensionLineColor} strokeWidth=".75" fontSize="10">
                      {rulerGraduations(orthoDims.uMax,boxW,appearance.dimensionRulerStep,appearance.dimensionUnit).map(({value,major})=>{
                        const x=offX+value*scale2d,y=offY+boxH;
                        return <g key={value}><path d={`M${x} ${y} v${major?7:4}`} />{major&&<text textAnchor="middle" stroke="none" fill={appearance.dimensionTextColor} x={x} y={y+19}>{formatDimension(value,appearance.dimensionUnit,appearance.dimensionPrecision).split(" ")[0]}</text>}</g>;
                      })}
                      {rulerGraduations(orthoDims.vMax,boxH,appearance.dimensionRulerStep,appearance.dimensionUnit).map(({value,major})=>{
                        const y=offY+((view==="side"||view==="front") ? orthoDims.vMax-value : value)*scale2d;
                        return <g key={value}><path d={`M${offX} ${y} h-${major?7:4}`} />{major&&<text textAnchor="end" stroke="none" fill={appearance.dimensionTextColor} x={offX-9} y={y+4}>{formatDimension(value,appearance.dimensionUnit,appearance.dimensionPrecision).split(" ")[0]}</text>}</g>;
                      })}
                    </g>}
                  {allExclusions.map((z) => {
                    const u = z[orthoDims.uKey];
                    const v = z[orthoDims.vKey];
                    const du = z[orthoDims.duKey];
                    const dv = z[orthoDims.dvKey];
                    const rx = offX + u * scale2d;
                    const ry =
                      view === "side" || view === "front"
                        ? offY + (orthoDims.vMax - v - dv) * scale2d
                        : offY + v * scale2d;
                    const rw = Math.max(4, du * scale2d);
                    const rh = Math.max(4, dv * scale2d);
                    const isSel = z.id === selectedZone?.id;
                    const fill = z.kind === "obstacle" ? "rgba(217,119,6,0.65)" : "rgba(124,58,237,0.65)";
                    return (
                      <g key={z.id} style={{ cursor: z.locked ? "not-allowed" : "grab" }} onPointerDown={(e) => startOrthoDrag(e, z, "move")}>
                        <rect data-testid="site-exclusion-footprint" x={rx} y={ry} width={rw} height={rh} fill={fill} stroke={isSel ? "#ffffff" : "#f8fafc"} strokeWidth={isSel ? 2 : 1} />
                        <text x={rx + 4} y={ry + 14} fill="#182c3a" stroke="#fff" strokeWidth={3} strokeLinejoin="round" paintOrder="stroke" fontSize="11" fontWeight={600} style={{ pointerEvents: "none" }}>
                          {displayZone(z,displayLocale)}
                        </text>
                        {!z.locked && (
                          <circle
                            cx={rx + rw}
                            cy={view === "side" || view === "front" ? ry : ry + rh}
                            r={5}
                            fill="#38bdf8"
                            stroke="#0f172a"
                            strokeWidth={1}
                            style={{ cursor: "nwse-resize" }}
                            onPointerDown={(e) => startOrthoDrag(e, z, "resize")}
                          />
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </div>
        </div>
      </div>
    </details>
  );
}
