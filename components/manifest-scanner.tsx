"use client";
import {useEffect,useRef,useState} from "react";
import {type Dispatch,type ScanLog,checkedCartons,moveCode,newLog,nextMove,mergeLogs,readLog,routeStops,scanMove,undoMove} from "../lib/packing/manifest-dispatch";
import {orderKey} from "../lib/packing/manifest-feedback";
import {manifestCopy} from "../lib/packing/manifest-copy";
import {operationsCopy} from "../lib/packing/operations-copy";
import {toCsvCell} from "../lib/packing/csv";
import {LocalFilePicker} from "./local-file-picker";
import {useLanguage} from "./language";
import css from "./manifest-operations.module.css";

export type Download=(filename:string,content:BlobPart,type:string)=>void;
export function downloadTable(download:Download,name:string,rows:(string|number)[][]){
  download(name+".csv","\uFEFF"+rows.map(row=>row.map(toCsvCell).join(",")).join("\r\n"),"text/csv;charset=utf-8");
}

type Detector = new(options:{formats:string[]})=>{detect:(v:HTMLVideoElement)=>Promise<{rawValue:string}[]>};
function Camera({onCode,onFail}:{onCode:(value:string)=>void;onFail:()=>void}){
  const video=useRef<HTMLVideoElement>(null);
  useEffect(()=>{
    let stopped=false,stream:MediaStream|undefined,timer:ReturnType<typeof setTimeout>|undefined;
    const release=()=>stream?.getTracks().forEach(t=>t.stop());
    async function open(){
      const Reader=(window as Window & {BarcodeDetector?:Detector}).BarcodeDetector;
      if(!navigator.mediaDevices?.getUserMedia)throw Error("camera");
      const detector=Reader?new Reader({formats:["qr_code"]}):undefined;
      const canvas=document.createElement("canvas");
      const context=canvas.getContext("2d",{willReadFrequently:true});
      async function decode(el:HTMLVideoElement){
        if(detector)try{return (await detector.detect(el))[0]?.rawValue;}catch{/* Decode locally below. */}
        if(!context||!el.videoWidth||!el.videoHeight)return;
        const scale=Math.min(1,960/Math.max(el.videoWidth,el.videoHeight));
        canvas.width=Math.round(el.videoWidth*scale);canvas.height=Math.round(el.videoHeight*scale);
        context.drawImage(el,0,0,canvas.width,canvas.height);
        const pixels=context.getImageData(0,0,canvas.width,canvas.height);
        const {default:jsQR}=await import("jsqr");
        return jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:"dontInvert"})?.data;
      }
      stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}}});
      if(stopped||!video.current){release();return;}
      const el=video.current;
      el.srcObject=stream;
      await el.play();
      async function frame(){
        if(stopped)return;
        try{
          const code=await decode(el);
          if(stopped)return;
          if(code){release();onCode(code);return;}
          timer=setTimeout(frame,200);
        }catch{release();if(!stopped)onFail();}
      }
      await frame();
    }
    void open().catch(()=>{release();if(!stopped)onFail();});
    return ()=>{stopped=true;clearTimeout(timer);release();};
  },[onCode,onFail]);
  return <video muted playsInline ref={video} className={css.video}/>;
}

function localStorageAvailable(store:string){
  try{return localStorage.getItem(store)!==null;}catch{return false;}
}

function escapeText(value:string){
  return value.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
}
type ScanStatus = "local"|"clear"|"duplicate"|"mismatch"|"undo"|"scanHelp"|"invalid"|"manual"|"conflict";
type ScanNotice = {key:ScanStatus}|{key:"checked";phase:"load"|"unload";step:number;sku:string};

export function Scanner({dispatch,selected,onSelect,download,trip,log,onLog,canStart,identity}:{
  dispatch:Dispatch;selected:number;onSelect:(i:number)=>void;download:Download;trip:string;log?:ScanLog;
  onLog:(s?:ScanLog)=>void;canStart:boolean;identity:string;
}){
  const lang=useLanguage(),c=operationsCopy(lang),t=manifestCopy(lang);
  const [notice,setNotice]=useState<ScanNotice>();
  const [busy,setBusy]=useState(false);
  const [camera,setCamera]=useState(false);
  const [stopOpened,openStop]=useState("");
  const entry=useRef<HTMLInputElement>(null),latest=useRef(log);
  const mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
  const route=dispatch.routes[selected],times=log?.times[selected]??[];
  if(!route)return null;
  const {phase,move}=nextMove(route,times.length),counts=checkedCartons(route,times);
  const stopKey=selected+"/"+move?.stop;
  const awaiting=phase==="unload"&&!!move&&stopOpened!==stopKey;
  const id=orderKey(trip),store="cargofit.manifest.scan.v1."+id;
  const report=(key:ScanStatus)=>setNotice({key});
  const message=!notice?"":notice.key==="checked"
    ?c.checked+" · "+t[notice.phase]+" "+notice.step+" · "+notice.sku
    :c[notice.key];
  const error=notice&&["duplicate","mismatch","conflict","invalid","manual"].includes(notice.key);
  const stopHeading=t.stop+" / "+c.destination;
  async function begin(file?:File){
    setBusy(true);
    try{
      // Link this log to exact positions, delivery order, units and lot, not just a filename.
      const raw=new TextEncoder().encode(JSON.stringify([identity,dispatch.routes]));
      const digest=await crypto.subtle.digest("SHA-256",raw);
      const key=Array.from(new Uint8Array(digest)).join(".");
      if(!mounted.current)return;
      if(file&&file.size>1500000)throw Error("size");
      const incoming=file?readLog(await file.text(),dispatch,id,key):undefined;
      if(!mounted.current)return;
      const saved=localStorage.getItem(store);
      const token=Array.from(crypto.getRandomValues(new Uint8Array(8)),x=>x.toString(16).padStart(2,"0")).join("").toUpperCase();
      const existing=saved!==null?readLog(saved,dispatch,id,key):undefined;
      const record=incoming&&existing?mergeLogs(existing,incoming):incoming??existing??newLog(dispatch,id,key,token);
      if(incoming&&!window.confirm(c.merge+" "+id+" · "+c.checked+" "+record.times.reduce((n,v)=>n+v.length,0)))return;
      if(saved!==localStorage.getItem(store))throw Error("stale");
      if(incoming||!existing)localStorage.setItem(store,JSON.stringify(record));
      openStop("");
      latest.current=record;onLog(record);report("local");
      requestAnimationFrame(()=>entry.current?.focus());
    }catch{report("conflict");}
    finally{setBusy(false);}
  }
  function persist(previous:ScanLog,next?:ScanLog){
    try{
      if(previous.trip!==id||localStorage.getItem(store)!==JSON.stringify(previous))throw Error("stale");
      if(next)localStorage.setItem(store,JSON.stringify(next));else localStorage.removeItem(store);
      latest.current=next;onLog(next);return true;
    }catch{report("conflict");return false;}
  }
  function accept(value:string){
    const current=latest.current;
    if(!current||awaiting)return;
    // A scanner can repeat the same code as the last load and the first
    // unload. Require an explicit hand-off before the first scan at each stop.
    const real=nextMove(route,current.times[selected].length);
    if(real.phase==="unload"&&stopOpened!==selected+"/"+real.move?.stop)return;
    const response=scanMove(dispatch,current,selected,value,new Date().toISOString());
    if(response.error)report(response.error);
    else if(persist(current,response.log)){
      setNotice({key:"checked",phase:response.phase,step:response.move[response.phase],sku:response.move.sku});
    }
    if(entry.current){entry.current.value="";entry.current.focus();}
  }
  async function labels(active:ScanLog){
    setBusy(true);
    try{
      const qr=await import("qrcode");
      const html=['<!doctype html><html lang="'+lang+'" dir="'+(lang==="ar"?"rtl":"ltr")+'"><meta charset="utf-8"><title>'+escapeText(c.labels)+'</title>',
        '<style>body{font:14px system-ui;margin:0}article{break-inside:avoid;display:inline-flex;width:89mm;min-height:40mm;border:1px dashed #888;align-items:center;overflow-wrap:anywhere}img{width:36mm}bdi{font:12px monospace}</style><body>'];
      for(const unit of route.load){
        const code=moveCode(active.id,unit);
        const lines=[active.trip+" · "+t.number+" "+unit.cabinet,unit.sku+" "+unit.part+" × "+unit.cartons,
          t.row+" "+unit.row+" · "+t.stop+" "+unit.stop+" "+unit.destination,t.load+" "+unit.load+" · "+t.unload+" "+unit.unload];
        html.push('<article><img alt="QR" src="'+await qr.toDataURL(code,{scale:5,margin:4})+'"><div>'+lines.map(escapeText).join("<br>")+
          '<br><bdi dir="ltr">'+code+'</bdi></div></article>');
      }
      download(c.labels+"-"+(selected+1)+".html",html.join("")+"</body></html>","text/html;charset=utf-8");
    }catch{report("invalid");}
    finally{setBusy(false);}
  }
  function exportProgress(){
    const header=[c.trip,t.number,t.type,stopHeading,t.row,"SKU",c.partCode,t.cartons,t.load,t.unload,"QR",t.load+" · UTC",t.unload+" · UTC"];
    const rows=dispatch.routes.flatMap((r,i)=>r.load.map(m=>[id,i+1,r.type,m.stop+" "+m.destination,m.row,m.sku,m.part,m.cartons,m.load,m.unload,
      log?moveCode(log.id,m):"",log?.times[i][m.load-1]??"",log?.times[i][r.load.length+m.unload-1]??""]));
    downloadTable(download,c.dispatch,[header,...rows]);
  }
  return <div className={css.stack} data-testid="dispatch">
    <div className={css.row}>
      <label>{t.number}<select value={selected} disabled={busy||camera} data-testid="dispatch-container"
        onChange={e=>{openStop("");onSelect(+e.target.value);setNotice(undefined);if(entry.current)entry.current.value="";}}>
        {dispatch.routes.map((r,i)=><option key={i} value={i}>{i+1} · {r.type.toUpperCase()} · {t.cartons} {r.cartons}{log?" · "+log.times[i].length+"/"+(2*r.load.length):""}</option>)}
      </select></label>
      <strong>{t.cartons} · {t.load} {counts.loaded}/{route.cartons} · {t.unload} {counts.unloaded}/{route.cartons}</strong>
      <button type="button" className="button" disabled={!canStart&&!log} onClick={exportProgress}>{c.dispatch} · CSV</button>
    </div>
    <div className={css.stops}>{routeStops(route).map(([stop,d])=><span key={stop}>
      <strong>{stop?t.stop+" "+stop:t.missing} {Array.from(d.names).join(" / ")}</strong>
      {t.cartons} {d.cartons} · {t.unload} {d.first}–{d.last}
    </span>)}</div>
    {!dispatch.ready&&<strong>{dispatch.missing?t.missing+" ("+t.cartons+") "+dispatch.missing:t.unallocated+" / "+t.review}</strong>}
    {!log?<div className={css.row}>
      <button type="button" className="button primary" data-testid="scan-start" disabled={!id||busy||!canStart||!dispatch.ready} onClick={()=>begin()}>{c.start}</button>
      <label>{c.handover} · {c.receive}
        <LocalFilePicker accept=".json,application/json" data-testid="receive-log" disabled={!id||busy||!canStart||!dispatch.ready}
          onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";if(f)void begin(f);}}/>
      </label>
      <small>{c.confirm} · {c.storage}</small>
      {notice?.key==="conflict"&&localStorageAvailable(store)&&<button type="button" className="button" onClick={()=>{
        if(window.confirm(c.clear+" · "+id+"?"))try{localStorage.removeItem(store);report("clear");}catch{report("conflict");}
      }}>{c.clear}</button>}
    </div>:<>
      <div className={css.row}>
        <button type="button" className="button" data-testid="qr-labels" disabled={busy} onClick={()=>labels(log)}>{busy?t.reading:c.labels}</button>
        <button type="button" className="button" data-testid="handover" onClick={()=>download(c.handover+"-"+log.id+".json",JSON.stringify(log),"application/json")}>{c.handover} · JSON</button>
        <button type="button" className="button" disabled={busy||camera} onClick={()=>{onLog();latest.current=undefined;report("local");}}>{c.pause}</button>
        <button type="button" className="button" disabled={!times.length||camera} onClick={()=>{
          if(window.confirm(c.undo+"?")&&persist(log,undoMove(log,selected))){openStop("");report("undo");}
        }}>{c.undo}</button>
        <button type="button" className="button" disabled={busy||camera} onClick={()=>{
          if(window.confirm(c.clear+" · "+log.trip+"?")&&persist(log))report("clear");
        }}>{c.clear}</button>
      </div>
      {move?<div className={css.scan}>
        <strong>{c.next} · {t[phase]} {move[phase]} / {route.load.length} · {t.stop} {move.stop} {move.destination} · {move.sku} {move.part} × {move.cartons}</strong>
        {awaiting?<div className={css.row}>
          <button type="button" className="button primary" data-testid="begin-unload" onClick={()=>{
            openStop(stopKey);report("scanHelp");requestAnimationFrame(()=>entry.current?.focus());
          }}>{c.beginUnload} · {t.stop} {move.stop} {move.destination}</button>
        </div>:<div className={css.row}>
          <label>{c.scan}<input dir="ltr" autoComplete="off" maxLength={80} disabled={camera} ref={entry} data-testid="scan-input" onKeyDown={e=>{
            if(e.key==="Enter"){e.preventDefault();e.stopPropagation();accept(e.currentTarget.value);}
          }}/></label>
          <button type="button" className="button primary" disabled={camera} onClick={()=>accept(entry.current?.value??"")}>{c.check}</button>
          <button type="button" className="button" aria-pressed={camera} onClick={()=>setCamera(!camera)}>{camera?t.cancel:c.camera}</button>
        </div>}
        {camera&&!awaiting&&<Camera onCode={text=>{setCamera(false);accept(text);}} onFail={()=>{setCamera(false);report("manual");}}/>}
      </div>:<strong data-testid="dispatch-complete">{c.complete} · {t.number} {selected+1}</strong>}
    </>}
    <output role={error?"alert":"status"} className={error?css.warning:undefined} data-testid="scan-status">{message}</output>
    <div className={css.scroll}><table><thead><tr>{[t.load,t.unload,stopHeading,t.row,"SKU",t.cartons,t.load+" · UTC",t.unload+" · UTC"].map(v=><th key={v}>{v}</th>)}</tr></thead>
      <tbody>{route[phase].map(m=><tr key={m.load} aria-current={move===m}>
        <td>{m.load}</td><td>{m.unload}</td><td>{m.stop||"—"} {m.destination}</td><td>{m.row}</td><td>{m.sku} {m.part}</td><td>{m.cartons}</td>
        <td>{times[m.load-1]??"—"}</td><td>{times[route.load.length+m.unload-1]??"—"}</td>
      </tr>)}</tbody></table></div>
  </div>;
}
