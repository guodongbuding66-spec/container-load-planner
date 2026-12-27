"use client";

import { useEffect, useRef, useState } from "react";
import { deferredPanel } from "./deferred-panel";
import type { ContainerSpec } from "../lib/packing/types";
import { uldProfile } from "../lib/packing/uld-profile";
import { DimensionControls } from "./dimension-controls";
import { tr, useLanguage } from "./language";
import { TransportModelControls } from "./transport-appearance";
import { useDisplayMeasures } from "./workbench-units";

function LoadingPreview() {
  return <div className="scene-loading" role="status">{tr("正在准备三维视图…")}</div>;
}

const SpaceModelPreview = deferredPanel(() => import("./space-model-preview").then(m => m.SpaceModelPreview), {
  loading: LoadingPreview,
});

/** Layout and controls must be independent of when WebGL finishes loading.
 * The model and its camera stay in the same retained WizardGpuSlot. */
export function WizardSpacePreview({space, started}:{space:ContainerSpec; started:boolean}) {
  useLanguage();
  const units = useDisplayMeasures();
  const viewport = useRef<HTMLDivElement>(null);
  const [requested, setRequested] = useState(() => typeof window !== "undefined" &&
    (window.innerWidth > 900 || typeof window.IntersectionObserver !== "function"));
  useEffect(() => {
    if (requested || !started || !viewport.current) return;
    // On narrow screens the preview follows the order controls. Let an
    // importer use them without downloading the offscreen WebGL renderer.
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      setRequested(true);
    }, {rootMargin: "300px 0px"});
    observer.observe(viewport.current);
    return () => observer.disconnect();
  }, [requested, started]);
  const requestPreview = requested ? undefined : () => setRequested(true);
  return <section className="space-model-section" aria-label={`${tr("装载空间三维模型","Load space 3D model")} · ${units.dimensions(space.length,space.width,space.height)}`}
    onPointerDownCapture={requestPreview} onFocusCapture={requestPreview}>
    <TransportModelControls showDimensions={false}/>
    <div className="model-preview-controls"><DimensionControls/></div>
    <div className="wizard-space-viewport" data-air={!!uldProfile(space)} ref={viewport}>
      {started && requested ? <SpaceModelPreview space={space} wizardStepPreview/> : <LoadingPreview/>}
    </div>
    <p className="model-reference-note">{tr("通用外形示意，标注为可用装载空间。", "The generic model shows the usable cargo dimensions.")}</p>
  </section>;
}
