"use client";
import type { PackingResult, ProductInput } from "../lib/packing/types";
import { editorActions } from "./plan-editor-actions";
import { usePlanDraft } from "./use-plan-draft";

export type { PlanBranch } from "./use-plan-draft";

// Dedicated editors are themselves loaded on demand and have all actions
// immediately at mount. The main planner uses the same state hook earlier.
export function usePlanEditor(
  source: PackingResult | null,
  products: ProductInput[],
  disabled: boolean,
  onAdopt: (plan: PackingResult) => void,
  initiallyEnabled = false,
) {
  return usePlanDraft(editorActions, source, products, disabled, onAdopt, initiallyEnabled)!;
}

export type PlanEditor = ReturnType<typeof usePlanEditor>;
