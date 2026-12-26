"use client";
import {hasTilt,poseKey} from "../lib/packing/rotation-math";
import { markArtworkUrl, type MarkBoard } from "../lib/packing/shipping-mark-artwork";
import { topViewCartonMark } from "../lib/packing/top-view-carton-mark";
import { embeddedPalletGeometry } from "../lib/packing/embedded-pallet-geometry";
import {palletLoadEnvelope} from "../lib/packing/unit-envelope";
import type {MeasurementOverlay} from "../lib/packing/saved-measurements";
import {siteExclusionBoxes} from "../lib/packing/site-exclusions";
import { packagingReservations } from "../lib/packing/packaging";
import { inspectionPallets, isolatedBounds, selectedBounds, indexPalletCargo } from "../lib/packing/scene-view-scope";
import { MARK_ASPECT, markLines } from "../lib/packing/shipping-mark";
import { cargoShapeOf } from "../lib/packing/cargo-shape";
import {cargoFootprintLabel} from "../lib/packing/cargo-surface-labels";
import { cargoShapeFootprints,cargoShapeProjections } from "../lib/packing/cargo-shape-geometry";
import type { OrientationCode } from "../lib/packing/types";
import type {Frame} from "../lib/packing/pose-frame";
import { Fragment, useMemo, useRef, useId, useEffect, type PointerEvent } from "react";
import * as THREE from "three";
import { cameraDimensionProjector, projectDimensions, sceneMeasurement } from "../lib/packing/scene-dimensions";
import { annotationFitScale, calculateCameraViewFit } from "../lib/packing/camera-fit";
import { labelsOverlap, layoutSceneLabel, type LabelRect } from "../lib/packing/scene-labels";
import type { PackingResult, PlacedBox } from "../lib/packing/types";
import type { PlanEditor } from "./use-plan-editor";
import type { EditGroup } from "../lib/packing/plan-edit";
import type { AnalysisRegion } from "./scene-analysis-overlay";
import { DimensionSvg } from "./dimension-svg";
import { useModelViewport } from "./use-model-viewport";
import { useTransportAppearance } from "./transport-appearance";
import { getAppLanguage, tr, useLanguage } from "./language";
import { moveDiagnosticCopy } from "../lib/packing/move-copy";
import { transportOpacity, TRANSPORT_COLORS } from "../lib/packing/transport-model";
import { EMPTY_SECTION, formatMeasure, inspectBoxes, sectionBox, visibleCartonCount, type Point3, type Section } from "../lib/packing/inspection";

// An SVG group rotates its contents around the world centre. Prepare the
// true unrotated footprint first so translation, marks and skewed silhouettes
// agree with the WebGL instances, including in a clipped section.
function silhouetteKey(b:PlacedBox){
  return [b.productId,b.orientation,b.orientationSigns?.join("/")??"",hasTilt(b)?poseKey(b):""].join("/");
}
function flat<T extends Frame>(b:T):T{
  if(hasTilt(b)||!b.yawDeg||!b.unrotated)return b;
  const [dx,dy]=b.unrotated;
  return {...b,x:b.x+(b.dx-dx)/2,y:b.y+(b.dy-dy)/2,dx,dy};
}

/** All visible footprints are retained; exact stacked duplicates collapse to their top box. */
export function topViewFootprints(placements:PlacedBox[],visibleProducts:Set<string>,visibleCount:number) {
  const map=new Map<string,PlacedBox>();
  for(const b of placements.slice(0,visibleCartonCount(visibleCount,placements.length)))if(visibleProducts.has(b.productId)){
    const key=[b.x,b.y,b.dx,b.dy,poseKey(b),b.unrotated?.[0],b.unrotated?.[1]].join(":"),previous=map.get(key);
    if(!previous||b.z+b.dz>=previous.z+previous.dz)map.set(key,b);
  }
  return [...map.values()].sort((a,b)=>a.z+a.dz-b.z-b.dz);
}
export function LoadingSceneFallback({result,visibleProducts,visibleCount,selected,onSelect,onClearSelection,palletPicking=true,section=EMPTY_SECTION,manualMeasurement,manualMeasurements=[],editor,regions=[],heatColors}:{result:PackingResult;visibleProducts:Set<string>;visibleCount:number;selected:PlacedBox|null;onSelect:(box:PlacedBox,point?:Point3,add?:boolean)=>void;onClearSelection?:()=>void;palletPicking?:boolean;section?:Section;manualMeasurement?:MeasurementOverlay|null;manualMeasurements?:MeasurementOverlay[];editor?:PlanEditor;regions?:AnalysisRegion[];heatColors?:Map<string,string>}) {
  useLanguage();
  const drag=useRef<{x:number;y:number;pointer:number;rectangle:boolean;add:boolean;ids:string[];group:EditGroup}|null>(null),suppressClick=useRef(false);
  const clearPreview=editor?.setDragPreview;
  useEffect(()=>{
    const cancel=(event:KeyboardEvent)=>{
      if(event.key!=="Escape"||!drag.current)return;
      event.preventDefault();event.stopImmediatePropagation();drag.current=null;clearPreview?.(null);
    };
    window.addEventListener("keydown",cancel,true);
    return()=>window.removeEventListener("keydown",cancel,true);
  },[clearPreview]);
  const appearance=useTransportAppearance(),{host,viewport}=useModelViewport({width:720,height:340});
  const clipId=useId();
  const originalBoxes=useMemo(()=>new Map(result.placements.map(b=>[b.id,b])),[result.placements]);
  const silhouettes=useMemo(()=>{const map=new Map<string,Array<Array<[number,number]>>>();for(const b of result.placements){const meta=result.cargoDetails?.[b.productId]??{};const key=silhouetteKey(b);if(hasTilt(b)){if(!map.has(key))map.set(key,cargoShapeProjections(meta,b.orientation as OrientationCode,"top",b.orientationSigns,b));continue;}if((meta.solidModel||cargoShapeOf(meta)!=="box")&&!map.has(key))map.set(key,cargoShapeFootprints(meta,b.orientation as OrientationCode,b.orientationSigns));}return map;},[result]);
  const space=result.container,base=space.baseHeight??0,scale=5.6/Math.max(space.length-result.clearance*2,space.width-result.clearance*2,space.height-result.clearance+base);
  const isolated = section.isolation !== "all";
  const cartons = useMemo(() => inspectBoxes(result, visibleProducts, visibleCount, section), [result, visibleProducts, visibleCount, section]);
  const pallets = useMemo(() => inspectionPallets(result, visibleCount, section, cartons), [result, visibleCount, section, cartons]);
  const palletCargo=useMemo(()=>indexPalletCargo(result.placements),[result.placements]);
  const target = isolatedBounds(result, section, cartons, pallets,palletCargo);
  const outer = sceneMeasurement(space, result.clearance);
  const measurement = sceneMeasurement(space, result.clearance, target ?? selectedBounds(result, selected,palletCargo));
  const bounds = target ? measurement.bounds : outer.bounds;
  const size = bounds.max.map((value, axis) => value - bounds.min[axis]) as [number,number,number];
  const origin = new THREE.Vector3((bounds.min[0] + bounds.max[0]) / 2, bounds.min[1], (bounds.min[2] + bounds.max[2]) / 2);
  const frame=annotationFitScale(viewport,appearance.dimensions?appearance.dimensionFontSize*2+16:0);
  const framedSize=size.map(n=>n*frame) as [number,number,number];origin.y+=(size[1]-framedSize[1])/2;
  const fit = calculateCameraViewFit(framedSize, viewport, "top");
  const camera = new THREE.OrthographicCamera(-fit.orthographicHalfWidth, fit.orthographicHalfWidth, fit.orthographicHalfHeight, -fit.orthographicHalfHeight, fit.near, fit.far);
  camera.position.fromArray(fit.position).add(origin);
  camera.up.fromArray(fit.up);
  camera.lookAt(new THREE.Vector3(...fit.target).add(origin));
  camera.updateProjectionMatrix();
  const project = cameraDimensionProjector(camera, viewport);
  const corners = [project(outer.bounds.min), project(outer.bounds.max)];
  const footprints = useMemo(() => topViewFootprints(cartons, new Set(cartons.map(box => box.productId)), cartons.length), [cartons]);
  const offset=[-(space.length-result.clearance*2)*scale/2,base*scale,-(space.width-result.clearance*2)*scale/2];
  const rectFor=(b:{x:number;y:number;z:number;dx:number;dy:number;dz:number})=>{
    const a=project([b.x*scale+offset[0],b.z*scale+offset[1],b.y*scale+offset[2]]),c=project([(b.x+b.dx)*scale+offset[0],(b.z+b.dz)*scale+offset[1],(b.y+b.dy)*scale+offset[2]]);
    return {x:Math.min(a.x,c.x),y:Math.min(a.y,c.y),width:Math.abs(c.x-a.x),height:Math.abs(c.y-a.y)};
  };
  const markSources=new Map<MarkBoard,string>();
  const faceArtwork=new Map<string,NonNullable<ReturnType<typeof topViewCartonMark>> & { asset:string; clip:string; rect:LabelRect }>();
  const physicalArt=(box:PlacedBox)=>{
    const meta=result.cargoDetails?.[box.productId];
    return meta && cargoShapeOf(meta)==="box" && !meta.solidModel ? meta.shippingMark?.artwork : undefined;
  };
  if (appearance.labels) for (const b of footprints) {
    if(hasTilt(b))continue;
    const artwork=physicalArt(b);
    if (!artwork) continue;
    const meta=result.cargoDetails?.[b.productId],source=originalBoxes.get(b.id)??b;
    const body=embeddedPalletGeometry(flat(source),meta?.cargoType==="pallet"?meta.palletBaseHeight:0,false).body;
    const displayed=source.yawDeg&&section.axis!=="z"?body:sectionBox(body,result,section);
    // A prebuilt pallet turned upside down can hide its product body from above.
    if (!displayed || Math.abs((b.z+b.dz)-(displayed.z+displayed.dz))>1e-6) continue;
    const art=topViewCartonMark(artwork,source,body,displayed,rectFor(body));
    if (!art) continue;
    let asset=markSources.get(art.board);
    if (!asset) { asset=`${clipId}-mark-source-${markSources.size}`; markSources.set(art.board,asset); }
    faceArtwork.set(b.id,{...art,asset,clip:`${clipId}-mark-clip-${faceArtwork.size}`,rect:rectFor(displayed)});
  }
  function begin(event:PointerEvent<SVGElement>, box?:PlacedBox) {
    if(event.button!==0||drag.current||!editor?.enabled||editor.disabled)return;
    if(!editor.rectangle&&!box)return;
    const palletId=box?.supportOnly?box.id:editor.group==="pallet"?box?.palletIds?.[0]:undefined;
    const id=palletId??box?.id,group=palletId?"pallet":editor.group;
    const ids=id?(event.shiftKey?[...new Set([...editor.ids,id])]:editor.ids.includes(id)?editor.ids:[id]):[];
    if(!editor.rectangle&&id)editor.update({ids,group,lastDiagnostic:null});
    drag.current={x:event.clientX,y:event.clientY,pointer:event.pointerId,rectangle:editor.rectangle,add:event.shiftKey,ids,group};
    const svg=event.currentTarget instanceof SVGSVGElement?event.currentTarget:event.currentTarget.ownerSVGElement;
    svg?.setPointerCapture(event.pointerId);
    event.stopPropagation();
  }
  function updateDrag(event:PointerEvent<SVGSVGElement>, finish=false){
    const start=drag.current,svg=event.currentTarget,matrix=svg.getScreenCTM();
    if(!editor||!matrix||!start||start.pointer!==event.pointerId)return;
    const point=svg.createSVGPoint();point.x=start.x;point.y=start.y;const a=point.matrixTransform(matrix.inverse());
    point.x=event.clientX;point.y=event.clientY;const b=point.matrixTransform(matrix.inverse());
    const moved=Math.hypot(event.clientX-start.x,event.clientY-start.y)>3;
    if(finish){drag.current=null;suppressClick.current=true;editor.setDragPreview(null);}
    if(start.rectangle){
      if(finish&&moved)editor.selectMany(cartons.filter(box=>{const r=rectFor(box),x=r.x+r.width/2,y=r.y+r.height/2;return x>=Math.min(a.x,b.x)&&x<=Math.max(a.x,b.x)&&y>=Math.min(a.y,b.y)&&y<=Math.max(a.y,b.y);}).map(box=>box.id),start.add);
      return;
    }
    if(!moved)return;
    const r=rectFor({x:0,y:0,z:0,dx:100,dy:100,dz:1});
    const lock=editor.axisLock;
    const delta={x:lock==="y"||lock==="z"?0:(b.x-a.x)/r.width*100,y:lock==="x"||lock==="z"?0:(b.y-a.y)/r.height*100,z:0};
    if(finish)editor.moveFloorSelection(start.ids,start.group,delta);else editor.setDragPreview(delta);
  }
  const dragged=editor?.previewDiagnostic && editor.previewDiagnostic.type!=="none" ? null : editor?.previewDelta;
  const picked=new Set(editor?.selected.map(b=>b.id));
  const dragTransform=(id:string)=>{
    if(!dragged||(!picked.has(id)&&!editor?.selectedPalletIds.has(id)))return undefined;
    const base=project(offset as [number,number,number]);
    const moved=project([offset[0]+dragged.x*scale,offset[1],offset[2]+dragged.y*scale]);
    return `translate(${moved.x-base.x} ${moved.y-base.y})`;
  };
  const drawingBox=(b:PlacedBox)=>b.yawDeg?flat(originalBoxes.get(b.id)??b):b;
  function layer(b:Frame & {id:string},display:Frame,key:string,contents:React.ReactNode){
    if(hasTilt(b)||!b.yawDeg)return <Fragment key={key}>{contents}</Fragment>;
    const r=rectFor(b),clip=clipId+"-section-"+key;
    const cut=section.axis==="x"||section.axis==="y";
    return <g key={key} transform={dragTransform(b.id)} clipPath={cut?`url(#${clip})`:undefined}>
      {cut&&<defs><clipPath id={clip}><rect {...rectFor(display)}/></clipPath></defs>}
      <g transform={`rotate(${b.yawDeg} ${r.x+r.width/2} ${r.y+r.height/2})`}>{contents}</g>
    </g>;
  }
  const dimensionOptions = {unit: appearance.dimensionUnit, fontSize: appearance.dimensionFontSize, style: appearance.dimensionStyle, rulerStep:appearance.dimensionRulerStep, precision:appearance.dimensionPrecision, bottomInset: 12};
  const outerDimensions = appearance.dimensions && selected && !isolated
    ? projectDimensions(outer.bounds, outer.values, project, viewport, dimensionOptions) : [];
  const occupied: LabelRect[] = outerDimensions.flatMap(d => [d.label, ...d.ticks.map(t => t.label)]);
  const dimensions = appearance.dimensions && (!isolated || target)
    ? projectDimensions(measurement.bounds, measurement.values, project, viewport,
      {...dimensionOptions, style: outerDimensions.length ? "dimensions" : appearance.dimensionStyle, occupied}) : [];
  occupied.push(...dimensions.flatMap(d => [d.label, ...d.ticks.map(t => t.label)]));
  const seen = new Set<string>();
  const measuredItems=[...(manualMeasurement?[manualMeasurement]:[]),...manualMeasurements].map(m=>{
    const measured={a:project([m.a[0]*scale+offset[0],m.a[2]*scale+offset[1],m.a[1]*scale+offset[2]]),b:project([m.b[0]*scale+offset[0],m.b[2]*scale+offset[1],m.b[1]*scale+offset[2]])};
    const label="label" in m&&typeof m.label==="string"&&m.label?m.label.slice(0,40)+" · ":"",text=label+(m.basis==="surface"?tr("实体直线距 · ","Solid point distance · "):"")+formatMeasure(m.distance,appearance.dimensionUnit,appearance.measurePrecision);
    const rect=layoutSceneLabel({x:(measured.a.x+measured.b.x)/2-text.length*4.5,y:(measured.a.y+measured.b.y)/2-30,width:text.length*9+12,height:24},viewport,occupied);
    if(rect&&appearance.dimensions)occupied.push(rect);return {measured,text,rect};
  });
  const labelBoxes=appearance.labels?footprints.filter(b=>!faceArtwork.has(b.id)):appearance.skuSummaries?footprints.filter(b=>{if(seen.has(b.productId))return false;seen.add(b.productId);return true;}):[];
  const labelLimit=Math.max(16,Math.floor(viewport.width*viewport.height/(108*30)));
  const selectedFirst = (a:PlacedBox,b:PlacedBox) => Number(b.id === selected?.id) - Number(a.id === selected?.id);
  const nearerTopFirst = (a:PlacedBox,b:PlacedBox) => (b.z+b.dz)-(a.z+a.dz);
  const labels = [...labelBoxes].sort((a, b) => appearance.labels
    ? nearerTopFirst(a,b) || selectedFirst(a,b) : selectedFirst(a,b)).slice(0, labelLimit).flatMap(box => {
    const rect = rectFor(appearance.labels?drawingBox(box):box);
    // An empty real top may show the SKU overlay, never art from a hidden face.
    const mark = appearance.labels && !physicalArt(box) ? result.cargoDetails?.[box.productId]?.shippingMark : undefined;
    const board = mark?.artwork?.front.elements.length ? mark.artwork.front : mark?.artwork?.side.elements.length ? mark.artwork.side : undefined;
    const image = board ? markArtworkUrl(board) : mark?.image;
    const lines = markLines(mark?.text ?? (image ? "" : box.sku));
    const points = silhouettes.get(silhouetteKey(box)) ?? [[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]];
    const ratio = board ? board.width/board.height : mark ? MARK_ASPECT : (box.sku.length * 7 + 12) / 20;
    const label = appearance.labels ? cargoFootprintLabel(points, rectFor(flat(originalBoxes.get(box.id) ?? box)), ratio)
      : layoutSceneLabel({x:rect.x+rect.width/2-box.sku.length*3.5,y:rect.y+rect.height/2-9,width:box.sku.length*7+12,height:20},viewport,occupied);
    if (!label || appearance.labels && (label.x < rect.x || label.y < rect.y || label.x + label.width > rect.x + rect.width || label.y + label.height > rect.y + rect.height) || occupied.some(other => labelsOverlap(label, other, appearance.labels ? 0 : 4))) return [];
    occupied.push(label);
    return [{ id: box.id, lines, image, label }];
  });
  // Compose each carton, silhouette and physical mark as one depth-sorted
  // surface. A higher opaque footprint must cover an earlier lower badge;
  // grouped screen-space SKU summaries are a separate explicit overlay mode.
  const labelsById = new Map(labels.map(label => [label.id, label]));
  const drawBadge = ({id,lines,image,label}:typeof labels[number])=>{
    const imageHeight = image ? label.height * (lines.length ? .48 : .92) : 0;
    const textHeight = (label.height - imageHeight) / Math.max(1, lines.length);
    return <g key={id} className="fallback-sku-labels" pointerEvents="none" transform={appearance.labels&&originalBoxes.get(id)?.yawDeg?undefined:dragTransform(id)}>
      <rect {...label} rx={Math.min(3,label.height/8)} fill="#fffffa"/>
      {image && <image href={image} x={label.x+label.width*.04} y={label.y+label.height*.04} width={label.width*.92} height={imageHeight} preserveAspectRatio="xMidYMid meet"/>}
      {lines.map((line,index)=><text key={index} x={label.x+label.width/2} y={label.y+imageHeight+textHeight*(index+.72)} textAnchor="middle" fill="#376272" fontSize={Math.min(textHeight*.68,label.width/Math.max(1,line.length*.7))} fontFamily="Arial, sans-serif">{line}</text>)}
    </g>;
  };
  const drawSilhouette=(b:PlacedBox,i:number)=>{
    const source=flat(originalBoxes.get(b.id)??b),meta=result.cargoDetails?.[b.productId]??{},shape=cargoShapeOf(meta);
    const points=silhouettes.get(silhouetteKey(b));
    if(!hasTilt(b)&&(shape==="box"||shape==="irregular")&&!meta.solidModel||!points)return null;
    const id=`${clipId}-${i}`,polygons=points.map(outline=>outline.map(([x,y])=>{
      const p=project([(source.x+(x+.5)*source.dx)*scale+offset[0],source.z*scale+offset[1],(source.y+(y+.5)*source.dy)*scale+offset[2]]);
      return `${p.x},${p.y}`;
    }).join(" "));
    return <g className="fallback-cargo-shapes" pointerEvents="none" transform={!hasTilt(b)&&b.yawDeg?undefined:dragTransform(b.id)} data-cargo-shape={shape}>
      <defs><clipPath id={id}><rect {...rectFor(drawingBox(b))}/></clipPath></defs>
      <path clipPath={`url(#${id})`} d={polygons.map(polygon=>`M${polygon.split(" ").join("L")}Z`).join(" ")} fillRule="nonzero" fill={heatColors?.get(b.id)??b.color}/>
    </g>;
  };
  return <div className="scene-fallback">{editor?.previewDiagnostic && editor.previewDiagnostic.type!=="none" && <div className="cad-move-feedback" role="status">{moveDiagnosticCopy(editor.previewDiagnostic, getAppLanguage())}</div>}<div ref={host} className="fallback-model-stage"><svg viewBox={`0 0 ${viewport.width} ${viewport.height}`} style={editor?.enabled ? { touchAction: "none" } : undefined} role="img" aria-label={tr("真实坐标俯视图", "Actual-coordinate top view")} onPointerDown={e=>begin(e)} onPointerMove={e=>updateDrag(e)} onPointerUp={e=>updateDrag(e,true)} onPointerCancel={()=>{drag.current=null;editor?.setDragPreview(null);}} onLostPointerCapture={()=>{if(drag.current){drag.current=null;editor?.setDragPreview(null);}}} onClick={event=>{if(suppressClick.current){suppressClick.current=false;return;}if(event.target===event.currentTarget&&!editor?.rectangle)onClearSelection?.();}}>
    {!isolated&&<rect className="fallback-container-outline" x={Math.min(corners[0].x,corners[1].x)} y={Math.min(corners[0].y,corners[1].y)} width={Math.abs(corners[1].x-corners[0].x)} height={Math.abs(corners[1].y-corners[0].y)} fill={result.workflow!=="pallet-only"&&appearance.mode==="model"?TRANSPORT_COLORS.body:"none"} fillOpacity={transportOpacity(appearance.transparency)} stroke="#70939d" strokeWidth={2} pointerEvents="none"/>}
    {pallets.flatMap(p=>{const display=sectionBox(p,result,section);return display?[{original:p,display}]:[];}).map(({original:p,display},i)=>layer(p,display,"deck-"+i,<rect {...rectFor(p.yawDeg?flat(p):display)} transform={p.yawDeg?undefined:dragTransform(p.id)} fill="#dbc099" stroke={selected?.id===p.id?"#da8c2e":"#b39670"} strokeWidth={selected?.id===p.id?3:1} role={palletPicking?"button":undefined} tabIndex={palletPicking?0:undefined} pointerEvents={palletPicking?"auto":"none"} aria-label={palletPicking?`${tr("托盘", "Pallet")} ${p.id}`:undefined} onPointerDown={e=>begin(e,{...p,productId:p.id,sku:p.name,color:"#d4af7b",layer:0,orientation:"LWH",supportOnly:true})} onClick={event=>{if(suppressClick.current){suppressClick.current=false;return;}onSelect({...p,productId:p.id,sku:p.name,color:"#d4af7b",layer:0,orientation:"LWH",supportOnly:true},undefined,event.shiftKey);}} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();onSelect({...p,productId:p.id,sku:p.name,color:"#d4af7b",layer:0,orientation:"LWH",supportOnly:true});}}}/>))}
    {markSources.size>0&&<defs>{[...markSources].map(([board,id])=><image key={id} id={id} href={markArtworkUrl(board)} width={1} height={1} preserveAspectRatio="none"/>)}</defs>}
    {footprints.map((b,i)=>{const art=faceArtwork.get(b.id),badge=labelsById.get(b.id),transform=!hasTilt(b)&&b.yawDeg?undefined:dragTransform(b.id);return layer(originalBoxes.get(b.id)??b,b,"cargo-"+i,<>
      <rect {...rectFor(drawingBox(b))} fill={heatColors?.get(b.id)??b.color} fillOpacity={!hasTilt(b)&&cargoShapeOf(result.cargoDetails?.[b.productId]??{})==="box"&&!result.cargoDetails?.[b.productId]?.solidModel?1:0} stroke={(editor?.enabled?editor.selected.some(s=>s.id===b.id):selected?.id===b.id)?"#da8c2e":"#ffffffaa"} strokeWidth={(editor?.enabled?editor.selected.some(s=>s.id===b.id):selected?.id===b.id)?3:1} role="button" tabIndex={0} aria-label={`${b.sku} ${b.id}`} transform={transform} onPointerDown={e=>begin(e,b)} onClick={e=>{if(editor?.enabled){if(suppressClick.current){suppressClick.current=false;return;}onSelect(b,undefined,e.shiftKey);return;}const r=rectFor(b),svg=e.currentTarget.ownerSVGElement!,matrix=svg.getScreenCTM(),p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const local=matrix?p.matrixTransform(matrix.inverse()):{x:r.x+r.width/2,y:r.y+r.height/2};onSelect(b,[b.x+(local.x-r.x)/r.width*b.dx,b.y+(local.y-r.y)/r.height*b.dy,b.z+b.dz]);}} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();onSelect(b,[b.x+b.dx/2,b.y+b.dy/2,b.z+b.dz],e.shiftKey);}}}/>
      {drawSilhouette(b,i)}
      {art&&<g transform={transform} pointerEvents="none" data-mark-face={art.face}>
        <defs><clipPath id={art.clip}><rect {...art.rect}/></clipPath></defs>
        <g clipPath={`url(#${art.clip})`}><use href={`#${art.asset}`} transform={`matrix(${art.matrix.join(" ")}) translate(${-art.width/2} ${-art.height/2}) scale(${art.width} ${art.height})`}/></g>
      </g>}
      {appearance.labels&&badge&&drawBadge(badge)}
    </>);})}
    <g className="fallback-site-regions" pointerEvents="none">{!isolated&&siteExclusionBoxes(result.container,result.clearance).flatMap(b=>{const display=sectionBox(b,result,section);return display?[<rect key={b.id} {...rectFor(display)} fill={b.color} fillOpacity={.4} stroke={b.color} strokeDasharray="6 3"><title>{`${tr("柜内障碍或禁占区","Site exclusion")} · ${b.name}`}</title></rect>]:[];})}</g>
    <g className="fallback-packaging-walls" pointerEvents="none">{pallets.filter(p=>p.enclosureHeight).flatMap((p,j)=>packagingReservations(flat(p)).filter(b=>b.kind==="wall").map((b,i)=>layer(p,p,"wall-"+j+"-"+i,<rect {...rectFor(b)} transform={p.yawDeg?undefined:dragTransform(p.id)} fill={p.packaging?.color} fillOpacity={p.packaging?.opacity??.65} stroke={p.packaging?.color} strokeWidth={1}/>)))}</g>
    <g className="fallback-measured-envelopes" pointerEvents="none">{pallets.filter(p=>p.measuredEnvelope).flatMap(p=>{const e=sectionBox(palletLoadEnvelope(p,palletCargo.get(p.id)??[]),result,section);return e?[<rect key={p.id} {...rectFor(e)} transform={dragTransform(p.id)} fill="none" stroke="#b87522" strokeWidth={2} strokeDasharray="7 4"><title>{`${tr("实测保守装载包络","Measured conservative loading envelope")} · ${p.id}`}</title></rect>]:[];})}</g>
    <g className="fallback-analysis-overlay" pointerEvents="none">{!isolated&&regions.map(b=><rect key={b.id} data-region={b.id} {...rectFor(b)} fill={b.color} fillOpacity={b.surface?.9:.16} stroke={b.color} strokeDasharray={b.surface?undefined:"6 4"} strokeWidth={2}><title>{b.caption??`${b.id} · ${b.dx.toFixed(1)} × ${b.dy.toFixed(1)} × ${b.dz.toFixed(1)} mm · Z ${b.z.toFixed(1)}`}</title></rect>)}</g>
    {!appearance.labels&&labels.map(drawBadge)}
    {!!outerDimensions.length&&<DimensionSvg dimensions={outerDimensions} fontSize={appearance.dimensionFontSize} lineColor={appearance.dimensionLineColor} textColor={appearance.dimensionTextColor}/>}
    {appearance.dimensions&&<DimensionSvg dimensions={dimensions} fontSize={appearance.dimensionFontSize} lineColor={outerDimensions.length?"#b57925":appearance.dimensionLineColor} textColor={outerDimensions.length?"#825515":appearance.dimensionTextColor}/>}
    {appearance.dimensions&&measuredItems.map(({measured,text,rect},i)=><g key={i} className="manual-measurement" pointerEvents="none"><title>{text}</title><line x1={measured.a.x} y1={measured.a.y} x2={measured.b.x} y2={measured.b.y} stroke={appearance.dimensionLineColor} strokeWidth={2}/>{[measured.a,measured.b].map((p,i)=><circle key={i} cx={p.x} cy={p.y} r={4} fill={appearance.dimensionLineColor}/>)}{rect&&<><rect {...rect} rx={4} fill="#f7fbfbef"/><text x={rect.x+rect.width/2} y={rect.y+rect.height*.7} fontSize={Math.min(16,rect.height*.67,rect.width/Math.max(1,text.length*.65))} textAnchor="middle" fill={appearance.dimensionTextColor}>{text}</text></>}</g>)}
  </svg></div><strong>{tr("当前浏览器无法使用 WebGL","WebGL is unavailable in this browser")}</strong><span>{tr("俯视图按方案中的实际箱位绘制。","The top view uses the carton coordinates from the plan.")}</span></div>;
}
