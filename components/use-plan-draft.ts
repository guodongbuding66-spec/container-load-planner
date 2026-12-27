"use client";
import { useCallback, useMemo, useState } from "react";
import type { EditorActions } from "./plan-editor-actions";
import type { AlignMode, Delta, EditGroup, MoveDiagnostic, PivotMode, SnapMatch } from "../lib/packing/plan-edit";
import type { PalletEdit, PalletOrderConsolidationEdit } from "../lib/packing/pallet-edit";
import { palletAnchors } from "../lib/packing/floor-pallets";
import type { PackingResult, ProductInput } from "../lib/packing/types";
import { getAppLanguage, tr } from "./language";
import { moveDiagnosticCopy } from "../lib/packing/move-copy";

export interface PlanBranch {
  id: string;
  name: string;
  note: string;
  savedAt: string;
  plan: PackingResult;
}

type State = {
  sourceKey: string;
  source: PackingResult | null;
  plan: PackingResult | null;
  undo: PackingResult[];
  redo: PackingResult[];
  ids: string[];
  enabled: boolean;
  rectangle: boolean;
  group: EditGroup;
  transformMode: "floor" | "translate" | "rotate";
  axisLock: "all" | "x" | "y" | "z" | "xy";
  grid: number;
  tolerance: number;
  pivot: PivotMode;
  message: string;
  lastDiagnostic: MoveDiagnostic | null;
  previewDelta: Delta | null;
  previewSnaps: SnapMatch[];
  previewDiagnostic: MoveDiagnostic | null;
  branches: PlanBranch[];
  activeBranchId: string | null;
};

function stableSourceKey(source: PackingResult | null): string {
  if (!source) return "empty";
  return `${source.id}|${source.container.id}|${source.strategy}|${source.placements.length}`;
}

const initial = (source: PackingResult | null, enabled: boolean): State => ({
  sourceKey: stableSourceKey(source),
  source,
  plan: source,
  undo: [],
  redo: [],
  ids: [],
  enabled,
  rectangle: false,
  group: "selection",
  transformMode: "translate",
  axisLock: "all",
  grid: 10,
  tolerance: 30,
  pivot: "min",
  message: "",
  lastDiagnostic: null,
  previewDelta: null,
  previewSnaps: [],
  previewDiagnostic: null,
  branches: [],
  activeBranchId: null,
});

export function usePlanDraft(
  actions: EditorActions | null,
  source: PackingResult | null,
  products: ProductInput[],
  disabled: boolean,
  onAdopt: (plan: PackingResult) => void,
  initiallyEnabled = false,
) {
  const [stored, setStored] = useState<State>(() => initial(source, initiallyEnabled));
  const nextKey = stableSourceKey(source);
  // Keyed by stable sourceKey instead of object reference identity so UI rerenders never wipe drafts.
  const state = stored.sourceKey === nextKey ? stored : initial(source, initiallyEnabled);

  const update = useCallback(
    (patch: Partial<State>) =>
      setStored((s) => ({
        ...(s.sourceKey === nextKey ? s : initial(source, initiallyEnabled)),
        ...patch,
      })),
    [nextKey, source, initiallyEnabled],
  );

  const selected = useMemo(
    () => (actions && state.plan ? actions.expandSelection(state.plan, state.ids, state.group) : []),
    [actions, state.plan, state.ids, state.group],
  );

  const selectedPalletIds = useMemo(() => {
    if (!state.plan?.pallets?.length) return new Set<string>();
    const known = new Set(state.plan.pallets.map((p) => p.id));
    const set = new Set<string>();
    for (const id of state.ids) {
      if (known.has(id)) set.add(id);
    }
    if (state.group === "pallet") {
      for (const b of selected) {
        for (const pid of b.palletIds ?? []) set.add(pid);
      }
    }
    return set;
  }, [state.plan, state.ids, state.group, selected]);

  const bounds = useMemo(() => {
    if (!actions || !state.plan) return null;
    const movingPallets = palletAnchors(state.plan.pallets ?? []).filter((p) => selectedPalletIds.has(p.id));
    return actions.selectionBounds([...selected, ...movingPallets]);
  }, [actions, state.plan, selected, selectedPalletIds]);

  const attempt = useCallback(
    (
      action: () => PackingResult,
      message = tr("调整通过校验；采用后同步指标与导出。", "Edit validated. Apply to update totals and exports."),
      diagnosticOnFail?: () => MoveDiagnostic,
    ) => {
      if (disabled) return false;
      try {
        const nextPlan = action();
        const hasDraftError = nextPlan.validation && nextPlan.validation.valid === false;
        const draftErrMsg = hasDraftError
          ? (nextPlan.validation.errors?.[0] ?? tr("草稿存在冲突，请调整位置或点击一键落地/智能避让后再采用。", "Draft has conflicts; adjust or use Drop/Find Free Spot before applying."))
          : message;
        const conflict: MoveDiagnostic | null = hasDraftError
          ? { type: "invalid", conflictIds: state.ids, detail: draftErrMsg, messageZh: draftErrMsg, messageEn: "Invalid position." }
          : null;
        update({
          plan: nextPlan,
          undo: [...state.undo.slice(-29), state.plan!],
          redo: [],
          message: conflict
            ? tr("已移动（草稿待解决冲突：{0}）", "Moved in draft (conflict: {0})", [moveDiagnosticCopy(conflict, getAppLanguage())])
            : message,
          lastDiagnostic: conflict,
          previewDelta: null,
          previewSnaps: [],
          previewDiagnostic: null,
        });
        return true;
      } catch (e) {
        const diag = diagnosticOnFail ? diagnosticOnFail() : null;
        const msg = diag ? moveDiagnosticCopy(diag, getAppLanguage()) : e instanceof Error ? e.message : String(e);
        update({
          message: msg,
          lastDiagnostic: diag,
          previewDelta: null,
          previewSnaps: [],
          previewDiagnostic: null,
        });
        return false;
      }
    },
    [disabled, state.ids, state.plan, state.undo, update],
  );

  const revalidate = useCallback(
    (plan: PackingResult) => {
      if (!actions) throw new Error("Editor is not loaded");
      const checked = actions.revisePackingResult(plan, plan.placements, products, plan.pallets);
      return plan.engineVersion === checked.engineVersion &&
        JSON.stringify(plan.cargoDetails) === JSON.stringify(checked.cargoDetails)
        ? plan
        : checked;
    },
    [actions, products],
  );

  const replay = useCallback(
    (redo: boolean) => {
      if (disabled) return;
      const target = (redo ? state.redo : state.undo).at(-1);
      if (!target) return;
      try {
        const plan = target.validation?.valid === false ? target : revalidate(target);
        update(
          redo
            ? { plan, redo: state.redo.slice(0, -1), undo: [...state.undo, state.plan!], message: "", lastDiagnostic: null }
            : { plan, undo: state.undo.slice(0, -1), redo: [...state.redo, state.plan!], message: "", lastDiagnostic: null },
        );
      } catch (e) {
        update({ message: e instanceof Error ? e.message : String(e) });
      }
    },
    [disabled, revalidate, state.plan, state.redo, state.undo, update],
  );

  const setDragPreview = useCallback(
    (rawDelta: Delta | null) => {
      if (!actions || !rawDelta || !state.plan || !bounds) {
        update({ previewDelta: null, previewSnaps: [], previewDiagnostic: null });
        return;
      }
      const movingPallets = palletAnchors(state.plan.pallets ?? []).filter((p) => selectedPalletIds.has(p.id));
      const snapRes = actions.snapGroupTranslationDetailed(
        state.plan,
        [...selected, ...movingPallets],
        rawDelta,
        state.grid,
        state.tolerance,
      );
      const diag = actions.diagnoseMoveFailure(state.plan, products, state.ids, state.group, snapRes.delta, false);
      update({
        previewDelta: snapRes.delta,
        previewSnaps: snapRes.snaps,
        previewDiagnostic: diag,
      });
    },
    [actions, bounds, products, selected, selectedPalletIds, state.grid, state.group, state.ids, state.plan, state.tolerance, update],
  );

  const saveBranch = useCallback(
    (name?: string, note = "") => {
      if (!state.plan) return;
      const label = name?.trim() || `${tr("方案", "Plan")} ${String.fromCharCode(65 + (state.branches.length % 26))}`;
      const branch: PlanBranch = {
        id: `branch-${Date.now()}-${state.branches.length + 1}`,
        name: label,
        note,
        savedAt: new Date().toLocaleTimeString(),
        plan: structuredClone(state.plan),
      };
      update({
        branches: [...state.branches, branch],
        activeBranchId: branch.id,
        message: tr("已保存分支「{0}」用于多方案对比。", "Saved branch \"{0}\" for comparison.", [label]),
      });
    },
    [state.branches, state.plan, update],
  );

  const switchBranch = useCallback(
    (branchId: string) => {
      const target = state.branches.find((b) => b.id === branchId);
      if (!target || !state.plan) return;
      try {
        const checked = target.plan.validation.valid ? revalidate(target.plan) : target.plan;
        update({
          plan: checked,
          undo: [...state.undo.slice(-29), state.plan],
          redo: [],
          activeBranchId: branchId,
          ids: [],
          message: tr("已切换至方案分支「{0}」。", "Switched to branch \"{0}\".", [target.name]),
          lastDiagnostic: null,
        });
      } catch (e) {
        update({ message: e instanceof Error ? e.message : String(e) });
      }
    },
    [revalidate, state.branches, state.plan, state.undo, update],
  );

  const deleteBranch = useCallback(
    (branchId: string) => {
      update({
        branches: state.branches.filter((b) => b.id !== branchId),
        activeBranchId: state.activeBranchId === branchId ? null : state.activeBranchId,
      });
    },
    [state.activeBranchId, state.branches, update],
  );

  // Keep the draft in this stable hook while the scene is hidden or a chunk
  // is retried. No consumer receives a partially usable edit controller.
  if (!actions) return null;
  const {
    addBoxFromUnloadedPool,
    alignSelection,
    diagnoseMoveFailure,
    distributeSelection,
    editPlan,
    expandSelection,
    findFreeSpotForSelection,
    moveToAbsolutePosition,
    removeSelectedToUnloadedPool,
    rotateSelection,
    resolveMovingPalletIds,
    snapGroupTranslationDetailed,
    editPalletContents, editPalletOrder, revisePackingResult,
  } = actions;

  const resetPlacement = () => {
    if (disabled || !state.source || !state.plan || state.plan === state.source) return;
    update({
      plan: state.source, undo: [...state.undo.slice(-29), state.plan], redo: [], ids: [],
      activeBranchId: null, lastDiagnostic: null, previewDelta: null, previewSnaps: [], previewDiagnostic: null,
      message: tr("已复位到本轮编辑前的摆位。可撤销本次复位。", "Restored the arrangement from before this editing session. You can undo the reset."),
    });
  };

  const moveChecked = (ids: string[], group: EditGroup, delta: Delta, snap: boolean, rotate: boolean) => {
    const plan = state.plan;
    if (!plan) return false;
    const grid = snap ? state.grid : 0;
    const tolerance = snap ? state.tolerance : 0;
    return attempt(() => editPlan(plan, products, ids, group, delta, grid, tolerance, rotate),
      undefined,
      () => {
        const cartons = expandSelection(plan, ids, group);
        const palletIds = resolveMovingPalletIds(plan, ids, group, cartons);
        const anchors = palletAnchors(plan.pallets ?? []).filter(p => palletIds.has(p.id));
        const target = rotate ? delta : snapGroupTranslationDetailed(plan, [...cartons, ...anchors], delta, grid, tolerance).delta;
        return diagnoseMoveFailure(plan, products, ids, group, target, rotate);
      });
  };

  return {
    ...state,
    resetPlacement,
    selected,
    selectedPalletIds,
    bounds,
    disabled,
    changed: state.plan !== state.source,
    update,
    setDragPreview,
    moveFloorSelection: (ids: string[], group: EditGroup, delta: Delta) =>
      moveChecked(ids, group, delta, true, false),
    select: (id: string, add = false) =>
      update({
        ids: add ? (state.ids.includes(id) ? state.ids.filter((x) => x !== id) : [...state.ids, id]) : [id],
        lastDiagnostic: null,
      }),
    selectPallet: (palletId: string, add = false) =>
      update({
        group: "pallet",
        ids: add ? (state.ids.includes(palletId) ? state.ids.filter((x) => x !== palletId) : [...state.ids, palletId]) : [palletId],
        lastDiagnostic: null,
      }),
    selectMany: (ids: string[], add = false) =>
      update({
        ids: add ? [...new Set([...state.ids, ...ids])] : ids,
        lastDiagnostic: null,
      }),
    selectBySku: (sku: string) => {
      if (!state.plan) return;
      const matching = state.plan.placements.filter((b) => b.sku === sku).map((b) => b.id);
      update({ ids: matching, group: "selection", lastDiagnostic: null });
    },
    move: (delta: Delta, rotate = false, bypassSnap = false) =>
      moveChecked(state.ids, state.group, delta, !bypassSnap, rotate),
    moveAbsolute: (target: Partial<Delta>) =>
      !!state.plan &&
      attempt(
        () => moveToAbsolutePosition(state.plan!, products, state.ids, state.group, target, state.pivot),
        tr("绝对坐标定位已校验并更新草稿。", "Absolute coordinate move validated in draft."),
        () => {
          const ref = bounds;
          const d: Delta = ref
            ? {
                x: target.x !== undefined ? target.x - (state.pivot === "center" ? ref.x + ref.dx / 2 : ref.x) : 0,
                y: target.y !== undefined ? target.y - (state.pivot === "center" ? ref.y + ref.dy / 2 : ref.y) : 0,
                z: target.z !== undefined ? target.z - (state.pivot === "center" ? ref.z + ref.dz / 2 : ref.z) : 0,
              }
            : { x: 0, y: 0, z: 0 };
          return diagnoseMoveFailure(state.plan!, products, state.ids, state.group, d, false);
        },
      ),
    rotate: (quarterTurns: 1 | 2 | 3 = 1) =>
      !!state.plan &&
      attempt(
        () => rotateSelection(state.plan!, products, state.ids, state.group, quarterTurns),
        tr("已水平旋转 {0}° 并通过校验。", "Rotated {0}° and validated.", [quarterTurns * 90]),
        () => diagnoseMoveFailure(state.plan!, products, state.ids, state.group, { x: 0, y: 0, z: 0 }, true),
      ),
    align: (mode: AlignMode) =>
      !!state.plan &&
      attempt(
        () => alignSelection(state.plan!, products, state.ids, state.group, mode),
        tr("对齐/落地操作已校验并更新草稿。", "Alignment validated in draft."),
      ),
    nudge: (axis: "x" | "y" | "z", stepMm: number) =>
      !!state.plan &&
      attempt(
        () =>
          editPlan(
            state.plan!,
            products,
            state.ids,
            state.group,
            { x: axis === "x" ? stepMm : 0, y: axis === "y" ? stepMm : 0, z: axis === "z" ? stepMm : 0 },
            0,
            0,
            false,
          ),
        tr("已沿 {0} 轴微调 {1}{2} mm。", "Nudged {0} by {1}{2} mm.", [axis.toUpperCase(), stepMm > 0 ? "+" : "", stepMm]),
      ),
    findFreeSpot: () =>
      !!state.plan &&
      attempt(
        () => findFreeSpotForSelection(state.plan!, products, state.ids, state.group),
        tr("已自动避让并落位至最近无碰撞位置。", "Moved to nearest collision-free valid spot."),
      ),
    distribute: (axis: "x" | "y") =>
      !!state.plan &&
      attempt(
        () => distributeSelection(state.plan!, products, state.ids, axis),
        tr("已沿 {0} 轴等距分布所选箱体。", "Distributed selected cartons along {0}.", [axis.toUpperCase()]),
      ),
    addFromPool: (productId: string, preferredPos?: Delta) =>
      !!state.plan &&
      attempt(
        () => addBoxFromUnloadedPool(state.plan!, products, productId, preferredPos),
        tr("已从未装货物池装入 1 箱（库存守恒）。", "Added 1 carton from unloaded pool (inventory conserved)."),
      ),
    removeToPool: () =>
      !!state.plan &&
      attempt(
        () => {
          const next = removeSelectedToUnloadedPool(state.plan!, products, state.ids, state.group);
          return next;
        },
        tr("已将所选货物退回未装货物池（库存守恒）。", "Returned selected cargo to unloaded pool (inventory conserved)."),
      ),
    palletEdit: (id: string, action: PalletEdit) =>
      !!state.plan &&
      attempt(
        () => editPalletContents(state.plan!, products, id, action),
        action.type === "copy-layout"
          ? `${tr("批量摆放已校验并套用到编辑草稿", "Batch layout validated and copied to the draft")} · ${action.targetIds.length} ${tr("托", "pallets")}`
          : action.type === "refill"
            ? `${tr("补货已校验并写入草稿", "Refill validated and added to the draft")} · +${action.additions.length} ${tr("箱", "cartons")}`
            : action.type === "consolidate"
              ? `${tr("联合重排已写入草稿，已释放", "Consolidation added to the draft, released")} ${action.releaseId}`
              : undefined,
      ),
    palletOrderEdit: (edit: PalletOrderConsolidationEdit) =>
      !!state.plan &&
      attempt(
        () => editPalletOrder(state.plan!, products, edit),
        `${tr("全单减托已写入草稿", "Order consolidation added to the draft")} · ${tr("释放", "Released")} ${edit.steps.length} ${tr("托", "pallets")}`,
      ),
    lock: () =>
      !!state.plan &&
      attempt(
        () =>
          revisePackingResult(
            state.plan!,
            state.plan!.placements.map((b) =>
              selected.some((s) => s.id === b.id) ? { ...b, locked: !selected.every((s) => s.locked) } : b,
            ),
            products,
            state.plan!.pallets,
          ),
        selected.every((s) => s.locked)
          ? tr("已解除所选箱位锁定。", "Unlocked selected cargo.")
          : tr("已锁定所选箱位（局部重排时保持不动）。", "Locked selected cargo."),
      ),
    undoEdit: () => replay(false),
    redoEdit: () => replay(true),
    saveBranch,
    switchBranch,
    deleteBranch,
    apply: () => {
      if (state.plan?.validation.valid && !disabled) {
        try {
          onAdopt(revalidate(state.plan));
        } catch (e) {
          update({ message: e instanceof Error ? e.message : String(e) });
        }
      }
    },
    discard: () => setStored(initial(source, initiallyEnabled)),
  };
}
