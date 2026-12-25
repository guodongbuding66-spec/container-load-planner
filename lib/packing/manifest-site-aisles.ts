import type {SiteOptions} from "./manifest-site";
import type {LaneColumn} from "./manifest-site-travel";

type State={
  order:number[];
  relaxed:boolean[];
  positions:number[];
  exceptions:number;
  deficit:number;
  congestion:number;
};
const EPS=1e-7;

// Keep X fixed. Unlike choosing a Y coordinate immediately, inserting a
// whole stack in a transverse order lets an earlier stack shift laterally
// when a future pallet needs the centre. Hard widths include padding.
// A relaxed branch can miss the *truck* margin, never the physical gap;
// every candidate goes on to a separate replay of both travel directions.
export function* aisleTrials(columns:LaneColumn[],left:number,right:number,gap:number,
  machine:SiteOptions,low:number,high:number){
  const n=columns.length;
  if(n<2||n>42||columns.some(c=>c.fixed)||machine.forklift.sideShift)return;
  const bases=columns.map(c=>c.base);
  const truck=Math.max(machine.forklift.truckWidth,machine.forklift.forkSpan);
  const ids=new Set(machine.palletIds);
  const margin=bases.map(b=>machine.all||ids.has(b.productId)?Math.max(0,(truck-b.dy)/2):0);
  if(!margin.some(Boolean))return;
  const widths=bases.map(b=>b.dy+gap);
  const min=margin.map(m=>left+m),max=margin.map((m,i)=>right-bases[i].dy-m);
  const overlaps=bases.map(a=>bases.map(b=>a.x+a.dx+gap>b.x+EPS&&b.x+b.dx+gap>a.x+EPS));
  const lower=new Float64Array(n),upper=new Float64Array(n);
  for(const reverse of [false,true]){
    const start=bases.map(b=>reverse?-b.x-b.dx:b.x);
    const walk=bases.map((_,i)=>i).sort((i,j)=>start[i]-start[j]||widths[j]-widths[i]);
    let beam:State[]=[{order:[],relaxed:[],positions:[],exceptions:0,deficit:0,congestion:0}];
    for(const [step,i] of walk.entries()){
      const candidates=new Map<string,State>();
      for(const state of beam){
        for(let pos=0;pos<=step;pos++){
          if(pos&&!overlaps[i][state.order[pos-1]])continue;
          const order=state.order.slice();
          order.splice(pos,0,i);
          for(const allow of margin[i]?[false,true]:[false]){
            const relaxed=state.relaxed.slice();
            relaxed[i]=allow;
            let fits=true;
            // Longest paths from the two sides give the feasible interval
            // for each ordered footprint, including earlier neighbours.
            for(let k=step;k>=0;k--){
              const j=order[k];
              let y=high-bases[j].dy;
              if(!relaxed[j])y=Math.min(y,max[j]);
              for(let h=k+1;h<=step;h++)if(overlaps[j][order[h]])y=Math.min(y,upper[order[h]]-widths[j]);
              if(y<(relaxed[j]?low:Math.max(low,min[j]))-EPS){fits=false;break;}
              upper[j]=y;
            }
            if(!fits)continue;
            let congestion=0,deficit=0,key="";
            for(let k=0;k<=step;k++){
              const j=order[k];
              let y=relaxed[j]?low:Math.max(low,min[j]);
              for(let h=0;h<k;h++)if(overlaps[j][order[h]])y=Math.max(y,lower[order[h]]+widths[order[h]]);
              lower[j]=y;
              deficit+=Math.max(0,min[j]-upper[j],y-max[j]);
              // Only the active cross section competes with the next
              // stack. Prefer intervals that leave manoeuvring room.
              if(step===n-1||start[j]+bases[j].dx+gap>start[walk[step+1]]+EPS){
                key+=j+":"+y+"|"+upper[j]+",";
                congestion+=widths[j]/(upper[j]-y+20);
              }
            }
            const exceptions=state.exceptions+Number(allow);
            const prior=candidates.get(key);
            if(prior&&(prior.exceptions<exceptions||prior.exceptions===exceptions&&prior.deficit<=deficit))continue;
            candidates.set(key,{order,relaxed,positions:Array.from(lower),exceptions,deficit,congestion});
          }
        }
      }
      beam=[...candidates.values()].sort((a,b)=>a.exceptions-b.exceptions||a.deficit-b.deficit||a.congestion-b.congestion).slice(0,64);
      if(!beam.length)break;
    }
    for(const state of beam.slice(0,4)){
      yield columns.flatMap((c,i)=>c.stack.map(b=>({...b,y:state.positions[i]+c.pad})));
    }
  }
}
