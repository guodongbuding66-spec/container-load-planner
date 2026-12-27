"use client";
import {palletLoadEnvelope} from "../lib/packing/unit-envelope";
import type {MeasurementOverlay} from "../lib/packing/saved-measurements";
import { ULD_PREFIX, uldProfile } from "../lib/packing/uld-profile";
import {siteExclusionBoxes} from "../lib/packing/site-exclusions";
import {inspectReeferAirflow} from "../lib/packing/trade-compliance";

import { cargoShapeOf } from "../lib/packing/cargo-shape";
import { cargoShapeGeometry } from "../lib/packing/cargo-shape-geometry";
import { Canvas, useThree } from "@react-three/fiber";
import { scenePointerEvents } from "./scene-pointer-events";
import { useEffect, useLayoutEffect, useImperativeHandle, useMemo, useRef, useState, useSyncExternalStore } from "react";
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
import * as THREE from "three";
import type { Ref } from "react";
import {kraftSurface,useKraftMaps,type CartonTapeBand} from "./carton-pbr";
import { CARTON_FACE_BASES, cartonPhysicalMarkFace } from "../lib/packing/carton-mark-placement";
import { resolveMarkBoard } from "../lib/packing/shipping-mark-artwork";
import { boxFaceTexture, CargoSurfaceLabels, ExclusionSurfaceLabel, MetricLabel, PalletStructures, EmbeddedPalletStructures, SelectionOutline, useShippingMarkCanvas } from "./scene-details";
import { SceneDimensions } from "./scene-dimensions";
import { LoadingSceneFallback } from "./loading-scene-fallback";
import {ViewportRenderer} from "./viewport-renderer";
import { sceneMeasurement } from "../lib/packing/scene-dimensions";
import { palletAnchors } from "../lib/packing/floor-pallets";
import { SceneFullscreen } from "./scene-fullscreen";
import { SceneViewToolbar } from "./scene-view-toolbar";
import {tr, useLanguage} from "./language";
import {
  type CameraProjection,
  type CameraView,
  type SceneSize,
} from "../lib/packing/camera-fit";
import { SceneCameraController } from "../lib/packing/scene-camera";
import { SceneCameraRig } from "./scene-camera-rig";
import { TransportModel } from "./transport-model";
import { useTransportAppearance } from "./transport-appearance";
import { transportSceneBounds, type TransportDisplayMode } from "../lib/packing/transport-model";
import { RenderQualityControl, RenderQualityEnvironment, RenderQualityFrameProbe, RenderQualityProvider, useIsHighRenderQuality, useRenderQuality } from "./render-quality";
import { useWebGLSupport } from "./use-webgl-support";
import { analyzeEmptySpaces } from "../lib/packing/free-space";
import { analyzeLoads, type HeatMode } from "../lib/packing/load-analysis";
import { SceneSpacePanel } from "./scene-space-panel";
import { SceneLoadPanel } from "./scene-load-panel";
import { SceneAccessPanel } from "./scene-access-panel";
import { SceneEditPanel } from "./scene-edit-panel";
import { SceneEditHandles } from "./scene-edit-handles";
import { SceneFloorDrag } from "./scene-floor-drag";
import { focusBounds } from "../lib/packing/review-focus";
import { SceneAnalysisOverlay, type AnalysisRegion } from "./scene-analysis-overlay";
import type { PlanEditor } from "./use-plan-editor";
import type { PackingResult, ProductInput, PlacedBox, OrientationCode } from "../lib/packing/types";
import { EMPTY_SECTION, inspectBoxes, isolationKey, sectionBox, pointInSection, type Point3, type Section } from "../lib/packing/inspection";
import { inspectionPallets, isolatedBounds, selectedBounds, indexPalletCargo } from "../lib/packing/scene-view-scope";
import { useSceneInspection } from "./use-scene-inspection";
import { SceneInspector } from "./scene-inspector";
import { SceneWorkbench } from "./scene-workbench";
import { SceneMeasurement } from "./scene-measurement";
import { SectionGeometry } from "./section-geometry";
import {sceneCargoGeometry,sceneRotation} from "../lib/packing/scene-pose";
import {physicalSize} from "../lib/packing/pose-frame";
import { cartonTextureEdge } from "../lib/packing/scene-texture-budget";
import { buildPalletPlaybackSteps, playbackSlider } from "../lib/packing/progress";

type Props = {
  /** Manifest placement IDs representing complete loaded pallets, not individual cartons. */
  handlingPalletIds?: ReadonlySet<string>;
  transportGap?: AnalysisRegion;
  locateRef?: Ref<(id:string,step?:boolean)=>void>;
  editor?:PlanEditor;
  products?:ProductInput[];
  onAdopt?:(plan:PackingResult)=>void;
  presentation?: boolean;
  compactPreview?: boolean;
  active?: boolean;
  externalEditorControls?: boolean;
  result: PackingResult | null;
  visibleProducts: Set<string>;
  visibleCount: number;
  onVisibleCountChange?: (count: number) => void;
  cameraView: CameraView;
  projectionMode: CameraProjection;
  onCameraViewChange: (view: CameraView) => void;
  onProjectionModeChange: (projection: CameraProjection) => void;
};

type InstanceGroup = {
  productId: string;
  sku: string;
  orientation: string;
  orientationSigns?: PlacedBox["orientationSigns"];
  cargoType?: ProductInput["cargoType"];
  cargoShape?: ProductInput["cargoShape"];
  solidModel?:ProductInput["solidModel"];
  shapeAxis?: ProductInput["shapeAxis"];
  shapeTopRatio?: number;
  shapeWallRatio?: number;
  shapeWallHeightRatio?: number;
  shapeStepLengthRatio?: number;
  shapeStepHeightRatio?: number;
  baseHeight?: number;
  handlingPallet?: boolean;
  color: string;
  heatTint?: boolean;
  capacity: number;
  example: PlacedBox;
  boxes: PlacedBox[];
  sources: PlacedBox[];
  shippingMark?: ProductInput["shippingMark"];
};

type InstanceBatch = Omit<InstanceGroup,"boxes"|"sources">;

/** Keep complete-plan capacity independent of the clipped or playing subset.
 * A heat override with the same RGB still uses its distinct material. */
export function cargoRenderBatchKey(box:PlacedBox,heatColor?:string,handlingPalletIds?:ReadonlySet<string>){
  const key=JSON.stringify([...physicalSize(box),box.productId,box.sku,box.orientation,box.orientationSigns??null,
    heatColor??box.color,heatColor!==undefined]);
  return handlingPalletIds?.has(box.id) ? "handling:"+key : key;
}

// A manifest records an overall envelope. Keep the illustrative base inside
// its original height axis, without inventing carton rows or solver supports.
function handlingBaseHeight(box:PlacedBox,measured?:number){
  const height=physicalSize(box)[box.orientation.indexOf("H")];
  if(!Number.isFinite(height)||height<=0)return 0;
  return measured && measured>0 && measured<height ? measured : Math.min(144,height/6);
}

export function cargoRenderBatches(placements:readonly PlacedBox[],cargoDetails:PackingResult["cargoDetails"],heatColors?:ReadonlyMap<string,string>,handlingPalletIds?:ReadonlySet<string>,collisionProxy=false){
  const plan=new Map<string,InstanceBatch>();
  for(const box of placements){
    const heatColor=heatColors?.get(box.id),key=cargoRenderBatchKey(box,heatColor,handlingPalletIds),entry=plan.get(key);
    if(entry){entry.capacity++;continue;}
    const meta=cargoDetails?.[box.productId];
    const handlingPallet=handlingPalletIds?.has(box.id)&&!meta?.solidModel&&cargoShapeOf(meta??{})==="box";
    const baseHeight=handlingPallet ? (collisionProxy?0:handlingBaseHeight(box,meta?.palletBaseHeight)) : meta?.palletBaseHeight;
    plan.set(key,{ productId:key,sku:box.sku,orientation:box.orientation,orientationSigns:box.orientationSigns,
      shippingMark:meta?.shippingMark,cargoType:handlingPallet?"pallet":meta?.cargoType,cargoShape:meta?.cargoShape,shapeAxis:meta?.shapeAxis,
      shapeTopRatio:meta?.shapeTopRatio,shapeWallRatio:meta?.shapeWallRatio,shapeWallHeightRatio:meta?.shapeWallHeightRatio,
      shapeStepLengthRatio:meta?.shapeStepLengthRatio,shapeStepHeightRatio:meta?.shapeStepHeightRatio,solidModel:meta?.solidModel,
      handlingPallet,baseHeight,color:heatColor??box.color,heatTint:heatColor!==undefined,capacity:1,example:box });
  }
  return plan;
}

type CargoInstanceMatrices={
  mesh:THREE.InstancedMesh; label:THREE.InstancedMesh|null; slots:PlacedBox[]; scale:number; offset:THREE.Vector3; baseHeight:number|undefined;
};

export function updateCargoInstances(mesh:THREE.InstancedMesh,label:THREE.InstancedMesh|null,sources:readonly PlacedBox[],
    scale:number,offset:THREE.Vector3,height:number|undefined,transform:THREE.Object3D,previous:CargoInstanceMatrices|null):CargoInstanceMatrices {
  const keep=previous?.mesh===mesh&&previous.offset===offset&&previous.scale===scale&&previous.baseHeight===height;
  const slots=keep?previous.slots:[];
  const needsLabels=!!label&&(!keep||previous.label!==label);
  // Constructor capacity is never a visible or raycast count.
  mesh.count=sources.length;
  if(label)label.count=sources.length;
  let boxChanged=false,labelChanged=false;
  sources.forEach((source,index)=>{
    if(slots[index]!==source){
      const box=height?sceneCargoGeometry(source,height,false).body:source;
      const [dx,dy,dz]=physicalSize(box);
      transform.position.set((box.x+box.dx/2)*scale+offset.x,(box.z+box.dz/2)*scale+offset.y,(box.y+box.dy/2)*scale+offset.z);
      transform.rotation.set(...sceneRotation(box));
      transform.scale.set(dx*scale,dz*scale,dy*scale);
      transform.updateMatrix();mesh.setMatrixAt(index,transform.matrix);slots[index]=source;boxChanged=true;
      if(label){label.setMatrixAt(index,transform.matrix);labelChanged=true;}
    }else if(label&&needsLabels){
      mesh.getMatrixAt(index,transform.matrix);label.setMatrixAt(index,transform.matrix);labelChanged=true;
    }
  });
  if(boxChanged)mesh.instanceMatrix.needsUpdate=true;
  if(label&&labelChanged)label.instanceMatrix.needsUpdate=true;
  mesh.computeBoundingSphere();label?.computeBoundingSphere();
  return {mesh,label,slots,scale,offset,baseHeight:height};
}

function InstancedBoxes({ group, scale, offset, reducedRendering, labels, onSelect,acceptPoint,textureEdge,collisionProxy=false }: { textureEdge:number;acceptPoint:(point:Point3)=>boolean;collisionProxy?:boolean;group: InstanceGroup; scale: number; offset: THREE.Vector3; reducedRendering: boolean; labels:boolean; onSelect:(box:PlacedBox,point?:Point3,add?:boolean)=>void }) {
  useLanguage();
  const invalidate = useThree(state => state.invalidate);
  const meshRef = useRef<THREE.InstancedMesh>(null),labelRef=useRef<THREE.InstancedMesh>(null);
  const transform = useMemo(() => new THREE.Object3D(), []);
  const matrixCache=useRef<CargoInstanceMatrices|null>(null);
  const first=group.example, shape=cargoShapeOf(group);
  const high=useIsHighRenderQuality();
  const kraft=useKraftMaps(high&&shape==="box"&&!group.solidModel&&!collisionProxy&&!group.heatTint&&(group.cargoType===undefined||group.cargoType==="carton"||group.cargoType==="pallet"));
  const geometry=useMemo(()=>cargoShapeGeometry({cargoType:group.cargoType,cargoShape:group.cargoShape,shapeAxis:group.shapeAxis,shapeTopRatio:group.shapeTopRatio,shapeWallRatio:group.shapeWallRatio,shapeWallHeightRatio:group.shapeWallHeightRatio,shapeStepLengthRatio:group.shapeStepLengthRatio,shapeStepHeightRatio:group.shapeStepHeightRatio,solidModel:group.solidModel},group.orientation as OrientationCode,reducedRendering,group.orientationSigns,collisionProxy),[collisionProxy,group.solidModel,group.cargoType,group.cargoShape,group.shapeAxis,group.shapeTopRatio,group.shapeWallRatio,group.shapeWallHeightRatio,group.shapeStepLengthRatio,group.shapeStepHeightRatio,group.orientation,group.orientationSigns,reducedRendering]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  const [bodyL,bodyW,bodyH]=physicalSize(sceneCargoGeometry(first,group.cargoType==="pallet"?group.baseHeight:0,false).body);
  const bodyDimensions=useMemo<[number,number,number]>(()=>[bodyL,bodyH,bodyW],[bodyL,bodyH,bodyW]);
  const shippingMark=labels?group.shippingMark:undefined;
  const artwork=shippingMark?.artwork;
  const mark=useShippingMarkCanvas(shippingMark,group.sku);
  const front=useShippingMarkCanvas(shippingMark,group.sku,"front");
  const side=useShippingMarkCanvas(shippingMark,group.sku,"side");
  const back=useShippingMarkCanvas(shippingMark,group.sku,"back");
  const oppositeSide=useShippingMarkCanvas(shippingMark,group.sku,"oppositeSide");
  const top=useShippingMarkCanvas(shippingMark,group.sku,"top");
  const bottom=useShippingMarkCanvas(shippingMark,group.sku,"bottom");
  const materials = useMemo(() => {
    const dims=bodyDimensions, signed=!!artwork||!!kraft;
    const wrapped=group.handlingPallet&&!collisionProxy&&!group.heatTint;
    const textured=(labels||!reducedRendering||!!kraft)&&shape==="box"&&!group.solidModel;
    const build=(index:number)=>{
      const {horizontal,vertical,normal}=CARTON_FACE_BASES[index],w=dims[horizontal],h=dims[vertical];
      const mapping=cartonPhysicalMarkFace(group.orientation,group.orientationSigns,index),face=mapping?.face;
      const layout=face?resolveMarkBoard(artwork,face):undefined;
      const design=face?{front,side,back,oppositeSide,top,bottom}[face]:undefined;
      // Carton seam follows the original flaps after orientation changes.
      const flap=face==="top"||face==="bottom";
      const tape:CartonTapeBand|undefined=kraft&&flap&&!wrapped?(mapping?.rotation===90||mapping?.rotation===270?"vertical":"horizontal"):undefined;
      const map=textured?boxFaceTexture(group.sku,group.color,w,h,{
        mark:artwork?(layout?.elements.length?design:undefined):mark,markSize:layout,markRotation:mapping?.rotation,
        reduced:reducedRendering,maxTextureEdge:textureEdge,label:labels&&(artwork?!!layout?.elements.length&&!!design:wrapped||!kraft||!flap),
        wrapped,seam:!group.handlingPallet&&normal===1,up:normal===1||group.handlingPallet?undefined:group.orientation[2],
        photopaper:kraft?.color,tape,
      }):undefined;
      const surface=kraft?kraftSurface(kraft,w,h,tape):undefined;
      return new THREE.MeshStandardMaterial({map:map??null,color:map?"white":group.color,metalness:0,roughness:wrapped ? .48 : surface ? 1 : .82,
        normalMap:surface?.normal??null,normalScale:new THREE.Vector2(.55,.55),roughnessMap:surface?.roughness??null,
        wireframe:collisionProxy||shape==="irregular",transparent:collisionProxy||shape==="irregular",opacity:collisionProxy?.75:shape==="irregular"?.6:1});
    };
    if(signed)return [0,1,2,3,4,5].map(build);
    const mats=[0,2,4].map(build);
    return [mats[0],mats[0],mats[1],mats[1],mats[2],mats[2]];
  },[bodyDimensions,group.sku,group.color,group.orientation,group.orientationSigns,group.solidModel,group.handlingPallet,group.heatTint,labels,shape,collisionProxy,mark,front,side,back,oppositeSide,top,bottom,artwork,reducedRendering,textureEdge,kraft]);
  useEffect(()=>()=>{for(const m of new Set(materials)){m.map?.dispose();m.normalMap?.dispose();m.roughnessMap?.dispose();m.dispose();}},[materials]);
  const labelMark=front??side??mark;
  useLayoutEffect(() => {
    const mesh=meshRef.current;
    if(!mesh)return;
    matrixCache.current=updateCargoInstances(mesh,labelRef.current,group.sources,scale,offset,
      group.cargoType==="pallet"?group.baseHeight:0,transform,matrixCache.current);
    invalidate();
  },[group.sources,group.baseHeight,group.cargoType,group.capacity,geometry,materials,offset,scale,transform,labels,labelMark,invalidate]);
  return <><instancedMesh ref={meshRef} args={[undefined,undefined,group.capacity]} geometry={geometry} material={materials} visible={group.sources.length>0} castShadow={!reducedRendering} receiveShadow={!reducedRendering} raycast={function(this:THREE.InstancedMesh,raycaster:THREE.Raycaster,hits:THREE.Intersection[]){if(!this.count)return;const start=hits.length;THREE.InstancedMesh.prototype.raycast.call(this,raycaster,hits);for(let i=hits.length-1;i>=start;i--){const p=hits[i].point;if(!acceptPoint([(p.x-offset.x)/scale,(p.z-offset.z)/scale,(p.y-offset.y)/scale]))hits.splice(i,1);}}} onClick={e=>{if(e.delta>3||e.instanceId===undefined)return;const box=group.sources[e.instanceId];if(!box)return;const point:Point3=[(e.point.x-offset.x)/scale,(e.point.z-offset.z)/scale,(e.point.y-offset.y)/scale];if(!acceptPoint(point))return;e.stopPropagation();onSelect(box,point,e.shiftKey);}}></instancedMesh>{labels&&(group.solidModel||shape!=="box")&&<CargoSurfaceLabels sku={group.sku} source={geometry} dimensions={bodyDimensions} count={group.capacity} instanceRef={labelRef} mark={labelMark}/>}</>;

}

function SceneCapture({ register, onLoss }: { onLoss: (lost: boolean) => void; register: (capture: (() => Promise<Blob>) | null) => void }) {
  useLanguage();
  const { gl,scene,camera } = useThree();
  useEffect(() => {
    const canvas = gl.domElement;
    const lost = (event: Event) => { event.preventDefault(); onLoss(true); };
    canvas.addEventListener("webglcontextlost", lost);
    if (gl.getContext().isContextLost()) onLoss(true);
    return () => canvas.removeEventListener("webglcontextlost", lost);
  }, [gl, onLoss]);
  useEffect(()=>{register(()=>new Promise((resolve,reject)=>{gl.render(scene,camera);gl.domElement.toBlob(blob=>blob?resolve(blob):reject(new Error("Image export failed")),"image/png");}));return()=>register(null);},[gl,scene,camera,register]);
  return null;
}

function normalizedSceneSize(result: PackingResult): SceneSize {
  const effectiveLength = Math.max(1, result.container.length - result.clearance * 2);
  const effectiveWidth = Math.max(1, result.container.width - result.clearance * 2);
  const effectiveHeight = Math.max(1, result.container.height - result.clearance + (result.container.baseHeight ?? 0));
  const scale = 5.6 / Math.max(effectiveLength, effectiveWidth, effectiveHeight);
  return [effectiveLength * scale, effectiveHeight * scale, effectiveWidth * scale];
}

export function ContainerModel({ result, handlingPalletIds, visibleProducts, visibleCount, reducedRendering, presentation, modelMode, transparency, labels, selected, onSelect, palletPicking=true, section=EMPTY_SECTION, manualMeasurement,manualMeasurements=[],editor,regions=[],heatColors,onDragging,shellOpacityOverride }: { handlingPalletIds?:ReadonlySet<string>; result: PackingResult; visibleProducts: Set<string>; visibleCount: number; reducedRendering: boolean; presentation?: boolean; modelMode:TransportDisplayMode; transparency:number; labels:boolean; selected:PlacedBox|null;onSelect:(b:PlacedBox,point?:Point3,add?:boolean)=>void;palletPicking?:boolean;section?:Section;manualMeasurement?:MeasurementOverlay|null;manualMeasurements?:MeasurementOverlay[];editor?:PlanEditor;regions?:AnalysisRegion[];heatColors?:Map<string,string>;onDragging?:(v:boolean)=>void;shellOpacityOverride?:number|null }) {
  useLanguage();
  const appearance=useTransportAppearance();
  const highQuality=useIsHighRenderQuality();
  const isolated=section.isolation!=="all";
  const baseCartons=useMemo(()=>inspectBoxes(result,visibleProducts,visibleCount,section),[result,visibleProducts,visibleCount,section]);
  const basePallets=useMemo(()=>inspectionPallets(result,visibleCount,section,baseCartons),[result,visibleCount,section,baseCartons]);
  const basePalletCargo=useMemo(()=>indexPalletCargo(result.placements),[result.placements]);
  const editorIds=useMemo(()=>editor?.selected.map(box=>box.id),[editor?.selected]);
  const dragDelta=editor?.enabled&&(!editor.previewDiagnostic||editor.previewDiagnostic.type==="none")?editor.previewDelta:null;
  const draggedIds=useMemo(()=>dragDelta&&editorIds&&editorIds.length>0?new Set(editorIds):null,[dragDelta,editorIds]);
  const draggedPalletIds=editor?.selectedPalletIds;
  const cartons=useMemo(()=>{
    if(!dragDelta||!draggedIds)return baseCartons;
    return baseCartons.map(b=>draggedIds.has(b.id)?{...b,x:b.x+dragDelta.x,y:b.y+dragDelta.y,z:b.z+dragDelta.z}:b);
  },[baseCartons,dragDelta,draggedIds]);
  const pallets=useMemo(()=>{
    if(!dragDelta||!draggedPalletIds?.size)return basePallets;
    return basePallets.map(p=>draggedPalletIds.has(p.id)?{...p,x:p.x+dragDelta.x,y:p.y+dragDelta.y,z:p.z+dragDelta.z}:p);
  },[basePallets,dragDelta,draggedPalletIds]);
  const livePlacements=useMemo(()=>{
    if(!dragDelta||!draggedIds)return result.placements;
    return result.placements.map(b=>draggedIds.has(b.id)?{...b,x:b.x+dragDelta.x,y:b.y+dragDelta.y,z:b.z+dragDelta.z}:b);
  },[result.placements,dragDelta,draggedIds]);
  const palletCargo=useMemo(()=>indexPalletCargo(livePlacements),[livePlacements]);
  const sourceById=useMemo(()=>new Map(livePlacements.map(b=>[b.id,b])),[livePlacements]);
  const selectedEnvelope=useMemo(()=>{
    const env=selectedBounds(result,selected,basePalletCargo);
    if(!env||!dragDelta||!draggedIds||!selected)return env;
    const isMoving=draggedIds.has(selected.id)||(selected.supportOnly&&draggedPalletIds?.has(selected.id));
    return isMoving?{...env,x:env.x+dragDelta.x,y:env.y+dragDelta.y,z:env.z+dragDelta.z}:env;
  },[result,selected,basePalletCargo,dragDelta,draggedIds,draggedPalletIds]);
  const outline=useMemo(()=>{
    if(!selectedEnvelope)return;
    const clipped=sectionBox(selectedEnvelope,result,section);
    if(!clipped||!selected?.unrotated)return clipped;
    // The GPU clipping plane already cuts the edges. A clipped AABB would
    // incorrectly move the pivot, and a pallet outline includes its cargo.
    const [dx,dy]=selected.unrotated;
    return {...selectedEnvelope,rollDeg:selected.rollDeg,pitchDeg:selected.pitchDeg,yawDeg:selected.yawDeg,unrotated:[dx,dy,selected.supportOnly?selectedEnvelope.dz:selected.unrotated[2]] as Point3};
  },[selectedEnvelope,selected,result,section]);
  const dimensionTarget=useMemo(()=>isolatedBounds(result,section,cartons,pallets,palletCargo)??selectedEnvelope,[result,section,cartons,pallets,selectedEnvelope,palletCargo]);
  const measurement=sceneMeasurement(result.container,result.clearance,dimensionTarget);
  const containerMeasurement=!isolated&&dimensionTarget?sceneMeasurement(result.container,result.clearance):undefined;
  const effective = {
    length: result.container.length - result.clearance * 2,
    width: result.container.width - result.clearance * 2,
    height: result.container.height - result.clearance,
  };
  const baseHeight = result.container.baseHeight ?? 0;
  const maxDimension = Math.max(effective.length, effective.width, effective.height + baseHeight);
  const scale = 5.6 / maxDimension;
  const offset = useMemo(
    () => new THREE.Vector3(-effective.length * scale * 0.5, baseHeight * scale, -effective.width * scale * 0.5),
    [baseHeight, effective.length, effective.width, scale],
  );
  const fullBatches=useMemo(()=>cargoRenderBatches(result.placements,result.cargoDetails,heatColors,handlingPalletIds,appearance.collisionProxy),[result.placements,result.cargoDetails,heatColors,handlingPalletIds,appearance.collisionProxy]);
  const groups = useMemo(() => {
    // Keep even empty batches mounted through 0 → full playback so meshes
    // and textures remain resident. Sources are the exact visible original
    // boxes in the inspected order, never the larger complete-plan array.
    const map=new Map<string,InstanceGroup>();
    for(const [key,batch] of fullBatches)map.set(key,{...batch,boxes:[],sources:[]});
    for(const box of cartons){
      const source=sourceById.get(box.id);
      if(!source)continue;
      const current=map.get(cargoRenderBatchKey(source,heatColors?.get(box.id),handlingPalletIds));
      if(current){current.boxes.push(box);current.sources.push(source);}
    }
    return [...map.values()];
  }, [cartons,fullBatches,heatColors,sourceById,handlingPalletIds]);
  const embeddedBases=useMemo(()=>groups.flatMap(g=>g.cargoType==="pallet"&&g.baseHeight?g.sources.map(box=>({box,baseHeight:g.baseHeight!})):[]),[groups]);
  // Heat/cut variants are budgeted against the complete plan, independent of
  // the current cursor, even when a SKU has not yet entered the cabinet.
  const fullTextureBatches=useMemo(()=>[...fullBatches.values()].filter(b=>cargoShapeOf(b)==="box"&&!b.solidModel).length,[fullBatches]);
  const hasAuthoredMarks=useMemo(()=>Object.values(result.cargoDetails??{}).some(meta=>!!meta.shippingMark?.artwork),[result.cargoDetails]);
  const textureEdge=cartonTextureEdge(Math.max(fullTextureBatches,groups.length),reducedRendering,(hasAuthoredMarks||highQuality)?6:3);
  const annotations = useMemo(() => {
    const map = new Map<string, { sku:string; minX:number; maxX:number; maxY:number; minZ:number; maxZ:number }>();
    for (const group of groups) for (const b of group.boxes) {
      const current = map.get(b.productId) ?? {sku:b.sku,minX:Infinity,maxX:-Infinity,maxY:0,minZ:Infinity,maxZ:-Infinity};
      current.minX=Math.min(current.minX,b.x);current.maxX=Math.max(current.maxX,b.x+b.dx);current.maxY=Math.max(current.maxY,b.z+b.dz);current.minZ=Math.min(current.minZ,b.y);current.maxZ=Math.max(current.maxZ,b.y+b.dy);map.set(b.productId,current);
    }
    return [...map.entries()];
  }, [groups]);
  const size: [number, number, number] = [effective.length * scale, effective.height * scale, effective.width * scale];

  return (
    <group>
      <SectionGeometry result={result} section={section} scale={scale} offset={offset}>
      {!isolated&&result.workflow !== "pallet-only" && <group position={[0,baseHeight*scale,0]}><TransportModel space={result.container} scale={scale} mode={modelMode} transparency={transparency} reduced={reducedRendering}/></group>}
      {!isolated&&baseHeight > 0 && (result.container.category !== "pallet" || modelMode === "wireframe") && <PalletStructures pallets={[{id:"space-base",presetId:result.container.id,name:result.container.name,x:0,y:0,z:-baseHeight,dx:effective.length,dy:effective.width,dz:baseHeight,weight:0,maxLoad:result.container.maxWeight,orientation:"LWH"}]} scale={scale} offset={offset}/>}
      {!isolated&&<SceneAnalysisOverlay regions={siteExclusionBoxes(result.container,result.clearance).filter(b=>!uldProfile(result.container)||!b.siteExclusionRegionId?.startsWith(ULD_PREFIX)).flatMap(b=>{const clipped=sectionBox(b,result,section);return clipped?[clipped]:[];})} scale={scale} offset={offset}/>}
      {!isolated && result.workflow !== "pallet-only" && (() => {
        const rf = inspectReeferAirflow(result);
        if (!rf.isReefer) return null;
        const yPos = rf.redLineHeightMm * scale;
        return (
          <mesh position={[offset.x + (effective.length * scale) / 2, yPos, offset.z + (effective.width * scale) / 2]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[effective.length * scale, effective.width * scale]} />
            <meshBasicMaterial color="#DC2626" transparent opacity={0.14} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
        );
      })()}
      {!isolated && result.delivery && (() => {
        const stopMaxX = new Map<number, number>();
        for (const b of result.placements) {
          const st = result.delivery?.[b.productId]?.stop;
          if (!st) continue;
          stopMaxX.set(st, Math.max(stopMaxX.get(st) ?? 0, b.x + b.dx));
        }
        if (stopMaxX.size < 2) return null;
        const dividers = [...stopMaxX.entries()].sort((a, b) => b[0] - a[0]).slice(0, -1);
        return dividers.map(([stopId, xMm]) => (
          <mesh key={`lifo-divider-${stopId}`} position={[offset.x + xMm * scale, (effective.height * scale) / 2, offset.z + (effective.width * scale) / 2]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[effective.width * scale, effective.height * scale]} />
            <meshBasicMaterial color="#0F766E" transparent opacity={0.16} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
        ));
      })()}
      <PalletStructures pallets={shellOpacityOverride != null ? pallets.map(p => ({ ...p, packaging: p.packaging ? { ...p.packaging, opacity: shellOpacityOverride / 100 } : undefined })) : pallets} scale={scale} offset={offset} reduced={reducedRendering} acceptPoint={point=>pointInSection(point,result,section)} onSelect={palletPicking?p=>onSelect(palletAnchors([p])[0]):undefined}/>
      {labels && selected?.supportOnly && pallets.filter(p => p.id === selected.id).map((p) => {
        const members = palletCargo.get(p.id) ?? [];
        if (!members.length) return null;
        const effectiveOpacity = shellOpacityOverride != null ? shellOpacityOverride / 100 : (p.packaging?.opacity ?? 1);
        const isClosedShell = Boolean(p.enclosureHeight) && effectiveOpacity >= 0.75;
        if (!isClosedShell) return null;
        const skuCounts = new Map<string, number>();
        for (const m of members) skuCounts.set(m.sku, (skuCounts.get(m.sku) ?? 0) + 1);
        const topSku = [...skuCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
        const extraTypes = skuCounts.size - 1;
        const env = palletLoadEnvelope(p, members);
        const badgeText = `${p.name} · ${topSku}${extraTypes > 0 ? ` +${extraTypes}` : ""} (${members.length}${tr("箱", "ctns")})`;
        return (
          <MetricLabel
            key={`pallet-badge-${p.id}`}
            text={badgeText}
            size={0.075}
            position={[
              (env.x + env.dx / 2) * scale + offset.x,
              (env.z + env.dz) * scale + offset.y + 0.08,
              (env.y + env.dy / 2) * scale + offset.z,
            ]}
          />
        );
      })}
      <EmbeddedPalletStructures entries={embeddedBases} scale={scale} offset={offset} reduced={reducedRendering} acceptPoint={point=>pointInSection(point,result,section)} onSelect={onSelect}/>
      {groups.map((group) => (
        <InstancedBoxes key={group.productId} group={group} textureEdge={textureEdge} collisionProxy={appearance.collisionProxy} scale={scale} offset={offset} reducedRendering={reducedRendering} labels={labels} acceptPoint={point=>pointInSection(point,result,section)} onSelect={onSelect} />
      ))}
      {editor?.enabled&&editor.selected.filter(b=>b.id!==selected?.id&&cartons.some(box=>box.id===b.id)).map(b=><SelectionOutline key={b.id} box={sourceById.get(b.id)??b} scale={scale} offset={offset}/>)}
      {outline && <SelectionOutline box={outline} scale={scale} offset={offset}/>}
      </SectionGeometry>
      {!isolated&&siteExclusionBoxes(result.container,result.clearance).filter(b=>!uldProfile(result.container)||!b.siteExclusionRegionId?.startsWith(ULD_PREFIX)).flatMap(b=>{const clipped=sectionBox(b,result,section);return clipped?[<ExclusionSurfaceLabel key={b.id} text={b.name} width={clipped.dx*scale} depth={clipped.dy*scale} position={[(clipped.x+clipped.dx/2)*scale+offset.x,(clipped.z+clipped.dz)*scale+offset.y,(clipped.y+clipped.dy/2)*scale+offset.z]}/>]:[];})}
      {appearance.dimensions&&(!isolated||dimensionTarget)&&<SceneDimensions {...measurement} container={containerMeasurement} unit={appearance.dimensionUnit} fontSize={appearance.dimensionFontSize} style={appearance.dimensionStyle} rulerStep={appearance.dimensionRulerStep} precision={appearance.dimensionPrecision} lineColor={appearance.dimensionLineColor} textColor={appearance.dimensionTextColor}/>}
      {appearance.dimensions&&[...(manualMeasurement?[manualMeasurement]:[]),...manualMeasurements].map((m,i)=><SceneMeasurement key={i} measurement={m} scale={scale} offset={offset}/>)}
      {appearance.skuSummaries && !editor?.previewDelta && annotations.slice(0, 8).map(([id,a])=><MetricLabel key={id} text={a.sku} size={.12} position={[(a.minX+a.maxX)/2*scale+offset.x,a.maxY*scale+offset.y+.15,(a.minZ+a.maxZ)/2*scale+offset.z]}/>)}
      <SceneAnalysisOverlay regions={pallets.filter(p=>p.measuredEnvelope).flatMap(p=>{const e=sectionBox({...palletLoadEnvelope(p,palletCargo.get(p.id)??[]),id:p.id},result,section);return e?[{...e,id:`measured-envelope/${p.id}`,color:"#b87522"}]:[];})} scale={scale} offset={offset}/>
      {!isolated&&<SceneAnalysisOverlay regions={regions} scale={scale} offset={offset}/>}
      {editor?.enabled&&!editor.disabled&&onDragging&&<SceneEditHandles editor={editor} boxes={cartons} scale={scale} offset={offset} onDragging={onDragging}/>}
      {editor?.enabled&&!editor.disabled&&!editor.rectangle&&editor.transformMode==="floor"&&onDragging&&
        <SceneFloorDrag editor={editor} boxes={palletPicking?[...baseCartons,...palletAnchors(basePallets)]:baseCartons} scale={scale} offset={offset} onDragging={onDragging}/>}
      {!isolated&&!presentation && modelMode === "wireframe" && <gridHelper args={[Math.max(size[0], size[2]) * 1.25, 16, "#91a6ab", "#d9e1e3"]} position={[0, -0.02, 0]} />}
    </group>
  );
}

export function ContainerScene({
  result:source,
  handlingPalletIds,
  editor,products=[],onAdopt,
  presentation = false,
  compactPreview = false,
  active = true,
  externalEditorControls = false,
  visibleProducts,
  visibleCount,
  onVisibleCountChange,
  locateRef,
  transportGap,
  cameraView,
  projectionMode,
  onCameraViewChange,
  onProjectionModeChange,
}: Props) {
  const sceneLanguage = useLanguage();
  const result=editor?.plan&&(editor.enabled||editor.changed)?editor.plan:source;
  const [tool,setTool]=useState("inspect"),[spaceOpen,setSpaceOpen]=useState(true),[gapId,setGapId]=useState(""),[heat,setHeat]=useState<HeatMode>("off"),[highlight,setHighlight]=useState<string[]>([]),[dragging,setDragging]=useState(false);
  const spaces=useMemo(()=>result&&tool==="space"&&spaceOpen?analyzeEmptySpaces(result):null,[result,tool,spaceOpen]);
  const loads=useMemo(()=>result&&products.length&&(heat!=="off"||tool==="load")?analyzeLoads(result,products):null,[result,products,heat,tool]);
  const heatColors=useMemo(()=>{const map=new Map<string,string>();if(loads&&result){const cartons=new Map(loads.boxes.map(c=>[c.id,c.color])),pallets=new Map(loads.pallets.map(p=>[p.id,p.color])),crates=new Map(loads.crates.map(p=>[p.id,p.color]));for(const b of result.placements){const color=heat==="top"?cartons.get(b.id):heat==="pallet"?b.palletIds?.map(id=>pallets.get(id)).find(Boolean):heat==="crate"?b.palletIds?.map(id=>crates.get(id)).find(Boolean):heat==="zone"?loads.zones.find(z=>b.x+b.dx/2>=z.x&&b.x+b.dx/2<=z.x+z.dx)?.color:undefined;if(color)map.set(b.id,color);}}return map;},[loads,result,heat]);
  const regions=useMemo<AnalysisRegion[]>(()=>{if(!result)return [];const gap=spaces?.spaces.find(s=>s.id===gapId);return [...(transportGap&&!editor?.enabled?[transportGap]:[]),...(gap?[{...gap,color:"#177bbc"}]:[]),...(heat==="pallet"?(result.pallets??[]).map(p=>({...p,color:loads?.pallets.find(c=>c.id===p.id)?.color??"#7d8393"})):[]),...(heat==="zone"?(loads?.zones??[]).map(z=>({id:z.id,x:z.x,y:0,z:0,dx:z.dx,dy:result.container.width-2*result.clearance,dz:12,color:z.color})):[]),...[...siteExclusionBoxes(result.container,result.clearance),...result.placements,...palletAnchors(result.pallets??[])].filter(b=>highlight.includes(b.id)).map(b=>({...b,color:"#c23832"}))];},[result,spaces,gapId,heat,loads,highlight,transportGap,editor?.enabled]);
  const appearance = useTransportAppearance();
  const cameraController = useMemo(() => new SceneCameraController(), []);
  const captureRef=useRef<(() => Promise<Blob>) | null>(null);
  const registerCapture=useMemo(()=> (capture: (() => Promise<Blob>) | null) => { captureRef.current=capture; },[]);
  const {labels}=appearance;
  const inspection=useSceneInspection(result,visibleProducts,visibleCount);
  const [selection, setSelection] = useState<{planId: string; box: PlacedBox} | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [selectPallets, setSelectPallets] = useState(false);
  const [shellOpacityOverride, setShellOpacityOverride] = useState<number | null>(null);
  const section = inspection.value.section;
  const playback=useMemo(()=>result?buildPalletPlaybackSteps(result):{isPalletMode:false,steps:[],totalPallets:0},[result]);
  const fullscreenProgress=playbackSlider(playback,visibleCount,result?.placements.length??0);
  const isolated = section.isolation !== "all";
  const hasHandlingPallets=useMemo(()=>!!handlingPalletIds?.size&&!!result?.placements.some(b=>handlingPalletIds.has(b.id)),[handlingPalletIds,result?.placements]);
  const visibleHandlingCount=useMemo(()=>handlingPalletIds?.size
    ? inspection.displayBoxes.reduce((sum,b)=>sum+Number(handlingPalletIds.has(b.id)),0) : 0,
    [handlingPalletIds,inspection.displayBoxes]);
  const palletMode = (selectPallets || (editor?.enabled && editor.group === "pallet")) && !!result?.pallets?.length;
  const palletPicking = palletMode || inspection.value.mode !== "off";
  const palletRows = useMemo(() => palletAnchors(inspection.displayPallets).map((box, index) => ({ ...box, sku: inspection.displayPallets[index].name })), [inspection.displayPallets]);
  const currentSelection = editor?.enabled ? editor.selected[0] : selection?.planId === result?.id && selection
    ? (selection.box.supportOnly ? palletRows : result?.placements)?.find(box => box.id === selection.box.id) : undefined;
  const selected = currentSelection && (currentSelection.supportOnly
    ? result && sectionBox(selectedBounds(result, currentSelection) ?? currentSelection, result, section)
    : inspection.displayBoxes.some(box => box.id === currentSelection.id)) ? currentSelection : null;
  const clearSelection = () => {
    setSelection(null);
    setFocusId(null);
    if (editor?.enabled) editor.selectMany([]);
  };
  const startPlacement = (direct: boolean) => {
    if (!result || !editor || editor.disabled) return;
    setTool("edit");
    setFocusId(null);
    if (direct && (cameraView === "door" || cameraView === "side" || cameraView === "rear" || cameraView === "left" || cameraView === "bottom")) onCameraViewChange("top");
    onVisibleCountChange?.(result.placements.length);
    inspection.update({ mode: "off", section: EMPTY_SECTION });
    const ids = editor.ids.length ? editor.ids : selected ? [selected.id] : [];
    editor.update({ enabled: true, rectangle: false, ids,
      group: selected?.supportOnly || palletMode ? "pallet" : editor.group,
      ...(direct ? { transformMode: "floor" } as const : {}),
    });
  };
  const restoreView = () => {
    clearSelection();
    inspection.update({ section: { ...section, isolation: "all", target: "" } });
  };
  const selectBox = (box: PlacedBox, point?: Point3, add = false) => {
    if (!result) return;
    if (editor?.enabled) {
      if (!editor.rectangle) {
        if (box.supportOnly) {
          editor.selectPallet(box.id, add);
        } else {
          editor.select(box.id, add);
        }
      }
      return;
    }
    const target = palletMode && inspection.value.mode === "off" && !box.supportOnly
      ? palletRows.find(pallet => box.palletIds?.includes(pallet.id)) ?? box : box;
    if (selected?.id === target.id && inspection.value.mode === "off") {
      clearSelection();
      return;
    }
    setFocusId(null);
    setSelection({ planId: result.id, box: target });
    inspection.pick(target, point);
  };
  const isolate = (isolation: Section["isolation"], target: string) => {
    if (!result || !target) return;
    onVisibleCountChange?.(result.placements.length);
    clearSelection();
    inspection.update({ section: { ...EMPTY_SECTION, isolation, target } });
  };
  useImperativeHandle(locateRef,()=>(id,step=false)=>{
    if(!result||editor?.enabled)return;
    if(step&&!id){setSelection(null);setFocusId(null);return;}
    const pallet=result.pallets?.find(item=>item.id===id);
    const target=pallet?palletAnchors([pallet])[0]:result.placements.find(item=>item.id===id);
    if(!target)return;
    if(step){
      setFocusId(null);
      setSelection({planId:result.id,box:target});
      return;
    }
    inspection.update({ section:EMPTY_SECTION });
    setGapId("");setHighlight([]);setHeat("off");
    setSelectPallets(!!pallet);
    setSelection({planId:result.id,box:target});
    setTool("inspect");
    setFocusId(id);
    onCameraViewChange("perspective");
    onProjectionModeChange("perspective");
  },[result,editor,inspection,onCameraViewChange,onProjectionModeChange]);
  const focus = useMemo(() => {
    if (!result) return;
    const bounds = isolated ? isolatedBounds(result, section, inspection.displayBoxes, inspection.displayPallets)
      : focusId && focusId === selected?.id ? selectedBounds(result, selected) : undefined;
    if (!bounds) return;
    const { bounds: scene } = sceneMeasurement(result.container, result.clearance, focusBounds(bounds,isolated||editor?.enabled?undefined:transportGap));
    return {
      size: scene.max.map((value, axis) => value - scene.min[axis]) as SceneSize,
      origin: [(scene.min[0] + scene.max[0]) / 2, scene.min[1], (scene.min[2] + scene.max[2]) / 2] as SceneSize,
    };
  }, [result, isolated, section, inspection.displayBoxes, inspection.displayPallets, selected, focusId, transportGap,editor?.enabled]);
  const selectedPalletId = selected?.supportOnly ? selected.id : selected?.palletIds?.[0];
  const selectedHandlingId = selected && !selected.supportOnly && handlingPalletIds?.has(selected.id) ? selected.id : undefined;
  const visibleCounts = hasHandlingPallets
    ? <>{tr("整托","Pallet loads")} {visibleHandlingCount+inspection.displayPallets.length} · {tr("散箱","Loose cartons")} {inspection.displayBoxes.length-visibleHandlingCount}</>
    : ["zh", "zh-TW", "ja", "ko"].includes(sceneLanguage)
      ? <>{inspection.displayBoxes.length} {tr("箱", "cartons")} · {inspection.displayPallets.length} {tr("托", "pallets")}</>
      : <>{tr("箱", "cartons")} × {inspection.displayBoxes.length} · {tr("托", "pallets")} × {inspection.displayPallets.length}</>;
  const setKey = selected ? isolationKey(selected, "set") : "";
  const selectionTools = result && <>
    <div className="scene-pick-mode" role="group" aria-label={tr("选择对象", "Pick objects")}>
      {hasHandlingPallets&&!result.pallets?.length ? (!isolated&&<span>{visibleCounts}</span>) : <>
      <button type="button" aria-pressed={!palletMode} onClick={() => { setSelectPallets(false); if (editor?.enabled) editor.update({ group: "selection" }); clearSelection(); }}>{tr("选箱", "Cartons")}</button>
      <button type="button" aria-pressed={palletMode} disabled={!result.pallets?.length} onClick={() => { setSelectPallets(true); if (editor?.enabled) editor.update({ group: "pallet" }); clearSelection(); }}>{tr("选整托", "Pallet loads")}</button>
      </>}
      {!!result.pallets?.length && (
        <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, marginLeft: 6 }} title={tr("独立调整最终装柜视图中的木箱/托盘外壳透明度，不修改工程包装属性", "Adjust packaging shell opacity in result view without modifying engineering specs")}>
          <span>{tr("外壳透明度", "Shell opacity")}</span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={shellOpacityOverride ?? Math.round((result.pallets[0]?.packaging?.opacity ?? 1) * 100)}
            aria-label={tr("包装外壳透明度", "Packaging shell opacity")}
            onChange={(e) => setShellOpacityOverride(Number(e.target.value))}
            style={{ width: 76 }}
          />
          <span style={{ minWidth: 34, fontVariantNumeric: "tabular-nums" }}>
            {shellOpacityOverride ?? Math.round((result.pallets[0]?.packaging?.opacity ?? 1) * 100)}%
          </span>
        </label>
      )}
    </div>
    {isolated ? <><span role="status">{tr("孤立查看", "Isolated view")} · {visibleCounts}</span><button type="button" onClick={restoreView}>{tr("恢复整柜", "Show full load")}</button></>
      : <><button type="button" disabled={!selected || selected.supportOnly || !!selectedHandlingId || editor?.enabled} onClick={() => isolate("carton", selected!.id)}>{tr("孤立单箱", "Isolate carton")}</button>
        <button type="button" disabled={!(selectedPalletId||selectedHandlingId) || editor?.enabled} onClick={() => selectedHandlingId?isolate("carton",selectedHandlingId):isolate("pallet", selectedPalletId!)}>{tr("孤立整托", "Isolate pallet load")}</button>
        {result.placements.some(box => box.setCode) && <button type="button" disabled={!setKey || editor?.enabled} onClick={() => isolate("set", setKey)}>{tr("孤立同套", "Isolate product set")}</button>}
        </>}
  </>;
  const [captureError,setCaptureError] = useState("");
  const saveImage=async()=>{ try { const blob=await captureRef.current?.();if(!blob)throw new Error(tr("图形尚未准备完成。", "Scene is not ready."));const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download="CargoFit_3D.png";link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);setCaptureError(""); } catch(e) {setCaptureError(e instanceof Error?e.message:"Image export failed");}};
  const [contextLost, setContextLost] = useState(false);
  const gpu = useWebGLSupport();
  const webglSupported = contextLost ? false : gpu;
  const isDarkTheme = useIsDarkTheme();
  const renderQuality = useRenderQuality({webglSupported:gpu,contextLost});
  const reducedRendering = renderQuality.quality==="lite";
  const containerSize = useMemo<SceneSize>(() => (result ? normalizedSceneSize(result) : [5.6, 1.25, 1.1]), [result]);
  const sceneBounds = useMemo(() => result ? transportSceneBounds(result.container,5.6/Math.max(result.container.length-result.clearance*2,result.container.width-result.clearance*2,result.container.height-result.clearance+(result.container.baseHeight??0)),appearance.mode) : undefined,[result,appearance.mode]);
  return (
    <SceneFullscreen viewportFirst={Boolean(result) && !compactPreview && !presentation} onEscape={() => {
      if (isolated) { restoreView(); return true; }
      if (selected) { clearSelection(); return true; }
      return false;
    }} toolbar={fullscreenToggle => <><SceneViewToolbar
      cameraView={cameraView}
      projectionMode={projectionMode}
      webglSupported={webglSupported}
      compact={compactPreview}
      palletOnly={result?.workflow === "pallet-only"}
      hasCargo={Boolean(result?.placements.length)}
      hasCollisionBody={hasHandlingPallets||Object.values(result?.cargoDetails ?? {}).some(product => product.solidModel)}
      fullscreenToggle={fullscreenToggle}
      onViewChange={view => { setFocusId(null); onCameraViewChange(view); }}
      onProjectionChange={projection => { setFocusId(null); onProjectionModeChange(projection); }}
      onReset={() => { restoreView(); onCameraViewChange("perspective"); onProjectionModeChange(compactPreview?"orthographic":"perspective"); }}
      onSave={() => void saveImage()}
    />{result&&<RenderQualityControl {...renderQuality}/>}</>} fullscreenFooter={result&&onVisibleCountChange&&<footer className="scene-progress"><span>{tr("装载进度")}</span><input type="range" min={0} max={fullscreenProgress.max} value={fullscreenProgress.value} disabled={!fullscreenProgress.max} aria-label={playback.isPalletMode?tr("全屏逐托装柜进度","Fullscreen pallet loading progress"):tr("全屏装载进度", "Fullscreen loading progress")} onChange={e=>onVisibleCountChange(fullscreenProgress.toCartonCount(Number(e.target.value)))}/><output>{playback.isPalletMode?`${fullscreenProgress.value} / ${fullscreenProgress.max} ${tr("装载步骤","loading steps")} · `:""}{visibleCount} / {result.placements.length} {hasHandlingPallets?tr("装载步骤","loading steps"):tr("箱")}</output></footer>}>
{editor?.changed&&<p className="scene-draft-notice" role="status">{tr("正在预览编辑草稿；采用后更新指标与导出。","Previewing edit draft. Apply to update totals and exports.")}</p>}
<SceneWorkbench editor={editor} externalInspector={externalEditorControls} onStartEdit={editor&&result?()=>startPlacement(true):undefined} result={result} boxes={palletMode?palletRows:inspection.displayBoxes} palletMode={palletMode} selectionTools={selectionTools} onClearSelection={clearSelection} selected={selected} onSelect={selectBox} inspector={result&&<><nav className="scene-inspector-tabs" aria-label={tr("装载视图工具","Loading view tools")}>{[["inspect","属性与测量","Inspect & measure"],["edit","编辑","Edit"],["space","空隙","Gaps"],["load","承重","Loads"],["access","装卸","Access"]].map(([id,zh,en])=><button title={tr(zh,en)} key={id} disabled={id!=="inspect"&&(!products.length||result.metrics.loadedCount!==result.placements.length)||id==="edit"&&!editor||id==="space"&&result.workflow==="pallet-only"} aria-pressed={tool===id} onClick={()=>{setTool(id);if(id==="edit"&&editor&&!editor.disabled){startPlacement(false);}else if(id!=="edit"&&editor?.enabled){editor.update({enabled:false,rectangle:false});}}}>{id==="inspect"?tr("属性","Info"):tr(zh,en)}</button>)}</nav>{tool==="edit"&&editor&&<SceneEditPanel editor={editor} onLocateBox={(id)=>{const box=result.placements.find(b=>b.id===id);if(box){selectBox(box);setFocusId(id);}}}/>} {tool==="space"&&<SceneSpacePanel plan={result} products={products} report={spaces} selected={gapId} onSelect={setGapId} onOpen={setSpaceOpen}/>} {tool==="load"&&<SceneLoadPanel report={loads} mode={heat} onMode={setHeat} selected={selected}/>} {tool==="access"&&<SceneAccessPanel key={result.id} plan={result} products={products} onAdopt={onAdopt} onHighlight={setHighlight} disabled={!!editor?.disabled||!!editor?.changed}/>} {tool==="inspect"&&<SceneInspector result={result} selected={selected} inspection={inspection} onClearSelection={clearSelection} onFocus={webglSupported!==false&&selected?()=>{setFocusId(selected.id);onCameraViewChange("perspective");onProjectionModeChange("perspective");}:undefined}/>}</>}>
    <div className="scene-shell" role="region" tabIndex={0} onPointerDown={event=>{if((event.target as Element).closest("canvas,svg")&&!event.currentTarget.contains(document.activeElement))event.currentTarget.focus({preventScroll:true});}}
      aria-label={webglSupported === false ? tr("交互俯视图","Interactive top view") : tr("可交互三维装柜视图")}>
      {contextLost && result && <div className="scene-retry" role="status">
        <span>{tr("3D 已中断，当前显示俯视图。","3D paused. Showing top view.")}</span>
        <button type="button" className="button small" onClick={() => setContextLost(false)}>{tr("重试 3D","Retry 3D")}</button>
      </div>}
      {!result ? (
        <div className="scene-empty">
          <div className="scene-empty-cube" aria-hidden="true" />
          <strong>{tr("等待计算方案")}</strong>
          <span>{tr("填写左侧参数后，柜内真实摆放会显示在这里")}</span>
        </div>
      ) : <ViewportRenderer forceFallback={contextLost} resetKey={result.id} fallback={<LoadingSceneFallback editor={editor?.enabled?editor:undefined} regions={regions} heatColors={heatColors} result={result} visibleProducts={visibleProducts} visibleCount={visibleCount} selected={selected} onSelect={selectBox} onClearSelection={clearSelection} palletPicking={palletPicking} section={section} manualMeasurement={inspection.measurement} manualMeasurements={inspection.savedOverlays}/> }>
        <>
          <div className="scene-canvas">
            <Canvas
              events={scenePointerEvents}
              frameloop={active ? "demand" : "never"}
              onCreated={({gl})=>{gl.localClippingEnabled=true;}}
              onPointerMissed={event=>{if(event.button===0&&!editor?.rectangle&&!(editor?.enabled&&editor.transformMode==="floor"))clearSelection();}}
              shadows={!reducedRendering}
              dpr={reducedRendering ? [1, 1.1] : [1, 1.6]}
              gl={{ antialias: !reducedRendering, alpha: true, powerPreference: reducedRendering ? "low-power" : "high-performance" }}
            >
              <RenderQualityProvider high={!reducedRendering}>
              {renderQuality.monitor&&active&&<RenderQualityFrameProbe key={result.id} onSlow={renderQuality.reduceForFrames}/>}
              <color attach="background" args={[isDarkTheme ? "#111820" : "#eef4f5"]} />
              <RenderQualityEnvironment/>
              <ambientLight intensity={reducedRendering ? .8 : .32} />
              <hemisphereLight args={["#ffffff", "#61747a", reducedRendering ? .8 : .60]} />
              <directionalLight castShadow={!reducedRendering} position={[5, 9, 4]} intensity={reducedRendering?2.1:1.85} shadow-mapSize-width={reducedRendering ? 256 : 1024} shadow-mapSize-height={reducedRendering ? 256 : 1024} />
              <ContainerModel handlingPalletIds={handlingPalletIds} shellOpacityOverride={shellOpacityOverride} editor={editor} onDragging={setDragging} regions={regions} heatColors={heatColors} result={result} visibleProducts={visibleProducts} visibleCount={visibleCount} reducedRendering={reducedRendering} presentation={presentation} modelMode={appearance.mode} transparency={appearance.transparency} labels={labels} selected={selected} onSelect={selectBox} palletPicking={palletPicking} section={section} manualMeasurement={inspection.measurement} manualMeasurements={inspection.savedOverlays}/>
              <SceneCapture register={registerCapture} onLoss={setContextLost}/>
              <SceneCameraRig
                enabled={!dragging&&!editor?.rectangle}
                controller={cameraController}
                containerSize={containerSize}
                sceneBounds={sceneBounds}
                annotationPadding={appearance.dimensions?appearance.dimensionFontSize*2+16:0}
                view={cameraView}
                projection={projectionMode}
                focus={focus}
                onInteraction={() => onCameraViewChange("free")}
              />
              </RenderQualityProvider>
            </Canvas>
          </div>

          {captureError && <p role="alert" className="scene-export-error">{captureError}</p>}
          {editor?.enabled && !editor.disabled && !presentation && (
            <div
              className="cad-viewport-hud"
              data-testid="cad-viewport-hud"
              style={{
                position: "absolute",
                top: 10,
                left: 10,
                zIndex: 12,
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 4,
                padding: "5px 8px",
                borderRadius: 10,
                background: "rgba(15, 23, 42, 0.86)",
                backdropFilter: "blur(8px)",
                color: "#f8fafc",
                fontSize: 11,
                border: "1px solid rgba(148, 163, 184, 0.28)",
                boxShadow: "0 8px 20px rgba(0,0,0,0.28)",
              }}
            >
              <button
                type="button"
                data-testid="cad-mode-floor"
                aria-pressed={editor.transformMode === "floor"}
                onClick={() => editor.update({ transformMode: "floor", rectangle: false })}
              >
                {tr("拖放", "Drag")}
              </button>
              <button
                type="button"
                data-testid="cad-mode-translate"
                aria-pressed={editor.transformMode === "translate"}
                onClick={() => editor.update({ transformMode: "translate" })}
                style={{ padding: "3px 7px", borderRadius: 6, border: "none", cursor: "pointer", fontWeight: 600, background: editor.transformMode === "translate" ? "#0ea5e9" : "rgba(255,255,255,0.1)", color: "#fff" }}
                title={tr("移动手柄 (快捷键 W / G)", "Move gizmo (W / G)")}
              >
                W {tr("移动", "Move")}
              </button>
              <button
                type="button"
                data-testid="cad-mode-rotate"
                aria-pressed={editor.transformMode === "rotate"}
                onClick={() => editor.update({ transformMode: "rotate" })}
                style={{ padding: "3px 7px", borderRadius: 6, border: "none", cursor: "pointer", fontWeight: 600, background: editor.transformMode === "rotate" ? "#0ea5e9" : "rgba(255,255,255,0.1)", color: "#fff" }}
                title={tr("旋转手柄 (快捷键 E)", "Rotate gizmo (E)")}
              >
                E {tr("旋转", "Rotate")}
              </button>
              <span style={{ opacity: 0.35 }}>|</span>
              {(["all", "x", "y", "z", "xy"] as const).map((ax) => (
                <button
                  key={ax}
                  type="button"
                  data-testid={`cad-axis-${ax}`}
                  aria-pressed={editor.axisLock === ax}
                  onClick={() => editor.update({ axisLock: ax })}
                  style={{
                    padding: "3px 6px",
                    borderRadius: 5,
                    border: "none",
                    cursor: "pointer",
                    fontWeight: 600,
                    background: editor.axisLock === ax ? (ax === "x" ? "#dc2626" : ax === "y" ? "#16a34a" : ax === "z" ? "#2563eb" : "#38bdf8") : "rgba(255,255,255,0.08)",
                    color: "#fff",
                  }}
                >
                  {ax === "all" ? tr("全轴", "XYZ") : ax.toUpperCase()}
                </button>
              ))}
              <span style={{ opacity: 0.35 }}>|</span>
              <span className="cad-snap-status">
                {tr("防撞开启","Collision guard")} · {tr("吸附","Snap")} {editor.tolerance} mm
              </span>
              <button
                type="button"
                disabled={!editor.selected.length}
                onClick={() => editor.align("drop")}
                style={{ padding: "3px 7px", borderRadius: 6, border: "none", cursor: editor.selected.length ? "pointer" : "not-allowed", background: "rgba(255,255,255,0.12)", color: "#fff", opacity: editor.selected.length ? 1 : 0.45 }}
              >
                {tr("落地", "Drop")}
              </button>
              <button
                type="button"
                disabled={!editor.selected.length}
                onClick={() => editor.findFreeSpot()}
                style={{ padding: "3px 7px", borderRadius: 6, border: "none", cursor: editor.selected.length ? "pointer" : "not-allowed", background: "rgba(255,255,255,0.12)", color: "#fff", opacity: editor.selected.length ? 1 : 0.45 }}
              >
                {tr("避让", "Free Spot")}
              </button>
              <button
                type="button"
                disabled={!editor.undo.length}
                onClick={() => editor.undoEdit()}
                style={{ padding: "3px 6px", borderRadius: 6, border: "none", cursor: editor.undo.length ? "pointer" : "not-allowed", background: "rgba(255,255,255,0.1)", color: "#fff", opacity: editor.undo.length ? 1 : 0.4 }}
              >
                ↶
              </button>
              <button
                type="button"
                disabled={!editor.redo.length}
                onClick={() => editor.redoEdit()}
                style={{ padding: "3px 6px", borderRadius: 6, border: "none", cursor: editor.redo.length ? "pointer" : "not-allowed", background: "rgba(255,255,255,0.1)", color: "#fff", opacity: editor.redo.length ? 1 : 0.4 }}
              >
                ↷
              </button>
            </div>
          )}
          {!presentation && <div className="scene-hint">
            <span>{tr("拖动旋转")}</span>
            <span>{tr("滚轮缩放")}</span>
            <span>{tr("右键平移")}</span>
          </div>}
          {!isolated&&result.workflow!=="pallet-only"&&<div className="door-marker">{tr("箱门方向")}</div>}
        </>
      </ViewportRenderer>}
    </div></SceneWorkbench></SceneFullscreen>
  );
}
