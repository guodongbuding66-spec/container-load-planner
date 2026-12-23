import type {PackingResult,PlacedBox} from "./types";
import type {ManifestPlan} from "./manifest-fleet";

export type SiteMeasure={id:string;dx:number;dy:number;dz:number};
export type FieldPlan=ManifestPlan&{siteMeasured?:Record<number,SiteMeasure[]>};
export type FieldRecord={load?:boolean;unload?:boolean;shift?:"aside"|"back"};
export type StackView={base:PlacedBox;units:PlacedBox[];total:number;height:number;massPerArea:number};
const EPS=1e-7;

// Direct manifests build vertical, same-footprint columns. Never report a
// full-footprint average for a bridge or for cargo without a floor support.
export function fieldStacks(plan:PackingResult){
  const columns=new Map<string,StackView>();
  for(const b of plan.placements){
    const key=[b.x,b.y,b.dx,b.dy].join("/");
    const c=columns.get(key)??{base:b,units:[],total:0,height:0,massPerArea:0};
    if(Math.abs(c.height-b.z)>EPS||!Number.isFinite(b.weight)||b.dx<=0||b.dy<=0)throw Error("stack");
    c.units.push(b);
    c.height=b.z+b.dz;
    c.total+=b.weight;
    c.massPerArea=c.total*1e6/(b.dx*b.dy);
    columns.set(key,c);
  }
  return [...columns.values()];
}

export function fieldSteps(plan:PackingResult,unload:string[]){
  const steps=new Map(plan.placements.map((b,i)=>[b.id,{box:b,load:i+1,stop:plan.delivery?.[b.productId]?.stop??0}]));
  if(steps.size!==unload.length||new Set(unload).size!==steps.size)throw Error("sequence");
  return unload.map((id,i)=>{
    const data=steps.get(id);
    if(!data)throw Error("sequence");
    return {...data,unload:i+1};
  });
}

export function validMeasure(m:SiteMeasure){
  return [m.dx,m.dy,m.dz].every(v=>Number.isFinite(v)&&v>0&&v<=1e6);
}

// A mark or photo describes one particular operation. Never carry it over
// to a different load/unload step, stack envelope, stop or coordinate.
export function retainFieldChecks<T extends FieldRecord>(before:FieldPlan,after:FieldPlan,n:number,rows:Record<string,T>){
  const snapshots=(plan:FieldPlan)=>{
    const current=plan.result.loads[n].plan;
    const measures=plan.siteMeasured?.[n]??[];
    const stacks=fieldStacks(fieldGeometry(current,measures));
    const sizes=new Map(stacks.flatMap(c=>c.units.map(b=>[b.id,[c.base.dx,c.base.dy,c.height]] as const)));
    return new Map(fieldSteps(current,plan.unload[n]).map(({box:b,load,unload,stop})=>
      [b.id,JSON.stringify([b.productId,b.x,b.y,b.z,b.dx,b.dy,b.dz,b.weight,b.orientation,load,unload,stop,sizes.get(b.id)])]));
  };
  const old=snapshots(before),next=snapshots(after);
  return Object.fromEntries(Object.entries(rows).filter(([id])=>old.has(id)&&old.get(id)===next.get(id)));
}

// Stored carton geometry stays source-bound. Measurements describe the
// outer envelope of a complete stack, from its lower X/Y corner. Positive
// excess height is reserved above its last unit. Never assume extra space
// from an undersized measurement or lower the nominal load on the floor.
export function fieldGeometry(plan:PackingResult,measures:SiteMeasure[]):PackingResult{
  if(!measures.length)return plan;
  const sizes=new Map(measures.map(m=>[m.id,m]));
  const shapes=new Map<string,PlacedBox>();
  if(sizes.size!==measures.length)throw Error("duplicate");
  for(const {base,units,height} of fieldStacks(plan)){
    const m=sizes.get(base.id);
    if(!m)continue;
    if(!validMeasure(m))throw Error("measure");
    sizes.delete(base.id);
    for(const b of units)shapes.set(b.id,{...b,
      dx:Math.max(m.dx,b.dx),dy:Math.max(m.dy,b.dy),
      dz:b.dz+(b===units.at(-1)?Math.max(0,m.dz-height):0)});
  }
  if(sizes.size)throw Error("missing");
  return {...plan,placements:plan.placements.map(b=>shapes.get(b.id)??b)};
}

// Check the already published order exactly, even when a tie in the access
// solver could have allowed a different unload order for wider cargo.
export function fieldPath(plan:PackingResult,unload:string[]){
  const steps=fieldSteps(plan,unload);
  return steps.every(({box:b,load,unload:out})=>steps.every(({box:a,load:prev,unload:other})=>{
    if(a===b||a.y+a.dy<=b.y+EPS||b.y+b.dy<=a.y+EPS)return true;
    const sameDepth=a.x+a.dx>b.x+EPS&&b.x+b.dx>a.x+EPS;
    const sameHeight=a.z+a.dz>b.z+EPS&&b.z+b.dz>a.z+EPS;
    if(sameHeight&&sameDepth)return false;
    const blocked=sameHeight&&a.x>=b.x+b.dx-EPS;
    const above=sameDepth&&a.z>=b.z+b.dz-EPS;
    return !(blocked||above)||(prev>load&&other<out);
  }));
}
