"use client";

import {createContext,useCallback,useContext,useEffect,useRef,useState,useSyncExternalStore,type ReactNode} from "react";
import {useFrame,useThree} from "@react-three/fiber";
import {PMREMGenerator} from "three";
import {RoomEnvironment} from "three/addons/environments/RoomEnvironment.js";
import {
  devicePrefersLite, initialFrameQualitySample, parseRenderQualityMode,
  RENDER_QUALITY_KEY, resolveRenderQuality, sampleRenderFrame, type RenderQualityMode,
} from "../lib/packing/render-quality";
import {tr,useLanguage} from "./language";

const CHANGE = "cargo-fit-render-quality-change";
let inMemoryMode: RenderQualityMode | undefined;
let modeGeneration=0;
const seenStorageEvents=new WeakSet<StorageEvent>();
const defaultMode=()=>"auto:0";
function modeSnapshot(){
  if (typeof window==="undefined") return defaultMode();
  let mode=inMemoryMode;
  try {mode??=parseRenderQualityMode(window.localStorage.getItem(RENDER_QUALITY_KEY));}
  catch {}
  return `${mode??"auto"}:${modeGeneration}`;
}
function subscribeMode(notify:()=>void){
  window.addEventListener(CHANGE,notify);
  const onStorage=(event:StorageEvent)=>{
    if(event.key!==RENDER_QUALITY_KEY&&event.key!==null)return;
    if(!seenStorageEvents.has(event)){
      seenStorageEvents.add(event);modeGeneration++;inMemoryMode=undefined;
    }
    notify();
  };
  window.addEventListener("storage",onStorage);
  return ()=>{window.removeEventListener(CHANGE,notify);window.removeEventListener("storage",onStorage);};
}
function storeMode(mode:RenderQualityMode){
  try {window.localStorage.setItem(RENDER_QUALITY_KEY,mode);inMemoryMode=undefined;}
  catch {inMemoryMode=mode;}
  modeGeneration++;
  window.dispatchEvent(new Event(CHANGE));
}
type SignalNavigator=Navigator & {deviceMemory?:number;connection?:EventTarget & {saveData?:boolean}};
const defaultDevice=()=>false;
function weakDeviceSnapshot(){
  if (typeof window==="undefined") return false;
  const n=window.navigator as SignalNavigator;
  return devicePrefersLite({
    viewportWidth:window.innerWidth,hardwareConcurrency:n.hardwareConcurrency,deviceMemoryGb:n.deviceMemory,
    coarsePointer:window.matchMedia?.("(pointer: coarse)").matches,saveData:n.connection?.saveData,
  });
}
function subscribeDevice(notify:()=>void){
  const pointer=window.matchMedia?.("(pointer: coarse)"), network=(window.navigator as SignalNavigator).connection;
  window.addEventListener("resize",notify);
  pointer?.addEventListener?.("change",notify);network?.addEventListener?.("change",notify);
  return ()=>{window.removeEventListener("resize",notify);pointer?.removeEventListener?.("change",notify);network?.removeEventListener?.("change",notify);};
}
export function useRenderQuality({webglSupported,contextLost=false}:{webglSupported:boolean|null;contextLost?:boolean}){
  const generation=useSyncExternalStore(subscribeMode,modeSnapshot,defaultMode);
  const mode=parseRenderQualityMode(generation.split(":")[0]);
  const weakDevice=useSyncExternalStore(subscribeDevice,weakDeviceSnapshot,defaultDevice);
  // Auto is sticky within this viewport once slow, to avoid switching under
  // the pointer repeatedly. Only the explicit Auto/High/Lite choice is saved.
  const [slowGeneration,setSlowGeneration]=useState<string>();
  const setMode=useCallback((value:RenderQualityMode)=>storeMode(value),[]);
  const reduceForFrames=useCallback(()=>setSlowGeneration(generation),[generation]);
  const {quality,reason}=resolveRenderQuality(mode,webglSupported,weakDevice,slowGeneration===generation,contextLost);
  return {mode,setMode,quality,reason,monitor:mode==="auto"&&quality==="high",reduceForFrames};
}
type RenderQualityControls=ReturnType<typeof useRenderQuality>;
export function RenderQualityControl({mode,setMode,quality,reason}:RenderQualityControls){
  useLanguage();
  const effective=reason==="context-lost"?tr("三维中断 · 投影视图","3D interrupted · projection"):
    reason==="no-webgl"?tr("无 WebGL 2 · 投影视图","No WebGL 2 · projection"):
    reason==="checking"?tr("检测图形能力…","Checking 3D support…"):
    reason==="frames"?tr("自动：轻量（连续慢帧）","Auto: Lite (sustained slow frames)"):
    reason==="device"?tr("自动：轻量（设备条件）","Auto: Lite (device limits)"):
    quality==="high"?tr("当前：高画质","Now: High"):tr("当前：轻量","Now: Lite");
  return <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:"6px 10px",fontSize:12,marginBlock:4}} data-testid="render-quality" data-quality-mode={mode} data-effective-quality={quality} data-quality-reason={reason}>
    <label style={{display:"inline-flex",alignItems:"center",gap:6}}>{tr("渲染画质","Render quality")}
      <select value={mode} onChange={event=>setMode(parseRenderQualityMode(event.target.value))}>
        <option value="auto">{tr("自动","Auto")}</option>
        <option value="high">{tr("高画质","High")}</option>
        <option value="lite">{tr("轻量","Lite")}</option>
      </select>
    </label>
    <span role="status">{effective}</span>
  </div>;
}

const HighRenderQuality=createContext(false);
export function RenderQualityProvider({high,children}:{high:boolean;children:ReactNode}){
  return <HighRenderQuality.Provider value={high}>{children}</HighRenderQuality.Provider>;
}
export function useIsHighRenderQuality(){return useContext(HighRenderQuality);}

export function RenderQualityFrameProbe({onSlow}:{onSlow:()=>void}){
  const sample=useRef(initialFrameQualitySample());
  useEffect(()=>{
    const reset=()=>{sample.current=initialFrameQualitySample();};
    document.addEventListener("visibilitychange",reset);
    return ()=>document.removeEventListener("visibilitychange",reset);
  },[]);
  useFrame((store,delta)=>{
    // Demand viewports do not render forever just to test performance.
    // Orbit damping and other continuous animation queue the next frame;
    // a click on a still image does not.
    const ongoing=document.visibilityState==="visible" &&
      (store.frameloop==="always" || store.frameloop==="demand"&&store.internal.frames>1);
    const next=sampleRenderFrame(sample.current,delta*1000,ongoing);
    if(next.shouldReduce&&!sample.current.shouldReduce)onSlow();
    sample.current=next;
  });
  return null;
}
export function RenderQualityContextLoss({onLoss}:{onLoss:()=>void}){
  const canvas=useThree(state=>state.gl.domElement);
  useEffect(()=>{
    const report=(event:Event)=>{event.preventDefault();onLoss();};
    canvas.addEventListener("webglcontextlost",report);
    return ()=>canvas.removeEventListener("webglcontextlost",report);
  },[canvas,onLoss]);
  return null;
}

/** One small, neutral, in-process studio light source per High viewport.
 * Lite never allocates the PMREM target and no preset fetches an external HDRI. */
export function RenderQualityEnvironment(){
  const high=useIsHighRenderQuality();
  const get=useThree(state=>state.get),invalidate=useThree(state=>state.invalidate),frameloop=useThree(state=>state.frameloop);
  // R3F discards invalidations while hidden; request one frame on return.
  useEffect(()=>{if(frameloop!=="never")invalidate();},[frameloop,invalidate]);
  useEffect(()=>{
    if(!high)return;
    const {gl,scene}=get();
    const previous=scene.environment,previousIntensity=scene.environmentIntensity;
    const pmrem=new PMREMGenerator(gl),room=new RoomEnvironment();
    let environment:ReturnType<PMREMGenerator["fromScene"]>;
    try {
      environment=pmrem.fromScene(room,.045,.1,45,{size:64});
    } catch {
      // Additional material lighting can fail on constrained drivers; keep
      // the checked mesh, lights and authored textures instead of losing 3D.
      pmrem.dispose();room.dispose();return;
    }
    scene.environment=environment.texture;scene.environmentIntensity=.55;invalidate();
    return ()=>{
      scene.environment=previous;scene.environmentIntensity=previousIntensity;
      environment.dispose();room.dispose();pmrem.dispose();invalidate();
    };
  },[high,get,invalidate]);
  return null;
}
