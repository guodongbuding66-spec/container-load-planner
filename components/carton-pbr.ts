"use client";
import {useEffect,useState} from "react";
import * as THREE from "three";

const DIRECTORY="/workbench-pbr";
export const KRAFT_MAP_PATHS=["kraft-basecolor.webp","kraft-normal-gl.webp","kraft-orm.webp"].map(n=>`${DIRECTORY}/${n}`);
export const KRAFT_TILE_MM=422;
export const CARTON_TAPE_MM=48;
export type KraftMaps={color:HTMLImageElement;orm:HTMLImageElement;normal:THREE.Texture};
let loaded:KraftMaps|undefined,pending:Promise<KraftMaps|undefined>|undefined;
function image(url:string){
  const img=new Image();img.src=url;
  return img.decode().then(()=>img);
}
function getKraftMaps(){
  if(!pending)pending=Promise.all(KRAFT_MAP_PATHS.map(image)).then(([color,normalImage,orm])=>{
    const normal=new THREE.Texture(normalImage);
    normal.colorSpace=THREE.NoColorSpace;normal.wrapS=normal.wrapT=THREE.RepeatWrapping;normal.anisotropy=4;normal.needsUpdate=true;
    return loaded={color,orm,normal};
  }).catch(()=>{pending=undefined;return undefined;});
  return pending;
}
/** Shared textures are loaded on demand, never for a cold Lite/2D view. */
export function useKraftMaps(enabled:boolean){
  const [ready,set]=useState<KraftMaps|undefined>(()=>enabled?loaded:undefined);
  useEffect(()=>{
    if(!enabled)return;
    let live=true;
    void getKraftMaps().then(result=>{if(live&&result)set(result);});
    return ()=>{live=false;};
  },[enabled]);
  return enabled?ready:undefined;
}
export function paintKraftTile(ctx:CanvasRenderingContext2D,image:HTMLImageElement,widthMM:number,heightMM:number){
  const {width:w,height:h}=ctx.canvas;
  const pattern=ctx.createPattern(image,"repeat");
  if(!pattern)return;
  // Use mm scale on both UV axes, not stretched repeat across a face.
  const x=KRAFT_TILE_MM*w/(widthMM*image.naturalWidth),y=KRAFT_TILE_MM*h/(heightMM*image.naturalHeight);
  pattern.setTransform(new DOMMatrix([x,0,0,y,0,0]));
  ctx.fillStyle=pattern;
  ctx.fillRect(0,0,w,h);
}
export type CartonTapeBand="horizontal"|"vertical";
export function cartonTapeRect(widthMm:number,heightMm:number,w:number,h:number,band:CartonTapeBand){
  const cross=band==="horizontal"?heightMm:widthMm;
  const fraction=Math.min(.34,CARTON_TAPE_MM/cross);
  return band==="horizontal"?[0,h*(1-fraction)/2,w,h*fraction] as const:[w*(1-fraction)/2,0,w*fraction,h] as const;
}
export function paintTape(ctx:CanvasRenderingContext2D,wMm:number,hMm:number,band:CartonTapeBand,data=false){
  const [x,y,w,h]=cartonTapeRect(wMm,hMm,ctx.canvas.width,ctx.canvas.height,band);
  const cross=band==="horizontal";
  const gradient=ctx.createLinearGradient(x,y,x+(cross?0:w),y+(cross?h:0));
  const stops=data?["#8b7900","#8b5900","#8b6000","#8b7a00"]:["rgba(111,65,28,.39)","rgba(188,132,69,.39)","rgba(225,174,101,.32)","rgba(95,52,26,.37)"];
  gradient.addColorStop(0,stops[0]);gradient.addColorStop(.13,stops[1]);gradient.addColorStop(.83,stops[2]);gradient.addColorStop(1,stops[3]);
  ctx.fillStyle=gradient;ctx.fillRect(x,y,w,h);
  if(data)return;
  const fold=cross?h:w, pixel=Math.max(.55,fold*.047);
  ctx.fillStyle="rgba(69,43,25,.31)";
  ctx.fillRect(cross?x:x+w/2-pixel/2,cross?y+h/2-pixel/2:y,cross?w:pixel,cross?pixel:h);
  ctx.fillStyle="rgba(246,205,137,.34)";
  ctx.fillRect(cross?x:x+w*.17,cross?y+h*.17:y,cross?w:pixel,cross?pixel:h);
}
export function kraftSurface(source:KraftMaps,width:number,height:number,tape?:CartonTapeBand){
  const normal=source.normal.clone();
  normal.repeat.set(width/KRAFT_TILE_MM,height/KRAFT_TILE_MM);normal.needsUpdate=true;
  const rough=document.createElement("canvas");
  rough.width=Math.max(8,Math.round(128*width/Math.max(width,height)));
  rough.height=Math.max(8,Math.round(128*height/Math.max(width,height)));
  const ctx=rough.getContext("2d")!;
  ctx.fillStyle="#ffc900";ctx.fillRect(0,0,rough.width,rough.height);
  paintKraftTile(ctx,source.orm,width,height);
  if(tape)paintTape(ctx,width,height,tape,true);
  const roughness=new THREE.CanvasTexture(rough);roughness.colorSpace=THREE.NoColorSpace;
  return {normal,roughness};
}
