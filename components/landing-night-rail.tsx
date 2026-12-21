"use client";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Pause, Play } from "lucide-react";
import { useLanguage } from "./language";
import { landingHeroText, type LandingHeroKey } from "../lib/packing/landing-hero-locales";
import { NIGHT_DWELL_MS, NIGHT_SHOTS, nextNightShot, type NightShot } from "./landing-night-media";

export function LandingNightRail({
  shot, onShot, reduced, photoVisible, photoReady,
}: {
  shot:NightShot;
  onShot:(shot:NightShot)=>void;
  reduced:boolean;
  photoVisible:boolean;
  photoReady:boolean;
}){
  const language = useLanguage();
  const hero = (zh: string, en: LandingHeroKey) => landingHeroText(language, zh, en);
  const [playing,setPlaying]=useState(false);
  const timer=useRef<number|undefined>(undefined), buttons=useRef<Array<HTMLButtonElement|null>>([]);
  const region=useRef<HTMLDivElement|null>(null);
  const caption=useId();
  const stop=()=>{
    window.clearTimeout(timer.current);
    timer.current=undefined;
    setPlaying(false);
  };
  const choose=(value:NightShot)=>{stop(); onShot(value);};
  useEffect(()=>{if(playing&&(reduced||!photoVisible)){const frame=requestAnimationFrame(()=>setPlaying(false));return ()=>cancelAnimationFrame(frame);}},[playing,reduced,photoVisible]);
  useEffect(()=>{
    if(!playing || reduced || !photoVisible || !photoReady)return;
    timer.current=window.setTimeout(()=>{
      if (shot===2) setPlaying(false);
      else onShot(nextNightShot(shot));
    },NIGHT_DWELL_MS);
    return ()=>window.clearTimeout(timer.current);
  },[playing,reduced,photoVisible,photoReady,shot,onShot]);
  useEffect(()=>{
    if (!playing)return;
    const suspend=()=>{if(document.hidden) {window.clearTimeout(timer.current);setPlaying(false);}};
    const observer=typeof IntersectionObserver==="undefined"?undefined:new IntersectionObserver(([entry])=>{
      if(!entry.isIntersecting){window.clearTimeout(timer.current);setPlaying(false);}
    });
    if(region.current)observer?.observe(region.current);
    document.addEventListener("visibilitychange",suspend);
    return ()=>{document.removeEventListener("visibilitychange",suspend);observer?.disconnect();};
  },[playing]);
  function keyboard(event:KeyboardEvent<HTMLDivElement>){
    const idx=buttons.current.findIndex(el=>el===document.activeElement);
    if(idx<0||!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
    const next=(event.key==="Home"?0:event.key==="End"?2:(idx+(event.key==="ArrowRight"?1:2))%3) as NightShot;
    event.preventDefault();buttons.current[next]?.focus();choose(next);
  }
  const n=NIGHT_SHOTS[shot],canPlay=!reduced&&photoVisible;
  return <div ref={region} className="landing-night-rail" data-cinematic-playing={playing&&canPlay&&photoReady}
    data-testid="landing-night-rail">
    <div className="landing-night-caption" id={caption} aria-live="polite">
      <span aria-hidden="true" className="landing-night-counter" dir="ltr">0{shot+1} / 03</span>
      <div><strong>{hero(n.titleZh,n.titleEn)}</strong><p>{hero(n.lineZh,n.lineEn)}</p></div>
    </div>
    <div className="landing-night-actions">
      <div className="landing-night-shots" role="group" aria-label={hero("选择摄影镜头","Choose a camera chapter")} onKeyDown={keyboard}>
        {NIGHT_SHOTS.map(n=><button type="button" key={n.id} className="cargofit-hero-control"
          ref={el=>{buttons.current[n.id]=el;}} aria-pressed={n.id===shot} aria-describedby={n.id===shot?caption:undefined}
          onClick={()=>choose(n.id)}><span aria-hidden="true">0{n.id+1}</span>{hero(n.nameZh,n.nameEn)}</button>)}
      </div>
      <button type="button" className="cargofit-hero-control landing-night-play" aria-pressed={playing&&canPlay}
        onClick={()=>{
          if(playing&&canPlay){stop();return;}
          if(!canPlay||window.matchMedia("(prefers-reduced-motion: reduce)").matches){choose(nextNightShot(shot));return;}
          if(shot===2)onShot(0);
          setPlaying(true);
        }}>
        {playing&&canPlay?<Pause size={15} aria-hidden="true"/>:<Play size={15} aria-hidden="true"/>}
        {playing&&canPlay?hero("暂停镜头","Pause camera reel"):canPlay?hero("播放三幕","Play three views"):hero("逐镜查看","Next camera view")}
      </button>
    </div>
  </div>;
}
