"use client";

import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useThree } from "@react-three/fiber";

type PreviewId = "space" | "exclusions";
type Surface = { container:HTMLDivElement, owner:HTMLDivElement|null };
type Scene = { container:HTMLDivElement, content:ReactNode };
type ViewerHost = {
  attach:(id:PreviewId,owner:HTMLDivElement)=>()=>void;
  publish:(id:PreviewId,owner:HTMLDivElement,content:ReactNode)=>void;
};
const HostContext=createContext<ViewerHost|null>(null);

/** Retain only the two graphics surfaces inside this workbench, not the
 * wizard controls or their order-scoped validation, selection and undo state.
 * A stable portal target is moved instead of destroying its WebGL context. */
export function WizardGpuSurfaces({children}:{children:ReactNode}) {
  const parking=useRef<HTMLDivElement>(null);
  const surfaces=useRef<Partial<Record<PreviewId,Surface>>>({});
  const [scenes,setScenes]=useState<Partial<Record<PreviewId,Scene>>>({});
  const attach=useCallback((id:PreviewId,owner:HTMLDivElement)=>{
    let stored=surfaces.current[id];
    if(!stored){
      const container=document.createElement("div");
      container.style.display="contents";
      stored={container,owner:null};
      surfaces.current[id]=stored;
    }
    const surface=stored;
    surface.owner=owner;
    owner.appendChild(surface.container);
    return ()=>{
      if(surface.owner!==owner)return;
      surface.owner=null;
      parking.current?.appendChild(surface.container);
    };
  },[]);
  const publish=useCallback((id:PreviewId,owner:HTMLDivElement,content:ReactNode)=>{
    const surface=surfaces.current[id];
    if(!surface||surface.owner!==owner)return;
    setScenes(current=>({...current,[id]:{container:surface.container,content}}));
  },[]);
  const host=useMemo(()=>({attach,publish}),[attach,publish]);
  return <HostContext.Provider value={host}>
    <div ref={parking} hidden inert aria-hidden="true" style={{display:"none"}}/>
    {children}
    {Object.entries(scenes).map(([id,{container,content}])=>createPortal(content,container,id))}
  </HostContext.Provider>;
}

export function WizardGpuSlot({id,children}:{id:PreviewId;children:ReactNode}) {
  const host=useContext(HostContext);
  const owner=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    if(host&&owner.current)return host.attach(id,owner.current);
  },[host,id]);
  useLayoutEffect(()=>{
    if(host&&owner.current)host.publish(id,owner.current,children);
  },[host,id,children]);
  return host?<div ref={owner} style={{display:"contents"}}/>:children;
}

function canPaint(canvas:HTMLCanvasElement){
  return canvas.isConnected && !canvas.closest("[hidden],[inert]") && canvas.clientWidth>0 && canvas.clientHeight>0;
}

/** A parking move (or a closed disclosure) makes the existing canvas zero
 * sized. Pause on the R3F store itself: Canvas.configure skips zero-size DOM. */
export function useWizardCanvasActivity(mode:"demand"|"always") {
  const canvas=useThree(s=>s.gl.domElement);
  const get=useThree(s=>s.get);
  const [active,setActive]=useState(true);
  useLayoutEffect(()=>{
    const sync=()=>{
      const visible=canPaint(canvas);
      const state=get();
      const next=visible?mode:"never";
      if(state.frameloop!==next){
        state.setFrameloop(next);
        if(visible)state.invalidate();
      }
      setActive(visible);
    };
    sync();
    const observer=new ResizeObserver(sync);
    observer.observe(canvas);
    return ()=>observer.disconnect();
  },[canvas,get,mode]);
  return active;
}

export function PauseParkedSpacePreview(){
  useWizardCanvasActivity("demand");
  return null;
}
