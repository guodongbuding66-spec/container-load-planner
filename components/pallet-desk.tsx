"use client";
import RotationAxes from "./rotation-axes";
import {rotationCopy} from "../lib/packing/rotation-copy";
import {angleKey,hasPose,poseLabel,type SpinAxis} from "../lib/packing/rotation-math";
import {rotationLimit} from "../lib/packing/studio-geometry";
import {useEffect,useMemo,useRef,useState,type KeyboardEvent} from "react";
import {Boxes,Crosshair,Maximize,Redo2,Undo2,X} from "lucide-react";
import {studioCopy} from "../lib/packing/studio-copy";
import {getLanguageMeta} from "../lib/packing/translate-ui";
import {palletDeskCopy} from "../lib/packing/studio-pallet-copy";
import {alignCartons,deckSpace,localCartons,putCartons,turnCartons,type Carton} from "../lib/packing/studio-pallet";
import {normalizedYaw,referenceYaw,snapYaw} from "../lib/packing/studio-rotation";
import {cargoShapeOf} from "../lib/packing/cargo-shape";
import {axes,bounds,landmarkDelta,origin,point,restingDelta,snapDrag,translated,validPlacement,type Axis,type SnapKind,type SnapSettings} from "../lib/packing/studio-geometry";
import {replaceItems} from "../lib/packing/studio-actions";
import type {StudioItem,StudioPoint,StudioPreview} from "../lib/packing/studio-types";
import type {PackingResult,PlacedPallet,PlacedBox,ProductInput} from "../lib/packing/types";
import {catalogName,useLanguage} from "./language";
import {WorkbenchMeasureInput,useDisplayMeasures} from "./workbench-units";
import {NumericInput} from "./numeric-input";
import StudioViewport from "./studio-viewport";
import css from "./placement-studio.module.css";

type Props={
  deck:PlacedPallet;boxes:PlacedBox[];stock?:Carton[];plan?:PackingResult;products:ProductInput[];
  headroom:number;initialGap?:number;copyCount?:number;
  onApply:(rows:Carton[],inset:number,copy:boolean)=>void;onClose:()=>void;
};
const keyOf=(b:Carton)=>b.id;
const defaults:SnapSettings={view:"iso",mode:"2.5D",lock:"all",grid:10,radius:10,features:["face","vertex","grid"],base:"nearest"};
const features:SnapKind[]=["vertex","edge","mid","face","curve","hole","center","grid"];
export default function PalletDesk({deck,boxes,stock,plan,products,headroom,initialGap=0,copyCount=0,onApply,onClose}:Props){
  const lang=useLanguage(),t=studioCopy(lang),l=palletDeskCopy(lang),m=useDisplayMeasures();
  const numberLocale=getLanguageMeta(lang).htmlLang;
  const root=useRef<HTMLDialogElement>(null);
  const {size,inset}=deckSpace(deck,plan,headroom);
  const [initial]=useState(()=>localCartons(deck,boxes,inset));
  const [history,setHistory]=useState<{past:Carton[][];rows:Carton[];future:Carton[][]}>({past:[],rows:initial,future:[]});
  const {past,rows,future}=history;
  const [ids,setIds]=useState<string[]>([]),[multi,setMulti]=useState(false);
  const [settings,setSettings]=useState<SnapSettings>(defaults),[reset,setReset]=useState(0);
  const {view,grid}=settings;
  const [gap,setGap]=useState(initialGap),[snap,setSnap]=useState(true);
  const [spinAxis,setSpinAxis]=useState<SpinAxis>("z"),rxText=rotationCopy(lang);
  const [degree,setDegree]=useState<number|null>(null),[increment,setIncrement]=useState(15);
  const [capture,setCapture]=useState<{from?:StudioPoint;angle:boolean}>();
  const [feature,setFeature]=useState<SnapKind>();
  const snapPanel=useRef<HTMLElement>(null),yawPanel=useRef<HTMLElement>(null);
  const [level,setLevel]=useState<number|null>(null),[step,setStep]=useState(10);
  const [held,setHeld]=useState(""),[sku,setSku]=useState(""),[quantity,setQuantity]=useState(1),[copy,setCopy]=useState(false);
  const [error,setError]=useState(""),[exiting,setExiting]=useState(false);
  const [dock,setDock]=useState<"inventory"|"settings"|null>(null);
  const [preview,setPreview]=useState<StudioPreview|null>(null);
  const [typed,setTyped]=useState<StudioPoint|null>(null);
  const shapes=useMemo(()=>new Map(products.filter(p=>p.solidModel||cargoShapeOf(p)!=="box"||p.protectionGap).map(p=>[p.id,p])),[products]);
  const rules={size,shapes,gap,guard:true,obstacles:[]};
  const selected=new Set(ids);
  const moving=rows.filter(b=>selected.has(b.id)),others=rows.filter(b=>!selected.has(b.id));
  const movable=!!moving.length&&!moving.some(b=>b.locked);
  const rotationSource=moving[0],yaw=rotationSource?.[angleKey[spinAxis]]??0;
  const limit=rotationLimit(moving,products);
  const group=bounds(moving),pos=typed??point(k=>group[k]);
  const layers=[...new Set(rows.map(b=>Math.round(b.z*1e6)/1e6))].sort((a,b)=>a-b);
  const cut=level!==null&&layers.includes(level)?level:null;
  const shown=rows.filter(b=>cut===null||b.z<=cut+1e-6);
  const current=shown.filter(b=>cut===null||Math.abs(b.z-cut)<1e-6);
  // Keep the physical reference frame fixed for this draft, just like the carton snapshot.
  const [base]=useState<StudioItem>(()=>({...deck,kind:"pallet",x:-inset,y:-inset,z:-deck.dz,
    dx:size.x+2*inset,dy:size.y+2*inset,yawDeg:undefined,unrotated:undefined,orientation:"LWH",quarterTurns:0,locked:true,staged:false,
    enclosureHeight:undefined,measuredEnvelope:undefined}));
  const pending=useMemo(()=>{
    const inside=new Set(rows.map(keyOf));
    const groups=new Map<string,Carton[]>();
    for(const b of [...initial,...(stock??[])]){
      if(inside.has(b.id))continue;
      if(!groups.has(b.productId))groups.set(b.productId,[]);
      groups.get(b.productId)!.push(b);
    }
    return groups;
  },[rows,initial,stock]);
  const available=pending.get(sku)??pending.values().next().value??[];
  const load=rows.reduce((n,b)=>n+b.weight,0),height=bounds(rows);
  const missing=!stock&&pending.size>0;
  const dirty=rows!==initial;
  const committed=rows.length>0&&!missing;
  useEffect(()=>{
    const dialog=root.current!,old=document.body.style.overflow;
    document.body.style.overflow="hidden";dialog.showModal();
    return ()=>{dialog.close();document.body.style.overflow=old;};
  },[]);
  function cancelCapture(){setCapture(undefined);setFeature(undefined);}
  function pick(next:string[]){cancelCapture();setDegree(null);setHeld("");setQuantity(1);setIds(next);setTyped(null);setError("");setPreview(null);}
  function select(id:string|null,additive:boolean){
    if(id===deck.id||!id){pick([]);return;}
    pick(additive||multi?selected.has(id)?ids.filter(k=>k!==id):[...ids,id]:[id]);
  }
  function close(){if(dirty)setExiting(true);else onClose();}
  function commit(next:Carton[],keys:string[]){
    setHistory({past:[...past.slice(-29),rows],rows:next,future:[]});
    if(cut!==null&&next.some(b=>keys.includes(b.id)&&Math.abs(b.z-cut)>1e-6))setLevel(null);
    pick(keys);
  }
  function travel(redo=false){
    const next=redo?future[0]:past.at(-1);
    if(!next)return;
    setHistory(redo?{past:[...past,rows],rows:next,future:future.slice(1)}:{past:past.slice(0,-1),rows:next,future:[rows,...future]});
    setLevel(null);pick([]);
  }
  function report(e:unknown){
    const code=e instanceof Error?e.message:"";
    setError(code==="locked"?t.locked:code==="capacity"?t.capacity:code==="orientation"?t.orientationBlocked:
      code==="stock"?t.short:code==="pallet"||code==="invalid"?l.bounds:t.validate);
    setTyped(null);setDock(null);
  }
  function ready(){
    const bad=root.current?.querySelector<HTMLInputElement>('input[aria-invalid="true"]');
    if(!bad)return true;
    setDock(bad.closest("aside")?.classList.contains(css.left)?"inventory":"settings");bad.focus();return false;
  }
  function change(next:StudioItem[]){
    if(!movable||!ready())return;
    if(!validPlacement(next,others,rules)){report(Error("invalid"));return;}
    commit(replaceItems(rows,next) as Carton[],ids);
  }
  function move(delta:StudioPoint){change(translated(moving,delta,false));}
  function turnTo(target:number,reset=false){
    if(!movable||!ready())return;
    const delta=normalizedYaw(target)-yaw;
    if(!reset&&!delta){setDegree(null);return;}
    if(!reset&&spinAxis!=="z"&&limit){setDegree(null);setError(rxText[limit]);return;}
    try{change(turnCartons(moving,target,products,rules,spinAxis,reset));}catch(e){report(e);}
  }
  function spin(){try{change(turnCartons(moving,-90,products,rules));}catch(e){report(e);}}
  function editSettings(patch:Partial<SnapSettings>){
    cancelCapture();
    setSettings(s=>({...s,...patch}));
    if(patch.features||patch.mode)setSnap(true);
  }
  function showOptions(panel:"snap"|"yaw"){
    if(window.matchMedia("(max-width:960px)").matches)setDock("settings");
    requestAnimationFrame(()=>(panel==="snap"?snapPanel:yawPanel).current?.scrollIntoView({block:"start"}));
  }
  function startCapture(angle=false){
    if(capture?.angle===angle){cancelCapture();return;}
    if(!movable||!ready())return;
    setError("");setFeature(undefined);setSnap(true);setCapture({angle});setDock(null);
  }
  function pairPoint(at:StudioPoint,kind:SnapKind){
    if(!capture)return;
    if(!capture.from){setCapture({...capture,from:at});setFeature(kind);return;}
    cancelCapture();
    try{
      if(capture.angle)turnTo(referenceYaw(capture.from,at,spinAxis));
      else move(landmarkDelta(capture.from,at,settings));
    }catch(e){report(e);}
  }
  function add(){
    if(!ready())return;
    try{
      if(!held&&quantity>available.length)throw Error("stock");
      const batch=held&&available.some(b=>b.id===held)?available.filter(b=>b.id===held):available.slice(0,quantity);
      const next=putCartons(rows,batch,products,rules,deck.maxLoad);
      commit(next,batch.map(keyOf));setLevel(null);setQuantity(1);setHeld("");setDock(null);
    }catch(e){report(e);}
  }
  function drag(id:string,d:StudioPoint,phase:"move"|"end"|"cancel",hit:StudioPoint){
    if(phase==="cancel"){setFeature(undefined);setPreview(null);return;}
    if(id===deck.id||!selected.has(id)||!movable)return;
    const result=snapDrag(moving,others,d,hit,rules,snap?settings:{...settings,features:[]});
    const next=translated(moving,result.delta,false);
    if(phase==="move"){
      setFeature(result.kind);setPreview({...result,ids,valid:validPlacement(next,others,rules)});
    }else{setFeature(undefined);setPreview(null);change(next);}
  }
  function apply(){
    if(!ready()||!committed)return;
    if(!validPlacement(rows,[],rules)){report(Error("invalid"));return;}
    try{onApply(rows,inset,copy);}catch(e){report(e);}
  }
  function shortcuts(e:KeyboardEvent){
    e.stopPropagation();
    if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||exiting)return;
    const k=e.key.toLowerCase();
    if((e.ctrlKey||e.metaKey)&&(k==="z"||k==="y")){e.preventDefault();travel(k==="y"||e.shiftKey);return;}
    if(k==="s"){cancelCapture();setSnap(v=>!v);return;}
    if(!movable||capture)return;
    if(k==="["||k==="]"){e.preventDefault();turnTo(yaw+(k==="]"?increment:-increment));}
    if(k==="r")spin();
    if(k==="delete")commit(others,[]);
    const vector:Record<string,[Axis,number]>={arrowleft:["x",-1],arrowright:["x",1],arrowup:["y",1],arrowdown:["y",-1],pageup:["z",1],pagedown:["z",-1]};
    if(vector[k]){e.preventDefault();const [axis,sign]=vector[k];move({...origin,[axis]:step*sign*(e.shiftKey?10:1)});}
  }
  function field(label:string,n:number,set:(v:number)=>void,min=0){
    return <label key={label} className={css.field}>{label}<WorkbenchMeasureInput unit="mm" ariaLabel={label} value={n} min={min} canonicalPrecision={6} onValueChange={set} showError/></label>;
  }
  const weight=m.weight(load)+" / "+m.weight(deck.maxLoad)+" "+m.weightUnit;
  return <dialog ref={root} className={css.studio+" "+css.desk} aria-label={l.edit} data-testid="pallet-desk"
    onKeyDown={shortcuts} onCancel={e=>{e.preventDefault();e.stopPropagation();if(exiting)setExiting(false);else if(capture)cancelCapture();else if(dock)setDock(null);else close();}}>
    <header className={css.header}>
      <div className={css.heading}><h2>{l.edit}</h2><span>{catalogName(deck)} · <bdi>{m.dimensions(size.x,size.y)}</bdi></span></div>
      <div className={css.total}><strong>× {rows.length}</strong><bdi>{weight}</bdi><span>{t.height} <bdi>{m.length(height.z+height.dz)} / {m.length(size.z)} {m.lengthUnit}</bdi></span></div>
      <div className={css.headerTools}>
        <button type="button" data-testid="desk-cancel" onClick={close}>{t.cancel}</button>
        <button type="button" data-testid="desk-apply" className={css.primary} onClick={apply} disabled={!committed}>{l.save}</button>
      </div>
    </header>
    <div className={css.tools}>
      <div className={css.mobileTools}><button type="button" data-testid="desk-inventory" onClick={()=>setDock("inventory")}><Boxes/>{t.inventory}</button>
        <button type="button" data-testid="desk-settings" onClick={()=>setDock("settings")}><Crosshair/>{t.work}</button></div>
      <button type="button" data-testid="desk-undo" disabled={!past.length} onClick={()=>travel()}><Undo2/>{t.undo}</button>
      <button type="button" data-testid="desk-redo" disabled={!future.length} onClick={()=>travel(true)}><Redo2/>{t.redo}</button>
      <button type="button" data-testid="desk-multi" aria-pressed={multi} onClick={()=>setMulti(!multi)}>{t.multiple}</button>
      <button type="button" data-testid="desk-snap" aria-pressed={snap} onClick={()=>{cancelCapture();setSnap(!snap);}}>{t.snap}</button>
      <button type="button" data-testid="desk-snap-options" onClick={()=>showOptions("snap")}><Crosshair/>{settings.mode}</button>
      <button type="button" data-testid="desk-pair" aria-pressed={!!capture&&!capture.angle} disabled={!movable||!settings.features.some(k=>k!=="grid")} onClick={()=>startCapture()}>{t.pairSnap}</button>
      <button type="button" data-testid="desk-yaw-options" onClick={()=>showOptions("yaw")}>{rxText.xyz}{movable&&<bdi>{yaw}°</bdi>}</button>
      <button type="button" data-testid="desk-rotate" disabled={!movable} onClick={spin}>{t.rotate}</button>
      <button type="button" data-testid="desk-remove" disabled={!movable} onClick={()=>commit(others,[])}>{l.off}</button>
      <button type="button" data-testid="desk-clear" disabled={!rows.length||rows.some(b=>b.locked)} onClick={()=>commit([],[])}>{l.clear}</button>
      <button type="button" data-testid="desk-reset" disabled={!dirty} onClick={()=>{commit(initial,[]);setLevel(null);}}>{t.reset}</button>
    </div>
    <div className={css.layout} data-panel={dock??""}>
      {dock&&<button type="button" className={css.shade} aria-label={t.cancel} onClick={()=>setDock(null)}/>}
      <aside className={css.left}>
        <div className={css.panelHead}><strong>{l.pool} · {initial.length+(stock?.length??0)-rows.length}</strong><button type="button" aria-label={t.cancel} onClick={()=>setDock(null)}><X/></button></div>
        {available.length>0&&<>
          <label className={css.field}>SKU<select data-testid="desk-pool" value={available[0].productId} onChange={e=>{setSku(e.target.value);setHeld("");setQuantity(1);}}>
            {[...pending].map(([id,list])=><option key={id} value={id}>{list[0].sku} × {list.length} · {m.dimensions(list[0].dx,list[0].dy,list[0].dz)}</option>)}
          </select></label>
          {available.length>1&&available.length<=1000&&<label className={css.field}>ID
            <select data-testid="desk-carton" value={held} onChange={e=>{setHeld(e.target.value);setQuantity(1);}}>
              <option value="">{t.all}</option>
              {available.map(b=><option key={b.id} value={b.id}>{b.id}{b.setCode?" · "+b.setCode+" #"+b.setNumber:""}</option>)}
            </select>
          </label>}
          <div className={css.pair}>
            <label className={css.field} data-testid="desk-qty">{t.quantity}<NumericInput ariaLabel={t.quantity} numberLocale={numberLocale} value={quantity} onValueChange={setQuantity} min={1} max={Math.min(100,available.length)} disabled={!!held} integer showError/></label>
            <button type="button" className={css.primary} data-testid="desk-add" onClick={add}>{l.take}</button>
          </div>
        </>}
        <div className={css.row}>
          <label className={css.field}>{t.height} · Z
            <select data-testid="desk-layer" value={cut??""} onChange={e=>{setLevel(e.target.value===""?null:Number(e.target.value));pick([]);}}>
              <option value="">{t.all}</option>{layers.map((z,i)=><option key={z} value={z}>{i+1} · {m.length(z)} {m.lengthUnit}</option>)}
            </select>
          </label>
          <button type="button" data-testid="desk-whole-layer" disabled={!current.length} onClick={()=>{pick(current.map(keyOf));setDock(null);}}>{cut===null?t.all:l.layer}</button>
        </div>
        <div className={css.stock} data-testid="desk-list">
          {current.map(b=><button key={b.id} type="button" data-item={b.id} aria-pressed={selected.has(b.id)} onClick={e=>{select(b.id,e.ctrlKey||e.metaKey||e.shiftKey);if(!multi)setDock(null);}}>
            <i style={{background:b.color}}/><span><b>{b.sku} · {b.id}</b>
              {b.setCode&&<small>{b.setCode} · #{b.setNumber}</small>}<small dir="ltr">{axes.map(k=>k.toUpperCase()+" "+m.length(b[k])).join(" · ")} {m.lengthUnit}{hasPose(b)?" · "+poseLabel(b):""}</small></span>
            {b.locked?"🔒":selected.has(b.id)?"✓":""}
          </button>)}
        </div>
        {copyCount>0&&<label className={css.copy}><input type="checkbox" checked={copy} onChange={e=>setCopy(e.target.checked)} data-testid="desk-copy"/>{l.copy} × {copyCount}</label>}
      </aside>
      <section className={css.canvas}>
        <div className={css.views}>
          <div className={css.pill}>{(["iso","xy","xz","yz"]as const).map(k=><button type="button" key={k} data-testid={"desk-"+k} aria-pressed={view===k} onClick={()=>editSettings({view:k})}>{k==="yz"?"Y–Z":t[k]}</button>)}</div>
          <button type="button" aria-label={t.fit} onClick={()=>setReset(n=>n+1)}><Maximize/></button>
        </div>
        <div className={css.frame}>
          <StudioViewport items={[base,...shown]} size={{...size,z:height.z+height.dz||size.z}}
            selected={ids} view={view} shapes={shapes} grid={snap&&settings.features.includes("grid")?grid:0} resetKey={reset} focusKey={0}
            lock={settings.lock} stackOnFace={snap&&settings.mode==="3D"&&settings.features.includes("face")}
            capture={capture?{...capture,settings,onPoint:pairPoint}:undefined}
            preview={preview} onSelect={select} onDrag={drag}/>
          {capture&&<div role="status" className={css.notice} data-testid="desk-capture">
            <Crosshair/><span>{capture.from?"2 / 2":"1 / 2"} · {capture.angle?t.yawHint:capture.from?t.pickTarget:t.pickBase}</span>
            <button type="button" data-testid="desk-capture-cancel" onClick={cancelCapture} aria-label={t.cancel}><X/></button>
          </div>}
          {!capture&&(error||preview?.valid===false||missing)&&<div role="status" className={css.notice} data-error={!!error||preview?.valid===false}>
            {preview?.valid===false?l.bounds:error||l.reserved}
            {error&&<button type="button" aria-label={t.cancel} onClick={()=>setError("")}><X/></button>}
          </div>}
        </div>
        <div className={css.status}><strong>{t.select} · {ids.length}</strong>
          {feature&&<strong>{t[feature]}</strong>}
          {moving.length>0&&<bdi data-testid="desk-current-yaw">{yaw}°</bdi>}
          <bdi dir="ltr">{axes.map(k=>k.toUpperCase()+" "+m.length(group[k]+(preview?.delta[k]??0))).join("   ")} {m.lengthUnit}</bdi>
        </div>
        <small className={css.hint}>{t.hint}</small>
      </section>
      <aside className={css.right}>
        <div className={css.panelHead}><strong>{moving.length?moving[0].sku+" × "+ids.length:t.choose}</strong><button type="button" aria-label={t.cancel} onClick={()=>setDock(null)}><X/></button></div>
        <section ref={yawPanel} className={css.yaw} aria-label={rxText.xyz}>
              <RotationAxes lang={lang} scope="desk" axis={spinAxis} item={rotationSource} limit={limit}
                disabled={!movable} select={k=>{setSpinAxis(k);setDegree(null);setCapture(undefined);}}
                reset={()=>turnTo(0,true)}/>
          <div className={css.pair}>
            <label className={css.field} data-testid="desk-yaw-angle" onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();turnTo(degree??yaw);}}}>
              <span>{spinAxis.toUpperCase()} · {rxText.angle}</span>
              <NumericInput key={spinAxis} ariaLabel={spinAxis.toUpperCase()+" "+rxText.angle} numberLocale={numberLocale} value={degree??yaw} onValueChange={setDegree} min={-360} max={360} precision={9} disabled={!movable} showError/>
            </label>
            <label className={css.field} data-testid="desk-yaw-step">
              <span>{t.yawStep} (°)</span>
              <NumericInput ariaLabel={t.yawStep} numberLocale={numberLocale} value={increment} onValueChange={setIncrement} min={.001} max={180} precision={3} showError/>
            </label>
          </div>
          <div className={css.row}>
            <button type="button" data-testid="desk-yaw-minus" disabled={!movable} onClick={()=>turnTo(yaw-increment)}><bdi dir="ltr">−{increment}°</bdi></button>
            <button type="button" data-testid="desk-yaw-apply" className={css.accent} disabled={!movable} onClick={()=>turnTo(degree??yaw)}>{t.yawApply}</button>
            <button type="button" data-testid="desk-yaw-plus" disabled={!movable} onClick={()=>turnTo(yaw+increment)}><bdi dir="ltr">+{increment}°</bdi></button>
            <button type="button" data-testid="desk-yaw-reset" disabled={!movable} onClick={()=>turnTo(0)}>0°</button>
          </div>
          <div className={css.pair}>
            <button type="button" data-testid="desk-yaw-snap" disabled={!movable} onClick={()=>turnTo(snapYaw(degree??yaw,increment))}>{t.yawSnap}</button>
            <button type="button" data-testid="desk-yaw-line" disabled={!movable||!settings.features.length} aria-pressed={!!capture?.angle} onClick={()=>startCapture(true)}><Crosshair/>{t.yawLine}</button>
          </div>
        </section>
        <div className={css.pair}>
          {field(t.grid,grid,n=>editSettings({grid:n}),.001)}
          {field(initialGap>0?t.gap+" (≥ "+m.length(initialGap)+" "+m.lengthUnit+")":t.gap,gap,setGap,initialGap)}
        </div>
        <h3>{t.absolute}</h3>
        <div className={css.triplet} data-testid="desk-position" dir="ltr" onKeyDown={e=>{if(e.key==="Enter")move(point(k=>pos[k]-group[k]));}}>
          {axes.map(k=>field(k.toUpperCase(),pos[k],n=>setTyped({...pos,[k]:n})))}
        </div>
        <button type="button" className={css.accent} data-testid="desk-move" disabled={!movable} onClick={()=>move(point(k=>pos[k]-group[k]))}>{t.move}</button>
        {field(t.step,step,setStep,.001)}
        <div className={css.nudge} dir="ltr">{axes.flatMap(k=>[-1,1].map(sign=>
          <button key={k+sign} type="button" data-testid={"desk-nudge-"+k+sign} disabled={!movable} onClick={()=>move({...origin,[k]:sign*step})}>{sign===1?"+":"−"}{k.toUpperCase()}</button>))}</div>
        <h3>{t.align}</h3>
        {(["x","y"]as const).map(k=><div key={k} className={css.row} dir="ltr"><b>{k.toUpperCase()}</b>{([t.min,t.center,t.max]).map((name,i)=>
          <button key={i} type="button" data-testid={"desk-align-"+k+i} disabled={!movable} onClick={()=>change(alignCartons(moving,k,i/2,rules))}>{name}</button>)}</div>)}
        <div className={css.pair}>
          <button type="button" data-testid="desk-up" disabled={!movable} onClick={()=>move({...origin,z:height.z+height.dz-group.z})}>{l.top}</button>
          <button type="button" data-testid="desk-drop" disabled={!movable} onClick={()=>move(restingDelta(moving,others,rules))}>{t.drop}</button>
        </div>
        <button type="button" data-testid="desk-swap" disabled={!movable||moving.length!==2} onClick={()=>change(moving.map((b,i)=>({...b,...point(k=>moving[1-i][k])})))}>{l.swap}</button>
        <section ref={snapPanel} className={css.deskSnap} aria-label={t.snap}>
          <h3>{t.snap}</h3>
          <div className={css.pill}>{(["2D","2.5D","3D"]as const).map(mode=>
            <button type="button" key={mode} data-testid={"desk-mode-"+mode} aria-pressed={settings.mode===mode} onClick={()=>editSettings({mode})}>{mode}</button>)}</div>
          <small>{settings.mode==="2D"?t.snap2:settings.mode==="3D"?t.snap3:t.snap25}</small>
          <div className={css.pair}>{features.map(k=>
            <button type="button" data-testid={"desk-feature-"+k} key={k} aria-pressed={settings.features.includes(k)}
              onClick={()=>editSettings({features:settings.features.includes(k)?settings.features.filter(f=>f!==k):[...settings.features,k]})}>{t[k]}</button>)}</div>
          <button type="button" data-testid="desk-pair-settings" className={css.accent} aria-pressed={!!capture&&!capture.angle}
            disabled={!movable||!settings.features.some(k=>k!=="grid")} onClick={()=>startCapture()}>{t.pairSnap}</button>
          <h3>{t.axis}</h3>
          <div className={css.pill}>{(["all","x","y","z"]as const).map(lock=>
            <button type="button" key={lock} data-testid={"desk-axis-"+lock} aria-pressed={settings.lock===lock} onClick={()=>editSettings({lock})}>{lock==="all"?t.all:lock.toUpperCase()}</button>)}</div>
          <h3>{t.hitPoint}</h3>
          <div className={css.pill}>{(["nearest","min","center","max"]as const).map(base=>
            <button type="button" key={base} data-testid={"desk-base-"+base} aria-pressed={settings.base===base} onClick={()=>editSettings({base})}>{t[base]}</button>)}</div>
          {field(t.radius,settings.radius,radius=>editSettings({radius}))}
          <button type="button" data-testid="desk-defaults" onClick={()=>editSettings({...defaults,view})}>{t.defaults}</button>
        </section>
        <small>{t.draft}</small>
      </aside>
    </div>
    {exiting&&<div className={css.exit} role="alertdialog" aria-label={t.exit}><div className={css.confirm}>{t.exit}
      <div className={css.row}><button type="button" onClick={()=>setExiting(false)}>{t.cancel}</button>
        <button type="button" data-testid="desk-discard" onClick={onClose}>{t.confirmAction}</button></div>
    </div></div>}
  </dialog>;
}
