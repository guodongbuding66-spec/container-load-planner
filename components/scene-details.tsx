"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Edges } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { cargoSurfaceLabelGeometry, createCargoLabelMaterial } from "../lib/packing/cargo-surface-labels";
import { placedPackagingParts, DEFAULT_PACKAGING, type PackagingPart } from "../lib/packing/packaging";
import { createPackagingFinish, createPackagingGeometry, type PackagingMaterial } from "../lib/packing/packaging-materials";
import type { SceneSize } from "../lib/packing/camera-fit";
import type { Point3 } from "../lib/packing/inspection";
import type { PlacedBox, PlacedPallet } from "../lib/packing/types";
import { createSceneLabelMaterial, LABEL_RENDER_ORDER, tryLayoutSceneLabel, sceneLabelFrame, sceneLabelPose } from "../lib/packing/scene-labels";
import { markArtworkUrl, resolveMarkBoard, type MarkFace } from "../lib/packing/shipping-mark-artwork";
import { MARK_ASPECT, markLines, type ShippingMark } from "../lib/packing/shipping-mark";
import { cartonMarkPlacement, type MarkQuarterTurn } from "../lib/packing/carton-mark-placement";
import { embeddedPalletGeometry } from "../lib/packing/embedded-pallet-geometry";
import { packagingRenderBatches } from "../lib/packing/packaging-render-batches";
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
export function boxFaceTexture(sku: string, color: string, width: number, height: number, options:{up?:string;mark?:HTMLCanvasElement;markSize?:{width:number;height:number};markRotation?:MarkQuarterTurn;reduced?:boolean;label?:boolean;seam?:boolean;maxTextureEdge?:number}={}) {
  const {up,mark,markSize,markRotation=0,reduced=false,label=true,seam=false,maxTextureEdge}=options;
  const ratio = width / height, longest = Math.min(reduced?256:1024,maxTextureEdge??1024);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(8, Math.round(ratio >= 1 ? longest : longest * ratio));
  canvas.height = Math.max(8, Math.round(ratio >= 1 ? longest / ratio : longest));
  const ctx = canvas.getContext("2d")!;
  const w = canvas.width, h = canvas.height;
  ctx.fillStyle = color; ctx.fillRect(0,0,w,h);
  if(!reduced){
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
  ctx.strokeStyle = "rgba(13,43,50,.28)"; ctx.lineWidth = Math.max(1,Math.min(w,h)*.022); ctx.strokeRect(0,0,w,h);
  if(!label){
    const texture=new THREE.CanvasTexture(canvas);
    texture.colorSpace=THREE.SRGBColorSpace;
    return texture;
  }
  if (mark) {
    ctx.save();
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
  ctx.fillStyle="rgba(255,255,250,.94)";ctx.fillRect((w-panelWidth)/2,(h-labelHeight)/2-font*.22,panelWidth,labelHeight+font*.44);
  ctx.fillStyle="#18323a";ctx.textAlign="center";ctx.textBaseline="middle";
  lines.forEach((line,i)=>ctx.fillText(line,w/2,(h-labelHeight)/2+font*.6+i*font*1.2));
  if(arrow){ctx.font=`700 ${font*.65}px Arial,sans-serif`;ctx.fillText(`↑ ↑  ${up}`,w/2,(h+labelHeight)/2-font*.3);}
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
}

type StructurePart = PackagingPart & { ownerId: string; color: string };
type FinishProps = {
  parts: StructurePart[]; scale: number; offset: THREE.Vector3;
  reduced?: boolean;
  wireframe?: boolean;
  onSelect?: (id: string, point: Point3, add: boolean) => void;
  acceptPoint?: (point:Point3)=>boolean;
};
function PackagingInstances({ parts, scale, offset, onSelect, acceptPoint, geometry, materials, reduced=false }: FinishProps & {
  geometry: THREE.BufferGeometry; materials: THREE.MeshStandardMaterial[];
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    parts.forEach((part, i) => {
      if(reduced)dummy.scale.set(part.dx*scale,part.dz*scale,part.dy*scale);
      else dummy.scale.setScalar(scale);
      dummy.position.set((part.x + part.dx / 2) * scale + offset.x, (part.z + part.dz / 2) * scale + offset.y, (part.y + part.dy / 2) * scale + offset.z);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      const color = new THREE.Color(part.color);
      const variation = .94 + .13 * (Math.sin(part.x * .142 + part.y * .213 + part.z * .311 + part.dx * .007) * .5 + .5);
      color.multiplyScalar(variation * (part.kind === "block" ? .84 : 1));
      mesh.setColorAt(i, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [parts, scale, offset,reduced]);
  return <instancedMesh name="packaging-structure" ref={ref} args={[geometry, reduced?materials[0]:materials, parts.length]} castShadow={!reduced&&materials[0].opacity===1} receiveShadow={!reduced} dispose={null}
    raycast={onSelect ? function(this:THREE.InstancedMesh,raycaster:THREE.Raycaster,hits:THREE.Intersection[]){const start=hits.length;THREE.InstancedMesh.prototype.raycast.call(this,raycaster,hits);if(acceptPoint)for(let i=hits.length-1;i>=start;i--){const p=hits[i].point;if(!acceptPoint([(p.x-offset.x)/scale,(p.z-offset.z)/scale,(p.y-offset.y)/scale]))hits.splice(i,1);}} : () => {}}
    onClick={e => { if (e.delta <= 3 && onSelect && e.instanceId !== undefined) { const part=parts[e.instanceId]; if(!part)return; const point:Point3=[(e.point.x-offset.x)/scale,(e.point.z-offset.z)/scale,(e.point.y-offset.y)/scale]; if(acceptPoint&&!acceptPoint(point))return; e.stopPropagation(); onSelect(part.ownerId,point,e.shiftKey); } }}/>;
}

/** One geometry per exact size; adding/removing another size never replaces this one. */
function PackagingSizeBatch({sizeId,material,materials,...props}:FinishProps & {sizeId:string;material:PackagingMaterial;materials:THREE.MeshStandardMaterial[]}){
  const geometry=useMemo(()=>sizeId==="unit"?new THREE.BoxGeometry():createPackagingGeometry(sizeId.split(":").map(Number) as SceneSize,material),[sizeId,material]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  return <PackagingInstances {...props} geometry={geometry} materials={materials}/>;
}

function PackagingFinishGroup({ parts, material, opacity, reduced=false, wireframe=false, ...props }: FinishProps & {material:PackagingMaterial;opacity:number}) {
  const finish = useMemo(() => {
    if(!reduced)return createPackagingFinish(material,opacity);
    const simple=new THREE.MeshStandardMaterial({roughness:.85,opacity,transparent:opacity<1,depthWrite:opacity===1});
    return {materials:[simple],dispose:()=>simple.dispose()};
  }, [material, opacity,reduced]);
  useEffect(() => () => finish.dispose(), [finish]);
  const groups=useMemo(()=>packagingRenderBatches(parts,reduced),[parts,reduced]);
  const edges=useMemo(()=>wireframe?packagingWireframeGeometry(parts,props.scale,props.offset):null,[parts,props.scale,props.offset,wireframe]);
  useEffect(()=>()=>edges?.dispose(),[edges]);
  if(edges)return <lineSegments name="packaging-physical-wireframe" geometry={edges} raycast={()=>{}}><lineBasicMaterial color={parts[0]?.color??"#725835"} transparent opacity={Math.max(.65,opacity)} depthWrite={false}/></lineSegments>;
  return <>{[...groups].map(([key, members]) => <PackagingSizeBatch key={key} sizeId={key} material={material}
    parts={members} materials={finish.materials} reduced={reduced} {...props}/>)}</>;
}

type PackagingViewProps=Omit<FinishProps,"parts"|"onSelect">;
export function PalletStructures({ pallets,onSelect,...props }: PackagingViewProps & { pallets: PlacedPallet[]; onSelect?: (p:PlacedPallet)=>void }) {
  const groups = useMemo(() => {
    const map = new Map<string, {material:PackagingMaterial;opacity:number;parts:StructurePart[]}>();
    for (const pallet of pallets) {
      const spec = pallet.packaging;
      const material=spec?.material??DEFAULT_PACKAGING.material,opacity=spec?.opacity??1;
      const key=JSON.stringify([material,opacity]);
      const group=map.get(key)??{material,opacity,parts:[]};
      const color=spec?.color??(pallet.dz<50?"#a1aab0":DEFAULT_PACKAGING.color);
      for(const part of placedPackagingParts(pallet))group.parts.push({...part,ownerId:pallet.id,color});
      if(group.parts.length)map.set(key,group);
    }
    return [...map];
  }, [pallets]);
  const byId=useMemo(()=>new Map(pallets.map(p=>[p.id,p])),[pallets]);
  return <>{groups.map(([key, group]) => <PackagingFinishGroup key={key} {...group} {...props} onSelect={onSelect?id=>{const p=byId.get(id);if(p)onSelect(p);}:undefined}/>)}</>;
}

/** Prebuilt cargo uses the same textured wood renderer as actual pallet recipes,
 * but never registers these illustrative boards as solver supports or extra tare. */
export function EmbeddedPalletStructures({entries,onSelect,...props}:PackagingViewProps & {entries:readonly {box:PlacedBox;baseHeight:number}[];onSelect:(box:PlacedBox,point?:Point3,add?:boolean)=>void}){
  const parts=useMemo(()=>entries.flatMap(({box,baseHeight})=>embeddedPalletGeometry(box,baseHeight).parts.map(part=>({...part,ownerId:box.id,color:DEFAULT_PACKAGING.color}))),[entries]);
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

export function ExclusionSurfaceLabel({text,position,width,depth,boxHeight,color="#d97706"}:{text:string;position:[number,number,number];width:number;depth:number;boxHeight?:number;color?:string}){
  const badge=useMemo(()=>{
    const labelText=(text||"禁占区").trim();
    const c=document.createElement("canvas"),ctx=c.getContext("2d")!;
    ctx.font="700 42px -apple-system,BlinkMacSystemFont,Arial,sans-serif";
    c.width=Math.max(200,Math.ceil(ctx.measureText(labelText).width+64));
    c.height=80;
    ctx.fillStyle="rgba(15,23,42,0.9)";
    ctx.fillRect(0,0,c.width,c.height);
    ctx.strokeStyle=color;
    ctx.lineWidth=7;
    ctx.strokeRect(3.5,3.5,c.width-7,c.height-7);
    ctx.font="700 42px -apple-system,BlinkMacSystemFont,Arial,sans-serif";
    ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.fillStyle="#ffffff";
    ctx.fillText(labelText,c.width/2,c.height/2+2);
    const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;
    return {texture,ratio:c.width/c.height};
  },[text,color]);
  useEffect(()=>()=>badge.texture.dispose(),[badge]);
  const fit=(fw:number,fh:number):[number,number]=>{
    const maxW=Math.max(0.06,fw*0.85),maxH=Math.max(0.05,Math.min(fh*0.42,0.28));
    let w=maxH*badge.ratio,h=maxH;
    if(w>maxW){w=maxW;h=w/badge.ratio;}
    return [w,h];
  };
  const topSize=fit(width,depth);
  if(!boxHeight||boxHeight<=0.01){
    return <mesh name={`exclusion-label:${text}`} position={position} rotation={[-Math.PI/2,0,0]} renderOrder={802} raycast={()=>{}}>
      <planeGeometry args={topSize}/>
      <meshBasicMaterial map={badge.texture} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2}/>
    </mesh>;
  }
  const eps=0.005;
  const cy=position[1]-boxHeight/2;
  const faces:[string,[number,number,number],[number,number,number],[number,number]][]=[
    ["top",[position[0],position[1]+eps,position[2]],[-Math.PI/2,0,0],topSize],
    ["px",[position[0]+width/2+eps,cy,position[2]],[0,Math.PI/2,0],fit(depth,boxHeight)],
    ["nx",[position[0]-width/2-eps,cy,position[2]],[0,-Math.PI/2,0],fit(depth,boxHeight)],
    ["pz",[position[0],cy,position[2]+depth/2+eps],[0,0,0],fit(width,boxHeight)],
    ["nz",[position[0],cy,position[2]-depth/2-eps],[0,Math.PI,0],fit(width,boxHeight)],
  ];
  return <group name={`exclusion-label:${text}`}>{faces.map(([k,p,r,s])=><mesh key={k} position={p} rotation={r} renderOrder={802} raycast={()=>{}}><planeGeometry args={s}/><meshBasicMaterial map={badge.texture} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2}/></mesh>)}</group>;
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
export function SelectionOutline({box,scale,offset}:{box:{x:number;y:number;z:number;dx:number;dy:number;dz:number};scale:number;offset:THREE.Vector3}) {
  return <mesh name="selection-outline" position={[(box.x+box.dx/2)*scale+offset.x,(box.z+box.dz/2)*scale+offset.y,(box.y+box.dy/2)*scale+offset.z]} raycast={()=>{}}><boxGeometry args={[box.dx*scale,box.dz*scale,box.dy*scale]}/><meshBasicMaterial visible={false}/><Edges color="#da8c2e" depthTest={false} depthWrite={false} renderOrder={LABEL_RENDER_ORDER-1}/></mesh>;
}
