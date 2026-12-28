"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Trash2, X } from "lucide-react";
import { offlineCopy } from "../lib/packing/offline-copy";
import { useLanguage } from "./language";

const namespace="cargofit-workbench-v1";
const key="/__workbench-active";
// Dedicated worker entry points are separate clients. Keeping their scope
// narrowly bounded lets a cold, disconnected worker load its split chunks.
const scopes=["/app","/_next/static/"];
async function ours(scope:string){
  const reg=await navigator.serviceWorker.getRegistration(scope);
  if(reg?.scope===new URL(scope,location.href).href && reg.active?.scriptURL===new URL("/workbench-sw.js",location.href).href)return reg;
}
type Snapshot={version:string;name:string;count:number};
type RecordEntry=[string,string,number];
const versionTag=()=>document.querySelector<HTMLMetaElement>('meta[name="cargofit-offline"]')?.content ?? "";
const supported=()=>/^[a-f0-9]{64}$/.test(versionTag()) && window.isSecureContext && "serviceWorker" in navigator &&
  "locks" in navigator && "caches" in window && "DecompressionStream" in window;

async function readSnapshot():Promise<Snapshot|null> {
  const state=await caches.match(key,{cacheName:namespace});
  if(!state)return null;
  const info:Snapshot=await state.json();
  if(!info.name.startsWith(namespace+"-") || !await caches.has(info.name))return null;
  const cache=await caches.open(info.name);
  if (!(await Promise.all(scopes.map(ours))).every(Boolean) ||
    (await cache.keys()).length!==info.count || !await cache.match("/app")) return null;
  return info;
}
async function prune(except?:string){
  for(const name of await caches.keys()) if(name.startsWith(namespace+"-") && name!==except) await caches.delete(name);
}
async function remove(){
  await caches.delete(namespace);
  await prune();
  for(const scope of scopes) await (await ours(scope))?.unregister();
}
async function install(signal:AbortSignal,onProgress:(n:number)=>void){
  const version=versionTag();
  const response=await fetch("/_next/static/offline/"+version+".bin",{signal,credentials:"omit",redirect:"error",cache:"no-store"});
  if(!response.ok) throw Error("Missing package");
  const data=await response.arrayBuffer();
  const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",data));
  if(Array.from(hash,b=>b.toString(16).padStart(2,"0")).join("")!==version) throw Error("Package changed");
  signal.throwIfAborted();
  const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"));
  const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
  let offset=bytes.indexOf(10)+1;
  const {index,headers}:{index:RecordEntry[];headers:Record<string,string>}=JSON.parse(new TextDecoder().decode(bytes.subarray(0,offset-1)));
  if(index[0][0]!=="/app" || !headers["Content-Security-Policy"]) throw Error("Invalid app");
  const name=namespace+"-"+crypto.randomUUID();
  const next=await caches.open(name);
  try{
    for(let i=0;i<index.length;){
      signal.throwIfAborted();
      const writes:Promise<void>[]=[];
      for(let batch=0;batch<8&&i<index.length;batch++,i++){
        const [url,type,size]=index[i];
        const part=bytes.subarray(offset,offset+size);
        offset+=size;
        const body=i===0?new TextDecoder().decode(part).replace("<head>",'<head><meta name="cargofit-offline" content="'+version+'"/><meta name="cargofit-saved" content="1"/>'):part;
        writes.push(next.put(url,new Response(body,{headers:{...headers,"Content-Type":type}})));
      }
      await Promise.all(writes);
      onProgress(Math.floor(99*i/index.length));
    }
    if(offset!==bytes.length || (await next.keys()).length!==index.length) throw Error("Incomplete cache");
    signal.throwIfAborted();
    const workers=await Promise.all(scopes.map(scope=>navigator.serviceWorker.register("/workbench-sw.js",{scope,updateViaCache:"none"})));
    const active=()=>workers.every(worker=>worker.active?.state==="activated");
    for(let n=0;n<150 && !active();n++){
      signal.throwIfAborted();
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    if(!active()) throw Error("Inactive worker");
    const pointer=await caches.open(namespace);
    signal.throwIfAborted();
    // Commit only after every asset, the HTML and the worker are ready.
    await pointer.put(key,new Response(JSON.stringify({version,name,count:index.length})));
  }catch(error){
    await caches.delete(name);
    throw error;
  }
  await prune(name).catch(()=>{});
}

export default function WorkspaceOffline(){
  const t=offlineCopy[useLanguage()];
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
  const [error,setError]=useState(false);
  const [progress,setProgress]=useState<number|null>(null);
  const [online,setOnline]=useState(navigator.onLine);
  const controller=useRef<AbortController|null>(null);
  const canSave=supported();
  useEffect(()=>{
    if(!canSave)return;
    const refresh=()=>{
      setOnline(navigator.onLine);
      readSnapshot().then(setSnapshot).catch(()=>setError(true));
    };
    refresh();
    window.addEventListener("online",refresh);
    window.addEventListener("offline",refresh);
    window.addEventListener("focus",refresh);
    return ()=>{
      window.removeEventListener("online",refresh);
      window.removeEventListener("offline",refresh);
      window.removeEventListener("focus",refresh);
    };
  },[canSave]);
  async function change(clear:boolean){
    if(controller.current)return;
    const action=new AbortController();
    controller.current=action;
    setProgress(0);
    setError(false);
    try{
      await navigator.locks.request(namespace,{signal:action.signal},()=>clear?remove():install(action.signal,setProgress));
      setSnapshot(await readSnapshot());
    }catch{
      if(!action.signal.aborted)setError(true);
    }finally{controller.current=null;setProgress(null);}
  }
  const latest=snapshot?.version===versionTag();
  const cached=document.querySelector('meta[name="cargofit-saved"]')!==null;
  return <div className="workspace-file-group" data-offline="" role="group" aria-label={t.title}>
    <strong>{t.title}</strong>
    <p role="status">{!canSave?t.unsupported:error?t.failed:progress!==null?t.working+(progress?" · "+progress+"%":""):
      snapshot?(latest?(cached?t.using:t.ready):t.available)+" · "+snapshot.version.slice(0,8):online?t.help:t.online}</p>
    {canSave && (progress!==null?
      <button type="button" className="workspace-file-action" onClick={()=>controller.current?.abort()}><X size={16}/>{t.cancel}</button>:
      <>
        {(!latest||error)&&online&&<button type="button" className="workspace-file-action" onClick={()=>void change(false)}><Download size={16}/>{error?t.retry:snapshot?t.update:t.save}</button>}
        {snapshot&&<button type="button" className="workspace-file-action" onClick={()=>void change(true)}><Trash2 size={16}/>{t.remove}</button>}
      </>)}
    {(snapshot||error)&&<p>{t.help}</p>}
  </div>;
}
