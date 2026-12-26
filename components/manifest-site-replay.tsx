"use client";
import {useEffect,useState,useRef} from "react";
import {Pause,Play} from "lucide-react";
import {useLanguage} from "./language";
import {loadReviewCopy} from "../lib/packing/load-review-copy";
import {siteCopy} from "../lib/packing/manifest-site-copy";
import {manifestCopy} from "../lib/packing/manifest-copy";
import {handlingCopy} from "../lib/packing/handling-copy";
import {jointCopy} from "../lib/packing/joint-load-copy";
import {forkFrame,forkReplay,type SiteOptions,type ForkStep,type SitePhase} from "../lib/packing/manifest-site";
import type {PackingResult} from "../lib/packing/types";
import {quarterTurn} from "../lib/packing/manifest-site-turn";
import {ManifestSiteTurn} from "./manifest-site-turn";
import css from "./manifest-site.module.css";

type Props={
  plan:PackingResult;unload:string[];machine:SiteOptions;
  lengthUnit:string;weightUnit:string;
  showLength:(n:number)=>string;showWeight:(n:number)=>string;
};

export function ManifestSiteReplay(props:Props){
  const {plan,unload,machine,showWeight,weightUnit,showLength,lengthUnit}=props;
  const lang=useLanguage(),s=siteCopy(lang),t=manifestCopy(lang),j=jointCopy(lang),h=handlingCopy(lang);
  const [phase,setPhase]=useState<SitePhase>("load");
  const [target,setTarget]=useState(0);
  const steps=forkReplay(plan,unload,phase,machine);
  const flags=steps.filter(r=>r.issues.length);
  const i=Math.min(target,steps.length-1);
  const active=steps[i];
  if(!active)return <p role="status">{s.empty}</p>;
  const next=flags.find(r=>r.ordinal>active.ordinal)??flags[0];
  const {box,issues,blocking}=active;
  const before=plan.placements;
  const f=machine.forklift;
  const turn=quarterTurn(plan,box,f,active.shift,active.forkLength);
  const forkDeficit=box.dx-active.forkLength;
  const loadDeficit=box.weight-f.payload;
  const label=phase==="load"?t.load:t.unload;
  const describe=(r:ForkStep)=>(r.issues.length?"⚠ ":"")+r.ordinal+" · "+r.box.sku;
  return <>
    <div className={css.bar} data-testid="site-motion">
      {(["load","unload"] as const).map(d=>
        <button type="button" key={d} className="button" data-testid={"site-"+d}
          aria-pressed={phase===d} onClick={()=>{setPhase(d);setTarget(0);}}>{d==="load"?j.loadStep:j.unloadStep}</button>
      )}
      <select value={i} aria-label={label} onChange={e=>setTarget(Number(e.target.value))}>
        {steps.map((r,n)=><option key={r.box.id} value={n}>{describe(r)}</option>)}
      </select>
      <strong>{s.flags} <bdi dir="ltr">{flags.length} / {steps.length}</bdi></strong>
      {next&&next!==active&&<button type="button" className="button" data-testid="site-next"
        onClick={()=>setTarget(steps.indexOf(next))}>{s.next}</button>}
    </div>
    <div className={css.bar}>
      <bdi>{label} {active.ordinal} · {box.sku} · {showWeight(box.weight)} {weightUnit}</bdi>
      {machine.forklift.minForkLength!==undefined&&<span data-testid="site-fork-length">{s.forkLength} <bdi dir="ltr">{showLength(active.forkLength)} {lengthUnit}</bdi></span>}
      {!!machine.forklift.sideShift&&<span data-testid="site-shift">{loadReviewCopy(lang).offset} <bdi dir="ltr">{showLength(active.shift)} {lengthUnit}</bdi></span>}
      <span>{s.side} <bdi dir="ltr">{showLength(active.side)} {lengthUnit}</bdi></span>
      <span>{h.headroom} <bdi dir="ltr">{showLength(active.head)} {lengthUnit}</bdi></span>
      <span>{s.apron} <bdi dir="ltr">{showLength(2*(machine.forklift.turnRadius+plan.clearance))} / {showLength(machine.forklift.apron)} {lengthUnit}</bdi></span>
    </div>
    <div className={css.bar} data-testid="site-deficits">
      <span className={issues.includes("center")?css.warning:undefined}>{s.centerEstimate} <bdi dir="ltr">
        {showLength(box.dx/2)} / {f.centerLimit===undefined?"—":showLength(f.centerLimit)} {lengthUnit}
      </bdi></span>
      {!turn&&<span className={css.warning}>{s.loadedTurn} · —</span>}
      {forkDeficit>1e-7&&<span className={css.warning}>{s.forkLength} <bdi dir="ltr">{showLength(box.dx)} / {showLength(active.forkLength)} {lengthUnit} (−{showLength(forkDeficit)} {lengthUnit})</bdi></span>}
      {loadDeficit>1e-7&&<span className={css.warning}>{s.payload} <bdi dir="ltr">{showWeight(box.weight)} / {showWeight(f.payload)} {weightUnit} (−{showWeight(loadDeficit)} {weightUnit})</bdi></span>}
    </div>
    <p role="status" data-testid="site-status" className={issues.length?css.warning:css.hint}>
      {issues.length?issues.map(why=>s[why]).join(" · "):s.clearPath}
      {blocking.length>0&&<> · {t.load} {blocking.map(id=>before.findIndex(b=>b.id===id)+1).join(", ")}</>}
    </p>
    {turn&&<ManifestSiteTurn key={"turn/"+phase+"/"+box.id} turn={turn} forklift={f} door={plan.container.doorWidth}
      {...{showLength,lengthUnit,phase}}/>}
    <Motion key={"straight/"+phase+"/"+box.id} {...props} step={active} phase={phase}/>
  </>;
}

function Motion({plan,unload,machine,step,phase}:Props&{step:ForkStep;phase:SitePhase}){
  const lang=useLanguage(),s=siteCopy(lang);
  const [playing,setPlaying]=useState(false);
  const resume=useRef(0);
  const [progress,setProgress]=useState(phase==="load"?1:0);
  useEffect(()=>{
    if(!playing)return;
    const start=performance.now()-resume.current*3000;
    const timer=window.setInterval(()=>{
      const next=Math.min(1,(performance.now()-start)/3000);
      setProgress(next);
      if(next===1)setPlaying(false);
    },40);
    return ()=>clearInterval(timer);
  },[playing]);
  const {box,blocking}=step,{container:c,clearance:g}=plan;
  const others=phase==="load"?plan.placements.slice(0,step.ordinal-1):
    plan.placements.filter(b=>unload.indexOf(b.id)>=step.ordinal);
  const f=machine.forklift;
  const {x,z,face,tip,truckY,forkY}=forkFrame(plan,box,f,phase,progress,step.shift);
  const height=Math.max(c.height,f.mast,box.z+f.rise+box.dz);
  const sideTop=Math.min(-g,truckY,forkY);
  const sideBottom=Math.max(c.width-g,truckY+f.truckWidth,forkY+f.forkSpan);
  const length=c.length+Math.max(box.dx,step.forkLength)+f.truckLength;
  const pad=length/160;
  const extent=Math.min(-g,box.x+box.dx-step.forkLength);
  const width=length-extent+2*pad;
  const sideY=sideBottom+pad*4;
  const floor=sideY+height;
  const end=c.length-g;
  const left=(c.width-c.doorWidth)/2-g;
  const paint=(id:string)=>blocking.includes(id)?"#b93819":"#9aaebd";
  const tint=step.issues.length?"#ae4a09":"#086d60";
  const mastWidth=f.truckLength*.1;
  const radius=Math.min(f.mast*.13,f.truckLength*.12);
  const bodyHeight=Math.min(f.mast*.61,1300);
  const wheel=(at:number)=><circle cx={at} cy={floor-radius} r={radius} fill="#23374c" stroke="#d7e0e3" strokeWidth={radius*.28}/>;
  return <>
    <svg className={css.figure} viewBox={[extent-pad,sideTop-pad,width,floor-sideTop+2*pad].join(" ")}
      aria-label={s.machine+" · "+box.sku} direction="ltr" role="img">
      <g stroke="#597185" strokeWidth={pad*.19} fill="#f6fafc">
        <path d={'M'+end+' '+left+' V'+(-g)+' H'+(-g)+' V'+(c.width-g)+' H'+end+' V'+(left+c.doorWidth)}/>
        <path d={'M'+end+' '+(floor-c.doorHeight)+' V'+(floor-c.height)+' H'+(-g)+' V'+floor+' H'+end}/>
      </g>
      <path d={'M'+end+' '+left+' v'+c.doorWidth+' M'+end+' '+(floor-c.doorHeight)+' v'+c.doorHeight}
        stroke="#b36c28" strokeWidth={pad*.18} strokeDasharray={pad}/>
      {others.map(b=><g key={b.id} fill={paint(b.id)} stroke="white" strokeWidth={pad*.11}>
        <rect x={b.x} y={b.y} width={b.dx} height={b.dy}/>
        {b.y+b.dy>Math.min(truckY,forkY,box.y)&&b.y<Math.max(truckY+f.truckWidth,forkY+f.forkSpan,box.y+box.dy)&&
          <rect x={b.x} y={floor-b.dz-b.z} width={b.dx} height={b.dz}/>}
      </g>)}
      <path d={'M'+box.x+' '+(box.y+box.dy/2)+' H'+end} stroke={tint} strokeWidth={pad*.18} strokeDasharray={pad}/>
      {!!step.shift&&<path d={'M'+face+' '+(box.y+box.dy/2)+' v'+step.shift+' H'+end}
        stroke="#25435f" strokeWidth={pad*.22} strokeDasharray={pad*.65}/>}
      <g fill="none" stroke={tint} strokeDasharray={pad} strokeWidth={pad*.18}>
        <rect x={box.x} y={box.y} width={box.dx} height={box.dy}/>
        <rect x={box.x} y={floor-box.z-box.dz} width={box.dx} height={box.dz}/>
      </g>
      <g fill={tint} opacity={.88}>
        <rect x={x} y={box.y} width={box.dx} height={box.dy}/>
        <rect x={x} y={floor-z-box.dz} width={box.dx} height={box.dz}/>
      </g>
      <g fill="#25435f">
        {[forkY,forkY+f.forkSpan*.9].map((y,i)=><rect key={i} x={tip} y={y} width={step.forkLength} height={f.forkSpan*.1}/>)}
        <rect x={tip} y={floor-z-pad*.18} width={step.forkLength} height={pad*.18}/>
        <rect x={face} y={floor-f.mast} width={mastWidth} height={f.mast}/>
        <rect x={face} y={truckY} width={mastWidth} height={f.truckWidth}/>
      </g>
      <g fill="#e4a437" stroke="#71542a" strokeWidth={pad*.12}>
        <rect x={face+mastWidth} y={truckY} width={f.truckLength-mastWidth} height={f.truckWidth} rx={radius}/>
        <rect x={face+mastWidth} y={floor-bodyHeight} width={f.truckLength-mastWidth} height={bodyHeight} rx={radius}/>
      </g>
      {wheel(face+f.truckLength*.25)}{wheel(face+f.truckLength*.82)}
    </svg>
    <div className={css.bar}>
      <button type="button" className="button" data-testid="site-play" onClick={()=>{
        if(!playing){resume.current=progress>=1?0:progress;setProgress(resume.current);}
        setPlaying(!playing);
      }}>{playing?<Pause size={15}/>:<Play size={15}/>}{playing?s.pause:s.play}</button>
      <input aria-label={s.travel} type="range" min="0" max="1000" value={Math.round(progress*1000)}
        onChange={e=>{setPlaying(false);setProgress(Number(e.target.value)/1000);}}/>
    </div>
  </>;
}
