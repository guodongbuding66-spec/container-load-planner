"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Edges } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { cargoSurfaceLabelGeometry, createCargoLabelMaterial } from "../lib/packing/cargo-surface-labels";
import { DEFAULT_PACKAGING } from "../lib/packing/packaging";
import {frameSceneBasis} from "../lib/packing/crate-frame-visual";
import { createPackagingFinish, createPackagingGeometry, type PackagingMaterial } from "../lib/packing/packaging-materials";
import type { SceneSize } from "../lib/packing/camera-fit";
import type { Point3 } from "../lib/packing/inspection";
import type { PlacedBox, PlacedPallet } from "../lib/packing/types";
import { createSceneLabelMaterial, LABEL_RENDER_ORDER, tryLayoutSceneLabel, sceneLabelFrame, sceneLabelPose } from "../lib/packing/scene-labels";
import { markArtworkUrl, resolveMarkBoard, type MarkFace } from "../lib/packing/shipping-mark-artwork";
import { MARK_ASPECT, markLines, type ShippingMark } from "../lib/packing/shipping-mark";
import { cartonMarkPlacement, type MarkQuarterTurn } from "../lib/packing/carton-mark-placement";
import {sceneCargoGeometry,sceneCrateParts,sceneRotation,type SceneBoard} from "../lib/packing/scene-pose";
import {physicalSize,type Frame} from "../lib/packing/pose-frame";
import { packagingRenderBatches } from "../lib/packing/packaging-render-batches";
import {paintKraftTile,paintTape,type CartonTapeBand} from "./carton-pbr";
import {packagingWireframeGeometry} from "../lib/packing/packaging-wireframe";

export function useShippingMarkCanvas(mark: ShippingMark | undefined, sku: string, face?: MarkFace) {
  const [decoded, setDecoded] = useState<{ src: string; image: HTMLImageElement }>();
  const board = face ? resolveMarkBoard(mark?.artwork,face) : undefined;
  const artwork = useMemo(() => board && board.elements.length > 0 ? markArtworkUrl(board) : undefined, [board]);
  const source = artwork ?? mark?.image;
  useEffect(() => {
    if (!source) return;
    const image = new Image();
    let active = true;
    image.src = source;
    void image.decode().then(() => { if (active) setDecoded({ src: source, image }); }).catch(() => {});
    return () => { active = false; };
  }, [source]);
  return useMemo(() => {
    const image = source && decoded?.src === source ? decoded.image : undefined;
    if(artwork){
      if(!image)return;
      const canvas=document.createElement("canvas");
      canvas.width=image.naturalWidth;
      canvas.height=image.naturalHeight;
      canvas.getContext("2d")!.drawImage(image,0,0);
      return canvas;
    }
    if (!mark?.text && !image) return;
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = canvas.width / MARK_ASPECT;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fffffa";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const lines = markLines(mark?.text ?? (image ? "" : sku));
    const imageHeight = lines.length ? 112 : 224;
    if (image) {
      const scale = Math.min(480 / image.naturalWidth, imageHeight / image.naturalHeight);
      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;
      ctx.drawImage(image, (512 - width) / 2, 16 + (imageHeight - height) / 2, width, height);
    }
    if (lines.length) {
      const top = image ? 136 : 16;
      const lineHeight = Math.min(54, (240 - top) / lines.length);
      ctx.fillStyle = "#18323a";
      ctx.font = `700 ${Math.floor(lineHeight * .76)}px Arial, 'Noto Sans SC', sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const first = top + (240 - top - lines.length * lineHeight) / 2 + lineHeight / 2;
      lines.forEach((line, index) => ctx.fillText(line, 256, first + index * lineHeight, 480));
    }
    return canvas;
  }, [mark?.text, source, decoded, sku, artwork]);
}

/** Each face gets a canvas matching its physical aspect, so text never stretches. */
export function boxFaceTexture(sku: string, color: string, width: number, height: number, options:{up?:string;mark?:HTMLCanvasElement;markSize?:{width:number;height:number};markRotation?:MarkQuarterTurn;reduced?:boolean;label?:boolean;seam?:boolean;maxTextureEdge?:number;photopaper?:HTMLImageElement;tape?:CartonTapeBand;wrapped?:boolean}={}) {
  const {up,mark,markSize,markRotation=0,reduced=false,label=true,seam=false,maxTextureEdge,photopaper,tape}=options;
  const ratio = width / height, longest = Math.min(reduced?256:1024,maxTextureEdge??1024);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(8, Math.round(ratio >= 1 ? longest : longest * ratio));
  canvas.height = Math.max(8, Math.round(ratio >= 1 ? longest / ratio : longest));
  const ctx = canvas.getContext("2d")!;
  const w = canvas.width, h = canvas.height;
  ctx.fillStyle = color; ctx.fillRect(0,0,w,h);
  if(photopaper){
    paintKraftTile(ctx,photopaper,width,height);
    ctx.globalAlpha=.14;ctx.fillStyle=color;ctx.fillRect(0,0,w,h);ctx.globalAlpha=1;
    const edge=Math.max(1,Math.min(w,h)*.012);
    const shade=ctx.createLinearGradient(0,0,0,h);
    shade.addColorStop(0,"rgba(66,32,13,.24)");shade.addColorStop(.035,"rgba(66,32,13,0)");shade.addColorStop(.96,"rgba(66,32,13,0)");shade.addColorStop(1,"rgba(66,32,13,.28)");
    ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
    ctx.strokeStyle="rgba(88,52,29,.22)";ctx.lineWidth=edge;ctx.strokeRect(0,0,w,h);
    if(tape)paintTape(ctx,width,height,tape);
  }else if(!reduced){
    for(let i=0;i<390;i++){
      const x=(i*83%397)*w/397,y=(i*271%401)*h/401;
      ctx.fillStyle=i%3?"rgba(16,32,29,.065)":"rgba(255,247,226,.12)";
      ctx.fillRect(x,y,1+(i%5),1);
    }
    if(seam){
      ctx.fillStyle="rgba(221,208,171,.23)";
      ctx.fillRect(0,h*.46,w,h*.08);
      ctx.fillStyle="rgba(23,38,30,.19)";
      ctx.fillRect(0,h*.5,w,Math.max(1,h*.004));
    }
  }
  if(!photopaper){ctx.strokeStyle = "rgba(13,43,50,.28)"; ctx.lineWidth = Math.max(1,Math.min(w,h)*.022); ctx.strokeRect(0,0,w,h);}
  // Continuous highlights on the existing face convey a wrapped load.
  // No internal carton seams, extra geometry or additional hit targets.
  if(options.wrapped){
    const film=ctx.createLinearGradient(0,0,w,h*.05);
    for(const [x,alpha] of [[0,.38],[.07,.08],[.22,.14],[.48,.06],[.77,.12],[.92,.30],[1,.10]]){
      film.addColorStop(x,`rgba(236,249,255,${alpha})`);
    }
    ctx.fillStyle=film;
    ctx.fillRect(0,0,w,h);
    if(!reduced){
      ctx.strokeStyle="rgba(255,255,255,.16)";
      ctx.lineWidth=Math.max(.6,Math.min(w,h)*.002);
      for(let i=1;i<=19;i++){
        const y=h*((i*.618)%1);
        ctx.beginPath();
        ctx.moveTo(0,y);
        ctx.quadraticCurveTo(w*.54,y+h*.035*Math.sin(i*4),w,y+h*.026*Math.cos(i));
        ctx.stroke();
      }
    }
  }
  if(!label){
    const texture=new THREE.CanvasTexture(canvas);
    texture.colorSpace=THREE.SRGBColorSpace;
    return texture;
  }
  if (mark) {
    ctx.save();
    if(photopaper){ctx.shadowColor="rgba(69,43,26,.30)";ctx.shadowBlur=Math.max(.6,Math.min(w,h)*.004);ctx.shadowOffsetY=Math.max(.5,Math.min(w,h)*.003);}
    if(markSize){
      const placement=cartonMarkPlacement(width,height,w,h,markSize.width,markSize.height,markRotation);
      if(placement){ctx.transform(...placement.matrix);ctx.drawImage(mark,-placement.width/2,-placement.height/2,placement.width,placement.height);}
    }else{
      const scale=Math.min(w*.9/mark.width,h*.82/mark.height);
      const dw=mark.width*scale,dh=mark.height*scale;
      ctx.drawImage(mark,(w-dw)/2,(h-dh)/2,dw,dh);
    }
    ctx.restore();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }
  const maxWidth=w*.88, maxHeight=h*.65;
  let font=Math.min(h*.3, w*.16), lines:string[]=[];
  for (;font>2;font-=1) {
    ctx.font=`700 ${font}px Arial, 'Noto Sans SC', sans-serif`;
    lines=[];let line="";
    for(const char of sku){if(ctx.measureText(line+char).width>maxWidth&&line){lines.push(line);line="";}line+=char;}if(line)lines.push(line);
    if(lines.length*font*1.2<=maxHeight&&lines.length<=(ratio>3?1:3))break;
  }
  const arrow=up&&ratio<5&&h>60, labelHeight=lines.length*font*1.2+(arrow?font*.85:0);
  const panelWidth=Math.min(w*.94,Math.max(...lines.map(l=>ctx.measureText(l).width),font*2)+font*.7);
  ctx.fillStyle=photopaper?"rgba(248,242,222,.95)":"rgba(255,255,250,.94)";ctx.fillRect((w-panelWidth)/2,(h-labelHeight)/2-font*.22,panelWidth,labelHeight+font*.44);
  ctx.fillStyle="#18323a";ctx.textAlign="center";ctx.textBaseline="middle";
  lines.forEach((line,i)=>ctx.fillText(line,w/2,(h-labelHeight)/2+font*.6+i*font*1.2));
  if(arrow){ctx.font=`700 ${font*.65}px Arial,sans-serif`;ctx.fillText(`↑ ↑  ${up}`,w/2,(h+labelHeight)/2-font*.3);}
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
}

type StructurePart = SceneBoard & { ownerId: string; color: string; timberPhase?: readonly [number,number] };
/** Deterministic per-board variation, anchored to the part rather than world coordinates. */
function partPhase(i:number) { return [(i*0.61803398875)%1,(i*0.41421356237)%1] as const; }
type FinishProps = {
  parts: StructurePart[]; scale: number; offset: THREE.Vector3;
  reduced?: boolean;
  wireframe?: boolean;
  onSelect?: (id: string, point: Point3, add: boolean) => void;
  acceptPoint?: (point:Point3)=>boolean;
};
function PackagingInstances({ parts, scale, offset, onSelect, acceptPoint, geometry, materials, reduced=false, shadowBudget=true }: FinishProps & {
  shadowBudget?:boolean; geometry: THREE.BufferGeometry; materials: THREE.MeshStandardMaterial[];
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const phases=materials[0].map ? new Float32Array(parts.length*2) : undefined;
    const basisMatrix=new THREE.Matrix4(),u=new THREE.Vector3(),v=new THREE.Vector3(),n=new THREE.Vector3();
    const pose=new THREE.Quaternion(),euler=new THREE.Euler();
    parts.forEach((part, i) => {
      const [dx,dz,dy]=part.visualSize??[part.unrotated?.[0]??part.dx,part.unrotated?.[2]??part.dz,part.unrotated?.[1]??part.dy];
      if(reduced)dummy.scale.set(dx*scale,dz*scale,dy*scale);
      else dummy.scale.setScalar(scale);
      if(part.visualAxes){
        const [a,b,c]=frameSceneBasis(part.visualAxes);
        dummy.setRotationFromMatrix(basisMatrix.makeBasis(u.fromArray(a),v.fromArray(b),n.fromArray(c)));
      }else dummy.rotation.set(0,0,0);
      if(part.unrotated)dummy.quaternion.premultiply(pose.setFromEuler(euler.set(...sceneRotation(part))));
      dummy.position.set((part.x + part.dx / 2) * scale + offset.x, (part.z + part.dz / 2) * scale + offset.y, (part.y + part.dy / 2) * scale + offset.z);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      const color = new THREE.Color(part.color);
      const phase=part.timberPhase??partPhase(i);
      const variation = .87 + .22 * phase[0];
      color.multiplyScalar(variation * (part.kind === "block" ? .76 : 1));
      if(phases){phases[i*2]=phase[0];phases[i*2+1]=phase[1];}
      mesh.setColorAt(i, color);
    });
    if(phases) {
      const attribute=geometry.getAttribute("timberPhase");
      if(attribute?.array.length===phases.length){attribute.array.set(phases);attribute.needsUpdate=true;}
      else geometry.setAttribute("timberPhase",new THREE.InstancedBufferAttribute(phases,2));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [parts, scale, offset,reduced,materials,geometry]);
  return <instancedMesh name="packaging-structure" ref={ref} args={[geometry, reduced?materials[0]:materials, parts.length]} castShadow={shadowBudget&&!reduced&&materials[0].opacity===1} receiveShadow={shadowBudget&&!reduced} dispose={null}
    raycast={onSelect ? function(this:THREE.InstancedMesh,raycaster:THREE.Raycaster,hits:THREE.Intersection[]){const start=hits.length;THREE.InstancedMesh.prototype.raycast.call(this,raycaster,hits);if(acceptPoint)for(let i=hits.length-1;i>=start;i--){const p=hits[i].point;if(!acceptPoint([(p.x-offset.x)/scale,(p.z-offset.z)/scale,(p.y-offset.y)/scale]))hits.splice(i,1);}} : () => {}}
    onClick={e => { if (e.delta <= 3 && onSelect && e.instanceId !== undefined) { const part=parts[e.instanceId]; if(!part)return; const point:Point3=[(e.point.x-offset.x)/scale,(e.point.z-offset.z)/scale,(e.point.y-offset.y)/scale]; if(acceptPoint&&!acceptPoint(point))return; e.stopPropagation(); onSelect(part.ownerId,point,e.shiftKey); } }}/>;
}

/** One geometry per exact size; adding/removing another size never replaces this one. */
function PackagingSizeBatch({sizeId,material,materials,...props}:FinishProps & {shadowBudget?:boolean;sizeId:string;material:PackagingMaterial;materials:THREE.MeshStandardMaterial[]}){
  const geometry=useMemo(()=>sizeId==="unit"?new THREE.BoxGeometry():createPackagingGeometry(sizeId.split(":").map(Number) as SceneSize,material),[sizeId,material]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  return <PackagingInstances {...props} geometry={geometry} materials={materials}/>;
}

function RoundPackagingInstances(props:FinishProps&{materials:THREE.MeshStandardMaterial[]}){
 const geometry=useMemo(()=>new THREE.CylinderGeometry(.5,.5,1,24),[]);
 useEffect(()=>()=>geometry.dispose(),[geometry]);
 return <PackagingInstances {...props} geometry={geometry} reduced/>;
}
function PackagingFinishGroup({ parts, material, opacity, reduced=false, wireframe=false, round=false, ...props }: FinishProps & {material:PackagingMaterial;opacity:number;round?:boolean}) {
  // A close-up remains readable on low-power WebGL; large reduced scenes
  // still batch into unit geometry and avoid detailed maps/shadows.
  const simpleMode=reduced && (material!=="wood" || parts.length>72);
  const finish = useMemo(() => {
    if(!simpleMode)return createPackagingFinish(material,opacity);
    const simple=new THREE.MeshStandardMaterial({roughness:.85,opacity,transparent:opacity<1,depthWrite:opacity===1});
    return {materials:[simple],dispose:()=>simple.dispose()};
  }, [material, opacity,simpleMode]);
  useEffect(() => () => finish.dispose(), [finish]);
  const groups=useMemo(()=>packagingRenderBatches(parts,simpleMode),[parts,simpleMode]);
  const edges=useMemo(()=>wireframe?packagingWireframeGeometry(parts,props.scale,props.offset):null,[parts,props.scale,props.offset,wireframe]);
  useEffect(()=>()=>edges?.dispose(),[edges]);
  if(edges)return <lineSegments name="packaging-physical-wireframe" geometry={edges} raycast={()=>{}}><lineBasicMaterial color={parts[0]?.color??"#725835"} transparent opacity={Math.max(.65,opacity)} depthWrite={false}/></lineSegments>;
  if(round)return <RoundPackagingInstances {...props} parts={parts} materials={finish.materials}/>;
  return <>{[...groups].map(([key, members]) => <PackagingSizeBatch key={key} sizeId={key} material={material}
    parts={members} materials={finish.materials} reduced={simpleMode} shadowBudget={!reduced} {...props}/>)}</>;
}

type PackagingViewProps=Omit<FinishProps,"parts"|"onSelect">;
export function PalletStructures({ pallets,onSelect,...props }: PackagingViewProps & { pallets: PlacedPallet[]; onSelect?: (p:PlacedPallet)=>void }) {
  const groups = useMemo(() => {
    const map = new Map<string, {material:PackagingMaterial;opacity:number;parts:StructurePart[];round:boolean}>();
    for (const pallet of pallets) {
      const spec = pallet.packaging;
      const opacity=spec?.opacity??1;
      sceneCrateParts(pallet,!props.wireframe).forEach((part,i)=>{
        if(part.detailKind==="fastener"&&pallets.length>12)return;
        const material=part.finish??spec?.material??DEFAULT_PACKAGING.material;
        const round=part.visualShape==="cylinder",key=JSON.stringify([material,opacity,round]);
        const group=map.get(key)??{material,opacity,parts:[],round};
        const isEpal7=spec?.baseProfile==="epal-7";
        const color=part.finish==="steel"?(isEpal7?"#c0c8cc":"#8797a2"):
          part.finish==="plastic"?(isEpal7?"#e2bb35":"#375467"):spec?.color??(pallet.dz<50?"#a1aab0":DEFAULT_PACKAGING.color);
        group.parts.push({...part,ownerId:pallet.id,color,timberPhase:partPhase(i)});
        map.set(key,group);
      });
    }
    return [...map];
  }, [pallets,props.wireframe]);
  const byId=useMemo(()=>new Map(pallets.map(p=>[p.id,p])),[pallets]);
  return <>{groups.map(([key, group]) => <PackagingFinishGroup key={key} {...group} {...props} onSelect={onSelect?id=>{const p=byId.get(id);if(p)onSelect(p);}:undefined}/>)}</>;
}

/** Prebuilt cargo uses the same textured wood renderer as actual pallet recipes,
 * but never registers these illustrative boards as solver supports or extra tare. */
export function EmbeddedPalletStructures({entries,onSelect,...props}:PackagingViewProps & {entries:readonly {box:PlacedBox;baseHeight:number}[];onSelect:(box:PlacedBox,point?:Point3,add?:boolean)=>void}){
  const parts=useMemo(()=>entries.flatMap(({box,baseHeight})=>sceneCargoGeometry(box,baseHeight).parts.map((part,i)=>({...part,ownerId:box.id,color:DEFAULT_PACKAGING.color,timberPhase:partPhase(i)}))),[entries]);
  const byId=useMemo(()=>new Map(entries.map(({box})=>[box.id,box])),[entries]);
  if(!parts.length)return null;
  return <PackagingFinishGroup parts={parts} material="wood" opacity={1} {...props} onSelect={(id,point,add)=>{const box=byId.get(id);if(box)onSelect(box,point,add);}}/>;
}

function useTextLabel(text:string,color:string){
  const label=useMemo(()=>{const c=document.createElement("canvas"),ctx=c.getContext("2d")!;ctx.font="600 40px Arial,sans-serif";c.width=Math.ceil(ctx.measureText(text).width+24);c.height=64;ctx.font="600 40px Arial,sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="rgba(247,251,251,.95)";ctx.fillRect(0,0,c.width,64);ctx.fillStyle=color;ctx.fillText(text,c.width/2,33);const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;return {texture,ratio:c.width/c.height};},[text,color]);
  useEffect(()=>()=>label.texture.dispose(),[label]);
  return label;
}

export function MetricLabel({text,position,size=.09,color="#376272",screenOffset=[0,0]}:{text:string;position:[number,number,number];size?:number;color?:string;screenOffset?:[number,number]}){
  const ref=useRef<THREE.Group>(null);
  const label=useTextLabel(text,color);
  const material=useMemo(()=>createSceneLabelMaterial(label.texture),[label]);
  useEffect(()=>()=>material.dispose(),[material]);
  const target=useMemo(()=>new THREE.Vector3(...position),[position]);
  useFrame(state=>{if(!ref.current||!state.size.width||!state.size.height)return;const px=size<.08?18:size>.1?25:22;const anchor=target.clone();ref.current.parent?.localToWorld(anchor);const p=anchor.clone().project(state.camera);const occupied=sceneLabelFrame(state.camera,state.clock.elapsedTime);const rect=tryLayoutSceneLabel({x:(p.x+1)*state.size.width/2+screenOffset[0]-label.ratio*px/2,y:(1-p.y)*state.size.height/2-screenOffset[1]-px/2,width:label.ratio*px,height:px},state.size,occupied);ref.current.visible=!!rect;if(!rect)return;occupied.push(rect);const pose=sceneLabelPose(state.camera,anchor,state.size,rect,px);ref.current.position.copy(ref.current.parent?.worldToLocal(pose.position)??pose.position);ref.current.quaternion.copy(state.camera.quaternion);ref.current.scale.setScalar(pose.scale);});
  return <group name={`scene-label:${text}`} ref={ref}><mesh material={material} renderOrder={LABEL_RENDER_ORDER} frustumCulled={false} raycast={()=>{}}><planeGeometry args={[label.ratio,1]}/></mesh></group>;
}

export function ExclusionSurfaceLabel({text,position,width,depth}:{text:string;position:[number,number,number];width:number;depth:number}){
  const label=useTextLabel(text,"#6a351c");
  const height=Math.min(depth*.8,width*.9/label.ratio,.14);
  return <mesh name={`exclusion-label:${text}`} position={position} rotation={[-Math.PI/2,0,0]} renderOrder={802} raycast={()=>{}}>
    <planeGeometry args={[height*label.ratio,height]}/>
    <meshBasicMaterial map={label.texture} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-1}/>
  </mesh>;
}

/** Physical stickers share the cargo instance matrices and clipping scope. */
export function CargoSurfaceLabels({sku,source,dimensions,count,instanceRef,mark}:{sku:string;source:THREE.BufferGeometry;dimensions:[number,number,number];count:number;instanceRef:RefObject<THREE.InstancedMesh|null>;mark?:HTMLCanvasElement}){
  const label=useMemo(()=>{
    if(mark){const texture=new THREE.CanvasTexture(mark);texture.colorSpace=THREE.SRGBColorSpace;return {texture,ratio:mark.width/mark.height};}
    const c=document.createElement('canvas'),ctx=c.getContext('2d')!;
    ctx.font='600 40px Arial,sans-serif';c.width=Math.ceil(ctx.measureText(sku).width+24);c.height=64;
    ctx.font='600 40px Arial,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fffffa';ctx.fillRect(0,0,c.width,64);ctx.fillStyle='#18323a';ctx.fillText(sku,c.width/2,33);
    const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;return {texture,ratio:c.width/c.height};
  },[sku,mark]);
  const material=useMemo(()=>createCargoLabelMaterial(label.texture),[label]),geometry=useMemo(()=>cargoSurfaceLabelGeometry(source,dimensions,label.ratio),[source,dimensions,label.ratio]);
  useEffect(()=>()=>{geometry.dispose();},[geometry]);
  useEffect(()=>()=>{material.dispose();label.texture.dispose();},[material,label]);
  if(!geometry.getAttribute('position')?.count)return null;
  return <instancedMesh name={`cargo-surface-labels:${sku}`} ref={instanceRef} args={[geometry,material,count]} renderOrder={1} frustumCulled={false} raycast={()=>{}}/>;
}

/** Selection is separate from measurements; the Dimensions switch never clears selection. */
export function SelectionOutline({box,scale,offset}:{box:Frame;scale:number;offset:THREE.Vector3}) {
  const [dx,dy,dz]=physicalSize(box);
  return <mesh name="selection-outline" rotation={sceneRotation(box)} position={[(box.x+box.dx/2)*scale+offset.x,(box.z+box.dz/2)*scale+offset.y,(box.y+box.dy/2)*scale+offset.z]} raycast={()=>{}}><boxGeometry args={[dx*scale,dz*scale,dy*scale]}/><meshBasicMaterial visible={false}/><Edges color="#da8c2e" depthTest={false} depthWrite={false} renderOrder={LABEL_RENDER_ORDER-1}/></mesh>;
}
