"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { PlanEditor } from "./use-plan-editor";
import { WorkbenchMeasureInput, WorkbenchUnits, useDisplayMeasures, useWorkbenchUnits } from "./workbench-units";
import { LENGTH_UNIT_OPTIONS, isLengthUnit, type LengthUnit } from "../lib/packing/units";
import { getAppLanguage, tr, trText, useLanguage } from "./language";
import { moveDiagnosticCopy, selectedCount } from "../lib/packing/move-copy";
import type { AlignMode, Delta, EditGroup, PivotMode } from "../lib/packing/plan-edit";
import { canEditPoolInventory } from "../lib/packing/plan-edit";
const AXIS_META = [
  { key: "x" as const, label: "X", color: "#dc2626", hintZh: "柜头→柜门", hintEn: "Front→Door" },
  { key: "y" as const, label: "Y", color: "#16a34a", hintZh: "左壁→右壁", hintEn: "Left→Right" },
  { key: "z" as const, label: "Z", color: "#2563eb", hintZh: "地板→顶板", hintEn: "Floor→Roof" },
];

type SceneEditProps = {editor: PlanEditor; onLocateBox?: (boxId: string) => void};

export function SceneEditPanel(props: SceneEditProps) {
  const workspace = useWorkbenchUnits();
  const [localUnit, setLocalUnit] = useState<LengthUnit>("mm");
  if (workspace) return <SceneEditBody {...props}/>;
  // Embedded inspection scenes without a workbench keep their independent selector.
  return <WorkbenchUnits.Provider value={{lengthUnit: localUnit, weightUnit: "kg"}}>
    <SceneEditBody {...props} onLocalUnitChange={setLocalUnit}/>
  </WorkbenchUnits.Provider>;
}

function SceneEditBody({editor, onLocateBox, onLocalUnitChange}: SceneEditProps & {onLocalUnitChange?:(unit:LengthUnit)=>void}) {
  useLanguage();
  const {lengthUnit: unit, length, dimensions, weightUnit, weight} = useDisplayMeasures();
  const [mode, setMode] = useState<"absolute" | "offset">("absolute");
  const [delta, setDelta] = useState({ x: 0, y: 0, z: 0 });
  const [absDraft, setAbsDraft] = useState<Partial<Delta>>({});
  const [invalid, setInvalid] = useState<Record<string, boolean>>({});
  const [branchName, setBranchName] = useState("");
  const [poolQuery, setPoolQuery] = useState("");
  const [coordinateReset, setCoordinateReset] = useState(0);
  const resetCoordinates = useCallback(() => {
    setAbsDraft({});
    setDelta({ x: 0, y: 0, z: 0 });
    setInvalid(fields => ({ grid: fields.grid, snap: fields.snap }));
    setCoordinateReset(token => token + 1);
  }, []);

  const bounds = editor.bounds;

  // Drafts store physical millimeters. A presentation-unit change must not discard a pending move.
  const syncKey = bounds
    ? `${bounds.x}:${bounds.y}:${bounds.z}:${bounds.dx}:${bounds.dy}:${bounds.dz}:${editor.pivot}`
    : "";
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey);
  if (prevSyncKey !== syncKey) {
    setPrevSyncKey(syncKey);
    setAbsDraft({});
    setInvalid((fields) => ({ grid: fields.grid, snap: fields.snap }));
  }

  const invalidMove = Object.entries(invalid).some(
    ([field, isInvalid]) =>
      isInvalid && (field === "grid" || field === "snap" || field.startsWith(mode === "absolute" ? "abs-" : "off-")),
  );

  const selectMode = (next: typeof mode) => {
    if (mode === next) return;
    setInvalid((fields) => ({ grid: fields.grid, snap: fields.snap }));
    setMode(next);
  };

  const commitAbsolute = () => {
    const payload = absDraft;
    if (!editor.bounds || !Object.keys(payload).length || invalidMove || editor.disabled) return;
    const ok = editor.moveAbsolute(payload);
    if (ok) setAbsDraft({});
  };

  const commitOffset = () => {
    if (!editor.bounds || invalidMove || editor.disabled) return;
    const ok = editor.move(delta, false, true);
    if (ok) {
      setDelta({ x: 0, y: 0, z: 0 });
    }
  };

  // Keyboard shortcuts when editing is active (CF-169): R = rotate 90, Esc = clear draft
  useEffect(() => {
    if (!editor.enabled || editor.disabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        if (e.key === "Escape") {
          resetCoordinates();
        }
        return;
      }
      if (e.key === "w" || e.key === "W" || e.key === "g" || e.key === "G") {
        e.preventDefault();
        editor.update({ transformMode: "translate" });
      } else if (e.key === "e" || e.key === "E") {
        e.preventDefault();
        editor.update({ transformMode: "rotate" });
      } else if (e.key === "x" || e.key === "X") {
        e.preventDefault();
        editor.update({ axisLock: editor.axisLock === "x" ? "all" : "x" });
      } else if (e.key === "y" || e.key === "Y") {
        e.preventDefault();
        editor.update({ axisLock: editor.axisLock === "y" ? "all" : "y" });
      } else if (e.key === "z" || e.key === "Z") {
        if (!e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          editor.update({ axisLock: editor.axisLock === "z" ? "all" : "z" });
        }
      } else if (e.key === "r" || e.key === "R") {
        if (editor.selected.length) {
          e.preventDefault();
          editor.rotate(1);
        }
      } else if (e.key === "Escape") {
        resetCoordinates();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editor, resetCoordinates]);

  const unloadedSummaries = useMemo(() => {
    const q = poolQuery.trim().toLowerCase();
    return (editor.plan?.summaries ?? []).filter(
      (s) => s.unloaded > 0 && (!q || s.sku.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)),
    );
  }, [editor.plan, poolQuery]);

  const canUsePool = editor.plan !== null && canEditPoolInventory(editor.plan);
  const allLocked = editor.selected.length > 0 && editor.selected.every((b) => b.locked);
  const canSelect = !!editor.bounds && !editor.disabled;
  const canMove = canSelect && !allLocked;

  // Disabled reason explanation (CF-170)
  const disabledReason = editor.disabled
    ? tr("当前方案处于只读或未就绪状态", "Plan is read-only or not ready")
    : !bounds
      ? tr("请先在三维视图中点击选中箱体或整托", "Select a carton or pallet in 3D first")
      : allLocked
        ? tr("所选箱位已锁定，请先解除锁定", "Selected items are locked; unlock first")
        : invalidMove
          ? tr("存在非法数值，请修正后再提交", "Fix invalid numeric values before applying")
          : null;

  // Locate offending box from diagnostic message (CF-171)
  const diagnosticBox = useMemo(() => {
    if (!editor.lastDiagnostic || editor.lastDiagnostic.type === "none" || !editor.plan) return null;
    const msg = `${editor.lastDiagnostic.messageZh} ${editor.lastDiagnostic.messageEn}`;
    const byId = editor.plan.placements.find((p) => msg.includes(p.id));
    if (byId) return byId;
    const seqMatch = msg.match(/箱体\s*#?(\d+)|carton\s*#?(\d+)/i);
    if (seqMatch) {
      const seq = Number(seqMatch[1] || seqMatch[2]);
      const bySeq = editor.plan.placements[seq - 1];
      if (bySeq) return bySeq;
    }
    return editor.selected[0] ?? null;
  }, [editor.lastDiagnostic, editor.plan, editor.selected]);

  // Distance to container walls HUD for selected bounds (CF-173)
  const wallClearances = useMemo(() => {
    if (!bounds || !editor.plan) return null;
    const c = editor.plan.container;
    return {
      front: bounds.x,
      door: c.length - (bounds.x + bounds.dx),
      left: bounds.y,
      right: c.width - (bounds.y + bounds.dy),
      floor: bounds.z,
      roof: c.height - (bounds.z + bounds.dz),
    };
  }, [bounds, editor.plan]);

  return (
    <section className="scene-inspector-section scene-edit-panel" data-testid="cad-edit-panel">
      <div className="cad-head">
        <h3>{tr("CAD 三维自由编辑", "CAD 3D Transform Editor")}</h3>
        <label className="cad-enable-toggle">
          <input
            type="checkbox"
            data-testid="cad-enable-checkbox"
            checked={editor.enabled}
            disabled={editor.disabled}
            onChange={(e) => editor.update({ enabled: e.target.checked, rectangle: false })}
          />
          <span>{tr("启用编辑", "Enable")}</span>
        </label>
      </div>

      {editor.enabled && (
        <div className="cad-body">
          {/* Row 1: Selection Mode + Edit Group + Unit */}
          <div className="scene-inspector-actions" role="group" aria-label={tr("摆位操作", "Placement controls")}>
            <button type="button" className="cad-btn" aria-pressed={editor.transformMode === "floor" && !editor.rectangle}
              onClick={() => editor.update({ transformMode: "floor", rectangle: false })}>{tr("直接拖放", "Drag directly")}</button>
            <button type="button" className="cad-btn" aria-pressed={editor.transformMode === "translate" && !editor.rectangle}
              onClick={() => editor.update({ transformMode: "translate", rectangle: false })}>{tr("三轴手柄", "Axis gizmo")}</button>
            <button type="button" className="cad-btn" aria-pressed={editor.transformMode === "rotate" && !editor.rectangle}
              onClick={() => editor.update({ transformMode: "rotate", rectangle: false })}>{tr("旋转手柄", "Rotate gizmo")}</button>
          </div>

          <label className="cad-field-inline">
            <span>{tr("轴向约束", "Axis constraint")}</span>
            <select className="cad-select" aria-label={tr("移动轴向约束", "Movement axis constraint")}
              value={editor.axisLock} onChange={e=>editor.update({axisLock:e.target.value as PlanEditor["axisLock"]})}>
              <option value="all">{tr("自由移动", "Free movement")}</option>
              <option value="x">X · {tr("柜长", "Length")}</option>
              <option value="y">Y · {tr("柜宽", "Width")}</option>
              <option value="z">Z · {tr("高度", "Height")}</option>
              <option value="xy">XY · {tr("水平面", "Floor plane")}</option>
            </select>
          </label>
          <div className="cad-toolbar-row">
            <button
              type="button"
              className={`cad-btn ${editor.rectangle ? "is-active" : ""}`}
              aria-pressed={editor.rectangle}
              onClick={() => editor.update({ rectangle: !editor.rectangle })}
              title={tr("框选多个货物", "Marquee multi-select")}
            >
              {tr("框选", "Marquee")}
            </button>
            <select
              className="cad-select"
              aria-label={tr("编辑移动范围", "Edit group")}
              value={editor.group}
              onChange={(e) => editor.update({ group: e.target.value as EditGroup })}
            >
              {[
                ["selection", "单箱 / 多选", "Single / Multi"],
                ["pallet", editor.plan?.container.id === "unit-inspection" ? "同托全部货物" : "整托 / 木箱刚体", "Full Pallet / Crate"],
                ["set", "完整套装", "Whole Kit"],
                ["stack", "所选及上方堆叠", "Stack Above"],
              ].map(([v, zh, en]) => (
                <option key={v} value={v}>
                  {tr(zh, en)}
                </option>
              ))}
            </select>
            {onLocalUnitChange ? <select
              className="cad-select cad-unit-select"
              aria-label={tr("坐标单位", "Coordinate unit")}
              value={unit}
              onChange={(e) => { if (isLengthUnit(e.target.value)) onLocalUnitChange(e.target.value); }}
            >
              {LENGTH_UNIT_OPTIONS.map(({value}) => <option key={value} value={value}>{value}</option>)}
            </select> : <span className="cad-badge" aria-label={tr("坐标单位", "Coordinate unit")} title={tr("单位跟随工作台", "Workbench unit")}>{unit}</span>}
          </div>

          {/* Selection Summary Card */}
          <div className="cad-selection-card" data-testid="cad-selection-summary">
            <div className="cad-selection-main">
              <strong>
                {editor.selected.length
                  ? selectedCount(getAppLanguage(), editor.selected.length, "carton")
                  : tr("未选中货物", "No selection")}
              </strong>
              {editor.selectedPalletIds.size > 0 && (
                <span className="cad-badge">
                  {selectedCount(getAppLanguage(), editor.selectedPalletIds.size, "pallet")}
                </span>
              )}
              {allLocked && <span className="cad-badge is-warn">{tr("已锁定", "Locked")}</span>}
            </div>
            {bounds && (
              <div className="cad-selection-dims">
                {dimensions(bounds.dx, bounds.dy, bounds.dz)}
                {wallClearances && (
                  <span className="cad-wall-hud">
                    {" "}
                    · {tr("距门", "Door")} {length(wallClearances.door)} {unit} · {tr("距顶", "Roof")} {length(wallClearances.roof)} {unit}
                  </span>
                )}
              </div>
            )}
            {disabledReason && (
              <div className="cad-disabled-reason" role="status" data-testid="cad-disabled-reason">
                {disabledReason}
              </div>
            )}
          </div>

          {/* 3ds Max Transform Type-In: Compact Segmented Tabs + 3-Col XYZ */}
          <div className="cad-card">
            <div className="cad-seg-tabs" role="tablist" aria-label={tr("坐标变换模式", "Transform mode")}>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "absolute"}
                className={`cad-seg-btn ${mode === "absolute" ? "is-active" : ""}`}
                onClick={() => selectMode("absolute")}
              >
                {tr("绝对坐标", "Absolute")}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "offset"}
                className={`cad-seg-btn ${mode === "offset" ? "is-active" : ""}`}
                onClick={() => selectMode("offset")}
              >
                {tr("相对偏移 Δ", "Offset Δ")}
              </button>
            </div>

            {mode === "absolute" ? (
              <div
                className="cad-transform-form"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    commitAbsolute();
                  }
                }}
              >
                <label className="cad-field-inline">
                  <span>{tr("基准点", "Pivot")}</span>
                  <select
                    className="cad-select"
                    aria-label={tr("基准点", "Pivot")}
                    value={editor.pivot}
                    onChange={(e) => editor.update({ pivot: e.target.value as PivotMode })}
                  >
                    <option value="min">{tr("最小角 (柜头/左壁/底面)", "Min corner")}</option>
                    <option value="center">{tr("包络中心", "Bounds center")}</option>
                  </select>
                </label>

                <div className="cad-xyz-grid" data-testid="cad-xyz-grid">
                  {AXIS_META.map((axis, index) => (
                    <label key={`abs-${axis.key}-${syncKey}`} className="cad-axis-field" title={tr(axis.hintZh, axis.hintEn)}>
                      <span className="cad-axis-label">
                        <i className="cad-axis-dot" style={{ background: axis.color }} />
                        {axis.label}
                      </span>
                      <WorkbenchMeasureInput unit="mm" canonicalPrecision={3}
                        ariaLabel={`${axis.label} ${tr("绝对坐标", "absolute coordinate")}`}
                        empty={!!invalid[`abs-${axis.key}`]}
                        value={absDraft[axis.key] ??
                            (bounds
                              ? bounds[axis.key] + (editor.pivot === "center" ? [bounds.dx, bounds.dy, bounds.dz][index] / 2 : 0)
                              : 0)}
                        min={-100000}
                        max={100000}
                        disabled={!canMove}
                        resetToken={coordinateReset}
                        showError
                        onValueChange={(v) => setAbsDraft((s) => ({ ...s, [axis.key]: v }))}
                        onValidityChange={(v) => setInvalid((s) => ({ ...s, [`abs-${axis.key}`]: !v }))}
                      />
                      <div className="cad-nudge-row">
                        {([-100, -10, 10, 100] as const).map((step) => (
                          <button
                            key={step}
                            type="button"
                            className="cad-btn"
                            disabled={!canMove}
                            data-testid={`cad-nudge-${axis.key}-${step > 0 ? "p" : "m"}${Math.abs(step)}`}
                            title={`${axis.label} ${step>0?"+":""}${length(step)} ${unit}`}
                            style={{ flex: 1, padding: "2px 0", fontSize: 10, minWidth: 0 }}
                            onClick={() => editor.nudge(axis.key, step)}
                          >
                            {step > 0 ? "+" : ""}{length(step)}
                          </button>
                        ))}
                      </div>
                    </label>
                  ))}
                </div>

                <div className="cad-action-row">
                  <button
                    type="button"
                    className="cad-btn is-primary"
                    disabled={!canMove || !Object.keys(absDraft).length || invalidMove}
                    title={disabledReason ?? undefined}
                    onClick={() => commitAbsolute()}
                  >
                    {tr("立即定位 (Enter)", "Apply Position")}
                  </button>
                  <button
                    type="button"
                    className="cad-btn"
                    disabled={!canMove}
                    data-testid="cad-find-free-spot"
                    onClick={() => editor.findFreeSpot()}
                    title={tr("自动寻找附近无碰撞合法空位", "Move to nearest collision-free valid spot")}
                  >
                    {tr("智能避让", "Free Spot")}
                  </button>
                  {Object.keys(absDraft).length > 0 && (
                    <button type="button" className="cad-btn" onClick={resetCoordinates}>
                      {tr("重置", "Reset")}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div
                className="cad-transform-form"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    commitOffset();
                  }
                }}
              >
                <div className="cad-xyz-grid">
                  {AXIS_META.map((axis) => (
                    <label key={`off-${axis.key}-${unit}`} className="cad-axis-field" title={tr(axis.hintZh, axis.hintEn)}>
                      <span className="cad-axis-label">
                        <i className="cad-axis-dot" style={{ background: axis.color }} />
                        Δ{axis.label}
                      </span>
                      <WorkbenchMeasureInput unit="mm" canonicalPrecision={3}
                        ariaLabel={`${axis.label} ${tr("三维偏移", "3D offset")}`}
                        empty={!!invalid[`off-${axis.key}`]}
                        value={delta[axis.key]}
                        min={-100000}
                        max={100000}
                        disabled={!canMove}
                        resetToken={coordinateReset}
                        showError
                        onValueChange={(v) => setDelta((s) => ({ ...s, [axis.key]: v }))}
                        onValidityChange={(v) => setInvalid((s) => ({ ...s, [`off-${axis.key}`]: !v }))}
                      />
                    </label>
                  ))}
                </div>
                <div className="cad-action-row">
                  <button
                    type="button"
                    className="cad-btn is-primary"
                    disabled={!canMove || invalidMove}
                    title={disabledReason ?? undefined}
                    onClick={commitOffset}
                  >
                    {tr("应用偏移 (Enter)", "Apply Offset")}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Grid & Snap + Rotate & Align */}
          <div className="cad-card">
            <div className="cad-two-col">
              <label className="cad-mini-field">
                <span>{tr("网格", "Grid")}</span>
                <WorkbenchMeasureInput unit="mm" canonicalPrecision={3}
                  ariaLabel={tr("编辑网格步长", "Edit grid step")}
                  empty={!!invalid.grid}
                  value={editor.grid}
                  min={0}
                  max={1000}
                  onValueChange={(grid) => editor.update({ grid })}
                  onValidityChange={(v) => setInvalid((s) => ({ ...s, grid: !v }))}
                />
              </label>
              <label className="cad-mini-field">
                <span>{tr("吸附", "Snap")}</span>
                <WorkbenchMeasureInput unit="mm" canonicalPrecision={3}
                  ariaLabel={tr("编辑吸附距离", "Edit snap distance")}
                  empty={!!invalid.snap}
                  value={editor.tolerance}
                  min={0}
                  max={500}
                  onValueChange={(tolerance) => editor.update({ tolerance })}
                  onValidityChange={(v) => setInvalid((s) => ({ ...s, snap: !v }))}
                />
              </label>
            </div>

            <div className="cad-btn-grid-3">
              <button type="button" className="cad-btn" disabled={!canMove} title={tr("快捷键 R", "Shortcut R")} onClick={() => editor.rotate(1)}>
                {tr("转 90°", "Rot 90°")}
              </button>
              <button type="button" className="cad-btn" disabled={!canMove} onClick={() => editor.rotate(2)}>
                180°
              </button>
              <button type="button" className={`cad-btn ${allLocked ? "is-active" : ""}`} disabled={!canSelect} onClick={editor.lock}>
                {tr(allLocked ? "解锁" : "锁定", allLocked ? "Unlock" : "Lock")}
              </button>
            </div>

            <div className="cad-btn-grid-4">
              {(
                [
                  ["minX", "贴柜头", "Front"],
                  ["minY", "贴左壁", "Left"],
                  ["maxY", "贴右壁", "Right"],
                  ["drop", "落地", "Drop"],
                ] as [AlignMode, string, string][]
              ).map(([m, zh, en]) => (
                <button key={m} type="button" className="cad-btn" disabled={!canMove} onClick={() => { resetCoordinates(); editor.align(m); }}>
                  {tr(zh, en)}
                </button>
              ))}
            </div>

            {editor.selected.length >= 3 && (
              <div className="cad-two-col">
                <button type="button" className="cad-btn" disabled={!canMove} onClick={() => editor.distribute("x")}>
                  {tr("X 等距", "Dist X")}
                </button>
                <button type="button" className="cad-btn" disabled={!canMove} onClick={() => editor.distribute("y")}>
                  {tr("Y 等距", "Dist Y")}
                </button>
              </div>
            )}
          </div>

          {/* Actionable Error Diagnostic Banner (CF-171) */}
          {editor.lastDiagnostic && editor.lastDiagnostic.type !== "none" ? (
            <div className="cad-alert-box" role="alert" data-testid="cad-diagnostic-alert">
              <div className="cad-alert-msg">
                {moveDiagnosticCopy(editor.lastDiagnostic, getAppLanguage())}
              </div>
              <div className="cad-alert-actions">
                {diagnosticBox && onLocateBox && (
                  <button
                    type="button"
                    className="cad-btn is-danger-ghost"
                    data-testid="cad-locate-error-btn"
                    onClick={() => { resetCoordinates(); onLocateBox(diagnosticBox.id); }}
                  >
                    {tr("定位箱体 {0}", "Locate {0}", [diagnosticBox.sku])}
                  </button>
                )}
                <button
                  type="button"
                  className="cad-btn"
                  disabled={!canMove}
                  data-testid="cad-fix-drop-btn"
                  onClick={() => { resetCoordinates(); editor.align("drop"); }}
                >
                  {tr("一键落地修复", "Auto Drop")}
                </button>
                {editor.undo.length > 0 && (
                  <button type="button" className="cad-btn" onClick={() => { resetCoordinates(); editor.undoEdit(); }}>
                    {tr("撤销恢复", "Undo")}
                  </button>
                )}
              </div>
            </div>
          ) : (
            editor.message && (
              <p className="cad-status-note" role="status">
                {trText(editor.message)}
              </p>
            )
          )}

          {/* Unloaded Cargo Pool (CF-172) */}
          <div className="cad-card">
            <div className="cad-card-title">
              <span>{tr("未装货物池（库存守恒）", "Unloaded Pool")}</span>
              <button
                type="button"
                className="cad-btn"
                disabled={!canMove || !canUsePool}
                onClick={editor.removeToPool}
              >
                {tr("退回余量", "Return")}
              </button>
            </div>
            {(editor.plan?.summaries ?? []).some((s) => s.unloaded > 0) && (
              <input
                type="search"
                className="cad-input"
                value={poolQuery}
                onChange={(e) => setPoolQuery(e.target.value)}
                placeholder={tr("搜索未装 SKU...", "Filter unloaded SKU...")}
                aria-label={tr("搜索未装 SKU", "Filter unloaded SKU")}
              />
            )}
            <div className="cad-pool-list">
              {unloadedSummaries.slice(0, 6).map((s) => (
                <button
                  key={s.productId}
                  type="button"
                  className="cad-pool-chip"
                  disabled={editor.disabled || !canUsePool}
                  onClick={() => editor.addFromPool(s.productId)}
                  title={`${s.sku}: ${s.unloaded}`}
                >
                  <span>+ {s.sku}</span>
                  <b>{s.unloaded}</b>
                </button>
              ))}
              {!unloadedSummaries.length && (
                <span className="cad-muted">
                  {canUsePool
                    ? tr("当前无匹配未装余货。", "No matching unloaded cartons.")
                    : tr("余量调拨适用于未交接的散箱混装方案。", "Pool transfers apply to loose mixed-order plans.")}
                </span>
              )}
            </div>
          </div>

          {/* Scenario Branches A/B/C (CF-172) */}
          <div className="cad-card">
            <div className="cad-card-title">
              <span>{tr("多方案分支 (A/B/C)", "Branches (A/B/C)")}</span>
            </div>
            <div className="cad-branch-create">
              <input
                type="text"
                className="cad-input"
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder={tr("分支名如 方案A", "e.g. Plan A")}
              />
              <button
                type="button"
                className="cad-btn"
                disabled={editor.disabled || !editor.plan}
                onClick={() => {
                  editor.saveBranch(branchName);
                  setBranchName("");
                }}
              >
                {tr("存分支", "Save")}
              </button>
            </div>
            {editor.branches.length > 0 && (
              <div className="cad-branch-list">
                {editor.branches.map((br) => (
                  <div
                    key={br.id}
                    className={`cad-branch-row ${editor.activeBranchId === br.id ? "is-active" : ""}`}
                  >
                    <div className="cad-branch-info">
                      <strong>{br.name}</strong>
                      <span>
                        {br.plan.metrics.loadedCount} {tr("箱", "ctns")} · {(br.plan.metrics.volumeUtilization * 100).toFixed(1)}% · {weight(br.plan.metrics.grossWeight)} {weightUnit}
                      </span>
                    </div>
                    <div className="cad-branch-ops">
                      <button type="button" className="cad-btn" onClick={() => editor.switchBranch(br.id)}>
                        {tr("切换", "Load")}
                      </button>
                      <button
                        type="button"
                        className="cad-btn"
                        aria-label={`${tr("删除分支", "Delete branch")} ${br.name}`}
                        onClick={() => editor.deleteBranch(br.id)}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer: Undo / Redo / Apply / Discard */}
          <div className="cad-footer-actions">
            <button type="button" className="cad-btn" disabled={!editor.undo.length || editor.disabled} onClick={() => { resetCoordinates(); editor.undoEdit(); }}>
              {tr("撤销", "Undo")}
            </button>
            <button type="button" className="cad-btn" disabled={!editor.redo.length || editor.disabled} onClick={() => { resetCoordinates(); editor.redoEdit(); }}>
              {tr("重做", "Redo")}
            </button>
            <button type="button" className="cad-btn is-primary" disabled={!editor.changed || editor.disabled || !editor.plan?.validation.valid} onClick={editor.apply}>
              {tr("采用方案", "Apply")}
            </button>
            <button type="button" className="cad-btn" disabled={!editor.changed} onClick={editor.discard}>
              {tr("放弃", "Discard")}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
