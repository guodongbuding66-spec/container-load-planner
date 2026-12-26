"use client";

import { scenePointerEvents } from "./scene-pointer-events";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
function subscribeDarkTheme(cb: () => void) {
  if (typeof document === "undefined") return () => {};
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => obs.disconnect();
}
function getDarkThemeSnapshot() {
  return typeof document !== "undefined" && document.documentElement.getAttribute("data-theme") === "dark";
}
function useIsDarkTheme() {
  return useSyncExternalStore(subscribeDarkTheme, getDarkThemeSnapshot, () => false);
}
import { Canvas } from "@react-three/fiber";
import { PauseParkedSpacePreview } from "./wizard-canvas-activity";
import * as THREE from "three";
import { Layers3, PackageOpen, Box } from "lucide-react";
import { deckSupportHeight, completePackagingTare } from "../lib/packing/deck-support";
import { DEFAULT_PACKAGING, packagingHeight, packagingInterior } from "../lib/packing/packaging";
import { tr, useLanguage } from "./language";
import { useDisplayMeasures } from "./workbench-units";
import type { ContainerSpec, FloorPalletConfig, PlacedPallet } from "../lib/packing/types";
import type { CameraView, SceneSize } from "../lib/packing/camera-fit";
import { transportSceneBounds } from "../lib/packing/transport-model";
import { RenderQualityContextLoss, RenderQualityControl, RenderQualityEnvironment, RenderQualityFrameProbe, RenderQualityProvider, useRenderQuality } from "./render-quality";
import { useWebGLSupport } from "./use-webgl-support";
import { SceneCameraController } from "../lib/packing/scene-camera";
import { PalletStructures } from "./scene-details";
import { SceneDimensions } from "./scene-dimensions";
import { DimensionControls } from "./dimension-controls";
import type { DimensionBounds } from "../lib/packing/scene-dimensions";
import {ViewportRenderer} from "./viewport-renderer";
import { SceneCameraRig } from "./scene-camera-rig";
import { uldProfile } from "../lib/packing/uld-profile";
import { TransportModel } from "./transport-model";
import { TransportModelControls, useTransportAppearance } from "./transport-appearance";
import { ModelPreviewFallback } from "./model-preview-fallback";
import type { PalletRecipePreview } from "../lib/packing/pallet-recipe";

function PackagingLighting({reduced}:{reduced:boolean}) {
  return <>
    <hemisphereLight color="#f7fbff" groundColor="#bdb4a4" intensity={reduced?1.22:.88}/>
    <directionalLight position={[3,5,4]} color="#fff4e3" intensity={reduced?2.6:2.1} castShadow={!reduced} shadow-mapSize={1024} shadow-radius={3}
      shadow-camera-left={-3} shadow-camera-right={3} shadow-camera-top={3} shadow-camera-bottom={-3}
      shadow-normalBias={.002} shadow-bias={-.00016}/>
    <directionalLight position={[-3,2,-2]} color="#d9e9ff" intensity={reduced ? .85 : .67}/>
    {!reduced&&<mesh rotation={[-Math.PI/2,0,0]} position={[0,-.003,0]} receiveShadow>
      <planeGeometry args={[30,30]}/><shadowMaterial transparent opacity={.28}/>
    </mesh>}
  </>;
}

export function SpaceModelPreview({ pallet, space, trial, appearanceOnly = false, wizardStepPreview = false, onPalletChange }: { onPalletChange?:(value:FloorPalletConfig)=>void;pallet?: FloorPalletConfig; space?: ContainerSpec; trial?:PalletRecipePreview; appearanceOnly?: boolean; wizardStepPreview?:boolean }) {
  useLanguage();
  const appearance = useTransportAppearance();
  const units = useDisplayMeasures();
  const webglSupported=useWebGLSupport();
  const [contextLost,setContextLost]=useState(false);
  const reportContextLoss=useCallback(()=>setContextLost(true),[]);
  const renderQuality=useRenderQuality({webglSupported,contextLost});
  const reduced=renderQuality.quality==="lite";
  const glOptions = useMemo(() => ({
    antialias: !reduced, powerPreference: reduced ? "low-power" as const : "high-performance" as const,
  }), [reduced]);
  const [wireframe,setWireframe]=useState(false);
  const [view, setView] = useState<CameraView>("perspective");
  const [inspection, setInspection] = useState<"model"|"base"|"interior">(trial?"interior":"model");
  const [touchActive, setTouchActive] = useState(false);
  const [fitVersion,setFitVersion] = useState(0);
  const [controller, setController] = useState(() => new SceneCameraController());
  const crate = !!pallet && packagingInterior(pallet).crate;
  const isBase = crate && inspection === "base";
  const isInside = crate && inspection === "interior" && pallet?.packaging?.lid === true;
  const model = useMemo(() => {
    if (!pallet?.packaging || !crate) return pallet;
    if (isBase) return {...pallet, packaging:{...pallet.packaging,enclosure:"none" as const,lid:false,frameBracing:undefined,deckSupports:undefined}};
    if (isInside) return {...pallet, packaging:{...pallet.packaging,lid:false}};
    return pallet;
  }, [pallet, crate, isBase, isInside]);
  // The saved height includes the lid. Use the inspected geometry for both renderers.
  const shownTrial=useMemo(()=>isBase?undefined:
    isInside && model && trial ? {...trial,height:packagingHeight(model)} : trial,
    [isBase,isInside,model,trial]);
  const length=model?.length??space?.length??1200,width=model?.width??space?.width??800,height=shownTrial?.height??(model?(packagingInterior(model).crate?packagingHeight(model):model.height+deckSupportHeight(model)):space?.height??144);
  const scale=3/Math.max(length,width,height),offset=useMemo(()=>new THREE.Vector3(-length*scale/2,0,-width*scale/2),[length,width,scale]);
  const base=useMemo<PlacedPallet[]>(()=>[{id:"preview",presetId:model?.presetId??"preview",name:model?.name??"",x:0,y:0,z:0,dx:length,dy:width,dz:model?.height??height,packaging:model?.packaging,enclosureHeight:model&&packagingInterior(model).crate?height:undefined,weight:model?completePackagingTare(model):0,maxLoad:model?.maxLoad??0,orientation:"LWH"}],[model,length,width,height]);
  const dimensionBounds=useMemo<DimensionBounds>(()=>({min:[-length*scale/2,0,-width*scale/2],max:[length*scale/2,height*scale,width*scale/2]}),[length,width,height,scale]);
  const containerSize=useMemo<SceneSize>(()=>[length*scale,height*scale,width*scale],[length,height,width,scale]);
  const sceneBounds=useMemo(()=>space?transportSceneBounds(space,scale,appearance.mode,0):undefined,[space,scale,appearance.mode]);
  const isDarkTheme = useIsDarkTheme();
  const air = !!space && !!uldProfile(space);
  const overviewDirection = useMemo<SceneSize>(()=>model ? [.69,.66,1] : air ? [1,.24,.43] : [.57,.45,1],[model,air]);
  const showDimensions = appearance.dimensions && !appearanceOnly;
  const updateFinish=(patch:Partial<NonNullable<FloorPalletConfig["packaging"]>>)=>{if(pallet)onPalletChange?.({...pallet,packaging:{...DEFAULT_PACKAGING,...pallet.packaging,...patch}});};
  if (![length,width,height].every(v=>Number.isFinite(v)&&v>0)) return <div className="space-model-preview model-invalid"><p>{tr("填写有效的长、宽、高后显示尺寸模型。")}</p></div>;
  const fallback = <ModelPreviewFallback key={view==="bottom"?"underside":"overview"} underside={view==="bottom"} space={space} pallet={model} trial={shownTrial} mode={pallet&&wireframe?"wireframe":appearance.mode} transparency={appearance.transparency} showDimensions={showDimensions}/>;
  const viewport = <>
    <RenderQualityControl {...renderQuality}/>
    {contextLost&&<button type="button" className="button small" onClick={()=>setContextLost(false)}>{tr("重试 3D","Retry 3D")}</button>}
    <div style={air&&!wizardStepPreview?{minHeight:"clamp(280px, 45dvh, 480px)"}:undefined} className={`space-model-preview fitted-model-preview${touchActive?" touch-active":""}`}>
      <ViewportRenderer key={wizardStepPreview?undefined:fitVersion} resetKey={`${length}-${width}-${height}`} fallback={fallback} forceFallback={contextLost}>
        <Canvas events={scenePointerEvents} frameloop="demand" dpr={reduced?1:[1,1.5]} gl={glOptions} shadows={!!model&&!reduced}>
          {wizardStepPreview&&<PauseParkedSpacePreview/>}
          <RenderQualityProvider high={!reduced}>
          <RenderQualityContextLoss onLoss={reportContextLoss}/>
          <RenderQualityEnvironment/>
          {renderQuality.monitor&&<RenderQualityFrameProbe onSlow={renderQuality.reduceForFrames}/>}
          <color attach="background" args={[isDarkTheme ? "#131b24" : "#f2f5f6"]}/>
          {model?<><PackagingLighting reduced={reduced}/><PalletStructures pallets={base} scale={scale} offset={offset} reduced={reduced} wireframe={wireframe}/></>:
            space&&<><hemisphereLight color="#edf5fa" groundColor="#8e8272" intensity={reduced?1.6:1.06}/><directionalLight position={[2,5,4]} intensity={reduced?2:1.65}/><TransportModel space={space} scale={scale} mode={appearance.mode} transparency={appearance.transparency} reduced={reduced}/></>}
          {shownTrial?.placements.map(box=><mesh key={box.id} position={[
            offset.x+(box.x+box.dx/2)*scale,
            (shownTrial.config.height+box.z+box.dz/2)*scale,
            offset.z+(box.y+box.dy/2)*scale,
          ]}>
            <boxGeometry args={[box.dx*scale,box.dz*scale,box.dy*scale]}/>
            <meshStandardMaterial color={box.color}/>
          </mesh>)}
          {showDimensions&&<SceneDimensions bounds={dimensionBounds} values={{L:length,W:width,H:height}} unit={appearance.dimensionUnit} fontSize={appearance.dimensionFontSize} style={appearance.dimensionStyle} rulerStep={appearance.dimensionRulerStep} precision={appearance.dimensionPrecision} lineColor={appearance.dimensionLineColor} textColor={appearance.dimensionTextColor}/>}
          <SceneCameraRig controller={controller} containerSize={containerSize} sceneBounds={sceneBounds} overviewDirection={overviewDirection} annotationPadding={showDimensions?30:0} view={view} projection="orthographic" onInteraction={()=>setView("free")} enablePan={false}/>
          </RenderQualityProvider>
        </Canvas>
      </ViewportRenderer>
    </div>
    <div className="model-preview-guide">
      <button type="button" className="button small" onClick={()=>{setView("perspective");setController(new SceneCameraController());setFitVersion(v=>v+1);}}>{tr("适配视图","Fit view")}</button>
      {model&&(!crate||isBase)&&!shownTrial&&<button type="button" className="button small" aria-pressed={view==="bottom"} onClick={()=>setView(view==="bottom"?"perspective":"bottom")}>{tr("查看底板","View underside")}</button>}
      <span>{tr("拖动旋转 · 滚轮缩放","Drag to rotate · scroll to zoom")}</span>
      <button type="button" className="button small model-touch-toggle" aria-pressed={touchActive} onClick={()=>setTouchActive(active=>!active)}>{touchActive?tr("完成旋转，继续滚动","Done rotating"):tr("触控旋转模型","Rotate with touch")}</button>
    </div>
  </>;
  if (wizardStepPreview) return viewport;
  return <section className="space-model-section" aria-label={`${model ? tr("托盘三维模型","Pallet 3D model") : tr("装载空间三维模型","Load space 3D model")} · ${units.dimensions(length,width,height)}`}>
    {!model&&<TransportModelControls showDimensions={false}/>}
    {(crate||!appearanceOnly)&&<div className="model-preview-controls">
      {crate&&<div className="model-inspection" role="group" aria-label={tr("查看包装部位","Inspect packaging")}>
        <button type="button" className="button small" aria-pressed={!isBase&&!isInside} onClick={()=>setInspection("model")}><Box size={14}/>{tr("外观","Exterior")}</button>
        {pallet.packaging?.lid&&<button type="button" className="button small" aria-pressed={isInside} onClick={()=>setInspection("interior")}><PackageOpen size={14}/>{tr("开盖","Lid off")}</button>}
        <button type="button" className="button small" aria-pressed={isBase} onClick={()=>setInspection("base")}><Layers3 size={14}/>{tr("底座","Base")}</button>
      </div>}
      {!appearanceOnly&&<DimensionControls compact={!!trial}/>}
    </div>}
    {pallet&&onPalletChange&&<div className="packaging-appearance-controls">
      <label>{tr("材质","Material")}<select aria-label={tr("预览包装材质","Preview packaging material")} value={pallet.packaging?.material??"wood"} onChange={e=>updateFinish({material:e.target.value as "wood"|"plywood"|"plastic"|"steel"})}>
        <option value="wood">{tr("实木","Wood")}</option><option value="plywood">{tr("胶合板","Plywood")}</option><option value="plastic">{tr("塑料","Plastic")}</option><option value="steel">{tr("钢材","Steel")}</option>
      </select></label>
      <label>{tr("颜色","Color")}<input type="color" aria-label={tr("包装颜色","Packaging color")} value={pallet.packaging?.color??DEFAULT_PACKAGING.color} onChange={e=>updateFinish({color:e.target.value})}/></label>
      <label>{tr("不透明度","Opacity")}<input type="range" aria-label={tr("包装不透明度","Packaging opacity")} min={0} max={100} step={5} value={Math.round((pallet.packaging?.opacity??1)*100)} onChange={e=>updateFinish({opacity:Number(e.target.value)/100})}/><output>{Math.round((pallet.packaging?.opacity??1)*100)}%</output></label>
      <button type="button" className="button small" aria-pressed={wireframe} onClick={()=>setWireframe(v=>!v)}>{tr("线框","Wireframe")}</button>
    </div>}
    {viewport}
    {!pallet&&<p className="model-reference-note">{tr("通用外形示意，标注为可用装载空间。", "The generic model shows the usable cargo dimensions.")}</p>}
  </section>;
}
