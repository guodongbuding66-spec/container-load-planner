"use client";

import {useEffect,useRef,useState} from "react";
import {Box,ChevronLeft,ChevronRight,Minus,Plus,RotateCcw} from "lucide-react";
import {cameraPresets,initialCamera,projection,renderReview,type ReviewCamera,type ReviewSolid} from "../lib/packing/review-projection";
import {loadReviewCopy} from "../lib/packing/load-review-copy";
import {jointCopy} from "../lib/packing/joint-load-copy";
import {manifestCopy} from "../lib/packing/manifest-copy";
import {doorLeft} from "../lib/packing/uld-profile";
import type {PackingResult} from "../lib/packing/types";
import {useLanguage} from "./language";
import css from "./load-review.module.css";

type Direction="load"|"unload";
export function ContainerPicker({selected,labels,change,testId}:{selected:number;labels:string[];change:(i:number)=>void;testId:string}){
  const lang=useLanguage(),r=loadReviewCopy(lang),t=manifestCopy(lang);
  return <div className={css.picker} data-testid={testId+"-picker"}>
    <strong><Box size={17}/>{r.title}</strong>
    <div>
      <button type="button" className="button small" aria-label={r.previous} title={r.previous} disabled={selected===0} onClick={()=>change(selected-1)}><ChevronLeft size={18}/></button>
      <label><span>{t.number}</span>
        <select data-testid={testId} value={selected} onChange={e=>change(Number(e.target.value))}>
          {labels.map((v,i)=><option value={i} key={i}>{v}</option>)}
        </select>
      </label>
      <button type="button" className="button small" title={r.next} aria-label={r.next} disabled={selected>=labels.length-1} onClick={()=>change(selected+1)}><ChevronRight size={18}/></button>
    </div>
    {labels.length>1&&<nav aria-label={t.number}>{labels.map((label,i)=><button type="button" key={i} title={label}
      aria-label={label} aria-pressed={i===selected} onClick={()=>change(i)}>{i+1}</button>)}</nav>}
  </div>;
}

export function StepControls({direction,step,count,move,unload=true}:{
  direction:Direction;step:number;count:number;move:(d:Direction,n:number)=>void;unload?:boolean
}){
  const lang=useLanguage(),r=loadReviewCopy(lang),j=jointCopy(lang);
  return <div className={css.controls+" manifest-play"} role="group" aria-label={r.move}>
    {(["load","unload"] as const).map(mode=><button key={mode} type="button" className="button small" data-direction={mode}
      disabled={count===0||(mode==="unload"&&!unload)} aria-pressed={!!step&&direction===mode} onClick={()=>move(mode,1)}>{mode==="load"?j.loadStep:j.unloadStep}</button>)}
    <button type="button" className="button small" aria-pressed={!step} onClick={()=>move(direction,0)}>{r.full}</button>
    <div className={css.track}>
      <button type="button" className="button small" aria-label={j.previous} disabled={step<2} onClick={()=>move(direction,step-1)}><ChevronLeft size={16}/></button>
      <input type="range" aria-label={j.check} min={0} max={count} value={step} onChange={e=>move(direction,Number(e.target.value))}/>
      <bdi>{step||count} / {count}</bdi>
      <button type="button" className="button small" aria-label={j.next} disabled={step>=count} onClick={()=>move(direction,step+1)}><ChevronRight size={16}/></button>
    </div>
  </div>;
}

type Preset=keyof typeof cameraPresets;
type SceneProps={
  plan:PackingResult;
  solids:ReviewSolid[];
  active:number;
  risks?:ReadonlySet<number>;
  choose:(i:number)=>void;
  stepLabels?:number[];
};
const noRisks=new Set<number>();
type Pt={x:number;y:number};
function gesture(points:Map<number,Pt>){
  const [a,b]=points.values();
  return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,span:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}:{...a,span:0};
}
const clamp=(n:number,max:number)=>Math.min(max,Math.max(-max,n));
function zoomAt(prev:ReviewCamera,ratio:number,x=0,y=0){
  const zoom=Math.max(.55,Math.min(7,prev.zoom*ratio));
  return {...prev,zoom,panX:clamp(x+(prev.panX-x)*zoom/prev.zoom,zoom*.5),panY:clamp(y+(prev.panY-y)*zoom/prev.zoom,zoom*.5)};
}

export function LoadReview({plan,solids,active,risks=noRisks,choose,stepLabels}:SceneProps){
  const lang=useLanguage(),r=loadReviewCopy(lang);
  const [camera,setCamera]=useState(initialCamera);
  const [mode,setMode]=useState<Preset>("three");
  const canvas=useRef<HTMLCanvasElement>(null),picks=useRef<Int32Array|null>(null);
  const points=useRef(new Map<number,Pt>()),rotated=useRef(false);
  const [failed,setFailed]=useState(false);
  const c=plan.container,gap=plan.clearance;
  const preset=(k:Preset)=>{setMode(k);setCamera(cameraPresets[k]);};
  useEffect(()=>{
    const el=canvas.current;
    if(!el)return;
    const wheel=(ev:WheelEvent)=>{
      if(ev.ctrlKey)return;
      ev.preventDefault();
      const b=el.getBoundingClientRect();
      setCamera(prev=>zoomAt(prev,Math.exp(clamp(-ev.deltaY*.0016,.5)),(ev.clientX-b.left)/b.width-.5,(ev.clientY-b.top)/b.height-.5));
    };
    el.addEventListener("wheel",wheel,{passive:false});
    return ()=>el.removeEventListener("wheel",wheel);
  },[]);
  useEffect(()=>{
    const el=canvas.current;
    if(!el)return;
    let frame=0;
    const draw=()=>{
      if(!el.clientWidth||!el.clientHeight)return;
      const d=Math.min(2,window.devicePixelRatio||1,Math.sqrt(1300000/(el.clientWidth*el.clientHeight)));
      const w=Math.max(1,Math.round(el.clientWidth*d)),h=Math.max(1,Math.round(el.clientHeight*d));
      if(el.width!==w||el.height!==h){el.width=w;el.height=h;}
      const ctx=el.getContext("2d");
      if(!ctx){setFailed(true);return;}
      const view=projection(c,w,h,camera);
      const img=ctx.createImageData(w,h);
      picks.current=renderReview(img.data,w,h,view,solids,gap,active,risks);
      ctx.putImageData(img,0,0);
      const {length:l,width:b,height:z}=c;
      const corner=(x:number,y:number,k:number)=>view.project(x,y,k);
      const segment=(u:number[],v:number[])=>{ctx.moveTo(u[0],u[1]);ctx.lineTo(v[0],v[1]);};
      ctx.lineWidth=1.1*d;
      ctx.strokeStyle="#718da480";ctx.beginPath();
      for(const k of [0,z]){
        for(const x of [0,l])segment(corner(x,0,k),corner(x,b,k));
        for(const y of [0,b])segment(corner(0,y,k),corner(l,y,k));
      }
      for(const x of [0,l])for(const y of [0,b])segment(corner(x,y,0),corner(x,y,z));
      ctx.stroke();
      if(c.loadingAccess!=="open"){
        const a=doorLeft(c),end=a+Math.min(b,c.doorWidth),top=Math.min(c.doorHeight,z);
        ctx.strokeStyle="#bd541a";ctx.lineWidth=2*d;ctx.setLineDash([5*d,3*d]);ctx.beginPath();
        for(const y of [a,end])segment(corner(l,y,0),corner(l,y,top));
        segment(corner(l,a,top),corner(l,end,top));ctx.stroke();ctx.setLineDash([]);
        const [x,y]=corner(l,(a+end)/2,top);
        ctx.font="bold "+12*d+"px system-ui";
        const size=ctx.measureText(r.door).width+12*d;
        const px=Math.max(0,Math.min(w-size,x-size/2)),py=Math.max(0,Math.min(h-22*d,y-24*d));
        ctx.fillStyle="#873a11";ctx.fillRect(px,py,size,21*d);
        ctx.fillStyle="white";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(r.door,px+size/2,py+10*d);
      }
      if(mode==="top"&&stepLabels){
        ctx.font="bold "+12*d+"px system-ui";ctx.textAlign="center";ctx.textBaseline="middle";
        for(const v of solids){
          if(v.unit<0||v.kind==="deck"||Math.min(v.dx,v.dy)*view.scale<16*d)continue;
          const [x,y]=corner(v.x+gap+v.dx/2,v.y+gap+v.dy/2,v.z+v.dz);
          if(x<0||x>=w||y<0||y>=h||picks.current[Math.floor(y)*w+Math.floor(x)]!==v.unit)continue;
          const label=String(stepLabels[v.unit]);
          ctx.lineWidth=2.5*d;ctx.strokeStyle="#163549";ctx.strokeText(label,x,y);
          ctx.fillStyle="white";ctx.fillText(label,x,y);
        }
      }
      el.dataset.rendered=String(solids.length);
    };
    const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(draw);};
    const watcher=new ResizeObserver(schedule);watcher.observe(el);schedule();
    return ()=>{watcher.disconnect();cancelAnimationFrame(frame);picks.current=null;};
  },[c,gap,solids,active,camera,risks,r.door,mode,stepLabels]);
  return <div className={css.scene} data-testid="load-review">
    <div className={css.toolbar}>
      {(["three","top","side",...(c.loadingAccess==="open"?[]:["door"])] as Preset[]).map(k=>
        <button type="button" key={k} data-testid={"review-"+k} aria-pressed={mode===k} className="button small" onClick={()=>preset(k)}>{r[k]}</button>)}
      <div>
        <button type="button" className="button small" aria-label={r.zoomOut} title={r.zoomOut} onClick={()=>setCamera(v=>zoomAt(v,.8))}><Minus size={15}/></button>
        <button type="button" className="button small" aria-label={r.zoomIn} title={r.zoomIn} onClick={()=>setCamera(v=>zoomAt(v,1.25))}><Plus size={15}/></button>
        <button type="button" className="button small" aria-label={r.reset} title={r.reset} data-testid="review-reset" onClick={()=>preset("three")}><RotateCcw size={15}/></button>
      </div>
    </div>
    {failed?<><p role="status">{r.unavailable}</p><svg viewBox={"0 0 "+c.length+" "+c.width} className="manifest-map">
      {solids.slice().sort((a,b)=>a.z-b.z).map((v,i)=><rect key={i} x={v.x+gap} y={v.y+gap} width={v.dx} height={v.dy} stroke="#fff" strokeWidth={6} fill={v.unit===active?"#ffbf42":risks.has(v.unit)?"#cc482f":v.color}/>)}
    </svg></>:<canvas ref={canvas} tabIndex={0} role="img" aria-label={r.three+" · "+r.drag} data-testid="review-canvas" data-mode={mode} data-selected={active}
      onKeyDown={e=>{
        if(e.key==="Home"){preset("three");return;}
        if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))return;
        e.preventDefault();setMode("three");
        setCamera(v=>({...v,yaw:v.yaw+(e.key==="ArrowLeft"?-.14:e.key==="ArrowRight"?.14:0),tilt:Math.max(0,Math.min(Math.PI/2,v.tilt+(e.key==="ArrowUp"?.1:e.key==="ArrowDown"?-.1:0)))}));
      }}
      onPointerDown={e=>{
        if(e.button!==0||points.current.size>=2)return;
        e.currentTarget.setPointerCapture(e.pointerId);
        rotated.current=!!points.current.size;
        points.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
      }}
      onPointerMove={e=>{
        const m=points.current;
        if(!m.has(e.pointerId))return;
        const start=gesture(m);
        if(!rotated.current&&Math.hypot(e.clientX-start.x,e.clientY-start.y)<4)return;
        rotated.current=true;
        m.set(e.pointerId,{x:e.clientX,y:e.clientY});
        const next=gesture(m),dx=next.x-start.x,dy=next.y-start.y;
        const {clientWidth:w,clientHeight:h}=e.currentTarget;
        if(start.span||e.shiftKey){
          setCamera(v=>zoomAt({...v,panX:clamp(v.panX+dx/w,v.zoom/2),panY:clamp(v.panY+dy/h,v.zoom/2)},start.span?next.span/start.span:1));
        }else{
          setMode("three");
          setCamera(v=>({...v,yaw:v.yaw-dx*.009,tilt:Math.max(0,Math.min(Math.PI/2,v.tilt+dy*.008))}));
        }
      }}
      onLostPointerCapture={e=>{points.current.delete(e.pointerId);}}
      onPointerUp={e=>{
        if(!points.current.delete(e.pointerId)||rotated.current)return;
        const el=e.currentTarget,rect=el.getBoundingClientRect();
        const x=Math.floor((e.clientX-rect.left)*el.width/rect.width),y=Math.floor((e.clientY-rect.top)*el.height/rect.height);
        const i=picks.current?.[y*el.width+x]??-1;
        if(i>=0)choose(i);
      }}/>}
    <div className={css.hint}><span>{r.drag}</span><span>{r.outline}</span></div>
  </div>;
}
