"use client";
import { useState } from "react";
import type { PlanEditor } from "./use-plan-editor";
import { NumericInput } from "./numeric-input";
import { tr, trText, useLanguage } from "./language";
import type { AlignMode, Delta, EditGroup, PivotMode } from "../lib/packing/plan-edit";
import { canEditPoolInventory } from "../lib/packing/plan-edit";

type DisplayUnit = "mm" | "cm" | "in";

function mmToDisplay(mm: number, unit: DisplayUnit): number {
  if (unit === "cm") return mm / 10;
  if (unit === "in") return mm / 25.4;
  return mm;
}

function displayToMm(val: number, unit: DisplayUnit): number {
  if (unit === "cm") return val * 10;
  if (unit === "in") return val * 25.4;
  return val;
}

export function SceneEditPanel({ editor }: { editor: PlanEditor }) {
  useLanguage();
  const [mode, setMode] = useState<"absolute" | "offset">("absolute");
  const [unit, setUnit] = useState<DisplayUnit>("mm");
  const [delta, setDelta] = useState({ x: 0, y: 0, z: 0 });
  const [absDraft, setAbsDraft] = useState<Partial<Delta>>({});
  const [invalid, setInvalid] = useState<Record<string, boolean>>({});
  const [branchName, setBranchName] = useState("");

  const bounds = editor.bounds;

  // Keep absolute coordinates synchronized with live selection & pivot
  const syncKey = bounds
    ? `${bounds.x}:${bounds.y}:${bounds.z}:${bounds.dx}:${bounds.dy}:${bounds.dz}:${editor.pivot}:${unit}`
    : "";
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey);
  if (prevSyncKey !== syncKey) {
    setPrevSyncKey(syncKey);
    setAbsDraft({});
    setInvalid(fields => ({ grid: fields.grid, snap: fields.snap }));
  }

  const invalidMove = Object.entries(invalid).some(([field, isInvalid]) =>
    isInvalid && (field === "grid" || field === "snap" || field.startsWith(mode === "absolute" ? "abs-" : "off-")),
  );
  const selectMode = (next: typeof mode) => {
    if (mode === next) return;
    setInvalid(fields => ({ grid: fields.grid, snap: fields.snap }));
    setMode(next);
  };

  const commitAbsolute = () => {
    if (!editor.selected.length || !Object.keys(absDraft).length || invalidMove || editor.disabled) return;
    editor.moveAbsolute(absDraft);
  };

  const commitOffset = () => {
    if (!editor.selected.length || invalidMove || editor.disabled) return;
    const ok = editor.move(delta, false, true);
    if (ok) {
      setDelta({ x: 0, y: 0, z: 0 });
    }
  };

  const unloadedSummaries = (editor.plan?.summaries ?? []).filter((s) => s.unloaded > 0);
  const canMove = editor.selected.length > 0 && !editor.disabled;
  const canUsePool = editor.plan !== null && canEditPoolInventory(editor.plan);
  const allLocked = editor.selected.length > 0 && editor.selected.every((b) => b.locked);

  return (
    <section className="scene-inspector-section scene-edit-panel">
      <h3>{tr("CAD 三维自由编辑", "CAD 3D Transform Editor")}</h3>
      <label className="scene-inspector-check">
        <input
          type="checkbox"
          checked={editor.enabled}
          disabled={editor.disabled}
          onChange={(e) => editor.update({ enabled: e.target.checked, rectangle: false })}
        />
        {tr("启用箱位与整托编辑", "Enable carton & pallet editing")}
      </label>

      {editor.enabled && (
        <>
          <p style={{ fontSize: 12, lineHeight: 1.45 }}>
            {tr(
              "拖动三轴手柄可实时跟随预览，松开自动校验提交；输入绝对坐标或偏移按 Enter 立即生效，Esc 取消。",
              "Drag the 3-axis gizmo for live entity preview; press Enter on coordinates/offsets to commit immediately.",
            )}
          </p>

          <div className="scene-inspector-actions" style={{ flexWrap: "wrap" }}>
            <button aria-pressed={editor.rectangle} onClick={() => editor.update({ rectangle: !editor.rectangle })}>
              {tr("框选货物", "Marquee select")}
            </button>
            <select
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
            <select
              aria-label={tr("坐标单位", "Coordinate unit")}
              value={unit}
              onChange={(e) => setUnit(e.target.value as DisplayUnit)}
              style={{ width: 68 }}
            >
              <option value="mm">mm</option>
              <option value="cm">cm</option>
              <option value="in">in</option>
            </select>
          </div>

          <p style={{ fontSize: 12, margin: "4px 0" }}>
            <strong>
              {tr("已选", "Selected")} {editor.selected.length} {tr("箱", "cartons")}
            </strong>
            {editor.selectedPalletIds.size > 0 && (
              <span>
                {" "}
                · {editor.selectedPalletIds.size} {tr("托", "pallets")}
              </span>
            )}
            {bounds && (
              <span style={{ opacity: 0.78 }}>
                {" "}
                · {Math.round(bounds.dx)}×{Math.round(bounds.dy)}×{Math.round(bounds.dz)} mm
              </span>
            )}
          </p>

          {/* 3ds Max Transform Type-In: Absolute vs Relative Offset */}
          <div
            style={{
              display: "flex",
              gap: 4,
              margin: "6px 0",
              borderBottom: "1px solid var(--line, #e2e8f0)",
              paddingBottom: 6,
            }}
          >
            <button
              type="button"
              aria-pressed={mode === "absolute"}
              onClick={() => selectMode("absolute")}
              style={{ flex: 1, fontWeight: mode === "absolute" ? 700 : 400 }}
            >
              {tr("绝对坐标", "Absolute")}
            </button>
            <button
              type="button"
              aria-pressed={mode === "offset"}
              onClick={() => selectMode("offset")}
              style={{ flex: 1, fontWeight: mode === "offset" ? 700 : 400 }}
            >
              {tr("相对偏移", "Offset Δ")}
            </button>
          </div>

          {mode === "absolute" ? (
            <div
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitAbsolute();
                }
              }}
            >
              <label style={{ fontSize: 12 }}>
                {tr("基准点 Pivot", "Pivot")}
                <select
                  aria-label={tr("基准点", "Pivot")}
                  value={editor.pivot}
                  onChange={(e) => editor.update({ pivot: e.target.value as PivotMode })}
                >
                  <option value="min">{tr("最小角 (柜头/左壁/底面)", "Min corner")}</option>
                  <option value="center">{tr("包络中心", "Bounds center")}</option>
                </select>
              </label>
              {(["x", "y", "z"] as const).map((axis, index) => (
                <label key={`abs-${index}-${syncKey}`}>
                  {axis.toUpperCase()} ({unit})
                  <NumericInput
                    ariaLabel={`${axis.toUpperCase()} ${tr("绝对坐标", "absolute coordinate")}`}
                    value={mmToDisplay(absDraft[axis] ?? (bounds ? bounds[axis] + (editor.pivot === "center" ? [bounds.dx, bounds.dy, bounds.dz][index] / 2 : 0) : 0), unit)}
                    min={-100000}
                    max={100000}
                    onValueChange={(v) => setAbsDraft((s) => ({ ...s, [axis]: displayToMm(v, unit) }))}
                    onValidityChange={(v) => setInvalid((s) => ({ ...s, [`abs-${axis}`]: !v }))}
                  />
                </label>
              ))}
              <div className="scene-inspector-actions">
                <button disabled={!canMove || !Object.keys(absDraft).length || invalidMove} onClick={commitAbsolute}>
                  {tr("立即定位 (Enter)", "Apply Position")}
                </button>
              </div>
            </div>
          ) : (
            <div
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitOffset();
                }
              }}
            >
              {(["x", "y", "z"] as const).map((axis) => (
                <label key={`off-${axis}-${unit}`}>
                  Δ{axis.toUpperCase()} {tr("偏移", "offset")} ({unit})
                  <NumericInput
                    ariaLabel={`${axis.toUpperCase()} ${tr("三维偏移", "3D offset")}`}
                    value={mmToDisplay(delta[axis], unit)}
                    min={-100000}
                    max={100000}
                    onValueChange={(v) => setDelta((s) => ({ ...s, [axis]: displayToMm(v, unit) }))}
                    onValidityChange={(v) => setInvalid((s) => ({ ...s, [`off-${axis}`]: !v }))}
                  />
                </label>
              ))}
              <div className="scene-inspector-actions">
                <button disabled={!canMove || invalidMove} onClick={commitOffset}>
                  {tr("验证移动 (Enter)", "Apply Offset")}
                </button>
              </div>
            </div>
          )}

          {/* Snap & Grid */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginTop: 6 }}>
            <label>
              {tr("网格 mm", "Grid mm")}
              <NumericInput
                ariaLabel={tr("编辑网格步长", "Edit grid step")}
                value={editor.grid}
                min={0}
                max={1000}
                onValueChange={(grid) => editor.update({ grid })}
                onValidityChange={(v) => setInvalid((s) => ({ ...s, grid: !v }))}
              />
            </label>
            <label>
              {tr("吸附 mm", "Snap mm")}
              <NumericInput
                ariaLabel={tr("编辑吸附距离", "Edit snap distance")}
                value={editor.tolerance}
                min={0}
                max={500}
                onValueChange={(tolerance) => editor.update({ tolerance })}
                onValidityChange={(v) => setInvalid((s) => ({ ...s, tolerance: !v }))}
              />
            </label>
          </div>

          {/* Rotation, Lock, Align, Drop, Distribute */}
          <div className="scene-inspector-actions" style={{ flexWrap: "wrap", marginTop: 6 }}>
            <button disabled={!canMove} onClick={() => editor.rotate(1)}>
              {tr("水平转 90°", "Rotate 90°")}
            </button>
            <button disabled={!canMove} onClick={() => editor.rotate(2)}>
              180°
            </button>
            <button disabled={!canMove} onClick={editor.lock}>
              {tr(allLocked ? "解除锁定" : "锁定箱位", allLocked ? "Unlock" : "Lock")}
            </button>
          </div>

          <div className="scene-inspector-actions" style={{ flexWrap: "wrap", marginTop: 4 }}>
            {(
              [
                ["minX", "贴柜头", "Front"],
                ["minY", "贴左壁", "Left"],
                ["maxY", "贴右壁", "Right"],
                ["drop", "自动落地", "Drop"],
              ] as [AlignMode, string, string][]
            ).map(([m, zh, en]) => (
              <button key={m} disabled={!canMove} onClick={() => editor.align(m)}>
                {tr(zh, en)}
              </button>
            ))}
            {editor.selected.length >= 3 && (
              <>
                <button disabled={!canMove} onClick={() => editor.distribute("x")}>
                  {tr("X等距", "Dist X")}
                </button>
                <button disabled={!canMove} onClick={() => editor.distribute("y")}>
                  {tr("Y等距", "Dist Y")}
                </button>
              </>
            )}
          </div>

          {/* Unloaded Cargo Pool (Inventory Conserving) */}
          <div style={{ marginTop: 8, paddingTop: 6, borderTop: "1px solid var(--line, #e2e8f0)" }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              {tr("未装货物池（库存守恒）", "Unloaded Pool (Inventory Safe)")}
            </div>
            <div className="scene-inspector-actions" style={{ flexWrap: "wrap" }}>
              <button disabled={!canMove || !canUsePool} onClick={editor.removeToPool}>
                {tr("移出选中到余量", "Return Selected")}
              </button>
              {unloadedSummaries.slice(0, 4).map((s) => (
                <button
                  key={s.productId}
                  disabled={editor.disabled || !canUsePool}
                  onClick={() => editor.addFromPool(s.productId)}
                  title={`${s.sku}: ${s.unloaded}`}
                >
                  + {s.sku} ({s.unloaded})
                </button>
              ))}
            </div>
            {!canUsePool && <p>{tr("余量调拨适用于未交接的散箱混装完整方案。", "Inventory transfers require a complete loose mixed-order plan before handover.")}</p>}
          </div>

          {/* Multi-Scenario A/B/C Branches */}
          <div style={{ marginTop: 8, paddingTop: 6, borderTop: "1px solid var(--line, #e2e8f0)" }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              {tr("多方案分支实验 (A/B/C)", "Scenario Branches (A/B/C)")}
            </div>
            <div style={{ display: "flex", gap: 4 }}>
              <input
                type="text"
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder={tr("分支名如 方案A", "e.g. Plan A")}
                style={{ flex: 1, minWidth: 0, fontSize: 12, padding: "4px 6px" }}
              />
              <button
                type="button"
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
              <div style={{ display: "grid", gap: 4, marginTop: 6 }}>
                {editor.branches.map((br) => (
                  <div
                    key={br.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 4,
                      fontSize: 11,
                      padding: "4px 6px",
                      borderRadius: 6,
                      border:
                        editor.activeBranchId === br.id
                          ? "1px solid var(--teal, #0f766e)"
                          : "1px solid var(--line, #e2e8f0)",
                    }}
                  >
                    <span>
                      <strong>{br.name}</strong> · {br.plan.metrics.loadedCount} {tr("箱", "ctns")} ·{" "}
                      {(br.plan.metrics.volumeUtilization * 100).toFixed(1)}%
                    </span>
                    <span style={{ display: "flex", gap: 4 }}>
                      <button type="button" onClick={() => editor.switchBranch(br.id)}>
                        {tr("切换", "Load")}
                      </button>
                      <button type="button" aria-label={`${tr("删除分支", "Delete branch")} ${br.name}`} onClick={() => editor.deleteBranch(br.id)}>
                        ×
                      </button>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Undo / Redo / Apply / Discard */}
          <div className="scene-inspector-actions" style={{ marginTop: 8 }}>
            <button disabled={!editor.undo.length || editor.disabled} onClick={editor.undoEdit}>
              {tr("撤销", "Undo")}
            </button>
            <button disabled={!editor.redo.length || editor.disabled} onClick={editor.redoEdit}>
              {tr("重做", "Redo")}
            </button>
            <button disabled={!editor.changed || editor.disabled} onClick={editor.apply}>
              {tr("采用手动方案", "Apply edits")}
            </button>
            <button disabled={!editor.changed} onClick={editor.discard}>
              {tr("放弃调整", "Discard edits")}
            </button>
          </div>

          {/* Conflict / Status Feedback */}
          {editor.lastDiagnostic && editor.lastDiagnostic.type !== "none" ? (
            <div
              role="alert"
              style={{
                marginTop: 6,
                padding: "6px 8px",
                borderRadius: 6,
                background: "rgba(239, 68, 68, 0.12)",
                border: "1px solid rgba(239, 68, 68, 0.45)",
                color: "#b91c1c",
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {tr(editor.lastDiagnostic.messageZh, editor.lastDiagnostic.messageEn)}
            </div>
          ) : (
            editor.message && <p role="status">{trText(editor.message)}</p>
          )}
        </>
      )}
    </section>
  );
}
