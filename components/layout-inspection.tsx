"use client";
import {useState} from "react";
import type {PackingResult,ProductInput} from "../lib/packing/types";
import type {CameraProjection,CameraView} from "../lib/packing/camera-fit";
import {RESULT_LAYOUTS,type ResultLayout} from "../lib/packing/result-layout-options";
import {workspaceKind} from "../lib/packing/workspace-kind";
import {tr,useLanguage} from "./language";
import {FeatureDialog} from "./feature-dialog";
import {PlanViews} from "./plan-views";
import {SceneErrorBoundary} from "./scene-error-boundary";
import {deferredPanel} from "./deferred-panel";

const Scene=deferredPanel(()=>import("./container-scene").then(m=>m.ContainerScene),{sceneBoundary:true});

// No plan editor, plan replacement or export callbacks enter this modal.
export function LayoutInspection({layout,plan,products,onClose}:{
  layout:ResultLayout;plan:PackingResult;products:ProductInput[];onClose:()=>void;
}){
  const language=useLanguage();
  const [view,setView]=useState<CameraView>("perspective");
  const [projection,setProjection]=useState<CameraProjection>("perspective");
  const label=RESULT_LAYOUTS.find(item=>item.id===layout)!;
  const [visible]=useState(()=>new Set(plan.placements.map(b=>b.productId)));
  const n=plan.placements.length;
  const count=n+" / "+products.reduce((sum,p)=>sum+p.quantity,0)+" "+tr("箱","cartons");
  return <FeatureDialog wide onClose={onClose} title={tr(label.zh,label.en)+" · "+workspaceKind[language][2]+" · "+count}
    subtitle={tr("只采用装齐并通过排布筛查的布局。不合格的试算不会替换当前方案。","Only complete layouts that pass screening are selectable. Rejected trials never replace the current plan.")}>
    <div data-testid="layout-inspection" data-layout={layout}>
      {n>0&&plan.validation.valid?<PlanViews result={plan} visibleProducts={visible} visibleCount={n}
        primaryCountLabel={count} activeView={projection==="orthographic"?view:"free"}
        onViewSelect={next=>{setProjection("orthographic");setView(next);}}
        scene={<SceneErrorBoundary resetKey={plan.id}>
          <Scene products={products} result={plan} visibleProducts={visible} visibleCount={n}
            cameraView={view} projectionMode={projection} onCameraViewChange={setView} onProjectionModeChange={setProjection}/>
        </SceneErrorBoundary>}/>:<p>{tr("未通过复核","Review hold")}</p>}
      {plan.summaries.map(p=><span key={p.productId} className="helper-text"> <bdi>{p.sku}</bdi> × {p.loaded} · </span>)}
    </div>
  </FeatureDialog>;
}
