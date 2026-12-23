"use client";
import { useLayoutEffect, useState } from "react";
import { useThree } from "@react-three/fiber";
import { surfaceMoveEvent, type SurfaceMove } from "./wizard-gpu-surfaces";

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
    const host=canvas.closest("[data-wizard-gpu-surface]");
    const sync=(parking=false)=>{
      const visible=!parking&&canPaint(canvas);
      const state=get();
      const next=visible?mode:"never";
      if(state.frameloop!==next){
        state.setFrameloop(next);
        if(visible)state.invalidate();
      }
      // The R3F scheduler also renders a queued demand frame even in 'never'.
      // Drain it before reparenting, in the same task as the park event.
      if(!visible)state.internal.frames=0;
      setActive(visible);
    };
    const moved=(event:Event)=>sync((event as CustomEvent<SurfaceMove>).detail==="park");
    host?.addEventListener(surfaceMoveEvent,moved);
    sync();
    const observer=new ResizeObserver(()=>sync());
    observer.observe(canvas);
    return ()=>{
      host?.removeEventListener(surfaceMoveEvent,moved);
      observer.disconnect();
    };
  },[canvas,get,mode]);
  return active;
}

export function PauseParkedSpacePreview(){
  useWizardCanvasActivity("demand");
  return null;
}
