"use client";

import {useState} from "react";
import {turnPose,type QuarterTurn} from "../lib/packing/manifest-site-turn";
import type {Forklift,SitePhase} from "../lib/packing/manifest-site";
import {siteCopy} from "../lib/packing/manifest-site-copy";
import {useLanguage} from "./language";
import css from "./manifest-site.module.css";

type Props={
  turn:QuarterTurn;forklift:Forklift;door:number;phase:SitePhase;
  lengthUnit:string;showLength:(n:number)=>string;
};
const EPS=1e-7;
export function ManifestSiteTurn({turn,forklift,door,phase,lengthUnit,showLength}:Props){
  const s=siteCopy(useLanguage());
  const [side,setSide]=useState(0);
  const [progress,setProgress]=useState(45);
  const route=turn.candidates[side];
  const degrees=phase==="load"?90-progress:progress;
  const pose=turnPose(turn,side,degrees/90);
  const w=forklift.yardWidth!,d=forklift.yardDepth!;
  const height=Math.max(w,door,route.width);
  const width=Math.max(d,route.depth);
  const u=Math.max(width,height)/130;
  const tint=route.margin < -EPS?"#b74120":"#11756f";
  const frames=Array.from({length:31},(_,i)=>turnPose(turn,side,i/30));
  const transform=(p:typeof pose)=>`translate(${p.x} ${p.y}) rotate(${p.angle*180/Math.PI})`;
  const trail=(x:number,y:number)=>frames.map(p=>[
    p.x+x*Math.cos(p.angle)-y*Math.sin(p.angle),p.y+y*Math.cos(p.angle)+x*Math.sin(p.angle)
  ].join(",")).join(" ");
  return <section data-testid="site-turn" className={css.turn} aria-label={s.loadedTurn}>
    <div className={css.bar}>
      <strong>{s.loadedTurn}</strong>
      {turn.candidates.map((r,i)=><button key={r.sign} type="button" className="button"
        data-testid={"site-turn-side-"+i} aria-pressed={i===side} onClick={()=>setSide(i)}>
        <bdi dir="ltr">{r.sign===1?"+Y":"−Y"} · {showLength(r.margin)} {lengthUnit}</bdi>
      </button>)}
      <span>{s.needed} <bdi dir="ltr">{showLength(route.width)} × {showLength(route.depth)} {lengthUnit}</bdi></span>
      <b className={route.margin < -EPS?css.warning:undefined}>
        {s.turnMargin} <bdi dir="ltr">{showLength(route.margin)} {lengthUnit}</bdi>
      </b>
    </div>
    <svg viewBox={[-6*u,-height/2-2*u,width+8*u,height+4*u].join(" ")}
      aria-label={s.loadedTurn} role="img" direction="ltr" className={css.figure}>
      <rect x={0} y={-w/2} width={d} height={w} fill="#f5f9fa" stroke="#657583" strokeWidth={u*.38}/>
      <path d={`M${-6*u} ${-door/2}H0V${door/2}H${-6*u}`} fill="none" stroke="#a6551a" strokeDasharray={u*1.1} strokeWidth={u*.6}/>
      <path d={`M0 ${turn.y}H${route.pivotX}`} stroke="#597185" strokeWidth={u*.3} strokeDasharray={u}/>
      <g stroke={tint} strokeWidth={u*.17} fill={tint} fillOpacity=".017" opacity=".35">
        {frames.map((p,i)=><g key={i} transform={transform(p)}>
          {turn.parts.map(({x,y,w,h},j)=><rect key={j} x={x} y={y} width={w} height={h}/>)}
        </g>)}
      </g>
      <g stroke={tint} fill="none" strokeWidth={u*.25}>
        {turn.parts.flatMap(({x,y,w,h},i)=>[[x,y],[x+w,y],[x,y+h],[x+w,y+h]].map(([a,b],j)=>
          <polyline key={i+"-"+j} points={trail(a,b)}/>))}
      </g>
      <polyline points={trail(0,0)} fill="none" stroke="#25435f" strokeDasharray={u} strokeWidth={u*.45}/>
      <g transform={transform(pose)} strokeWidth={u*.35} stroke="#253f53">
        {turn.parts.map(({x,y,w,h},j)=><rect key={j} x={x} y={y} width={w} height={h}
          fill={["#e4a437","#25435f",tint][j]} fillOpacity={j===2 ? .78 : 1}/>)}
        <circle cx={0} cy={0} r={u*.85} fill="#fff"/>
      </g>
    </svg>
    <label className={css.bar}>
      {s.loadedTurn} · <bdi>{degrees}°</bdi>
      <input data-testid="site-turn-progress" type="range" min="0" max="90" value={progress}
        aria-valuetext={degrees+"°"} onChange={e=>setProgress(Number(e.target.value))}/>
    </label>
  </section>;
}
