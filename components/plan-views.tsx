"use client";

import { Box, PanelsTopLeft, ScanLine } from "lucide-react";
import { useState, type ComponentProps, type ReactNode } from "react";
import { tr, useLanguage } from "./language";
import { OrthographicViews } from "./orthographic-views";
import { useWebGLSupport } from "./use-webgl-support";

type Props = ComponentProps<typeof OrthographicViews> & {
  scene: ReactNode;
  actions?: ReactNode;
  viewRevision?: number;
  settled?:boolean;
};

// Streamed snapshots of a large order can arrive several times per second.
// Mount the viewer as soon as the result settles, even if part of the order did not fit.
export function autoOpenPlanView(requestedCount:number,visiblePlanSize:number,settled=false){
  return settled || (requestedCount<200&&visiblePlanSize<200);
}

export function PlanViews({ scene, actions, viewRevision = 0, onViewSelect, settled=true, ...projections }: Props) {
  useLanguage();
  const [activated,setActivated]=useState(false);
  const [initialViewRevision]=useState(viewRevision);
  const ready=activated||viewRevision!==initialViewRevision||autoOpenPlanView(
    projections.result.metrics.requestedCount,projections.result.placements.length,settled,
  );
  const webglSupported = useWebGLSupport(ready);
  const topViewOnly = webglSupported === false;
  const [diagramRevision, setDiagramRevision] = useState<number | null>(null);
  const diagram = diagramRevision===viewRevision;
  return <div className="plan-views" data-loading-view-state={ready?"open":"deferred"}>
    <div className="plan-view-bar">
      <div className="plan-view-switch" role="group" aria-label={tr("查看方式","View mode")}>
        <button type="button" aria-pressed={ready&&!diagram} onClick={() => {setActivated(true);setDiagramRevision(null);}}>
          {topViewOnly ? <><ScanLine size={16}/>{tr("交互俯视图","Interactive top view")}</> : <><Box size={16}/>{tr("三维模型","3D model")}</>}
        </button>
        <button type="button" aria-pressed={diagram} onClick={() => setDiagramRevision(viewRevision)}><PanelsTopLeft size={16}/>{tr("三视图","Orthographic views")}</button>
      </div>
      {actions}
    </div>
    <div className="plan-view-model" hidden={diagram}>{ready?scene:<div className="scene-loading">
      <p role="status">{tr("计算中")}…</p>
    </div>}</div>
    {(diagram || projections.renderPrintSvg) && <section className="viewer-projections plan-view-diagrams" hidden={!diagram}
      aria-label={webglSupported ? tr("三视图相机控制") : tr("三视图","Orthographic views")}>
      <OrthographicViews {...projections} onViewSelect={webglSupported ? onViewSelect : undefined}/>
    </section>}
  </div>;
}
