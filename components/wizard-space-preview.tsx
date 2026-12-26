"use client";

import dynamic from "next/dynamic";
import type { ContainerSpec } from "../lib/packing/types";
import { uldProfile } from "../lib/packing/uld-profile";
import { DimensionControls } from "./dimension-controls";
import { tr, useLanguage } from "./language";
import { TransportModelControls } from "./transport-appearance";
import { useDisplayMeasures } from "./workbench-units";

function LoadingPreview() {
  return <div className="scene-loading" role="status">{tr("正在准备三维视图…")}</div>;
}

const SpaceModelPreview = dynamic(() => import("./space-model-preview").then(m => m.SpaceModelPreview), {
  ssr: false, loading: LoadingPreview,
});

/** Layout and controls must be independent of when WebGL finishes loading.
 * The model and its camera stay in the same retained WizardGpuSlot. */
export function WizardSpacePreview({space, started}:{space:ContainerSpec; started:boolean}) {
  useLanguage();
  const units = useDisplayMeasures();
  return <section className="space-model-section" aria-label={`${tr("装载空间三维模型","Load space 3D model")} · ${units.dimensions(space.length,space.width,space.height)}`}>
    <TransportModelControls showDimensions={false}/>
    <div className="model-preview-controls"><DimensionControls/></div>
    <div className="wizard-space-viewport" data-air={!!uldProfile(space)}>
      {started ? <SpaceModelPreview space={space} wizardStepPreview/> : <LoadingPreview/>}
    </div>
    <p className="model-reference-note">{tr("通用外形示意，标注为可用装载空间。", "The generic model shows the usable cargo dimensions.")}</p>
  </section>;
}
