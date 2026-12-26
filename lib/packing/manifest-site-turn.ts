import type {Forklift} from "./manifest-site";
import type {PackingResult,PlacedBox} from "./types";

export const turnFields=["axleOffset","axleRadius","yardWidth","yardDepth"] as const;
export type TurnInput=Partial<Record<typeof turnFields[number]|"centerLimit",number>>;
export const catalogUrl="https://www.linde-mh.com/media/Datasheets/EN_ds_e14_e20_1251_en_a_1024_view.pdf#page=2";
// Linde E16 C, series 1251, data sheet 10/2024, p. 2. Wa is NOT the
// radius traced by the drive axle and Q is NOT residual lifting capacity.
export const catalog={
  truckWidth:1086,truckLength:1869,forkLength:900,axleOffset:369.9,centerLimit:500,
} as const;
export const catalogReference={wa:1458,kg:1600} as const;
// All other values are illustrative inputs. Never treat catalogue figures
// as evidence of the user's load chart, shift attachment, mast or apron.
export const catalogTrial:Forklift={
  ...catalog,mast:2105,forkSpan:700,rise:70,maxLift:1900,payload:600,
  turnRadius:2500,apron:5100,axleRadius:700,yardDepth:5200,yardWidth:6800,
};
export function validTurn(f:Partial<Forklift>){
  const valid=(v?:number)=>v!==undefined&&Number.isFinite(v)&&v>0&&v<=1e6;
  if(f.centerLimit!==undefined&&!valid(f.centerLimit))return false;
  return turnFields.every(k=>f[k]===undefined)||
    (turnFields.every(k=>valid(f[k]))&&f.axleOffset!<=(f.truckLength??0));
}

type Rect={x:number;y:number;w:number;h:number};
// Extremes of a cos(t) + b sin(t) on a quarter circle. Sampling frames
// would miss grazing contacts between two adjacent animation steps.
function peak(a:number,b:number){
  return a>0&&b>0?Math.hypot(a,b):Math.max(a,b);
}
function bounds(parts:Rect[],r:number,y:number,sign:1|-1,margin:number){
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity,radius=0;
  const pivotY=y+sign*r;
  for(const part of parts){
    for(const u of [part.x,part.x+part.w])for(const v of [part.y,part.y+part.h]){
      const offset=v-sign*r;
      minX=Math.min(minX,-peak(-u,sign*offset));
      maxX=Math.max(maxX,peak(u,-sign*offset));
      minY=Math.min(minY,pivotY-peak(-offset,-sign*u));
      maxY=Math.max(maxY,pivotY+peak(offset,sign*u));
      radius=Math.max(radius,Math.hypot(u,offset));
    }
  }
  // Stage the entire turn beyond the door. Only the straight approach
  // enters the container. The rectangular yard is centred on the door.
  const pivotX=margin-minX;
  const depth=pivotX+maxX+margin;
  const width=2*(Math.max(-minY,maxY)+margin);
  return {pivotX,pivotY,minY,maxY,depth,width,radius,sign};
}

export function quarterTurn(plan:PackingResult,b:PlacedBox,f:Forklift,shift:number,forkLength:number){
  if(f.axleOffset===undefined||!validTurn(f))return;
  const x=f.axleOffset,r=f.axleRadius!;
  // Body offset is relative to the centre of the load and its forks.
  const y=b.y+b.dy/2+shift+plan.clearance-plan.container.width/2;
  const parts=[
    {x:-x,y:-f.truckWidth/2,w:f.truckLength,h:f.truckWidth},
    {x:-x-forkLength,y:-shift-f.forkSpan/2,w:forkLength,h:f.forkSpan},
    {x:-x-b.dx,y:-shift-b.dy/2,w:b.dx,h:b.dy},
  ];
  const candidates=([1,-1] as const).map(sign=>{
    const envelope=bounds(parts,r,y,sign,plan.clearance);
    const spareWidth=(f.yardWidth!-envelope.width)/2,spareDepth=f.yardDepth!-envelope.depth;
    return {...envelope,spareWidth,spareDepth,margin:Math.min(spareWidth,spareDepth)};
  });
  candidates.sort((a,b)=>b.margin-a.margin||a.width-b.width||a.depth-b.depth);
  return {parts,r,y,candidates};
}

export type QuarterTurn=NonNullable<ReturnType<typeof quarterTurn>>;
export function turnPose(turn:QuarterTurn,side:number,fraction:number){
  const {pivotX,pivotY,sign}=turn.candidates[side];
  const t=Math.min(1,Math.max(0,fraction))*Math.PI/2;
  return {x:pivotX+turn.r*Math.sin(t),y:pivotY-sign*turn.r*Math.cos(t),angle:sign*t};
}
