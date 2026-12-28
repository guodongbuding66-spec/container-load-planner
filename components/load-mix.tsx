"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {ArrowLeft,Boxes,Plus,Play,Trash2} from "lucide-react";
import {getLanguageMeta} from "../lib/packing/translate-ui";
import {mixLabel} from "../lib/packing/mix-label";
import {MixPasteUnits} from "./mix-paste-units";
import {mixEndMargins,mixVehicleForReserve} from "../lib/packing/mix-reserve";
import {endCaution,headCopy,reserveCopy,topReserveCopy} from "../lib/packing/mix-reserve-copy";
import {fromKilograms,fromMillimeters,type LengthUnit,type WeightUnit} from "../lib/packing/units";
import {parsePool,outsideEveryVehicle} from "../lib/packing/mix-import";
import {TRANSPORT_GAP_REVIEW_MM,TRANSPORT_WALL_VOID_REVIEW_MM} from "../lib/packing/transport-gaps";
import {REVIEW_STATES,REVIEW_TITLES} from "../lib/packing/plan-review";
import {mixWords} from "../lib/packing/mix-copy";
import {CONTAINER_PRESETS} from "../lib/packing/presets";
import {DEFAULT_PALLET_BUILD} from "../lib/packing/loading-workflow";
import {fleetPool} from "../lib/packing/fleet-inventory";
import {availablePackingVolume} from "../lib/packing/site-exclusions";
import {smartRowsToProducts} from "../lib/packing/smart-import";
import {boxVolume,mixCompare,orderScope,type Scope,type MixLine,type MixGoal,type MixInput,type MixReport,type MixLoad,type MixError} from "../lib/packing/consolidation";
import type {ContainerSpec,PackingRequest,PackingResult,ProductInput} from "../lib/packing/types";
import {tr,useLanguage} from "./language";
import {useDisplayMeasures,WorkbenchMeasureInput} from "./workbench-units";
import {SectionCard} from "./ui/section-card";
import {StatusBadge} from "./ui/status-badge";
import {ExcelDataGrid,type GridColumn} from "./ui/excel-data-grid";
import {transportSpaceName} from "./transport-picker";
import {OrderReview} from "./order-review";
import {MixBulk} from "./mix-bulk";
import MixDraftTools from "./mix-draft-tools";
import {mixCurrencies,validMixLimit,type MixEdit as Edit} from "../lib/packing/mix-draft";
import {NumericInput} from "./numeric-input";
import {scenarioCopy} from "../lib/packing/mix-scenario-copy";
import {normalScenario,scenarioActive,scenarioProduct,type MixScenario} from "../lib/packing/mix-scenario";
import {mixBearingHint} from "../lib/packing/mix-bearing-copy";
import {orderHeaders,ORDER_COLUMNS} from "../lib/packing/order-sheet-language";
import css from "./load-mix.module.css";

type Props={request:PackingRequest;plan:PackingResult;custom:ContainerSpec[];back:()=>void};
type Row=MixLine&{id:string;search:string;line:number};
const pctBar=(ratio:number)=>Math.min(100,Math.max(0,100*ratio))+"%";
const cbm=(n:number)=>n/1e9;
const volume=(lines:MixLine[])=>lines.reduce((n,l)=>n+boxVolume(l.product)*l.product.quantity,0);
const noop=()=>{};
function newItem():ProductInput{
  return {id:"",sku:"",name:"",length:0,width:0,height:0,weight:0,quantity:1,priority:50,rotationPolicy:"upright",stackable:true,maxStackLayers:0,color:"#d97706"};
}

export function LoadMix({request,plan,custom,back}:Props){
  const language=useLanguage(),t=mixWords(language),u=useDisplayMeasures();
  const locale=getLanguageMeta(language).htmlLang;
  const fmt=(n:number,digits=2)=>n.toLocaleString(locale,{maximumFractionDigits:digits});
  const m3=(n:number)=>fmt(cbm(n),4)+" m³";
  const pct=(r:number)=>Number.isFinite(r)?r.toLocaleString(locale,{style:"percent",maximumFractionDigits:1}):"—";
  const balance=orderScope(request,plan,"balance");
  const missing=balance.reduce((n,l)=>n+l.product.quantity,0);
  const [scope,setScope]=useState<Scope>(missing?"balance":"fill");
  const [edits,setEdits]=useState<Record<string,Edit>>({});
  const [invalidLimits,setInvalidLimits]=useState<Record<string,boolean>>({});
  const topHeader=orderHeaders(language)[ORDER_COLUMNS.indexOf("maxTopLoadKg")];
  const topLabel=topHeader.replace("(kg)","("+u.weightUnit+")");
  const originals=useMemo(()=>new Map(request.products.map(p=>[p.id,p.maxTopLoadKg])),[request.products]);
  const limitText=(n?:number)=>n===undefined?"":String(fromKilograms(n,u.weightUnit));
  const [extras,setExtras]=useState<ProductInput[]>([]);
  const [item,setItem]=useState(newItem);
  const [paste,setPaste]=useState("");
  const [sourceUnits,setSourceUnits]=useState<{length:LengthUnit;weight:WeightUnit}>();
  const [checkedUnits,setCheckedUnits]=useState<string>();
  const [entry,setEntry]=useState<"one"|"many"|null>(null);
  const [entryError,setEntryError]=useState<string|null>(null);
  const [limit,setLimit]=useState(10);
  const [headReserveMm,setHeadReserveMm]=useState(0);
  const [headInvalid,setHeadInvalid]=useState<LengthUnit>();
  if(headInvalid!==undefined&&headInvalid!==u.lengthUnit)setHeadInvalid(undefined);
  const [topReserveMm,setTopReserveMm]=useState(0);
  const [topInvalid,setTopInvalid]=useState<LengthUnit>();
  if(topInvalid!==undefined&&topInvalid!==u.lengthUnit)setTopInvalid(undefined);
  const [topMinimum,topHint,topExtra,topError]=topReserveCopy[language];
  const [rearReserveMm,setRearReserveMm]=useState(0);
  const [invalidUnit,setInvalidUnit]=useState<LengthUnit>();
  const [reserveReset,setReserveReset]=useState(0);
  // A unit change remounts the numeric editor and drops its uncommitted text.
  if(invalidUnit!==undefined&&invalidUnit!==u.lengthUnit)setInvalidUnit(undefined);
  const [scenario,setScenario]=useState(normalScenario);
  const [scenarioErrors,setScenarioErrors]=useState<Partial<Record<keyof MixScenario,boolean>>>({});
  const simulated=scenarioActive(scenario);
  const [scenarioName,marginName,dynamicName,bulgeName,adjustedName,scenarioHint,demandName]=scenarioCopy[language];
  const reserveInvalid=Object.values(scenarioErrors).some(Boolean)||invalidUnit===u.lengthUnit||headInvalid===u.lengthUnit||topInvalid===u.lengthUnit;
  const [headLabel,headHint,headError]=headCopy[language];
  const [minimum,hint,actual,extra,auto,reserveError]=reserveCopy[language];
  const reserved=rearReserveMm>0;
  const lengthValue=(mm:number)=>fromMillimeters(mm,u.lengthUnit).toLocaleString(locale,{useGrouping:false,maximumFractionDigits:8});
  const distance=(mm:number)=>lengthValue(mm)+" "+u.lengthUnit;
  const reserveLabel=reserved?distance(rearReserveMm):auto;
  const layout=request.loadingRules?.layout;
  const alternate=!!layout&&layout!=="auto";
  const [compareAuto,setCompareAuto]=useState(alternate);
  const autoName=tr("自动布局");
  const originalName=layout==="deep-first"?tr("纵深优先"):layout==="layers"?tr("逐层填充"):
    layout==="compact-stacks"?tr("紧凑堆叠","Compact stacks"):autoName;
  const [currency,setCurrency]=useState(language.startsWith("zh")?"CNY":"USD");
  const [vehicles,setVehicles]=useState(()=>[...new Map([request.container,...CONTAINER_PRESETS,...custom,request.container].map(v=>[v.id,v])).values()].map(c=>({container:c,enabled:c.id===request.container.id||CONTAINER_PRESETS.some(v=>v.id===c.id),price:""})));
  const [report,setReport]=useState<MixReport>();
  const [goal,setGoal]=useState<MixGoal>("space");
  const [choice,setChoice]=useState(0),[index,setIndex]=useState(0);
  const comparison=useRef<HTMLDivElement>(null);
  const [running,setRunning]=useState(false),[attempts,setAttempts]=useState(0);
  const [error,setError]=useState<MixError>();
  const worker=useRef<Worker|null>(null);
  const control=useRef<HTMLDivElement>(null),output=useRef<HTMLDivElement>(null);
  const next=useRef(0);
  useEffect(()=>()=>{worker.current?.terminate();worker.current=null;setRunning(false);},[]);
  function clear(){
    worker.current?.terminate();worker.current=null;
    setRunning(false);setReport(undefined);setError(undefined);setChoice(0);setIndex(0);
  }
  function patch(l:MixLine,edit:Edit){
    clear();
    setEdits(prev=>({...prev,[l.product.id]:{...prev[l.product.id],...edit}}));
  }
  const rows:Row[]=[...orderScope(request,plan,scope),...extras.map((product):MixLine=>({product,extra:true,required:false,stop:product.orderLine?.stop??0,handling:"loose",loose:product.quantity,group:""}))]
    .map((l,i)=>{
      const {maxTopLoadKg,...edit}=edits[l.product.id]??{};
      const product=maxTopLoadKg===undefined?l.product:{...l.product,maxTopLoadKg};
      return {...l,...edit,product,id:product.id,line:i+1,search:[product.sku,product.name,product.setCode,product.orderLine?.customer].join(" "),
        required:scope==="fill"&&!l.extra?true:edit.required??l.required};
    });
  function setTopLoad(row:Row,maxTopLoadKg?:number){
    if(!row.extra){patch(row,{maxTopLoadKg});return;}
    clear();
    setExtras(prev=>prev.map(p=>p.id===row.id?{...p,maxTopLoadKg}:p));
  }
  const evaluated=simulated?rows.map(r=>({...r,product:scenarioProduct(r.product,scenario)})):rows;
  const hasLimits=rows.some(row=>row.product.maxTopLoadKg!==undefined);
  const invalidLimit=rows.find(row=>invalidLimits[row.id]);
  const options=useMemo(()=>vehicles.filter(v=>scope==="fill"?v.container.id===request.container.id:v.enabled)
    .map(v=>({container:v.container,rate:v.price.trim()===""?null:Number(v.price)})),[vehicles,scope,request.container.id]);
  const sourceLength=sourceUnits?.length??u.lengthUnit,sourceWeight=sourceUnits?.weight??u.weightUnit;
  const importing=useMemo(()=>{
    if(entry!=="many"||!paste.trim())return {};
    try{
      return {parsed:parsePool(paste,sourceLength,sourceWeight,t.stop,t.demand)};
    }catch(e){
      const code=e instanceof Error?e.message:"";
      return {error:code==="advanced"||code==="units"?code:/^#\d+$/.test(code)?" · "+code:""};
    }
  },[entry,paste,sourceLength,sourceWeight,t.stop,t.demand]);
  const parsed=importing.parsed;
  const suspect=useMemo(()=>{
    if (!parsed || parsed.errorCount) return;
    const selected=options.map(v=>v.container);
    return parsed.rows.find(row=>outsideEveryVehicle(row,selected));
  },[parsed,options]);
  const sourceKey=sourceLength+"/"+sourceWeight;
  const allowOversize=sourceKey===checkedUnits;
  const needsCheck=!!suspect&&!allowOversize;
  const priced=options.length>0&&options.every(v=>v.rate!==null);
  const invalidRow=invalidLimit??rows.find(r=>!Number.isInteger(r.stop)||r.stop<0||r.stop>999||
    r.product.maxTopLoadKg!==undefined&&!validMixLimit(r.product.maxTopLoadKg,originals.get(r.id))||
    !Number.isInteger(r.product.quantity)||r.product.quantity<1||r.product.quantity>1e6);
  const ranked=useMemo(()=>report?.plans.slice().sort((a,b)=>mixCompare(goal,a,b))??[],[report,goal]);
  const best=ranked[choice],load=best?.loads[index];
  const selectPlan=(i:number)=>{
    setChoice(i);
    setIndex(0);
    comparison.current?.children[i]?.scrollIntoView({block:"nearest",inline:"nearest"});
  };
  const badge=(n:number)=>n>0?"warning":"neutral";
  const groupLabel=(loads:MixReport["plans"][number]["loads"])=>{
    const counts=new Map<string,number>();
    for(const {plan} of loads){
      const key=plan.container.id.toUpperCase();
      counts.set(key,(counts.get(key)??0)+1);
    }
    return [...counts].map(([key,n])=>key+" × "+n).join(" + ");
  };
  const quote=(v:number|null)=>v==null?"—":fmt(v)+" "+currency;
  function addProducts(list:ProductInput[]){
    if(control.current?.querySelector("."+css.editor+" [aria-invalid=true]")){setEntryError("");return;}
    if(!list.length||list.length+extras.length>10000||list.some(p=>!p.sku.trim()||p.sku.length>256||p.name.length>512||!Number.isInteger(p.quantity)||p.quantity<1||p.quantity>1e6||p.autoQuantity||[p.length,p.width,p.height,p.weight].some(v=>!Number.isFinite(v)||v<=0||v>1e9))){
      setEntryError("");return;
    }
    const used=new Set([...request.products,...extras].map(p=>p.id));
    const added=list.map(p=>{
      let id:string;
      do {id="mix-"+(++next.current);}while(used.has(id));
      return {...p,id,name:p.name||p.sku,sku:p.sku.trim(),mustLoad:false};
    });
    clear();setExtras(old=>[...old,...added]);setEntry(null);setEntryError(null);setItem(newItem());setPaste("");setSourceUnits(undefined);setCheckedUnits(undefined);
  }
  function bulk(){
    if(!parsed){setEntryError(importing.error??"");return;}
    if(parsed.errorCount){
      setEntryError(" · "+parsed.rows.filter(r=>r.errors.length).slice(0,12).map(r=>"#"+r.rowIndex).join(", "));
      return;
    }
    if(needsCheck)return;
    addProducts(smartRowsToProducts(parsed.rows,extras.length));
  }
  function start(){
    clear();
    const invalidField=control.current?.querySelector<HTMLElement>("input:invalid,[aria-invalid=true]");
    if(!options.length||!rows.length||invalidRow||invalidField||reserveInvalid){setError("invalid");invalidField?.focus();return;}
    try{
      // The first load is only debited when planning its balance. Never change the live order.
      const base=scope==="balance"&&request.workflow==="palletized"?fleetPool(request,[{plan,cost:0}]).request:request;
      const data:MixInput={request:base,options,scope,headReserveMm,rearReserveMm,topReserveMm,compareAuto:alternate&&compareAuto,lines:evaluated.map(r=>({...r,group:r.group.trim()})),limit:scope==="fill"?1:limit};
      const w=new Worker(new URL("../lib/packing/consolidation.worker.ts",import.meta.url),{type:"module"});
      worker.current=w;setAttempts(0);setRunning(true);setGoal("space");
      w.onmessage=({data}:{data:{result?:MixReport;error?:MixError;attempts?:number}})=>{
        if(worker.current!==w)return;
        if(data.attempts){setAttempts(data.attempts);return;}
        w.terminate();worker.current=null;setRunning(false);
        if(data.result){
          setReport(data.result);
          requestAnimationFrame(()=>output.current?.scrollIntoView({block:"start"}));
        }else setError(data.error??"failed");
      };
      w.onerror=()=>{if(worker.current===w){clear();setError("failed");}};
      w.postMessage(data);
    }catch{clear();setError("invalid");}
  }
  const needsPallet=rows.some(l=>l.handling==="pallet"||l.handling==="inherit"&&l.loose<l.product.quantity);
  const deck=request.palletBuild??DEFAULT_PALLET_BUILD;
  const palletStock=Math.max(0,deck.maxPallets-(scope==="balance"&&request.workflow==="palletized"?(plan.pallets?.length??0):0));
  const columns:GridColumn<Row>[]=[
    {id:"sku",header:"SKU",value:r=>r.product.sku,render:r=><><span className={css.line}>#{r.line}</span> <bdi>{r.product.sku}</bdi><small>{r.extra?t.added:t.source} {r.product.setCode} {r.product.orderLine?.customer}</small></>},
    {id:"dims",header:"L × W × H",value:r=>u.dimensions(r.product.length,r.product.width,r.product.height)},
    {id:"mass",header:u.weightUnit,value:r=>u.weight(r.product.weight)},
    {id:"q",header:t.demand,value:r=>r.product.quantity,numeric:true,render:r=>r.extra?<input aria-label={t.demand+" "+r.product.sku} type="number" required min={1} step={1} max={1000000} value={r.product.quantity||""} onChange={e=>{clear();const quantity=Number(e.target.value);setExtras(old=>old.map(p=>p.id===r.id?{...p,quantity}:p));}}/>:r.product.quantity},
    {id:"bearing",header:topLabel,value:r=>limitText(r.product.maxTopLoadKg),render:r=>{
      const cap=originals.get(r.id);
      const value=r.extra?r.product.maxTopLoadKg:edits[r.id]?.maxTopLoadKg;
      return <div className={css.bearing} data-testid="mix-top-load" data-invalid={!!invalidLimits[r.id]}>
        <WorkbenchMeasureInput unit="kg" value={value??0} empty={value===undefined} onEmpty={()=>setTopLoad(r)}
          placeholder={limitText(cap)||"—"} min={0} max={cap??1e9} canonicalPrecision={6} expandPrecisionOnFocus showError
          ariaLabel={topLabel+" "+r.product.sku} describedBy="mix-bearing-hint" resetToken={reserveReset}
          onValidityChange={valid=>{
            if(!valid)clear();
            setInvalidLimits(old=>!!old[r.id]===!valid?old:{...old,[r.id]:!valid});
          }}
          onValueChange={kg=>setTopLoad(r,kg)}/>
        {simulated&&evaluated[r.line-1]?.product.maxTopLoadKg!==undefined&&<small>{adjustedName} · <bdi>{fmt(fromKilograms(evaluated[r.line-1].product.maxTopLoadKg!,u.weightUnit),6)} {u.weightUnit}</bdi></small>}
        {cap!==undefined&&<small>{t.source} ≤ <bdi>{limitText(cap)} {u.weightUnit}</bdi></small>}
        {invalidLimits[r.id]&&<small role="alert">{t.invalid}</small>}
      </div>;
    }},
    {id:"cbm",header:"m³",numeric:true,value:r=>Number(cbm(boxVolume(r.product)*r.product.quantity).toFixed(6))},
    {id:"must",header:t.required,value:r=>r.required?t.required:t.extra,render:r=><label className={css.check}><input type="checkbox" aria-label={t.required+" "+r.product.sku} checked={r.required} disabled={!r.extra&&scope==="fill"} onChange={e=>patch(r,{required:e.target.checked})}/>{r.required?t.required:t.extra}</label>},
    {id:"group",header:t.same,value:r=>r.group,render:r=><input aria-label={t.same+" "+r.product.sku} value={r.group} maxLength={48} placeholder="A / B / …" onChange={e=>patch(r,{group:e.target.value})}/>},
    {id:"pack",header:t.pack,value:r=>t[r.handling],render:r=><select aria-label={t.pack+" "+r.product.sku} value={r.handling} onChange={e=>patch(r,{handling:e.target.value as MixLine["handling"]})}>
      {!r.extra&&<option value="inherit">{t.inherit} · {r.loose===0?t.pallet:r.loose===r.product.quantity?t.loose:t.loose+" "+r.loose}</option>}
      <option value="loose">{t.loose}</option><option value="pallet" disabled={!!request.floorPallets}>{t.pallet}</option></select>},
    {id:"stop",header:t.stop,value:r=>r.stop,render:r=><input aria-label={t.stop+" "+r.product.sku} type="number" required min={0} max={999} step={1} value={r.stop<0?"":r.stop} onChange={e=>patch(r,{stop:e.target.value===""?-1:Number(e.target.value)})}/>},
    {id:"remove",header:t.remove,value:()=>"",render:r=>r.extra?<button type="button" className="button small" aria-label={t.remove+" "+r.product.sku} onClick={()=>{clear();setExtras(old=>old.filter(v=>v.id!==r.id));setEdits(prev=>{const clean={...prev};delete clean[r.id];return clean;});}}><Trash2 size={15}/></button>:null}
  ];
  const remaining=Math.max(0,plan.metrics.effectiveVolume-plan.metrics.loadedVolume);
  const amount=volume(evaluated.filter(r=>r.required));
  const panel=(n:"one"|"many")=>{setEntry(entry===n?null:n);setEntryError(null);setCheckedUnits(undefined);};
  const pathSummary=(l:MixLoad)=>{
    const reason=l.routeReason;
    if(!reason||reason==="blocked")return t[l.route];
    return t[l.route]+" · "+t[reason==="limit"?"limitPath":reason];
  };
  const failedSummary=(l:MixLoad)=>l.failedChecks?.map(id=>tr(...REVIEW_TITLES[id])).join(" · ")??"";
  const loadedById=useMemo(()=>new Map(load?.plan.summaries.map(s=>[s.productId,s.loaded])),[load]);
  const inspectionLabels=[t.doorSides,t.doorMargin,t.doorTop,t.reserve,t.cargoGaps,t.wallGaps,tr(...REVIEW_TITLES.securing),t.endGaps];
  const gaps=load?.screen?.gaps;
  const internalMargin=gaps?TRANSPORT_GAP_REVIEW_MM-Math.max(gaps.single,gaps.cumulative):Infinity;
  const boundaryMargin=gaps?.walls?TRANSPORT_WALL_VOID_REVIEW_MM-Math.max(gaps.walls.sideMm,gaps.walls.endMm):Infinity;
  const gapMargin=Math.min(internalMargin,boundaryMargin);
  const limitLabel=internalMargin<=boundaryMargin?t.cargoGaps:t.wallGaps;
  const door=load?.screen?.door;
  const margins=load&&door?mixEndMargins(door,load.plan,rearReserveMm,headReserveMm):undefined;
  const topTarget=Math.max(load?.plan.clearance??0,topReserveMm);
  const topMargin=door?Math.max(0,door.top-topTarget):undefined;
  const afterReserve=(l:MixLoad)=>{
    const d=l.screen?.door;
    if(!d)return "—";
    const net=mixEndMargins(d,l.plan,rearReserveMm,headReserveMm);
    return [net.head,net.rear].map(lengthValue).join(" / ")+" "+u.lengthUnit;
  };
  // This is a display cue, independent of acceptance and release decisions.
  const near=(margin:number,clearance=load?.plan.clearance??0)=>margin>=0&&margin<=Math.max(10,clearance);
  function endSummary(loads:MixLoad[]){
    // Report a real pair from the tightest vehicle, never combine the two
    // minima from different containers or substitute zeros for unknowns.
    const rows=loads.flatMap((l,i)=>{
      const d=l.screen?.door;
      if(!d)return [];
      const m=mixEndMargins(d,l.plan,rearReserveMm,headReserveMm);
      return [{l,i,d,slack:Math.min(m.head,m.rear)}];
    });
    if(!rows.length||rows.length!==loads.length)return null;
    const {l,i,d,slack}=rows.reduce((a,b)=>a.slack<=b.slack?a:b);
    const tight=near(slack,l.plan.clearance);
    return <span className={css.endSummary} data-testid="mix-end-summary" data-alert={tight||slack<0}>
      <span>{loads.length>1&&<bdi>#{i+1} · </bdi>}{t.endGaps}</span>
      <bdi dir="ltr">{lengthValue(d.head)} / {distance(d.rear)}</bdi>
      <span>{t.netEnd}</span>
      <bdi dir="ltr">{afterReserve(l)}</bdi>
      {tight&&<span>{endCaution[language]}</span>}
    </span>;
  }
  // Put the actual voids next to the weight. A lower peak can leave a
  // larger pocket at the end wall even for the same count and door gap.
  function wallSummary(loads:MixLoad[]){
    const gaps=loads.length===1?loads[0].screen?.gaps:undefined;
    if(!gaps?.walls)return null;
    const {sideMm,endMm}=gaps.walls;
    return <span className={css.peak} data-testid="mix-wall-summary">
      {t.wallGaps} <bdi dir="ltr">{lengthValue(sideMm)} / {distance(endMm)}</bdi>
    </span>;
  }
  function peakSummary(loads:MixLoad[]){
    const rows=loads.flatMap((l,i)=>l.screen?.support?[{...l.screen.support,i}]:[]);
    if(!rows.length||rows.length!==loads.length)return null;
    const peak=rows.reduce((a,b)=>a.peakKg>=b.peakKg?a:b);
    if(!peak.peakKg)return null;
    const worst=rows.flatMap(({rated,i})=>rated&&rated.loadKg>0?[{...rated,i}]:[])
      .sort((a,b)=>b.ratio-a.ratio)[0];
    const measure=(kg:number)=>fromKilograms(kg,u.weightUnit).toLocaleString(locale,{maximumFractionDigits:6});
    // Use the same precision as the rated load. Two-decimal rounding can
    // display a lower value than the minimum capacity needed for a layout.
    const weight=measure(peak.peakKg);
    return <span className={css.peak} data-testid="mix-peak">
      {loads.length>1&&<bdi>#{peak.i+1} · </bdi>}{tr("全柜上压峰值","Peak top load")} · <bdi>{peak.peakSku}</bdi> <bdi dir="ltr">{weight} {u.weightUnit}</bdi>
      {simulated&&<span data-testid="mix-scenario-peak">{demandName} · <bdi dir="ltr">{measure(peak.peakKg*scenario.verticalFactor)} {u.weightUnit}</bdi></span>}
      {worst&&<span className={css.rated} data-testid="mix-rated-peak">
        {loads.length>1&&<bdi>#{worst.i+1} · </bdi>}{simulated?adjustedName:topLabel} · <bdi>{worst.sku}</bdi>{" "}
        <bdi dir="ltr">{measure(worst.loadKg)} / {measure(worst.limitKg)} {u.weightUnit}</bdi>{" "}
        <StatusBadge tone={worst.ratio>1+1e-9?"danger":worst.ratio>=.95?"warning":"neutral"}>
          {pct(worst.ratio)}
        </StatusBadge>
      </span>}
      {rows.some(r=>r.unknown>0)&&<StatusBadge tone="warning">{tr(...REVIEW_TITLES.bearing)} · {tr(...REVIEW_STATES.unverified)}</StatusBadge>}
    </span>;
  }
  function inspectionValues(l:MixLoad){
    const d=l.screen?.door,g=l.screen?.gaps;
    const size=(...mm:number[])=>mm.map(lengthValue).join(" / ")+" "+u.lengthUnit;
    return [
      d?size(d.left,d.right):"—",d?size(d.extraSide):"—",d?size(d.top):"—",size(l.plan.clearance),
      g?size(g.single,g.cumulative):"—",g?.walls?size(g.walls.sideMm,g.walls.endMm):"—",
      l.screen?tr(...REVIEW_STATES[l.screen.securing]):"—",d?size(d.head,d.rear):"—",
    ];
  }
  function exportAll(){
    if(!best)return;
    const table=[[t.preview,t.fleet,"SKU",t.same,t.stop,t.pack,t.loaded+" / "+t.left,t.rate,t.unitRate,t.route,t.line,t.required+" / "+t.extra,t.shareCount,t.review+" · "+t.checkFailed,t.scope,...inspectionLabels,t.netEnd,...(reserved?[minimum,extra]:[])]];
    table.push([t.total,groupLabel(best.loads),"","","","",String(best.loads.reduce((n,l)=>n+l.plan.metrics.loadedCount,0)),String(best.freight??""),currency,
      best.issues?t.blocked:best.unknown?t.unknown:t.ok,"","","",String(best.failures),t[scope]+" · "+(best.autoLayout?autoName:originalName)+" · "+t.draft+" "+t.screenNote]);
    if(reserved){
      while(table[1].length<table[0].length-2)table[1].push("");
      table[1].push(reserveLabel);
    }
    const totals=new Map<string[],MixLoad>();
    best.loads.forEach((l,k)=>{
      const net=l.screen?.door&&mixEndMargins(l.screen.door,l.plan,rearReserveMm,headReserveMm);
      const byId=new Map<string,[number,number]>();
      for(const b of l.plan.placements){
        const qty=byId.get(b.productId)??[0,0];
        qty[l.plan.palletization&&b.palletIds?.length?1:0]++;byId.set(b.productId,qty);
      }
      const vehicle=transportSpaceName(l.plan.container),route=pathSummary(l),fail=failedSummary(l);
      for(const r of rows)byId.get(r.id)?.forEach((count,kind)=>{
        if(count)table.push([String(k+1),vehicle,r.product.sku,r.group.trim(),String(r.stop),kind?t.pallet:t.loose,String(count),"","",route,
          String(r.line),r.required?t.required:t.extra,pct(count/l.plan.metrics.loadedCount),fail,t[scope]]);
      });
      table.push([String(k+1),t.total,"","","","",String(l.plan.metrics.loadedCount),String(l.rate??""),currency,route,"","","",fail,t[scope],...inspectionValues(l),afterReserve(l),
        ...(reserved&&net?[distance(net.minimum),distance(net.rear)]:[])]);
      totals.set(table[table.length-1],l);
    });
    best.left.forEach((n,i)=>{
      const r=rows[i];
      if(n)table.push([t.left,"",r.product.sku,r.group.trim(),String(r.stop),t[r.handling],String(n),"","","",String(r.line),r.required?t.required:t.extra,"","",t[scope]]);
    });
    for(const row of table)while(row.length<table[0].length)row.push("");
    if(headReserveMm>0){
      table[0].push(headLabel);
      for(const row of table.slice(1))row.push(totals.has(row)||row===table[1]?distance(headReserveMm):"");
    }
    if(topReserveMm>0||simulated){
      const label=tr("全柜上压峰值","Peak top load");
      table[0].push(topMinimum,topExtra,label+" · SKU",label+" (kg)");
      for(const row of table.slice(1)){
        const l=totals.get(row);
        const d=l?.screen?.door;
        if(l&&d){
          const target=Math.max(topReserveMm,l.plan.clearance);
          const peak=l.screen?.support;
          row.push(distance(target),distance(Math.max(0,d.top-target)),
            peak?.peakSku??"",peak?String(peak.peakKg):"");
        }else row.push(row===table[1]?distance(topReserveMm):"","","","");
      }
    }
    // Keep legacy exports identical for orders without measured ratings.
    if(hasLimits){
      table[0].push(topHeader);
      for(const row of table.slice(1)){
        const kg=rows[Number(row[10])-1]?.product.maxTopLoadKg;
        row.push(kg===undefined?"":String(kg));
      }
    }
    if(simulated){
      table[0].push(scenarioName,marginName+" (%)",dynamicName,bulgeName+" (%)",adjustedName+" (kg)",demandName+" (kg)");
      for(const row of table.slice(1)){
        const p=evaluated[Number(row[10])-1]?.product,load=totals.get(row);
        const peak=load?.screen?.support?.peakKg;
        row.push(row===table[1]?scenarioHint:scenarioName,String(scenario.reservePct),String(scenario.verticalFactor),String(scenario.growthPct),
          p?.maxTopLoadKg===undefined?"":String(p.maxTopLoadKg),peak===undefined?"":String(peak*scenario.verticalFactor));
      }
    }
    const csv=table.map(row=>row.map(v=>'"'+(/^[\s]*[=+@-]/.test(v)?"'":"")+v.replaceAll('"','""')+'"').join(",")).join("\r\n");
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"}));
    a.download="CargoFit-"+mixLabel[language]+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  }

  return <section className={"wizard-page "+css.page} aria-label={mixLabel[language]} data-testid="load-mix">
    <div className={css.heading}><div><h2>8 · {mixLabel[language]}</h2><p>{transportSpaceName(plan.container)} · {t.draft}</p></div>
      <button type="button" className="button" onClick={back}><ArrowLeft size={15}/>7 · {tr("查看方案","Results")}</button>
    </div>
    <div className={css.kpis}>
      <div data-alert={!!missing}><span>{t.balanceQty}</span><b>{fmt(missing)} · {m3(volume(balance))}</b>{!!missing&&<small>{u.weight(balance.reduce((n,l)=>n+l.product.weight*l.product.quantity,0))} {u.weightUnit}</small>}</div>
      <div><span>{t.loaded}</span><b>{fmt(plan.metrics.loadedCount)} · {pct(plan.metrics.volumeUtilization)}</b></div>
      <div><span>{t.free}</span><b>{m3(remaining)}</b></div>
      <div><span>{t.payload}</span><b>{u.weight(plan.container.maxWeight-plan.metrics.grossWeight)} {u.weightUnit}</b></div>
    </div>
    <div className={css.scope} role="group" aria-label={t.scope}>
      {(["balance","fill","all"] as const).map((k,i)=><button type="button" key={k} data-testid={"mix-"+k} disabled={k==="balance"&&!missing||k==="fill"&&!plan.metrics.loadedCount} aria-pressed={scope===k} onClick={()=>{clear();setCheckedUnits(undefined);setScope(k);}}>
        <strong>{t[k]}</strong><span>{[t.separate,t.repack,t.reset][i]}</span></button>)}
    </div>
    <div className={css.reserves}>
    <div className={css.reserve} data-testid="mix-front-reserve">
      <label><span>{headLabel}</span>
        <WorkbenchMeasureInput unit="mm" min={0} max={1000000} value={headReserveMm} canonicalPrecision={4}
          ariaLabel={headLabel} describedBy="mix-head-hint" showError expandPrecisionOnFocus resetToken={reserveReset}
          onValidityChange={valid=>{setHeadInvalid(valid?undefined:u.lengthUnit);if(!valid)clear();}}
          onValueChange={n=>{if(headReserveMm!==n){clear();setHeadReserveMm(n);}}}/>
      </label>
      <p id="mix-head-hint">{headHint}</p>
    </div>
    <div className={css.reserve} data-testid="mix-rear-reserve">
      <label><span>{minimum}</span>
        <WorkbenchMeasureInput unit="mm" min={0} max={1000000} value={rearReserveMm} canonicalPrecision={4}
          ariaLabel={minimum} describedBy="mix-reserve-hint" showError expandPrecisionOnFocus resetToken={reserveReset}
          onValidityChange={valid=>{setInvalidUnit(valid?undefined:u.lengthUnit);if(!valid)clear();}}
          onValueChange={n=>{if(rearReserveMm!==n){clear();setRearReserveMm(n);}}}/>
      </label>
      <p id="mix-reserve-hint">{hint}</p>
      <div><span>{t.reserve}</span> <bdi dir="ltr">{distance(request.clearance)}</bdi></div>
    </div>
    <div className={css.reserve} data-testid="mix-top-reserve">
      <label><span>{topMinimum}</span>
        <WorkbenchMeasureInput unit="mm" min={0} max={1000000} value={topReserveMm} canonicalPrecision={4}
          ariaLabel={topMinimum} describedBy="mix-top-hint" showError expandPrecisionOnFocus resetToken={reserveReset}
          onValidityChange={valid=>{setTopInvalid(valid?undefined:u.lengthUnit);if(!valid)clear();}}
          onValueChange={n=>{if(topReserveMm!==n){clear();setTopReserveMm(n);}}}/>
      </label>
      <p id="mix-top-hint">{topHint}</p>
    </div>
    </div>
    <fieldset className={css.scenario} data-testid="mix-scenario" disabled={running}>
      <legend>{scenarioName}</legend>
      {([["reservePct",marginName,"%",0],["verticalFactor",dynamicName,"×",1],["growthPct",bulgeName,"%",0]] as const).map(([key,label,suffix,min])=>
        <label key={key} data-testid={"mix-"+key}><span>{label} ({suffix})</span>
          <NumericInput ariaLabel={label} describedBy="mix-scenario-hint" numberLocale={locale} showError min={min} max={100} precision="full"
            value={scenario[key]} resetToken={reserveReset} expandPrecisionOnFocus
            onValidityChange={valid=>{setScenarioErrors(old=>old[key]===!valid?old:{...old,[key]:!valid});if(!valid)clear();}}
            onValueChange={n=>{if(n!==scenario[key]){clear();setScenario(old=>({...old,[key]:n}));}}}/>
        </label>)}
      <small id="mix-scenario-hint">{scenarioHint}</small>
    </fieldset>
    <MixDraftTools request={request} plan={plan} state={{...(simulated?{scenario}:{}),scope,edits,extras,vehicles,limit,currency,headReserveMm,rearReserveMm,topReserveMm,compareAuto:alternate&&compareAuto}} lang={language} disabled={running} disableSave={reserveInvalid||!!invalidLimit} distance={distance}
      onRestore={value=>{
        clear();setEntry(null);setEntryError(null);setItem(newItem());setPaste("");setSourceUnits(undefined);setCheckedUnits(undefined);
        setEdits(value.edits);setExtras(value.extras);setVehicles(value.vehicles);setInvalidLimits({});
        setScenario(value.scenario??normalScenario);setScenarioErrors({});
        setTopReserveMm(value.topReserveMm??0);setTopInvalid(undefined);
        setHeadReserveMm(value.headReserveMm??0);setHeadInvalid(undefined);
        setRearReserveMm(value.rearReserveMm??0);setInvalidUnit(undefined);setReserveReset(n=>n+1);
        setLimit(value.limit);setCompareAuto(value.compareAuto??false);setCurrency(value.currency);setScope(value.scope);
      }}/>
    <div ref={control} className={css.controls}>
      <SectionCard title={<span className={css.heading}><span>{t.optional} · {rows.length} SKU</span>
        <span className={css.actions}><button type="button" className="button" data-testid="mix-paste" onClick={()=>panel("many")}>{t.paste}</button>
          <button type="button" data-testid="mix-add" className="button primary" onClick={()=>panel("one")}><Plus size={15}/>{t.add}</button></span></span>}>
        <p>{t.instructions}</p>
        <div id="mix-bearing-hint" className={css.importPreview}>
          <strong>{topLabel} · {rows.filter(r=>r.product.maxTopLoadKg!==undefined).length} / {rows.length} SKU</strong>
          <span>{mixBearingHint[language]}</span>
        </div>
        <MixBulk key={scope+"-"+rows.length} lang={language} rows={rows} floor={!!request.floorPallets} disabled={running} onApply={(ids,handling)=>{
          clear();
          setEdits(prev=>{
            const next={...prev};
            for(const id of ids)next[id]={...prev[id],handling};
            return next;
          });
        }}/>
        {entry&&<div className={css.editor}>
          {entry==="one"?<>
            <label>SKU<input value={item.sku} maxLength={100} onChange={e=>setItem({...item,sku:e.target.value})}/></label>
            {(["length","width","height","weight"] as const).map((k,i)=><label key={k}>{["L","W","H",tr("毛重","Gross weight")][i]}
              <WorkbenchMeasureInput unit={k==="weight"?"kg":"mm"} min={0} ariaLabel={"SKU "+["L","W","H",u.weightUnit][i]} value={item[k]} onValueChange={n=>setItem({...item,[k]:n})}/></label>)}
            <label>{t.demand}<input type="number" min={1} max={1000000} step={1} required value={item.quantity||""} onChange={e=>setItem({...item,quantity:Number(e.target.value)})}/></label>
            <label>{topLabel}<WorkbenchMeasureInput unit="kg" value={item.maxTopLoadKg??0} empty={item.maxTopLoadKg===undefined}
              onEmpty={()=>setItem({...item,maxTopLoadKg:undefined})} min={0} max={1e9} placeholder="—" showError canonicalPrecision={6}
              ariaLabel={topLabel} describedBy="mix-bearing-hint" onValueChange={maxTopLoadKg=>setItem({...item,maxTopLoadKg})}/></label>
          </>:<>
            <label className={css.paste}>{t.paste} · SKU / L / W / H / {tr("毛重","Gross weight")} / {t.demand}
              <textarea rows={3} value={paste} onChange={e=>{
                setPaste(e.target.value);setCheckedUnits(undefined);setEntryError(null);
              }} placeholder={"A-01\t60\t40\t35\t12\t20\nB-02\t30\t20\t15\t5\t40"}/>
            </label>
            <MixPasteUnits t={t} parsed={parsed} length={sourceLength} weight={sourceWeight}
              onUnits={(length,weight)=>{setSourceUnits({length,weight});setCheckedUnits(undefined);setEntryError(null);}}
              suspect={suspect} accepted={allowOversize} onAccept={ok=>setCheckedUnits(ok?sourceKey:undefined)}/>
          </>}
          <button type="button" data-testid="mix-insert" disabled={needsCheck} className="button primary" onClick={()=>entry==="one"?addProducts([item]):bulk()}>{t.import}</button>
          <button type="button" className="button" onClick={()=>setEntry(null)}>{tr("取消","Cancel")}</button>
          {entryError!==null&&<span role="alert">{entryError==="advanced"?t.advanced:entryError==="units"?t.units:t.invalid+entryError}</span>}
        </div>}
        <ExcelDataGrid key={scope+"-"+extras.length} label={mixLabel[language]} searchPlaceholder="SKU" rows={rows} columns={columns.map(c=>({...c,render:(r:Row)=><><span aria-hidden className={css.mobileLabel}>{c.header}</span>{c.render?c.render(r):c.value(r)}</>}))}
          exportDisabled={!!invalidRow} exportColumns={[{id:"line",header:t.line,value:r=>r.line},...columns.filter(c=>c.id!=="remove")]} tableClassName={css.table} pageSize={8}/>
        {needsPallet&&<p><Boxes size={15}/> {t.pallet} · {deck.config.name} · {u.dimensions(deck.config.length,deck.config.width,deck.config.height)} · {t.max} {palletStock}</p>}
      </SectionCard>
      <SectionCard title={t.fleet}>
        <div className={css.actions}>
          <label>{t.limit}<input type="number" required min={1} max={40} step={1} disabled={scope==="fill"} value={scope==="fill"?1:limit||""} onChange={e=>{clear();setLimit(Number(e.target.value));}}/></label>
          <label>{t.unitRate}<select value={currency} onChange={e=>{clear();setCurrency(e.target.value);setVehicles(prev=>prev.map(v=>({...v,price:""})));}}>{mixCurrencies.map(n=><option key={n}>{n}</option>)}</select></label>
        </div>
        {alternate&&<label className={css.check}>
          <input type="checkbox" data-testid="mix-compare-auto" checked={compareAuto}
            onChange={e=>{clear();setCompareAuto(e.target.checked);}}/>
          <span>{tr("对比装载布局","Compare loading layouts")} · {originalName} + {autoName}</span>
        </label>}
        <div className={css.vehicles}>{vehicles.map((v,i)=>{
          if(scope==="fill"&&v.container.id!==request.container.id)return null;
          const enabled=scope==="fill"||v.enabled;
          const container=mixVehicleForReserve(v.container,request.clearance,rearReserveMm,!!request.accessConfig?.maneuver,topReserveMm);
          const capacity=container?availablePackingVolume(container,request.clearance):0;
          const update=(next:Partial<typeof v>)=>{clear();if(next.enabled!==undefined)setCheckedUnits(undefined);setVehicles(prev=>prev.map((r,j)=>j===i?{...r,...next}:r));};
          return <div key={v.container.id} data-on={enabled}>
            <label className={css.check}><input type="checkbox" checked={enabled} disabled={scope==="fill"} onChange={e=>update({enabled:e.target.checked})}/>{transportSpaceName(v.container)}</label>
            <small>{container?<>{m3(capacity)} · {t.required} {pct(amount/capacity)}</>:<span title={topReserveMm?topError:reserveError}>{topReserveMm?topMinimum:minimum} · —</span>}
              {container&&container.loadingAccess!=="open"&&(container.rearDoorClearanceMm??0)>0&&<><br/>{minimum} · <bdi dir="ltr">{distance(request.clearance+(container.rearDoorClearanceMm??0))}</bdi></>}
            </small>
            <input aria-label={t.rate+" "+transportSpaceName(v.container)} type="number" min={0} step="any" disabled={!enabled} value={v.price} placeholder={currency+" —"} onChange={e=>update({price:e.target.value})}/>
          </div>;
        })}</div>
        <p>{t.rates} {t.clearRate}</p>
      </SectionCard>
    </div>
    <div className={css.run}>
      <span>{t.required} <b>{m3(amount)}</b> · {t.extra} {m3(volume(rows)-amount)}</span>
      {!reserveInvalid&&headReserveMm>0&&<span>{headLabel} · <strong>{distance(headReserveMm)}</strong></span>}
      {!reserveInvalid&&<span>{minimum} · <strong>{reserveLabel}</strong></span>}
      {!reserveInvalid&&topReserveMm>0&&<span>{topMinimum} · <strong>{distance(topReserveMm)}</strong></span>}
      {(error||invalidLimit)&&<strong role="alert">{invalidLimit?topLabel+" · "+t.invalid:!options.length?t.select:error==="topReserve"?topError:error==="headReserve"?headError:error==="rearReserve"?reserveError:t[error??"invalid"]} {invalidRow&&<bdi>#{invalidRow.line} · {invalidRow.product.sku}</bdi>}</strong>}
      {running?<><span role="status">{t.loading} · {attempts}</span><button className="button" type="button" onClick={clear}>{t.cancel}</button></>:
        <button type="button" data-testid="mix-run" className="button primary" disabled={!!entry||!rows.length||reserveInvalid||!!invalidLimit} onClick={start}><Play size={15}/>{t.start}</button>}
    </div>
    {report&&best&&load&&<div ref={output} className={css.output} data-testid="mix-results">
      <div className={css.heading}><h3>{t.explore} · {t.trying} {report.attempts}</h3>
        <div className={css.actions}>
          {(["space","money","handling"] as const).map(k=><button key={k} aria-pressed={goal===k} type="button" disabled={!priced&&k==="money"} className={"button "+(k===goal?"primary":"")} onClick={()=>{setGoal(k);selectPlan(0);}}>{t[k]}</button>)}
          <button type="button" data-testid="mix-export" className="button" onClick={exportAll}>{mixLabel[language]} · CSV</button>
        </div>
      </div>
      <div className={css.resultGuide}>
        <p>{t.method} {!priced&&t.priceHint} {report.limited&&<StatusBadge tone="warning">{t.budget}</StatusBadge>}</p>
        {ranked.length>1&&<select data-testid="mix-plan" aria-label={t.explore} value={choice} onChange={e=>selectPlan(Number(e.target.value))}>
          {ranked.map((p,i)=><option key={i} value={i}>
            {`#${i+1} / ${ranked.length} · ${groupLabel(p.loads)} · ${pct(p.utilization)}${p.failures?" · "+t.checkFailed:p.issues?" · "+t.blocked:p.missing?" · "+t.missing+" "+p.missing:""}`}
          </option>)}
        </select>}
      </div>
      <div ref={comparison} className={css.compare} role="group" aria-label={t.explore}>
        {ranked.map((p,i)=><button type="button" key={i} aria-pressed={choice===i} onClick={()=>selectPlan(i)}>
          <strong>#{i+1} · {groupLabel(p.loads)}{alternate&&" · "+(p.autoLayout?autoName:originalName)}</strong>
          <span className={css.score}><span>{t.share} <b>{pct(p.utilization)}</b></span><bdi>{quote(p.freight)}</bdi></span>
          <span className={css.track}><i style={{width:pctBar(p.utilization)}}/></span>
          <span>{t.added} {p.added} · {t.moves} {p.moves}</span>
          <span><StatusBadge tone={badge(p.missing)}>{t.missing} {p.missing}</StatusBadge> <StatusBadge tone={p.issues?"danger":p.unknown?"warning":"neutral"}>{p.issues?t.blocked:p.unknown?t.unknown:t.ok}</StatusBadge></span>
          {endSummary(p.loads)}
          {peakSummary(p.loads)}
          {wallSummary(p.loads)}
          {p.loads.some(l=>l.screen?.door&&l.screen.door.extraSide<=.0001)&&<span><StatusBadge tone="warning">{t.noMargin}</StatusBadge></span>}
          {!!p.failures&&<span><StatusBadge tone="danger">{t.review} · {t.checkFailed} {p.failures}</StatusBadge></span>}
        </button>)}
      </div>
      <div className={css.heading}><h3>{t.preview} · {index+1} / {best.loads.length}</h3>
        <div className={css.actions}>
          <button className="button" type="button" aria-label={t.preview+" −"} disabled={!index} onClick={()=>setIndex(index-1)}>−</button>
          <select aria-label={t.preview} value={index} onChange={e=>setIndex(Number(e.target.value))}>
            {best.loads.map((l,i)=><option value={i} key={i}>#{i+1} · {transportSpaceName(l.plan.container)} · {pct(l.plan.metrics.volumeUtilization)}{l.failedChecks?.length?" · "+t.checkFailed:l.route!=="ok"?" · "+t[l.route]:""}</option>)}
          </select>
          <button className="button" type="button" aria-label={t.preview+" +"} disabled={index+1===best.loads.length} onClick={()=>setIndex(index+1)}>+</button>
        </div>
      </div>
      <div className={css.kpis}>
        <div><span>{t.loaded}</span><b>{load.plan.metrics.loadedCount} · {u.weight(load.plan.metrics.grossWeight)} {u.weightUnit}</b></div>
        <div><span>{t.used} / {t.free}</span><b>{m3(load.plan.metrics.loadedVolume)} / {m3(Math.max(0,load.plan.metrics.effectiveVolume-load.plan.metrics.loadedVolume))}</b></div>
        <div><span>{t.rate}</span><b>{quote(load.rate)}</b></div>
        <div data-alert={load.route!=="ok"}><span>{t.route}</span><b>{t[load.route]}</b>{load.routeReason&&load.routeReason!=="blocked"&&<small>{t[load.routeReason==="limit"?"limitPath":load.routeReason]}</small>}</div>
      </div>
      <div className={css.inspection} data-testid="mix-inspection">
        {door&&margins&&<div className={css.rearResult} data-testid="mix-rear-result">
          <span>{actual} <bdi dir="ltr">{distance(door.rear)}</bdi></span>
          {headReserveMm>0&&<span>{headLabel} · <bdi>{distance(Math.max(headReserveMm,load.plan.clearance))}</bdi></span>}
          <span>{minimum} · <bdi>{reserved?distance(margins.minimum):auto}</bdi></span>
          {reserved&&<span data-alert={near(margins.rear)}>{extra} <bdi dir="ltr">{distance(margins.rear)}</bdi></span>}
          {topReserveMm>0&&topMargin!==undefined&&<span data-testid="mix-top-result" data-alert={near(topMargin)}>
            {topMinimum} · <bdi dir="ltr">{distance(topTarget)}</bdi> · {topExtra} <bdi dir="ltr">{distance(topMargin)}</bdi>
          </span>}
          {peakSummary([load])}
        </div>}
        <dl>{inspectionValues(load).map((value,i)=>{
          const tight=door&&(i===1&&door.extraSide<=.0001||i===2&&door.top<=topTarget+.0001||
            i===7&&margins&&Math.min(margins.head,margins.rear)<=.0001);
          const state=load.screen?.securing;
          return <div key={i} data-tight={!!tight} data-near={
            i===4&&near(internalMargin)||i===5&&near(boundaryMargin)||
            !!door&&(i===1&&near(door.extraSide)||i===2&&near(door.top-topTarget)||
              i===7&&!!margins&&near(Math.min(margins.head,margins.rear)))}>
            <dt>{inspectionLabels[i]}</dt>
            <dd>{i===6?<StatusBadge tone={state==="fail"?"danger":state==="unverified"?"warning":"neutral"}>{value}</StatusBadge>:<bdi dir="ltr">{value}</bdi>}</dd>
          </div>;
        })}</dl>
        <p className={css.cautions}>
          {door&&margins&&<span className={near(Math.min(margins.head,margins.rear))?css.gapNotice:undefined}>{t.netEnd} <bdi dir="ltr">{afterReserve(load)}</bdi></span>}
          {near(gapMargin)&&<strong className={css.gapNotice}>{limitLabel} · {t.nearLimit} <bdi dir="ltr">{u.length(gapMargin)} {u.lengthUnit}</bdi></strong>}
          <span>{t.screenNote}</span>
        </p>
      </div>
      {!!load.failedChecks?.length&&<div className={css.risk} role="status">
        <StatusBadge tone="danger">{t.review} · {t.checkFailed}</StatusBadge> {failedSummary(load)}
      </div>}
      <div className={css.allocations} data-testid="mix-breakdown">
        {rows.map((r,i)=>{
          const n=loadedById.get(r.id)??0;
          return <div key={r.id} data-loaded={!!n}>
            <span><span className={css.line}>#{r.line}</span> <bdi>{r.product.sku}</bdi> · {r.required?t.required:t.extra} · {t.stop} {r.stop||"—"}</span>
            <strong>#{index+1} × {n} · {t.total} {r.product.quantity-best.left[i]} / {r.product.quantity}</strong>
            {hasLimits&&<span>{topLabel} · <bdi>{r.product.maxTopLoadKg===undefined?tr(...REVIEW_STATES.unverified):limitText(r.product.maxTopLoadKg)}</bdi></span>}
            {simulated&&evaluated[i].product.maxTopLoadKg!==undefined&&<span>{adjustedName} · <bdi>{fmt(fromKilograms(evaluated[i].product.maxTopLoadKg!,u.weightUnit),6)} {u.weightUnit}</bdi></span>}
            {!!n&&<><span>{t.shareCount} <strong>{pct(n/load.plan.metrics.loadedCount)}</strong></span>
              <span className={css.track}><i style={{width:pctBar(n/load.plan.metrics.loadedCount)}}/></span></>}
            {best.left[i]>0&&<span data-alert={r.required}>{t.left} {best.left[i]} · {m3(best.left[i]*boxVolume(evaluated[i].product))}</span>}</div>;
        })}
      </div>
      <OrderReview key={goal+"-"+choice+"-"+index} plan={load.plan} products={load.products} index={index}
        onDraft={noop} locked lockedReason={t.readOnly} canExport exportFleet={exportAll} optimize={()=>control.current?.scrollIntoView({block:"start"})} onApply={()=>false}/>
    </div>}
  </section>;
}
