"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { computeMcKeeLabBctKgf } from "../lib/packing/bct-estimator";
import { computeQuickContainerLoad, quickContainer, type QuickContainerId, type SeoToolDefinition } from "../lib/packing/seo-tools-engine";
import { fromKilograms, toMillimeters, type LengthUnit } from "../lib/packing/units";
import type { PackingRequest, ProductInput, WorkerResponse } from "../lib/packing/types";
import { tr, useLanguage } from "./language";
import { ShippingMarkEditor } from "./shipping-mark-editor";
import type { ShippingMark } from "../lib/packing/shipping-mark";

type Labels = readonly [string, string];
type Field = { key: string; label: Labels; initial: number; min?: number; max?: number; integer?: boolean };
type Calculator = { fields: Field[]; container?: boolean; note?: Labels; evaluate: (values: Record<string, number>, container: QuickContainerId, unit: LengthUnit) => [Labels, number, string][] };

const dimensions: Field[] = [
  { key: "l", label: ["外箱长", "Carton length"], initial: 600, min: 0.01 },
  { key: "w", label: ["外箱宽", "Carton width"], initial: 400, min: 0.01 },
  { key: "h", label: ["外箱高", "Carton height"], initial: 350, min: 0.01 },
];
const weight: Field = { key: "kg", label: ["单箱毛重 (kg)", "Gross weight per carton (kg)"], initial: 18, min: 0.01 };
const quantity: Field = { key: "qty", label: ["箱数", "Cartons"], initial: 200, min: 1, integer: true };
const items = [...dimensions, weight];
const volume = (l: number, w: number, h: number) => l * w * h / 1e9;
const format = (n: number) => new Intl.NumberFormat("en", { maximumFractionDigits: 5 }).format(n);
const gridNote = ["按直立纸箱的两种整齐排法估算，考虑门洞和载重。混排及现场装卸请在工作台复核。", "Estimates two upright grid layouts with door and payload limits. Review mixed layouts and handling in the workbench."] as const;
const field = (key: string, zh: string, en: string, initial: number, min = 0, max?: number): Field => ({ key, label: [zh, en], initial, min, max });

const calculators: Record<string, Calculator> = {
  "container-load-calculator": {
    fields: items, container: true, note: gridNote,
    evaluate: ({l,w,h,kg}, c) => {
      const fit = computeQuickContainerLoad(l,w,h,kg,c);
      return [
        [["可装箱数估计", "Estimated cartons"], fit.maxCartons, ""],
        [["容积利用率", "Volume utilization"], fit.utilPct, "%"],
        [["净载重利用率", "Payload utilization"], fit.weightUtilPct, "%"],
      ];
    },
  },
  "pallet-stacking-calculator": {
    fields: [...items, field("pl","托盘长 (mm)","Pallet length (mm)",1200,1), field("pw","托盘宽 (mm)","Pallet width (mm)",800,1), field("ph","托盘高度 (mm)","Pallet height (mm)",150), field("max","含托总限高 (mm)","Total height limit (mm)",2200,1), field("capacity","托盘净载重 (kg)","Pallet payload (kg)",1000), field("tare","托盘自重 (kg)","Pallet tare (kg)",25)],
    note: ["按整齐排法估算，不含抗压、悬挑和运输固定验证。","Grid estimate. Compression strength, overhang and transport securing require review."],
    evaluate: ({l,w,h,kg,pl,pw,ph,max,capacity,tare}) => {
      const ti = Math.max(Math.floor(pl/l)*Math.floor(pw/w),Math.floor(pl/w)*Math.floor(pw/l));
      const cartons = Math.min(ti*Math.max(0,Math.floor((max-ph)/h)),Math.floor(capacity/kg));
      const hi = cartons && ti ? Math.ceil(cartons/ti) : 0;
      return [
        [["整层箱数", "Cartons per full layer"], ti, ""], [["实际用层数", "Layers used"], hi, ""],
        [["可装箱数", "Cartons per pallet"], cartons, ""], [["含托总高", "Stack height incl. pallet"], ph+hi*h, "mm"],
        [["含托总重", "Stack gross incl. pallet"], tare+cartons*kg, "kg"],
      ];
    },
  },
  "cbm-calculator": {
    fields: [...items,quantity,field("divisor","空运体积除数 (cm³/kg)","Air divisor (cm³/kg)",6000,1)],
    evaluate: ({l,w,h,kg,qty,divisor},_c,unit) => {
      const total = volume(toMillimeters(l,unit),toMillimeters(w,unit),toMillimeters(h,unit))*qty;
      const volumetric = total*1e6/divisor;
      return [
        [["总容积", "Total volume"], total, "m³"], [["立方英尺", "Cubic feet"], total/0.028316846592, "ft³"],
        [["空运体积重", "Volumetric weight"], volumetric, "kg"], [["理论计费重", "Chargeable weight before rounding"], Math.max(kg*qty,volumetric), "kg"],
      ];
    },
  },
  "vgm-weight-calculator": {
    fields: [weight,quantity,field("pack","另计托盘和垫料总重 (kg)","Additional pallets and dunnage (kg)",0),field("tare","实测/铭牌柜皮重 (kg)","Measured or plate container tare (kg)",3900),field("limit","铭牌最大总重 (kg)","Plate maximum gross (kg)",30480,1)],
    note: ["使用实测重量或柜体铭牌。填写的垫料重量应排除已计入单箱毛重的包装。","Use measured masses and actual plate ratings. Enter dunnage separately only where it is outside carton gross weight."],
    evaluate: ({kg,qty,pack,tare,limit}) => {
      const gross = kg*qty+pack+tare;
      return [[["估计总重","Estimated gross mass"],gross,"kg"],[["距最大总重差额（负数为超出）","Gross mass margin (negative means over)"],limit-gross,"kg"]];
    },
  },
  "truck-axle-load-calculator": {
    fields: [field("front","空载前轴组 (kg)","Unladen front axle group (kg)",4800),field("rear","空载后轴组 (kg)","Unladen rear axle group (kg)",3200),field("payload","货物总重 (kg)","Cargo mass (kg)",8000),field("span","前后轴组中心距 (mm)","Distance between axle groups (mm)",4500,1),field("cg","货物重心距前轴组 (mm)","Cargo center behind front group (mm)",3000)],
    note: ["仅计算双承重点的静载分配。多轴半挂、道路法规和车辆极限需以实际车型和复核为准。","Static two-support estimate. Use vehicle-specific review for semi-trailers, road limits and individual axle ratings."],
    evaluate: ({front,rear,payload,span,cg}) => {
      const loadRear = payload * cg / span;
      return [[["前轴组静载","Front group static load"],front+payload-loadRear,"kg"],[["后轴组静载","Rear group static load"],rear+loadRear,"kg"],[["整车总重","Total gross"],front+rear+payload,"kg"]];
    },
  },
  "packaging-size-optimizer": {
    fields: [...items,field("dl","长调整 (mm)","Length adjustment (mm)",-20,-20,20),field("dw","宽调整 (mm)","Width adjustment (mm)",0,-20,20),field("dh","高调整 (mm)","Height adjustment (mm)",0,-20,20),field("annual","年出货箱数","Annual cartons",36000),field("freight","每柜运费","Freight per container",4000)], container: true, note: gridNote,
    evaluate: ({l,w,h,kg,dl,dw,dh,annual,freight},c) => {
      const prior=computeQuickContainerLoad(l,w,h,kg,c).maxCartons, after=computeQuickContainerLoad(l+dl,w+dw,h+dh,kg,c).maxCartons;
      const results: ReturnType<Calculator["evaluate"]> = [[["原箱规预计箱数","Original cartons"],prior,""],[["调整后预计箱数","Adjusted cartons"],after,""]];
      if(prior&&after)results.push([["年运费差额（正数为节省）","Annual freight difference (positive is savings)"],(Math.ceil(annual/prior)-Math.ceil(annual/after))*freight,""]);
      return results;
    },
  },
  "space-utilization-calculator": {
    fields: [field("used","实际装入容积 (m³)","Loaded volume (m³)",26)], container: true,
    note: ["余量为容积账面差值。异形间隙、门洞和尺寸方向需要查看实际装柜方案。","The volume difference alone does not establish which remaining items fit."],
    evaluate: ({used},c) => {
      const {length,width,height}=quickContainer(c), capacity=volume(length,width,height);
      return [[["柜内体积","Interior volume"],capacity,"m³"],[["账面剩余体积（负数为超出）","Volume margin (negative means over)"],capacity-used,"m³"],[["体积利用率","Volume utilization"],used/capacity*100,"%"]];
    },
  },
  "unit-freight-calculator": {
    fields: [field("ocean","海运费","Ocean freight",4000),field("port","港杂费","Port charges",500),field("local","本地费用","Local charges",300),{...quantity,label:["装入箱数或套数","Loaded cartons or sets"]}],
    note: ["所有费用使用同一币种。","Enter all costs in the same currency."],
    evaluate: ({ocean,port,local,qty}) => [[["费用合计","Total freight and charges"],ocean+port+local,""],[["单位分摊","Cost per carton or set"],(ocean+port+local)/qty,""]],
  },
  "carton-box-designer": {
    fields: [...dimensions,field("flap","接舌余量 (mm)","Joint allowance (mm)",35),field("cost","纸板单价 / m²","Board cost per m²",2),field("ect","边压强度 ECT (kN/m)","Edge crush test ECT (kN/m)",7,0.01),field("caliper","纸板厚度 (mm)","Board caliper (mm)",5,0.01)],
    note: ["FEFCO 0201 按规则开槽箱估算展开面积，未计模切余量。McKee 仅为实验室估值，生产承压以实测为准。","Estimates a regular slotted blank before trimming allowance and a lab McKee BCT value. Use physical testing for production ratings."],
    evaluate: ({l,w,h,flap,cost,ect,caliper}) => {
      const area=(2*(l+w)+flap)*(h+w)/1e6;
      return [[["展开纸板面积","Estimated blank area"],area,"m²"],[["纸板成本","Board cost"],area*cost,""],[["McKee 理论 BCT","Estimated lab McKee BCT"],computeMcKeeLabBctKgf(ect,caliper,l,w),"kgf"]];
    },
  },
  "logistics-unit-converter": {
    fields: [field("length","长度 (mm)","Length (mm)",1000),field("mass","重量 (kg)","Mass (kg)",100),field("volume","容积 (m³)","Volume (m³)",1)],
    evaluate: ({length,mass,volume: cbm}) => [[["长度","Length"],length/10,"cm"],[["长度","Length"],length/1000,"m"],[["长度","Length"],length/25.4,"in"],[["长度","Length"],length/304.8,"ft"],[["重量","Mass"],fromKilograms(mass,"lb"),"lb"],[["重量","Mass"],mass/1000,"t"],[["容积","Volume"],cbm/0.028316846592,"ft³"]],
  },
};

function ContainerField({ value,onChange }:{value:QuickContainerId;onChange:(value:QuickContainerId)=>void}) {
  return <label>{tr("柜型","Container")}<select value={value} onChange={e=>onChange(e.target.value as QuickContainerId)}>
    {(["20GP","40GP","40HQ","45HQ"] as const).map(c=><option key={c}>{c}</option>)}
  </select></label>;
}

function NumericFields({ fields, drafts, onChange, dimensionUnit }: { fields:Field[]; drafts:Record<string,string>; onChange:(key:string,value:string)=>void; dimensionUnit?:LengthUnit }) {
  return fields.map(f=><label key={f.key}>{tr(...f.label)}{dimensions.includes(f) ? " ("+(dimensionUnit??"mm")+")" : ""}
    <input type="number" min={f.min??0} max={f.max} step={f.integer?1:"any"} value={drafts[f.key]??String(f.initial)} onChange={e=>onChange(f.key,e.target.value)}/>
  </label>);
}

function validDraft(f: Field, input: string) {
  const n=Number(input);
  return input.trim()!==""&&Number.isFinite(n)&&n>=(f.min??0)&&n<=(f.max??1e9)&&(!f.integer||Number.isInteger(n));
}

function MeasurementCalculator({ tool, calculator }: {tool:SeoToolDefinition;calculator:Calculator}) {
  const [drafts,setDrafts]=useState<Record<string,string>>({});
  const [container,setContainer]=useState<QuickContainerId>("40HQ");
  const [unit,setUnit]=useState<LengthUnit>("mm");
  const cbm=tool.slug==="cbm-calculator";
  const valid=calculator.fields.every(f=>validDraft(f,drafts[f.key]??String(f.initial)));
  const values=Object.fromEntries(calculator.fields.map(f=>[f.key,Number(drafts[f.key]??f.initial)]));
  const results=valid ? calculator.evaluate(values,container,unit) : [];
  return <>
    {calculator.note&&<p>{tr(...calculator.note)}</p>}
    <div className="public-tool-fields">
      {calculator.container&&<ContainerField value={container} onChange={setContainer}/>}
      {cbm&&<label>{tr("尺寸单位","Dimension unit")}<select value={unit} onChange={e=>setUnit(e.target.value as LengthUnit)}>{["mm","cm","in"].map(u=><option key={u}>{u}</option>)}</select></label>}
      <NumericFields fields={calculator.fields} drafts={drafts} dimensionUnit={cbm?unit:undefined} onChange={(key,value)=>setDrafts(d=>({...d,[key]:value}))}/>
    </div>
    {valid?<dl className="public-tool-results">{results.map(([label,value,unit],i)=><div key={i}><dt>{tr(...label)}</dt><dd>{format(value)} {unit}</dd></div>)}</dl>:
      <p role="alert">{tr("请填写有效数值并检查各项范围。","Check each numeric value and its allowed range.")}</p>}
  </>;
}

function MarkCalculator() {
  const [sku,setSku]=useState("CARGOFIT-001");
  const [mark,setMark]=useState<ShippingMark>();
  return <><div className="public-tool-fields"><label>SKU<input value={sku} maxLength={80} onChange={e=>setSku(e.target.value)}/></label></div>
    <ShippingMarkEditor mark={mark} product={{sku,length:600,width:400,height:350,weight:18}} onChange={setMark}/>
  </>;
}

function KitCalculator() {
  const [container,setContainer]=useState<QuickContainerId>("40HQ");
  const [count,setCount]=useState(2);
  const [sets,setSets]=useState("48");
  const [drafts,setDrafts]=useState<Record<string,string>[]>(()=>Array.from({length:5},(_,i)=>({l:String(600-i*60),w:"400",h:"350",kg:"18"})));
  const [result,setResult]=useState<number|null>(null);
  const [error,setError]=useState(false);
  const [running,setRunning]=useState(false);
  const worker=useRef<Worker|null>(null);
  useEffect(()=>()=>worker.current?.terminate(),[]);
  const setField:Field={...quantity,key:"sets",label:["订单套数","Ordered kits"],max:1000};
  const boxTypes=drafts.slice(0,count);
  const valid=validDraft(setField,sets)&&boxTypes.every(d=>items.every(f=>validDraft(f,d[f.key])));
  function calculate(){
    if(worker.current||!valid)return;
    setResult(null);
    setError(false);
    const products:ProductInput[]=boxTypes.map((d,i)=>({id:String(i),sku:"BOX-"+(i+1),name:"Carton "+(i+1),length:Number(d.l),width:Number(d.w),height:Number(d.h),weight:Number(d.kg),quantity:Number(sets),priority:50,rotationPolicy:"upright",stackable:true,maxStackLayers:0,color:"#2a7f77",setCode:"KIT",unitsPerSet:1}));
    const payload:PackingRequest={container:quickContainer(container),products,mode:"mixed",workflow:"direct",strategy:"maximum",clearance:0};
    try{
      const instance=new Worker(new URL("../lib/packing/packing.worker.ts",import.meta.url),{type:"module"});
      worker.current=instance;
      setRunning(true);
      const finish=(complete:number|null)=>{
        if(worker.current!==instance)return;
        instance.terminate();
        worker.current=null;
        setRunning(false);
        setError(complete===null);
        setResult(complete);
      };
      instance.onmessage=(event:MessageEvent<WorkerResponse>)=>{
        const msg=event.data;
        if(msg.type==="error")finish(null);
        if(msg.type==="result")finish(msg.payload.validation.valid ? Math.min(...products.map(p=>msg.payload.summaries.find(s=>s.productId===p.id)?.loaded??0)) : null);
      };
      instance.onerror=()=>finish(null);
      instance.onmessageerror=()=>finish(null);
      try{instance.postMessage({type:"pack-strategy",requestId:"seo-kit",strategy:"maximum",payload});}catch{finish(null);}
    }catch{setError(true);}
  }
  return <><p>{tr("每种箱型每套一箱。输入 2～5 个箱型，计算当前订单预计可装的完整套数。","Each kit has one carton of each selected type. Enter 2–5 types to estimate complete kits for this order.")}</p>
    <fieldset disabled={running}><div className="public-tool-fields">
      <ContainerField value={container} onChange={c=>{setContainer(c);setResult(null);}}/>
      <label>{tr("每套箱型数","Types per kit")}<select value={count} onChange={e=>{setCount(Number(e.target.value));setResult(null);}}>{[2,3,4,5].map(n=><option key={n}>{n}</option>)}</select></label>
      <NumericFields fields={[setField]} drafts={{sets}} onChange={(_key,value)=>{setSets(value);setResult(null);}}/>
    </div>{boxTypes.map((d,i)=><fieldset key={i}><legend>{tr("箱型","Carton type")} {i+1}</legend><div className="public-tool-fields"><NumericFields fields={items} drafts={d} onChange={(key,value)=>{setDrafts(rows=>rows.map((row,j)=>i===j?{...row,[key]:value}:row));setResult(null);}}/></div></fieldset>)}</fieldset>
    <button type="button" className="button primary" disabled={running||!valid} onClick={calculate}>{running?tr("计算中…","Calculating…"):tr("计算完整套数","Calculate complete kits")}</button>
    {error&&<p role="alert">{tr("本次计算未返回有效方案。","The calculation did not return a valid plan.")}</p>}
    {result!==null&&<p role="status">{tr("预计可装完整套数","Estimated complete kits loaded")} <strong>{result}</strong></p>}
  </>;
}

export function SeoToolInteractiveClient({ tool }: { tool: SeoToolDefinition }) {
  const language=useLanguage();
  let content:ReactNode;
  if(tool.slug==="shipping-mark-generator")content=<MarkCalculator/>;
  else if(tool.slug==="multi-carton-kit-calculator")content=<KitCalculator/>;
  else content=<MeasurementCalculator tool={tool} calculator={calculators[tool.slug]}/>;
  return <main className="public-tool-page">
    <nav><Link href="/tools">{tr("返回工具目录","Back to tools")}</Link><Link href="/app">{tr("打开 3D 工作台","Open 3D workbench")}</Link></nav>
    <h1>{language==="zh"?tool.titleZh:tool.titleEn}</h1>
    {content}
  </main>;
}
