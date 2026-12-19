"use client";

import { Box, PanelsTopLeft, ScanLine } from "lucide-react";
import { useRef, useState, type ComponentProps, type ReactNode } from "react";
import { tr, useLanguage } from "./language";
import { OrthographicViews } from "./orthographic-views";
import { useWebGLSupport } from "./use-webgl-support";

type Props = ComponentProps<typeof OrthographicViews> & {
  scene: ReactNode;
  actions?: ReactNode;
  viewRevision?: number;
};

// Do not prepare GPU assets on a partial snapshot of a known large order.
export function autoOpenPlanView(requestedCount:number,visiblePlanSize:number){
  return requestedCount<200&&visiblePlanSize<200;
}

export function PlanViews({ scene, actions, viewRevision = 0, onViewSelect, ...projections }: Props) {
  useLanguage();
  const [activated,setActivated]=useState(false);
  const modelButton=useRef<HTMLButtonElement>(null);
  const [initialViewRevision]=useState(viewRevision);
  // Entering the viewport is not explicit user intent. The existing locate
  // action advances the revision and the user's open button stays sticky,
  // including calculation/strategy snapshots rendered after it.
  const ready=activated||viewRevision!==initialViewRevision||autoOpenPlanView(
    projections.result.metrics.requestedCount,projections.result.placements.length,
  );
  const webglSupported = useWebGLSupport(ready);
  const topViewOnly = webglSupported === false;
  const [diagramRevision, setDiagramRevision] = useState<number | null>(null);
  const diagram = diagramRevision===viewRevision;
  return <div className="plan-views" data-loading-view-state={ready?"open":"deferred"}>
    <div className="plan-view-bar">
      <div className="plan-view-switch" role="group" aria-label={tr("查看方式","View mode")}>
        <button ref={modelButton} type="button" aria-pressed={ready&&!diagram} onClick={() => {setActivated(true);setDiagramRevision(null);}}>
          {topViewOnly ? <><ScanLine size={16}/>{tr("交互俯视图","Interactive top view")}</> : <><Box size={16}/>{tr("三维模型","3D model")}</>}
        </button>
        <button type="button" aria-pressed={diagram} onClick={() => setDiagramRevision(viewRevision)}><PanelsTopLeft size={16}/>{tr("三视图","Orthographic views")}</button>
      </div>
      {actions}
    </div>
    <div className="plan-view-model" hidden={diagram}>{ready?scene:<div className="scene-loading">
      <p>{tr("大订单先显示计算结果。需要查看箱位时，再打开装载视图。","Large orders show calculation results first. Open the loading view when you need to inspect positions.")}</p>
      <button type="button" className="button" onClick={()=>{setActivated(true);modelButton.current?.focus({preventScroll:true});}}>{tr("打开装载视图","Open loading view")}</button>
    </div>}</div>
    {(diagram || projections.renderPrintSvg) && <section className="viewer-projections plan-view-diagrams" hidden={!diagram}
      aria-label={webglSupported ? tr("三视图相机控制") : tr("三视图","Orthographic views")}>
      <OrthographicViews {...projections} onViewSelect={webglSupported ? onViewSelect : undefined}/>
    </section>}
  </div>;
}
