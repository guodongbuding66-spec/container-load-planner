/** Bounded open-order dual-shoulder search. The projection is a ranker, never a pass oracle. */
import { setupDualShoulder, type Inputs, type Shape } from "./dual-shoulder-geometry";
type Frame={left:number;right:number;head:number;door:number};
type ProxyScore={internal:number;side:number;end:number;floorSide:number;floorEnd:number;voidVolume:number;exposure:number;gradient:number};
function sortedUnique(a:number[]){return Array.from(new Set(a)).sort((x,y)=>x-y);}
class Twister {
  private state=new Uint32Array(624);
  private next=624;
  constructor(seed:number){this.state[0]=seed>>>0;for(let i=1;i<624;i++){const x=this.state[i-1];this.state[i]=(Math.imul(1812433253,x^(x>>>30))+i)>>>0;}}
  uint(){
    const s=this.state;if(this.next>=624){for(let i=0;i<624;i++){const x=(s[i]&0x80000000)|(s[(i+1)%624]&0x7fffffff);s[i]=s[(i+397)%624]^(x>>>1)^((x&1)?0x9908b0df:0);}this.next=0;}
    let y=s[this.next++];y^=y>>>11;y^=(y<<7)&0x9d2c5680;y^=(y<<15)&0xefc60000;y^=y>>>18;return y>>>0;
  }
}
type Column=Shape&{top:number;i:number;j:number;k:number;l:number};
export function rankShoulderProjection(boxes:Shape[],frame:Frame):ProxyScore{
  const groups:Column[]=[];const xs=[frame.head,frame.door],ys=[frame.left,frame.right];
  for(const b of boxes){
    const p=groups[groups.length-1];
    if(p&&p.x===b.x&&p.y===b.y&&p.dx===b.dx&&p.dy===b.dy&&p.t===b.t&&p.top===b.z){p.top+=b.dz;continue;}
    groups.push({...b,top:b.z+b.dz,i:0,j:0,k:0,l:0});
    xs.push(b.x,b.x+b.dx);ys.push(b.y,b.y+b.dy);
  }
  const x=sortedUnique(xs),y=sortedUnique(ys),nx=x.length-1,ny=y.length-1,n=nx*ny;
  const xi=new Map(x.map((v,k)=>[v,k])),yi=new Map(y.map((v,k)=>[v,k]));
  const h=new Int32Array(n);
  for(const b of groups){
    b.i=xi.get(b.x)!;b.j=xi.get(b.x+b.dx)!;b.k=yi.get(b.y)!;b.l=yi.get(b.y+b.dy)!;
    for(let iy=b.k;iy<b.l;iy++)for(let ix=b.i;ix<b.j;ix++){const p=iy*nx+ix;if(b.top>h[p])h[p]=b.top;}
  }
  const before=[new Int32Array(n),new Int32Array(n)],after=[new Int32Array(n),new Int32Array(n)];
  let internal=0,voidVolume=0,exposure=0,gradient=0,side=0,end=0,floorSide=0,floorEnd=0;
  for(let axis=0;axis<2;axis++){
    const across=axis?nx:ny, along=axis?ny:nx, edges=axis?y:x, outside=axis?x:y;
    for(let r=0;r<across;r++){
      const offset=r*along,delta=outside[r+1]-outside[r],runs:{h:number;l:number;r:number}[]=[];
      let front=0,back=0;
      for(let k=0;k<along;k++){
        const z=axis?h[k*nx+r]:h[r*nx+k];
        before[axis][offset+k]=front;if(z>front)front=z;
        if(!z)continue;
        const last=runs[runs.length-1];
        if(last&&last.h===z&&last.r===edges[k])last.r=edges[k+1];else runs.push({h:z,l:edges[k],r:edges[k+1]});
      }
      for(let k=along-1;k>=0;k--){
        const z=axis?h[k*nx+r]:h[r*nx+k];after[axis][offset+k]=back;if(z>back)back=z;
        voidVolume+=Math.max(0,Math.min(back,before[axis][offset+k])-z)*(edges[k+1]-edges[k])*delta;
      }
      runs.sort((a,b)=>b.h-a.h);let lo=Infinity,hi=-Infinity,active=0;
      for(let k=0;k<runs.length;k++){const q=runs[k];lo=Math.min(lo,q.l);hi=Math.max(hi,q.r);active+=q.r-q.l;if(k+1===runs.length||runs[k+1].h!==q.h)internal=Math.max(internal,hi-lo-active);}
    }
  }
  for(const b of groups)for(let axis=0;axis<2;axis++)for(let dir=0;dir<2;dir++){
    const lo=axis?b.i:b.k,hi=axis?b.j:b.l, along=axis?(dir?b.l-1:b.k):(dir?b.j-1:b.i);
    const stride=axis?ny:nx, edges=axis?x:y;
    const dst=axis?(dir?frame.right-b.y-b.dy:b.y-frame.left):(dir?frame.door-b.x-b.dx:b.x-frame.head);
    let open=0,base=0;const area=b.dz*(edges[hi]-edges[lo]),obs=dir?after[axis]:before[axis];
    for(let k=lo;k<hi;k++){
      const d=edges[k+1]-edges[k],z=obs[k*stride+along];
      open+=d*Math.max(0,Math.min(b.dz,b.top-z));base+=d*Math.max(0,Math.min(b.dz,b.z+b.dz-z));
    }
    const f=open/area;
    if(f>.8999999){if(axis)side=Math.max(side,dst);else end=Math.max(end,dst);exposure+=open*Math.max(0,dst-299);}
    if(!b.z&&base>.9999999*area){if(axis)floorSide=Math.max(floorSide,dst);else floorEnd=Math.max(floorEnd,dst);}
    if(dst>=300&&f>.52){const d=Math.max(0,f-.76),s=Math.pow(Math.max(0,f-.52),2);gradient+=Math.sqrt(area/1e5)*Math.sqrt(dst/300)*(12*d+1.8*s);}
  }
  return {internal,side,end,floorSide,floorEnd,voidVolume,exposure,gradient};
}
type SearchStats={iterations:number;shortlists:number;deadline:boolean};
export function searchDualShoulder<T>(input:Inputs,validate:(b:Shape[])=>T|undefined,
  opts:{limit?:number;deadlineMs?:number;seed?:number;onStats?:(x:SearchStats)=>void}={}):T|undefined {
  const context=setupDualShoulder(input);if(!context)return undefined;
  const deadline=performance.now()+(opts.deadlineMs??40000),limit=opts.limit??180000;
  const rng=new Twister(opts.seed??121221),ri=(n:number)=>rng.uint()%n;
  const hard=[.3,.75,1.4,1.9,.7],walls=[1.1,.85,.55,.14,.85];
  const elite=hard.map(()=>context.seed()),best=hard.map(()=>Infinity),tie=[Infinity,Infinity,Infinity],seen=new Set<string>();
  let round=0,shortlists=0,exploratory=0,hitDeadline=false;
  const finish=()=>opts.onStats?.({iterations:round,shortlists,deadline:hitDeadline});
  while(round<limit){
    const mode=ri(5),schedule=1200+ri(1000);let current=Infinity;const scale=ri(3)?180:580;
    let state=round&&ri(12)?elite[mode]:context.seed();
    for(let k=0;k<schedule&&round<limit;k++,round++){
      if(!(round&127)&&performance.now()>deadline){hitDeadline=true;finish();return;}
      const next=context.clone(state);if(round)context.mutate(next,ri);
      const boxes=context.build(next);if(!boxes)continue;
      const q=rankShoulderProjection(boxes,context.physical),ex=Math.max(0,q.end-299)+Math.max(0,q.side-299)+Math.max(0,Math.max(q.floorSide,q.floorEnd)-299);
      const iv=Math.max(0,q.internal-149),y=Math.sqrt(q.voidVolume/1e6),z=Math.sqrt(q.exposure/1e6);
      let score=Infinity;
      for(let j=0;j<5;j++){const a=iv*hard[j]+ex*walls[j]+(j===4?18:6)*y+(j===4?12:4)*z+q.gradient*.05;
        if(a<best[j]){best[j]=a;elite[j]=next;}if(j===mode)score=a;
      }
      // Raw rear-wall distances remain part of the heuristic's smooth score. They are not a
      // rejection condition here: only an exact same-height validation may decide that gate.
      const rank=[iv+ex,iv?1e7+100*iv+ex:ex,ex?1e7+100*ex+iv:iv];
      let improved=false;
      for(let j=0;j<3;j++){rank[j]+=y*.0002+q.gradient*.000015;if(rank[j]<tie[j]-1e-6){tie[j]=rank[j];improved=true;}}
      if(iv===0&&q.side<300&&q.floorSide<300&&(improved||(!ex&&exploratory<12))){
        const key=boxes.map(b=>[b.t,b.x,b.y,b.z,b.dx,b.dy,b.dz].join(",")).join(";");
        if(!seen.has(key)){seen.add(key);shortlists++;if(!improved)exploratory++;const result=validate(boxes);if(result!==undefined){finish();return result;}}
      }
      const t=scale*Math.pow(.00055,k/schedule);
      if(score<current||rng.uint()/4294967295<Math.exp((current-score)/t)){state=next;current=score;}
    }
  }
  finish();
}
