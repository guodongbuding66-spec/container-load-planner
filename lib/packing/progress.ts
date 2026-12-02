import type { PackingResult, PlacedBox } from "./types";
import { visibleCartonCount } from "./inspection";

export type PackingProgressSummary = {
  isSetMode: boolean;
  visibleCartons: number;
  totalCartons: number;
  completedSets: number;
  totalSets: number;
  currentPlacement?: PlacedBox;
  currentSetNumber?: number;
  currentSetItemNumber?: number;
  currentSetCartons?: number;
};

/** Prefix totals follow executable carton order; visibility filters do not alter a load. */
export function packingCapacityPrefixes(result:PackingResult){
  const perCargo=new Map(result.summaries.map(s=>[s.productId,{volume:s.loaded?s.loadedVolume/s.loaded:0}]));
  const volumes=[0],weights=[0];
  for(const box of result.placements){
    volumes.push(volumes.at(-1)!+(perCargo.get(box.productId)?.volume??box.dx*box.dy*box.dz));
    weights.push(weights.at(-1)!+box.weight);
  }
  return {volumes,weights};
}

function setKey(box: PlacedBox) {
  return box.setCode && box.setNumber !== undefined
    ? `${box.setCode}\u0000${box.setNumber}`
    : null;
}

/**
 * Converts the box-by-box animation cursor into an honest set-level summary.
 * A set is counted as completed only after every carton belonging to that set
 * is visible. The underlying cursor remains carton-based so the loading order
 * and support dependencies are never falsified.
 */
export function summarizePackingProgress(result: PackingResult, visibleCount: number): PackingProgressSummary {
  const totalCartons = result.placements.length;
  const visibleCartons = visibleCartonCount(visibleCount,totalCartons);
  const currentPlacement = visibleCartons > 0 ? result.placements[visibleCartons - 1] : undefined;
  const isSetMode = result.mode === "single" && result.setSummaries.length > 0;

  if (!isSetMode) {
    return {
      isSetMode: false,
      visibleCartons,
      totalCartons,
      completedSets: 0,
      totalSets: 0,
      currentPlacement,
    };
  }

  const expectedBySet = new Map<string, number>();
  const visibleBySet = new Map<string, number>();
  for (const box of result.placements) {
    const key = setKey(box);
    if (key) expectedBySet.set(key, (expectedBySet.get(key) ?? 0) + 1);
  }
  for (const box of result.placements.slice(0, visibleCartons)) {
    const key = setKey(box);
    if (key) visibleBySet.set(key, (visibleBySet.get(key) ?? 0) + 1);
  }

  const fallbackCartonsPerSet = result.setSummaries[0]?.cartonsPerSet ?? 1;
  const tracedTotalSets = expectedBySet.size;
  const totalSets = tracedTotalSets || result.setSummaries[0]?.loadedSets || Math.floor(totalCartons / fallbackCartonsPerSet);
  const completedSets = tracedTotalSets
    ? [...expectedBySet].filter(([key, expected]) => (visibleBySet.get(key) ?? 0) >= expected).length
    : Math.min(totalSets, Math.floor(visibleCartons / fallbackCartonsPerSet));
  const currentSetSummary = currentPlacement?.setCode
    ? result.setSummaries.find((item) => item.setCode === currentPlacement.setCode)
    : result.setSummaries[0];

  return {
    isSetMode: true,
    visibleCartons,
    totalCartons,
    completedSets,
    totalSets,
    currentPlacement,
    currentSetNumber: currentPlacement?.setNumber,
    currentSetItemNumber: currentPlacement?.setItemNumber,
    currentSetCartons: currentSetSummary?.cartonsPerSet ?? fallbackCartonsPerSet,
  };
}

export type PalletPlaybackStep = {
  stepIndex: number;
  kind: "pallet" | "loose";
  visibleCount: number;
  cartonCount: number;
  palletId?: string;
  palletNumber?: number;
  palletName?: string;
  x: number;
  y: number;
  z: number;
  sku?: string;
};

export type PalletPlaybackPlan = {
  isPalletMode: boolean;
  steps: PalletPlaybackStep[];
  totalPallets: number;
};

/**
 * In palletized container loading ("先打托再装柜"), playback must step pallet-by-pallet
 * (one whole prebuilt pallet unit per step) rather than carton-by-carton.
 * Loose reserved cartons (if any) keep individual steps in their exact loading order.
 */
export function buildPalletPlaybackSteps(result: PackingResult): PalletPlaybackPlan {
  if (result.workflow !== "palletized" || !result.pallets?.length || !result.placements.length) {
    return { isPalletMode: false, steps: [], totalPallets: 0 };
  }
  const hasPalletBox = result.placements.some((b) => (b.palletIds?.length ?? 0) > 0);
  if (!hasPalletBox) {
    return { isPalletMode: false, steps: [], totalPallets: 0 };
  }
  const palletById = new Map(result.pallets.map((p) => [p.id, p]));
  const steps: PalletPlaybackStep[] = [];
  let palletNumber = 0;
  let i = 0;
  while (i < result.placements.length) {
    const first = result.placements[i];
    const pid = first.palletIds?.[0];
    if (pid) {
      let j = i + 1;
      while (j < result.placements.length && result.placements[j].palletIds?.[0] === pid) {
        j++;
      }
      palletNumber += 1;
      const pallet = palletById.get(pid);
      steps.push({
        stepIndex: steps.length + 1,
        kind: "pallet",
        visibleCount: j,
        cartonCount: j - i,
        palletId: pid,
        palletNumber,
        palletName: pallet?.name || pid,
        x: pallet?.x ?? first.x,
        y: pallet?.y ?? first.y,
        z: pallet?.z ?? first.z,
      });
      i = j;
    } else {
      steps.push({
        stepIndex: steps.length + 1,
        kind: "loose",
        visibleCount: i + 1,
        cartonCount: 1,
        x: first.x,
        y: first.y,
        z: first.z,
        sku: first.sku,
      });
      i += 1;
    }
  }
  return { isPalletMode: true, steps, totalPallets: palletNumber };
}

export function palletStepIndexForCount(plan: PalletPlaybackPlan, visibleCount: number): number {
  if (!plan.isPalletMode || !Number.isFinite(visibleCount) || visibleCount <= 0) return 0;
  let low=0,high=plan.steps.length;
  while(low<high){const mid=Math.floor((low+high)/2);if(plan.steps[mid].visibleCount<visibleCount)low=mid+1;else high=mid;}
  return Math.min(plan.steps.length,low+1);
}

/** Shared slider contract: palletized plans expose only complete-unit boundaries. */
export function playbackSlider(plan:PalletPlaybackPlan,visibleCount:number,totalCartons:number){
  const total=plan.isPalletMode?plan.steps.length:totalCartons;
  const value=plan.isPalletMode?palletStepIndexForCount(plan,visibleCount):visibleCartonCount(visibleCount,totalCartons);
  return {max:total,value,toCartonCount:(step:number)=>{
    const index=visibleCartonCount(step,total);
    return plan.isPalletMode?(index?plan.steps[index-1].visibleCount:0):index;
  }};
}
