"use client";
import { useEffect } from "react";
import {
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
  selectionBounds,
  snapGroupTranslationDetailed,
} from "../lib/packing/plan-edit";
import { editPalletContents, editPalletOrder } from "../lib/packing/pallet-edit";
import { revisePackingResult } from "../lib/packing/engine-core";

// Result-only operations. Adding an order set to a pallet reaches the entire
// packing search. Keep that dependency out of empty workbench sessions.
export const editorActions = {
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
  selectionBounds,
  snapGroupTranslationDetailed,
  editPalletContents, editPalletOrder, revisePackingResult,
};
export type EditorActions = typeof editorActions;

export function EditorActionsLoader({onReady}:{onReady:(actions:EditorActions)=>void}) {
  useEffect(()=>onReady(editorActions),[onReady]);
  return null;
}
