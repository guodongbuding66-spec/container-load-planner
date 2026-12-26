"use client";
import RotationAxes from "./rotation-axes";
import {rotationCopy} from "../lib/packing/rotation-copy";
import {angleKey,hasPose,poseLabel,type SpinAxis,hasTilt,poseKey} from "../lib/packing/rotation-math";
import {rotationLimit} from "../lib/packing/studio-geometry";

import {useEffect,useMemo,useRef,useState, type ReactNode} from "react";
import {ArrowLeft, ArrowDownToLine, Box, Boxes, Check, ChevronLeft, ChevronRight, CircleAlert, Crosshair, FileUp, Focus, Grid3X3, Group, Magnet, Maximize, PackagePlus, Redo2, RotateCw, Save, ShieldCheck, Undo2, Ungroup, X} from "lucide-react";
import {defaultSolidModel} from "../lib/packing/solid-model";
import {cargoShapeOf,SHAPE_LABELS,withShapeSupport} from "../lib/packing/cargo-shape";
import {localizedDownloadReplacer} from "../lib/packing/download-labels";
import {decodeLocalizedWorkspace} from "../lib/packing/workspace-labels";
import {getLanguageMeta} from "../lib/packing/translate-ui";
import {catalogName,tr,useLanguage} from "./language";
import {NumericInput} from "./numeric-input";
import {WorkbenchMeasureInput,useDisplayMeasures} from "./workbench-units";
import PalletDesk from "./pallet-desk";
import {palletDeskCopy} from "../lib/packing/studio-pallet-copy";
import {applyDeck,arrangePallet,deckRows,localCartons,spareCartons,uprightDeck,type Deck} from "../lib/packing/studio-pallet";
import {activePalletBase,PALLET_BASE_LIBRARY} from "../lib/packing/pallet-base-library";
import {palletSpecifications} from "../lib/packing/pallet-specifications";
import StudioViewport from "./studio-viewport";
import type {PalletBuildOptions,PackingRequest,PackingResult,ProductInput} from "../lib/packing/types";
import type {StudioItem as Item, StudioPoint as Point, StudioPreview} from "../lib/packing/studio-types";
import {axes, bounds, landmarkDelta, makeArray, members, origin, planeNormal, point, restingDelta, rotate, rotateOnAxis, snapDrag, translated, validPlacement, type Axis, type SnapKind, type SnapSettings} from "../lib/packing/studio-geometry";
import {addDeck,emptyDeck,batches,pageSize,placeInside,removeDeck,replaceItems,shelve} from "../lib/packing/studio-actions";
import {siteExclusionBoxes,usableCargoLength} from "../lib/packing/site-exclusions";
import {normalizedYaw,referenceYaw,rotationDeck,snapYaw,validStudioRotation} from "../lib/packing/studio-rotation";
import {studioItems,studioPlan} from "../lib/packing/studio-plan";
import {studioCopy} from "../lib/packing/studio-copy";
import {assertOrderReferences,importOrderRows,orderDelivery} from "../lib/packing/order-lines";
import {MAX_CSV_BYTES,parseProductsCsv} from "../lib/packing/csv";
import {importSpreadsheet} from "../lib/packing/spreadsheet-client";
import {cartonsForCalculation} from "../lib/packing/carton-expansion";
import css from "./placement-studio.module.css";

export type StudioState={edited?:string[];request:PackingRequest;source?:PackingResult;nominal:ProductInput[];expansion:number;items:Item[]};
type Props={
  catalog?:PalletBuildOptions;templates?:ReactNode;locked?:boolean;groups?:Record<string,string>;request:PackingRequest;source?:PackingResult;nominal:ProductInput[];expansion:number;sample:boolean;colors:string[];
  onClose:()=>void;onApply:(state:StudioState,plan:PackingResult)=>void;onTable:(state?:StudioState)=>void;
};
type Tab="work"|"snap"|"array"|"pallet";
const quickShapes=["box","tube","cylinder","wedge","u-profile","l-profile","ellipsoid","step"]as const;
const draftKey="cargofit:free-placement:v1";
const zero={...origin};
const initialSettings:SnapSettings={mode:"2.5D",view:"iso",features:["face","vertex","grid"],radius:35,grid:50,lock:"all",base:"nearest"};
function space(r:PackingRequest){
  const c=r.container;
  return {x:Math.max(1,usableCargoLength(c,r.clearance)),y:Math.max(1,c.width-2*r.clearance),z:Math.max(1,c.height-r.clearance)};
}
function start(r:PackingRequest,nominal:ProductInput[],expansion:number,source?:PackingResult):StudioState{
  const request:PackingRequest=source?{...r,mode:source.mode,workflow:source.workflow,container:source.container,
    clearance:source.clearance,loadingRules:source.loadingRules,floorPallets:source.floorPallets,palletBuild:source.palletBuild,
    strategy:source.strategy,singleCartonLimit:source.singleCartonLimit,delivery:source.delivery,accessConfig:source.accessConfig}:
    {...r,mode:"mixed",workflow:"direct",palletBuild:undefined,preparedPalletLayout:undefined,singleCartonLimit:undefined};
  return {request,source,nominal,expansion,items:shelve(studioItems(request,source),space(request).x)};
}
function SKU(i:Item){return i.kind==="box"?i.sku:catalogName(i);}
function id(){return crypto.randomUUID();}
function loose(i:Item){return i.kind==="box"&&!i.palletIds?.length&&!i.locked;}
function rejected(e:unknown){return e instanceof Error?e.message:"invalid";}
function positionValid(v:Item){return [v.x,v.y,v.z,v.dx,v.dy,v.dz].every(Number.isFinite)&&v.dx>0&&v.dy>0&&v.dz>0&&typeof v.staged==="boolean"&&validStudioRotation(v);}

export default function PlacementStudio(props:Props){
  const lang=useLanguage(), t=studioCopy(lang),m=useDisplayMeasures();
  const root=useRef<HTMLDialogElement>(null),upload=useRef<HTMLInputElement>(null);
  const [initial]=useState(()=>{
    try{
      const state=start(props.request,props.nominal,props.expansion,props.source);
      for(const item of state.items)if(loose(item)&&props.groups?.[item.id]&&!item.staged)item.group=props.groups[item.id];
      return {state,issue:""};
    }
    catch(e){return {state:{request:props.request,nominal:props.nominal,expansion:props.expansion,items:[]} as StudioState,issue:rejected(e)};}
  });
  const [history,setHistory]=useState<{past:StudioState[];current:StudioState;future:StudioState[]}>({past:[],current:initial.state,future:[]});
  const {current:doc,past,future}=history;
  const [saved,setSaved]=useState<StudioState|null>(initial.state);
  const [ids,setIds]=useState<string[]>([]);
  const [focusKey,setFocus]=useState(0),[resetKey,setReset]=useState(0);
  const [capture,setCapture]=useState<{from?:Point;angle?:boolean}>();
  const [spinAxis,setSpinAxis]=useState<SpinAxis>("z"),rxText=rotationCopy(lang);
  const [allowTilt,setAllowTilt]=useState(false);
  const [degree,setDegree]=useState<number|null>(null),[increment,setIncrement]=useState(15);
  const draftFile=useRef<HTMLInputElement>(null);
  const [shape,setShape]=useState<typeof quickShapes[number]>("box");
  const [inner,setInner]=useState(300);
  const [settings,setSettings]=useState(initialSettings);
  const [snap,setSnap]=useState(true),[guard,setGuard]=useState(true),[multi,setMulti]=useState(false);
  const [gap,setGap]=useState(0);
  const [tab,setTab]=useState<Tab>("work");
  const [side,setSide]=useState<"bay"|"inside"|"input">(initial.state.items.some(i=>!i.staged)?"inside":initial.state.items.length?"bay":"input");
  const [query,setQuery]=useState(""),[page,setPage]=useState(0);
  const [replace,setReplace]=useState(props.sample&&!props.source||!initial.state.items.length);
  const [adding,setAdding]=useState(false);
  const [notice,setNotice]=useState<{message:string;bad:boolean}|null>(null);
  const [preview,setPreview]=useState<StudioPreview|null>(null);
  const [feature,setFeature]=useState<SnapKind>();
  const [dock,setDock]=useState<"inventory"|"settings"|null>(null);
  const labels=palletDeskCopy(lang);
  const [editing,setEditing]=useState<Deck>();
  const [catalogId,setCatalogId]=useState("");
  const [deck,setDeck]=useState({length:1200,width:1000,height:144,tare:25,limit:1000});
  const [input,setInput]=useState({sku:"",length:600,width:400,height:300,weight:10,quantity:1});
  const [counts,setCounts]=useState({x:2,y:1,z:1}),[spacing,setSpacing]=useState(zero);
  const [anchor,setAnchor]=useState<"min"|"center"|"max">("min");
  const [relative,setRelative]=useState(false),[typed,setTyped]=useState<Point|null>(null);
  const [step,setStep]=useState(10);
  const [confirm,setConfirm]=useState<{message:string;go:()=>void}|null>(null);
  const confirmRef=useRef<HTMLDialogElement>(null);
  const [hasDraft,setHasDraft]=useState(()=>{try{return !!localStorage.getItem(draftKey);}catch{return false;}});
  const {request,items}=doc;
  const size=useMemo(()=>space(request),[request]);
  const shapes=useMemo(()=>new Map(request.products.filter(p=>p.solidModel||cargoShapeOf(p)!=="box"||p.protectionGap).map(p=>[p.id,p])),[request.products]);
  const rules=useMemo(()=>({size,gap,guard,shapes,obstacles:siteExclusionBoxes(request.container,request.clearance),
    doorInset:request.container.loadingAccess==="open"?0:Math.max(0,(request.container.width-request.container.doorWidth)/2)}),[request,size,gap,guard,shapes]);
  const selection=useMemo(()=>members(items,ids),[items,ids]);
  const keys=useMemo(()=>new Set(selection.map(i=>i.id)),[selection]);
  const others=useMemo(()=>items.filter(i=>!keys.has(i.id)),[keys,items]);
  const box=bounds(selection);
  const placed=useMemo(()=>items.filter(i=>!i.staged),[items]);
  const cargoCount=items.filter(i=>i.kind==="box").length;
  const loaded=placed.filter(i=>i.kind==="box").length;
  const match=(v:Item)=>SKU(v).toLowerCase().includes(query.trim().toLowerCase());
  const outside=useMemo(()=>batches(items),[items]);
  const pageIndex=Math.min(page,Math.max(0,Math.ceil(outside.length/pageSize)-1));
  const displayed=useMemo(()=>outside.slice(pageIndex*pageSize,(pageIndex+1)*pageSize).flat(),[outside,pageIndex]);
  const visible=useMemo(()=>{
    const staged=new Map(displayed.map(i=>[i.id,i]));
    for(const i of selection)if(i.staged)staged.set(i.id,i);
    return [...placed,...staged.values()];
  },[displayed,selection,placed]);
  const first=selection[0];
  const rotationSource=rotationDeck(selection)??first,yaw=rotationSource?.[angleKey[spinAxis]]??0;
  const limit=rotationLimit(selection,request.products);
  const oblique=placed.find(i=>hasTilt(i)||i.yawDeg&&i.yawDeg%90);
  const obliqueHint=oblique?SKU(oblique)+" · "+poseLabel(oblique)+" · "+(hasTilt(oblique)?rxText.review:t.oblique):undefined;
  const selectedBox=first&&first.kind==="box"?first:undefined;
  const protectedItems=(list:Item[])=>list.some(i=>i.locked||request.floorPallets&&i.kind==="pallet");
  const pickedPosition=point(k=>box[k]);
  const coordinate=typed??(relative||first?.staged?zero:pickedPosition);
  function message(message:string,bad=false){setNotice({message,bad});if(bad)setDock(null);}
  function incomplete(){
    const field=root.current?.querySelector<HTMLInputElement>('input[aria-invalid="true"]');
    if(!field)return false;
    setDock(field.closest("aside")?.classList.contains(css.left)?"inventory":"settings");
    field.focus();return true;
  }
  function reason(code:string){
    switch(code){
      case "orientation":return t.orientationBlocked;
      case "short":case "stock":return t.short;
      case "empty":return t.empty;
      case "locked":return t.locked;
      case "pallet":return t.palletError;
      case "capacity":return t.capacity;
      case "kit":return t.kit;
      case "limit":return t.stockLimit;
      case "access":return t.access;
      default:return t.validate;
    }
  }
  function ask(message:string,go:()=>void){setConfirm({message,go});}
  function close(){if(adding)return;if(saved!==doc)ask(t.exit,props.onClose);else props.onClose();}
  function select(next:string[]){setDegree(null);setCapture(undefined);setIds(next);setTyped(null);setNotice(null);setPreview(null);setFeature(undefined);}
  function pick(key:string|null,additive:boolean){
    if(!key){select([]);return;}
    const current=members(items,[key]).map(i=>i.id);
    if(additive||multi){
      const subset=new Set(current);
      select(keys.has(key)?[...keys].filter(k=>!subset.has(k)):[...new Set([...keys,...current])]);
    }else select(current);
  }
  function commit(next:StudioState,nextIds=ids){
    setHistory({past:[...past.slice(-Math.min(39,Math.max(1,Math.floor(100000/Math.max(items.length,1))))),doc],current:next,future:[]});
    select(nextIds);
    if(nextIds.length){
      const current=next.items.find(i=>i.id===nextIds[0]);
      if(current?.staged)setPage(Math.max(0,Math.floor(batches(next.items).findIndex(a=>a.includes(current))/pageSize)));
    }
  }
  function travel(redo=false){
    const next=redo?future[0]:past.at(-1);
    if(!next||adding)return;
    setHistory(redo?{past:[...past,doc],current:next,future:future.slice(1)}:
      {past:past.slice(0,-1),current:next,future:[doc,...future]});
    select([]);setQuery("");setPage(0);setReset(n=>n+1);
  }
  function change(changed:Item[],remove:string[]=[],nextIds=changed.map(i=>i.id)){
    const active=new Set([...changed.map(i=>i.id),...remove]);
    if(protectedItems(items.filter(i=>active.has(i.id))))throw Error("locked");
    if(!changed.every(positionValid)||guard&&!validPlacement(changed,items.filter(i=>!active.has(i.id)),rules))throw Error("invalid");
    const patched=replaceItems(items,changed,remove);
    const oldItems=new Map(items.map(i=>[i.id,i]));
    const oneBatch=changed.length===1||!!changed[0]?.group&&changed.every(i=>i.group===changed[0].group);
    const resized=oneBatch&&changed.some(i=>i.staged&&poseKey(oldItems.get(i.id)??{})!==poseKey(i));
    const restock=resized||patched.length!==items.length||changed.some(i=>oldItems.get(i.id)?.staged!==i.staged);
    commit({...doc,items:restock?shelve(patched,size.x):patched},nextIds);
  }
  function act(fn:()=>void){
    if(incomplete())return;
    try{if(!selection.length){message(t.choose,true);return;}fn();}
    catch(e){
      // Never leave rejected coordinates in the position panel as if the move succeeded.
      setTyped(null);setDegree(null);
      const code=rejected(e);message(code==="invalid"?t.invalid:reason(code),true);
    }
  }
  function drag(key:string,d:Point,phase:"move"|"end"|"cancel",hit:Point){
    if(phase==="cancel"){setPreview(null);setFeature(undefined);return;}
    if(phase==="end"&&incomplete()){setPreview(null);setFeature(undefined);return;}
    const moving=keys.has(key)?selection:members(items,[key]);
    if(!moving.length)return;
    const chosen=moving.map(i=>i.id),set=new Set(chosen);
    const still=keys.has(key)?others:items.filter(i=>!set.has(i.id));
    const picked=snapDrag(moving,still,d,hit,rules,snap?settings:{...settings,features:[]});
    const b=bounds(moving);
    const staged=b.y+picked.delta.y+b.dy<=0;
    const updated=translated(moving,picked.delta,staged);
    const valid=moving.every(i=>i.staged===moving[0].staged)&&!protectedItems(moving)&&(!guard||validPlacement(updated,still,rules));
    if(phase==="move"){
      setFeature(picked.kind);
      setPreview({ids:chosen,delta:picked.delta,valid,target:picked.target,anchor:picked.anchor});
    }else{
      setPreview(null);setFeature(undefined);
      if(valid){const patched=replaceItems(items,updated);commit({...doc,items:moving.some(i=>i.staged!==staged)?shelve(patched,size.x):patched},chosen);setSide(staged?"bay":"inside");}
      else message(protectedItems(moving)?t.locked:t.invalid,true);
    }
  }
  function move(d:Point,staged=false){
    if(!selection.every(i=>i.staged===first.staged))throw Error("invalid");
    const outside=staged&&box.y+d.y+box.dy<=0;
    change(translated(selection,d,outside));setSide(outside?"bay":"inside");
  }
  function place(){act(()=>{if(!selection.every(i=>i.staged))throw Error("invalid");change(placeInside(selection,others,rules));setSide("inside");setDock(null);});}
  function bringBack(){act(()=>{
    const changed=translated(selection,origin,true);
    commitToRack(changed);
  });}
  function commitToRack(changed:Item[]){
    if(protectedItems(changed))throw Error("locked");
    const next=replaceItems(items,changed);
    commit({...doc,items:shelve(next,size.x)},changed.map(i=>i.id));setQuery("");setSide("bay");setReset(n=>n+1);
  }
  function reset(){
    if(placed.some(i=>i.locked)||request.floorPallets){message(t.locked,true);return;}
    ask(t.confirm,()=>{commitToRack(items.map(i=>({...i,staged:true})));setPage(0);select([]);});
  }
  function group(merge:boolean){act(()=>{
    if(!selection.every(i=>loose(i)&&i.staged===first.staged))throw Error("pallet");
    const group=merge?id():undefined;
    change(selection.map(i=>({...i,group})));
  });}
  function align(axis:Axis){act(()=>{
    const groups=new Map<string,Item[]>();
    for(const item of selection){
      const k=item.group||item.id;
      if(!groups.has(k))groups.set(k,[]);
      groups.get(k)!.push(item);
    }
    if(groups.size<2||selection.some(v=>v.staged!==first.staged))throw Error("invalid");
    const coordinateOf=(b:ReturnType<typeof bounds>)=>b[axis]+b[axis==="x"?"dx":axis==="y"?"dy":"dz"]*(anchor==="min"?0:anchor==="center"?.5:1);
    const target=coordinateOf(box);
    change([...groups.values()].flatMap(row=>translated(row,{...origin,[axis]:target-coordinateOf(bounds(row))},first.staged)));
  });}
  function chooseDeck(d:Deck){
    select([d.id]);setQuery("");setMulti(false);
    setSide(d.staged?"bay":"inside");setTab("pallet");
    if(d.staged)setPage(Math.max(0,Math.floor(outside.findIndex(row=>row.includes(d))/pageSize)));
    else setInsidePage(Math.floor(placed.indexOf(d)/pageSize));
    setFocus(n=>n+1);
  }
  function editDeck(d:Deck){
    if(incomplete())return;
    try{
      if(d.locked||d.measuredEnvelope||accessLocked)throw Error("locked");
      deckRows(items,d);
      setEditing(uprightDeck(d));setDock(null);
    }catch(e){message(rejected(e)==="oblique"?t.oblique:t.locked,true);}
  }
  function createDeck(){
    if(incomplete())return;
    try{
      const d=emptyDeck({...deck,profile:catalog.find(c=>c.id===catalogId)?.profile},"studio-pallet-"+id(),decks.length+1);
      const next=shelve([...items,d],size.x);
      commit({...doc,items:next},[d.id]);setSide("bay");setQuery("");setMulti(false);setDock(null);
      setReplace(false);setReset(n=>n+1);
      if(spareCartons(items).length)setEditing(next.find(i=>i.id===d.id) as Deck);
      else if(!cargoCount){setSide("input");setDock("inventory");}
    }catch{message(t.palletError,true);}
  }
  function deckAdd(){act(()=>{
    const newDeck=addDeck(selection,{...deck,profile:catalog.find(c=>c.id===catalogId)?.profile},"studio-pallet-"+id(),items.filter(i=>i.kind==="pallet").length+1);
    const y=newDeck[0].y;
    change(!first.staged&&y<rules.doorInset?translated(newDeck,{...origin,y:rules.doorInset-y},false):newDeck);
    setTab("work");
  });}
  function unpack(){act(()=>{
    if(doc.source?.palletization)throw Error("locked");
    const result=removeDeck(selection);change(result.changed,[result.id]);
  });}
  const pitch=point(k=>k==="z"?spacing.z:Math.max(gap,spacing[k]));
  function array(){act(()=>{
    const copies=makeArray(items,selection,counts,pitch,rules,id);change(copies,[],[...ids,...copies.map(i=>i.id)]);
    setSide("inside");setTab("work");
  });}
  function addRows(rows:ProductInput[]){
    if(!rows.length||rows.some(p=>p.autoQuantity||p.quantity<1))throw Error("stock");
    const nominal=importOrderRows(doc.nominal,rows,replace?"replace":"append");
    const expansion=replace?0:doc.expansion;
    const products=cartonsForCalculation(nominal,expansion);
    assertOrderReferences(products,replace?undefined:request.palletBuild,request.container);
    const nextRequest={...request,products,delivery:orderDelivery(products,replace?undefined:request.delivery),
      floorPallets:replace?undefined:request.floorPallets,accessConfig:replace?undefined:request.accessConfig};
    if(!replace&&doc.source&&(doc.source.palletization||request.mode==="single"))throw Error("locked");
    const next=start(nextRequest,nominal,expansion,replace?undefined:doc.source);
    if(!replace)next.items=shelve(replaceItems(next.items,items),size.x);
    const empty=next.items.find((i):i is Deck=>i.kind==="pallet"&&i.staged&&!next.items.some(b=>b.kind==="box"&&b.palletIds?.includes(i.id)));
    commit(next,empty?[empty.id]:[]);
    if(empty){setTab("pallet");setDock(null);}
    setInput(v=>({...v,sku:""}));setReplace(false);setQuery("");setSide("bay");setPage(0);setReset(n=>n+1);
  }
  function insert(rows:ProductInput[]){
    const apply=()=>{try{addRows(rows);}catch(e){message(rejected(e)==="locked"?t.locked:t.importError,true);}};
    if(replace&&items.length&&(!props.sample||doc!==initial.state||props.source))ask(t.confirm,apply);else apply();
  }
  function turnTo(target:number,reset=false){
    const delta=normalizedYaw(target)-yaw;
    if(!reset&&!delta){setDegree(null);return;}
    if(!reset&&spinAxis!=="z"&&limit){setDegree(null);message(rxText[limit],true);return;}
    change(rotateOnAxis(selection,target,request.products,spinAxis,reset,size));
  }
  function startCapture(angle=false){
    if(capture){setCapture(undefined);setFeature(undefined);return;}
    if(!selection.length){message(t.choose,true);return;}
    if(incomplete())return;
    setSnap(true);setCapture({angle});setNotice(null);setDock(null);
    // Offer the capture controls alongside the crosshair and the geometry.
    if(!angle)setTab("snap");
  }
  function pairPoint(at:Point,kind:SnapKind){
    if(!capture)return;
    if(!capture.from){setCapture({...capture,from:at});setFeature(kind);return;}
    if(capture.angle){
      const from=capture.from;
      setCapture(undefined);setFeature(undefined);
      act(()=>turnTo(referenceYaw(from,at,spinAxis)));
      return;
    }
    const d=landmarkDelta(capture.from,at,settings);
    setCapture(undefined);setFeature(undefined);
    act(()=>move(d));
  }
  function manual(){
    if(incomplete())return;
    const {length,width,height,weight,quantity}=input;
    const n=replace?1:doc.nominal.length+1;
    const sku=input.sku.trim()||"SKU-"+String(n).padStart(3,"0");
    const radial=shape==="tube"||shape==="cylinder";
    const size:[number,number,number]=[length,radial?length:width,height];
    if(shape==="tube"&&(!(inner>0)||inner>=length)){message(t.badBore,true);return;}
    const model=shape==="box"?undefined:defaultSolidModel(shape,size);
    if(model&&shape==="tube")model.parts[0].dimensions.innerDiameter=inner;
    insert([withShapeSupport({id:id(),sku,name:sku,length,width:size[1],height,weight,quantity,priority:50,
      ...(model?{cargoShape:shape,solidModel:model}:{}),
      rotationPolicy:allowTilt?"any":"upright",stackable:true,maxStackLayers:0,color:props.colors[(n-1)%props.colors.length]})]);
  }
  async function importFile(file:File){
    if(adding)return;
    setAdding(true);
    try{
      if(file.size>MAX_CSV_BYTES)throw Error("limit");
      insert(file.name.toLowerCase().endsWith(".xlsx")?await importSpreadsheet(file,props.colors):parseProductsCsv(await file.text(),props.colors));
    }catch{message(t.importError,true);}
    finally{setAdding(false);}
  }
  function check(apply=false){
    if(incomplete())return;
    try{
      if(!loaded){message(cargoCount?t.stageHint:t.empty,true);return;}
      if(!validPlacement(placed,[],rules)){message(t.invalid,true);return;}
      const plan=studioPlan(request,items,doc.source);
      if(!plan.validation.valid)throw Error("invalid");
      if(apply)props.onApply(doc,plan);
      else message(t.applied+(loaded<cargoCount?" · "+t.remain:""));
    }catch(e){message(reason(rejected(e)),true);}
  }
  function draftDocument(){
    return {container:props.request.container,source:doc.source?props.source?.id:undefined,edited:doc.edited,nominal:doc.nominal,
      expansion:doc.expansion,items,gap,increment,settings,clearance:props.request.clearance};
  }
  function serializeDraft(download=false){
    return JSON.stringify(draftDocument(),download?localizedDownloadReplacer(lang,true):undefined);
  }
  function exportDraft(){
    if(incomplete())return;
    try{
      const link=document.createElement("a");
      const blob=new Blob([serializeDraft(true)],{type:"application/json"});
      link.href=URL.createObjectURL(blob);
      link.download=t.title+"-"+new Date().toISOString().slice(0,10)+".json";
      try{link.click();}finally{window.setTimeout(()=>URL.revokeObjectURL(link.href),10000);}
    }catch{message(t.failure,true);}
  }
  async function readDraft(file:File){
    if(file.size>64*1024*1024){message(t.failure,true);return;}
    setAdding(true);
    try{restore(await file.text());}
    catch{message(t.failure,true);}
    finally{setAdding(false);}
  }
  function save(){
    if(incomplete())return;
    try{
      localStorage.setItem(draftKey,serializeDraft());
      setSaved(doc);setHasDraft(true);message(t.saved);
    }catch{message(t.failure,true);}
  }
  function restore(raw?:string){
    try{
      const data=decodeLocalizedWorkspace(raw??localStorage.getItem(draftKey)??"null") as ReturnType<typeof draftDocument>;
      if(!data||JSON.stringify(data.container)!==JSON.stringify(props.request.container)||props.request.clearance!==data.clearance||
        (data.source&&data.source!==props.source?.id)||!Array.isArray(data.nominal)||!Array.isArray(data.items)||
        data.increment!==undefined&&(!Number.isFinite(data.increment)||data.increment<.001||data.increment>180)||
        !Number.isFinite(data.expansion)||data.expansion<0||!Number.isFinite(data.gap)||data.gap<0||data.items.length>20200)throw Error();
      const nominal=data.nominal as ProductInput[];
      const products=cartonsForCalculation(nominal,data.expansion);
      const next=start({...props.request,products,delivery:orderDelivery(products)},nominal,data.expansion,data.source?props.source:undefined);
      const inventory=new Map(next.items.map(i=>[i.id,i]));
      const rowIds=new Set<string>();
      const byId=new Map(products.map(p=>[p.id,p]));
      for(const i of data.items as Item[]){
        if(!positionValid(i)||!i.id||rowIds.has(i.id)||!["box","pallet"].includes(i.kind))throw Error();
        const row=inventory.get(i.id);
        if(i.kind==="box"&&(row?.kind!=="box"||i.productId!==row.productId||row.sku!==i.sku))throw Error();
        if(i.kind==="pallet"&&row?.kind!=="pallet"&&i.presetId!=="studio")throw Error();
        if(row&&(row.weight!==i.weight||!!row.locked!==!!i.locked)||typeof i.name!=="string"||
          !Number.isFinite(i.weight)||i.weight<0||typeof i.id!=="string"||i.group!==undefined&&typeof i.group!=="string")throw Error();
        if(i.kind==="box"){
          const product=byId.get(i.productId);
          if(!product||typeof i.sku!=="string"||typeof i.color!=="string"||typeof i.orientation!=="string"||
            !["LWH","LHW","WLH","WHL","HLW","HWL"].includes(i.orientation))throw Error();
          if(raw&&row?.kind==="box")i.name=row.name;
          const local=i.unrotated??[i.dx,i.dy,i.dz];
          const dims=[product.length,product.width,product.height];
          if(hasPose(i)&&[...i.orientation].some((k,j)=>Math.abs(local[j]-dims["LWH".indexOf(k)])>1e-5))throw Error();
        }
        rowIds.add(i.id);
      }
      if([...inventory.keys()].some(k=>!rowIds.has(k)))throw Error();
      const cfg=data.settings as SnapSettings;
      if(!cfg||!["3D","2D","2.5D"].includes(cfg.mode)||!["xy","xz","yz","iso"].includes(cfg.view)||
        !["all","x","y","z"].includes(cfg.lock)||!["nearest","min","center","max"].includes(cfg.base??"nearest")||
        !Array.isArray(cfg.features)||cfg.features.some(k=>!features.includes(k))||!Number.isFinite(cfg.grid)||cfg.grid<=0||
        !Number.isFinite(cfg.radius)||cfg.radius<0)throw Error();
      setSettings(cfg);setGuard(true);setSnap(true);setIncrement(data.increment??15);
      next.items=data.items;
      // Rebuild manual unit revisions from verified order identities, never trust a saved solution.
      if(data.edited!==undefined){
        if(!next.source?.palletization||!Array.isArray(data.edited)||data.edited.length>200)throw Error();
        next.edited=[];
        for(const id of data.edited){
          const raw=next.items.find(v=>v.id===id);
          if(!next.source||raw?.kind!=="pallet"||next.edited.includes(id))throw Error();
          const deck=uprightDeck(raw);
          next.source=arrangePallet(next.source,products,id,localCartons(deck,deckRows(next.items,deck),0),0);
          next.edited.push(id);
        }
      }
      commit(next,[]);if(!raw)setSaved(next);setGap(data.gap);setPage(0);setQuery("");setSide(next.items.some(i=>!i.staged)?"inside":"bay");setReset(n=>n+1);
    }catch{message(t.failure,true);}
  }
  useEffect(()=>{
    const dialog=root.current!;
    const old=document.body.style.overflow;
    document.body.style.overflow="hidden";dialog.showModal();
    return ()=>{dialog.close();document.body.style.overflow=old;};
  },[]);
  useEffect(()=>{if(confirm)confirmRef.current?.showModal();},[confirm]);
  const actionLock=adding||!!confirm;
  function keysDown(e:React.KeyboardEvent){
    e.stopPropagation();
    if(actionLock||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||e.target instanceof HTMLTextAreaElement)return;
    const key=e.key.toLowerCase();
    if(e.ctrlKey||e.metaKey){
      if(key==="z"||key==="y"){e.preventDefault();travel(key==="y"||e.shiftKey);}
      if(key==="g"){e.preventDefault();group(!e.shiftKey);}
      return;
    }
    if(e.metaKey||e.ctrlKey||e.altKey)return;
    if(key==="s"){setCapture(undefined);setFeature(undefined);setSnap(v=>!v);}
    if(key==="f")setFocus(n=>n+1);
    if(key==="["||key==="]"){e.preventDefault();act(()=>turnTo(yaw+(key==="]"?increment:-increment)));}
    if(key==="r")act(()=>change(rotate(selection,request.products)));
    if(key==="delete")bringBack();
    if(key.startsWith("arrow")||key==="pageup"||key==="pagedown"){
      e.preventDefault();
      const plane=axes.filter(a=>a!==planeNormal(settings.view));
      const k=key.startsWith("page")?"z":key==="arrowright"||key==="arrowleft"?plane[0]:plane[1];
      const sign=key==="arrowleft"||key==="arrowdown"||key==="pagedown"?-1:1;
      act(()=>move({...zero,[k]:sign*step*(e.shiftKey?10:1)},first.staged));
    }
  }
  function measure(label:string,value:number,set:(n:number)=>void,name:string,min=0,unit:"mm"|"kg"="mm"){
    return <label className={css.field} key={name}><span>{label}</span>
      <WorkbenchMeasureInput ariaLabel={label} unit={unit} value={value} min={min} canonicalPrecision={3} showError onValueChange={set}/>
    </label>;
  }
  function number(label:string,value:number,onValueChange:(n:number)=>void,name:string){
    return <label key={name} className={css.field}><span>{label}</span><NumericInput numberLocale={getLanguageMeta(lang).htmlLang} ariaLabel={label} min={1} max={20000} integer showError value={value} onValueChange={onValueChange}/></label>;
  }
  function tool(key:string,label:string,action:()=>void,icon?:ReactNode,pressed?:boolean,disabled=false){
    return <button type="button" key={key} data-testid={"studio-"+key} title={label} aria-pressed={pressed} disabled={disabled||actionLock} onClick={action}>{icon}{label}</button>;
  }
  function pill<T extends string>(values:readonly T[],value:T,onChange:(n:T)=>void,names:(k:T)=>string,prefix:string){
    return <div className={css.pill}>{values.map(k=>tool(prefix+"-"+k,names(k),()=>onChange(k),undefined,value===k))}</div>;
  }
  function editSettings(patch:Partial<SnapSettings>){setCapture(undefined);setFeature(undefined);setSettings(s=>({...s,...patch}));}
  const accessLocked=props.locked||!!props.source?.deliveryIdentity||!!props.source?.handlingTasks?.length||!!props.source?.placements.some(i=>i.locked)||!!props.source?.pallets?.some(i=>i.locked);
  const invalid=initial.issue&&doc===initial.state;
  const inventory=side==="bay"?displayed.filter(match):placed.filter(match);
  const [insidePage,setInsidePage]=useState(0);
  const currentPage=side==="bay"?pageIndex:Math.min(insidePage,Math.max(0,Math.ceil(inventory.length/pageSize)-1));
  const choosePage=side==="bay"?setPage:setInsidePage;
  const pageCount=Math.max(1,Math.ceil((side==="bay"?outside.length:inventory.length)/pageSize));
  const pendingPosition=point(k=>box[k]+(preview?.delta[k]??0));
  const available=selection.length>0&&!protectedItems(selection);
  const selectedDeck=selection.find(i=>i.kind==="pallet");
  const decks=items.filter((i):i is Deck=>i.kind==="pallet");
  const canBuild=!accessLocked&&!doc.source?.palletization&&!request.floorPallets&&request.mode!=="single";
  const catalog=[
    ...(props.catalog?palletSpecifications(props.catalog).filter(s=>s.maxPallets>0&&(!s.config.packaging||s.config.packaging.enclosure==="none"&&!s.config.packaging.deckSupports?.length)).map(({config:c,id})=>({
      id:"order-"+id,profile:activePalletBase(c.packaging?.baseProfile,c.length,c.width,c.height)?.id,title:catalogName(c),length:c.length,width:c.width,height:c.height,tare:c.weight,limit:c.maxLoad
    })):[]),
    ...PALLET_BASE_LIBRARY.map(p=>({id:p.id,profile:p.id,title:tr(...p.label),length:p.size[0],width:p.size[1],height:p.size[2],tare:p.tare??0,limit:1000}))
  ];
  const deckPicker=decks.length>0&&<label className={css.field}>{labels.choose}
    <select data-testid="studio-deck-picker" value={selectedDeck?.id??""} onChange={e=>{
      const d=decks.find(i=>i.id===e.target.value);if(d)chooseDeck(d);else select([]);
    }}>
      <option value="">{labels.choose} · {decks.length}</option>
      {decks.map((p,i)=><option key={p.id} value={p.id}>{i+1} · {catalogName(p)} · {m.dimensions(p.dx,p.dy)} · {p.staged?t.bay:t.inside}</option>)}
    </select>
  </label>;
  const selectedCargo=selectedDeck?items.filter(i=>i.kind==="box"&&i.palletIds?.includes(selectedDeck.id)):[];
  const editSelected=selectedDeck&&<div className={css.deckSummary}>
    <strong>{catalogName(selectedDeck)} · {selectedDeck.staged?t.bay:t.inside} · × {selectedCargo.length}</strong>
    <bdi>{m.dimensions(selectedDeck.dx,selectedDeck.dy,selectedDeck.dz)} · {m.weight(selectedCargo.reduce((a,b)=>a+b.weight,0))} / {m.weight(selectedDeck.maxLoad)} {m.weightUnit}</bdi>
    <button type="button" className={css.primary} data-testid="studio-edit-deck" disabled={!!(selectedDeck.locked||selectedDeck.measuredEnvelope||accessLocked)} onClick={()=>editDeck(selectedDeck)}>{labels.edit}</button>
    {selectedDeck.staged&&tab==="pallet"&&<button type="button" data-testid="studio-place-deck" disabled={!available||!selectedCargo.length} onClick={place}>{t.put}</button>}
  </div>;
  const titlePosition=first?SKU(first)+(selection.length>1?" · "+selection.length:""):t.choose;
  const features:SnapKind[]=["vertex","edge","mid","face","curve","hole","center","grid"];
  const toggleFeature=(k:SnapKind)=>{setSnap(true);editSettings({features:settings.features.includes(k)?settings.features.filter(f=>f!==k):[...settings.features,k]});};
  const positionForm=<>
    {pill(["absolute","offset"] as const,relative?"offset":"absolute",v=>{setRelative(v==="offset");setTyped(null);},v=>t[v],"position")}
    <div className={css.triplet} dir="ltr" onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();act(()=>move(relative?coordinate:point(k=>coordinate[k]-box[k])));}}}>
      {axes.map(k=>measure(k.toUpperCase(),coordinate[k],n=>setTyped({...coordinate,[k]:n}),"coord-"+k,-1000000))}
    </div>
    <div className={css.row}>
      {tool("move",t.move,()=>act(()=>move(relative?coordinate:point(k=>coordinate[k]-box[k]))),<Crosshair/>,undefined,!available)}
      {tool("drop",t.drop,()=>act(()=>move(restingDelta(selection,others,rules))),<ArrowDownToLine/>,undefined,!available||first.staged)}
    </div>
  </>;
  return <dialog ref={root} className={css.studio} data-testid="placement-studio" aria-label={t.title} onKeyDown={keysDown} onCancel={e=>{e.preventDefault();if(capture){setCapture(undefined);setFeature(undefined);}else if(dock&&window.matchMedia("(max-width:960px)").matches)setDock(null);else close();}}>
    <header className={css.header}>
      <button type="button" onClick={close} disabled={adding} aria-label={t.close} title={t.close} data-testid="studio-close"><ArrowLeft/></button>
      <div className={css.heading}><h2>{t.title}</h2><span><bdi>{request.container.id.toUpperCase()}</bdi> · <bdi>{m.dimensions(size.x,size.y,size.z)}</bdi></span></div>
      <div className={css.total}><span>{t.count}</span><strong dir="ltr" data-testid="studio-total">{loaded} / {cargoCount}</strong></div>
      <div className={css.headerTools}>
        {tool("save",t.save,save,<Save/>)}
        {hasDraft&&tool("restore",t.restore,()=>saved===doc?restore():ask(t.confirm,restore))}
        {tool("check",t.check,()=>check(),<ShieldCheck/>)}
      </div>
      <button className={css.primary} data-testid="studio-apply" type="button" disabled={actionLock||!loaded||accessLocked} onClick={()=>check(true)}><Check/>{t.apply}</button>
    </header>
    <div className={css.tools} data-testid="studio-tools">
      <div className={css.mobileTools}>{tool("inventory",t.inventory,()=>setDock("inventory"),<Boxes/>)}{tool("settings",t.work,()=>setDock("settings"),<Crosshair/>)}</div>
      {selectedDeck&&tool("edit-pallet",labels.edit,()=>editDeck(selectedDeck),<PackagePlus/>,undefined,!!(accessLocked||selectedDeck.measuredEnvelope))}
      {tool("undo",t.undo,()=>travel(),<Undo2/>,undefined,!past.length)}
      {tool("redo",t.redo,()=>travel(true),<Redo2/>,undefined,!future.length)}
      <i/>
      {tool("multi",t.multiple,()=>setMulti(v=>!v),<Boxes/>,multi)}
      {tool("group",t.group,()=>group(true),<Group/>,undefined,!available||selection.length<2||!!selectedDeck)}
      {tool("ungroup",t.ungroup,()=>group(false),<Ungroup/>,undefined,!available||!first.group||!!selectedDeck)}
      {tool("rotate",t.rotate,()=>act(()=>change(rotate(selection,request.products))),<RotateCw/>,undefined,!available)}
      {tool("pallet",labels.choose,()=>{setTab("pallet");setDock("settings");},<PackagePlus/>,tab==="pallet")}
      {tool("array",t.array,()=>{setTab("array");setDock("settings");},<Grid3X3/>,tab==="array")}
      <i/>
      {tool("magnet",t.snap,()=>{setCapture(undefined);setFeature(undefined);setSnap(v=>!v);},<Magnet/>,snap)}
      {tool("pair-quick",t.pairSnap,()=>startCapture(),<Crosshair/>,!!capture&&!capture.angle,!available||!settings.features.some(k=>k!=="grid"))}
      {tool("collision",t.collision,()=>setGuard(v=>!v),<ShieldCheck/>,guard)}
      {tool("outside",t.outside,reset,undefined,undefined,!placed.length||accessLocked)}
      {props.source&&tool("original",t.source,()=>ask(t.confirm,()=>{commit(initial.state,[]);setReset(k=>k+1);setSide("inside");}))}
    </div>
    <div className={css.layout} data-panel={dock??""}>
      {dock&&<button className={css.shade} aria-label={t.close} type="button" onPointerDown={e=>{if(e.button===0){e.preventDefault();setDock(null);}}} onClick={()=>setDock(null)}/>}
      <aside className={css.left}>
        <div className={css.panelHead}><strong>{t.inventory}</strong><button type="button" aria-label={t.close} onClick={()=>setDock(null)}><X/></button></div>
        <button className={css.accent} data-testid="studio-intake" type="button" onClick={()=>setSide(side==="input"?"bay":"input")}><FileUp/>{t.input}</button>
        {deckPicker||canBuild&&<button type="button" data-testid="studio-choose-deck" onClick={()=>{setTab("pallet");setDock("settings");}}><PackagePlus/>{labels.choose}</button>}
        {side==="input"?<div className={css.form}>
          {pill(["append","replace"]as const,replace?"replace":"append",v=>setReplace(v==="replace"),v=>t[v],"import")}
          <input ref={upload} data-testid="studio-file" type="file" hidden accept=".csv,.xlsx" onChange={e=>{const file=e.target.files?.[0];if(file)void importFile(file);e.target.value="";}}/>
          {tool("file-picker","CSV / Excel",()=>upload.current?.click(),<FileUp/>)}
          {props.templates&&<div className={css.row}>{props.templates}</div>}
          <h3>{t.manual}</h3>
          <label className={css.field}>{tr("货物外形","Cargo shape")}
            <select data-testid="studio-shape" value={shape} onChange={e=>setShape(e.target.value as typeof shape)}>
              {quickShapes.map(v=><option key={v} value={v}>{tr(...SHAPE_LABELS[v])}</option>)}
            </select>
          </label>
          <label className={css.field}>SKU<input data-testid="studio-sku" value={input.sku} maxLength={80} placeholder="SKU-001" onChange={e=>setInput({...input,sku:e.target.value})}/></label>
          <div className={css.pair}>
            {(["length","width","height","weight"]as const).map(k=>(shape==="tube"||shape==="cylinder")&&k==="width"?null:measure((shape==="tube"||shape==="cylinder")&&k==="length"?"Ø · "+t.length:t[k],input[k],n=>setInput(v=>({...v,[k]:n})),k,.001,k==="weight"?"kg":"mm"))}
            {shape==="tube"&&measure(t.bore,inner,setInner,"inner",.001)}
            {number(t.quantity,input.quantity,n=>setInput(v=>({...v,quantity:n})),"qty")}
          </div>
          <label className={css.tiltOption}><input type="checkbox" data-testid="studio-allow-tilt" checked={allowTilt} onChange={e=>setAllowTilt(e.target.checked)}/>{rxText.full} · XYZ</label>
          <button type="button" className={css.primary} data-testid="studio-add" onClick={manual} disabled={actionLock}>{t.add}</button>
          <small>{t.direct}</small><small>{t.surfaceHint}</small>
        </div>:<>
          {pill(["bay","inside"] as const,side,v=>{setSide(v);setQuery("");},v=>t[v]+" "+(v==="bay"?cargoCount-loaded:loaded),"filter")}
          <input className={css.search} type="search" aria-label={t.search} placeholder={t.search} value={query} onChange={e=>{setQuery(e.target.value);const found=outside.findIndex(set=>set.some(i=>SKU(i).toLowerCase().includes(e.target.value.trim().toLowerCase())));setPage(Math.max(0,Math.floor(found/pageSize)));setInsidePage(0);select([]);}}/>
          <div className={css.stock} data-testid="studio-stock">
            {(side==="bay"?inventory:inventory.slice(currentPage*pageSize,(currentPage+1)*pageSize)).map(i=>
              <button type="button" key={i.id} data-item={i.id} aria-pressed={keys.has(i.id)} onClick={e=>{pick(i.id,e.shiftKey||e.ctrlKey||e.metaKey);if(!multi&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey)setDock(null);}}>
                <i style={{background:i.kind==="box"?i.color:"#ab8257"}}/>
                <span><b>{SKU(i)}</b><small dir="ltr">{m.dimensions(i.dx,i.dy,i.dz)}</small></span>
                {i.group?<Group/>:<Box/>}
              </button>)}
          </div>
          {pageCount>1&&<div className={css.pages}>
            <button type="button" onClick={()=>{choosePage(currentPage-1);select([]);setReset(n=>n+1);}} aria-label={t.prev} disabled={currentPage===0}><ChevronLeft/></button>
            <bdi>{currentPage+1} / {pageCount}</bdi>
            <button type="button" onClick={()=>{choosePage(currentPage+1);select([]);setReset(n=>n+1);}} aria-label={t.more} disabled={currentPage+1>=pageCount}><ChevronRight/></button>
          </div>}
          <small>{side==="bay"?t.stageHint:t.note}</small>
        </>}
        <div className={css.leftFoot}>{tool("table","3 · "+t.table,()=>{const transfer=()=>props.onTable(doc.nominal===initial.state.nominal?undefined:doc);if(saved!==doc)ask(t.exit,transfer);else transfer();},undefined,undefined,accessLocked)}</div>
      </aside>
      <section className={css.canvas}>
        <div className={css.views}>
          {pill(["iso","xy","xz","yz"]as const,settings.view,v=>editSettings({view:v}),v=>t[v],"view")}
          <div className={css.row}>
            <button type="button" data-testid="studio-fit" title={t.fit} aria-label={t.fit} onClick={()=>setReset(n=>n+1)}><Maximize/></button>
            <button type="button" data-testid="studio-focus" title={t.focus} aria-label={t.focus} disabled={!selection.length} onClick={()=>setFocus(n=>n+1)}><Focus/></button>
          </div>
        </div>
        <div className={css.frame}>
          <StudioViewport shapes={shapes} capture={capture?{...capture,settings,onPoint:pairPoint}:undefined} items={visible} lock={settings.lock} stackOnFace={snap&&settings.mode==="3D"&&settings.features.includes("face")} obstacles={rules.obstacles} size={size} selected={[...keys]} view={settings.view} resetKey={resetKey} focusKey={focusKey}
            grid={settings.features.includes("grid")?settings.grid:0} onSelect={pick} onDrag={drag} preview={preview}/>
          {capture&&<div className={css.notice} role="status" data-testid="studio-selection-prompt"><Crosshair/><span>{capture.angle?t.yawHint:capture.from?t.pickTarget:t.pickBase}</span>
            <button type="button" onClick={()=>{setCapture(undefined);setFeature(undefined);}} data-testid="studio-pair-cancel" aria-label={t.cancel}><X/></button></div>}
          {!capture&&(!guard||accessLocked||invalid||notice||preview?.valid===false)&&<div role="status" className={css.notice} data-error={!!(notice?.bad||invalid||!guard||accessLocked||preview?.valid===false)}>
            <CircleAlert/><span>{preview?.valid===false?t.invalid:notice?.message??(accessLocked?t.locked:invalid?reason(initial.issue):t.warning)}</span>
            {notice&&<button type="button" aria-label={t.close} onClick={()=>setNotice(null)}><X/></button>}
          </div>}
        </div>
        <div className={css.status}>
          {available&&<button type="button" className={css.mobilePut} data-testid="studio-mobile-put" onClick={first.staged?place:bringBack}>{first.staged?t.put:t.return}</button>}
          <span>{t.select} <b>{selection.length}</b></span>
          <bdi dir="ltr">{axes.map(k=>k.toUpperCase()+" "+m.length(pendingPosition[k])).join("   ")} {m.lengthUnit}</bdi>
          {feature&&<strong>{t[feature]}</strong>}
          <span>{snap?settings.mode+" · "+t.snap:t.draft}</span>
        </div>
        <small className={css.hint}>{t.hint}</small>
      </section>
      <aside className={css.right}>
        <div className={css.panelHead}><strong>{titlePosition}</strong><button type="button" aria-label={t.close} onClick={()=>setDock(null)}><X/></button></div>
        {first&&<div className={css.details}><bdi>{m.dimensions(box.dx,box.dy,box.dz)}</bdi><bdi>{m.weight(selection.reduce((n,i)=>n+i.weight,0))} {m.weightUnit}</bdi></div>}
        {pill(["work","snap","array","pallet"]as const,tab,setTab,v=>t[v],"tab")}
        <div className={css.form}>
          {(tab==="work"||tab==="pallet")&&editSelected}
          {tab==="work"&&<>
            <button type="button" className={css.primary} data-testid="studio-put" disabled={!available} onClick={first?.staged?place:bringBack}>{!first||first.staged?t.put:t.return}</button>
            {positionForm}
            <section className={css.yaw} aria-label={rxText.xyz}>
              <RotationAxes lang={lang} scope="studio" axis={spinAxis} item={rotationSource} limit={limit}
                disabled={!available} select={k=>{setSpinAxis(k);setDegree(null);setCapture(undefined);}}
                reset={()=>act(()=>turnTo(0,true))}/>
              <div className={css.pair} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();act(()=>turnTo(degree??yaw));}}}>
                <label className={css.field} data-testid="studio-yaw-angle"><span>{spinAxis.toUpperCase()} · {rxText.angle}</span>
                  <NumericInput numberLocale={getLanguageMeta(lang).htmlLang} key={spinAxis} ariaLabel={spinAxis.toUpperCase()+" "+rxText.angle} value={degree??yaw} onValueChange={setDegree} min={-360} max={360} precision={9} showError disabled={!available}/>
                </label>
                <label className={css.field} data-testid="studio-yaw-step"><span>{t.yawStep} (°)</span>
                  <NumericInput numberLocale={getLanguageMeta(lang).htmlLang} ariaLabel={t.yawStep} value={increment} onValueChange={setIncrement} min={.001} max={180} precision={3} showError/>
                </label>
              </div>
              <div className={css.row} dir="ltr">
                {tool("yaw-minus","−"+increment+"°",()=>act(()=>turnTo(yaw-increment)),undefined,undefined,!available)}
                {tool("yaw-apply",t.yawApply,()=>act(()=>turnTo(degree??yaw)),<RotateCw/>,undefined,!available)}
                {tool("yaw-plus","+"+increment+"°",()=>act(()=>turnTo(yaw+increment)),undefined,undefined,!available)}
                {tool("yaw-reset","0°",()=>act(()=>turnTo(0)),undefined,undefined,!available)}
              </div>
              <div className={css.pair}>
                {tool("yaw-snap",t.yawSnap,()=>act(()=>turnTo(snapYaw(degree??yaw,increment))),<Magnet/>,undefined,!available)}
                {tool("yaw-line",t.yawLine,()=>startCapture(true),<Crosshair/>,!!capture?.angle,!available||!settings.features.length)}
              </div>
              {obliqueHint&&<small role="status" className={css.angleWarning}>{obliqueHint}</small>}
            </section>
            <h3>{t.axis}</h3>
            {pill(["all","x","y","z"] as const,settings.lock,v=>editSettings({lock:v}),v=>v==="all"?t.all:v.toUpperCase(),"axis")}
            <div className={css.pair}>
              {measure(t.gap,gap,setGap,"gap")}{measure(t.step,step,setStep,"step",.001)}
            </div>
            <div className={css.nudge} dir="ltr">
              {axes.flatMap(k=>[-1,1].map(sign=>tool("nudge-"+k+sign,(sign===1?"+":"−")+k.toUpperCase(),
                ()=>act(()=>move({...zero,[k]:sign*step},first.staged)),undefined,undefined,!available)))}
            </div>
            <h3>{t.align}</h3>
            {pill(["min","center","max"]as const,anchor,setAnchor,v=>t[v],"align-edge")}
            <div className={css.row}>{axes.map(k=>tool("align-"+k,t.align+" "+k.toUpperCase(),()=>align(k),undefined,undefined,selection.length<2))}</div>
            <small>{first?.group&&selectedDeck?t.fixed:t.note}</small>
            <div className={css.pair}>
              {tool("draft-export",t.draftExport,exportDraft,<Save/>,undefined,!items.length)}
              {tool("draft-import",t.draftImport,()=>draftFile.current?.click(),<FileUp/>,undefined,!!accessLocked)}
            </div>
            <input ref={draftFile} hidden type="file" data-testid="studio-draft-file" accept=".json" onChange={e=>{
              const file=e.target.files?.[0];e.target.value="";
              if(file){const open=()=>void readDraft(file);if(saved!==doc)ask(t.confirm,open);else open();}
            }}/>
          </>}
          {tab==="snap"&&<>
            <h3>{t.snap}</h3>
            {pill(["2D","2.5D","3D"]as const,settings.mode,v=>{editSettings({mode:v});setSnap(true);},v=>v,"snap")}
            <small>{settings.mode==="2D"?t.snap2:settings.mode==="3D"?t.snap3:t.snap25}</small>
            <div className={css.pair}>{features.map(k=>tool("feature-"+k,t[k],()=>toggleFeature(k),undefined,settings.features.includes(k)))}</div>
            {tool("pair",t.pairSnap,()=>startCapture(),<Crosshair/>,!!capture&&!capture.angle,!available||!settings.features.some(k=>k!=="grid"))}
            <h3>{t.hitPoint}</h3>
            {pill(["nearest","min","center","max"]as const,settings.base??"nearest",v=>editSettings({base:v}),v=>t[v],"base")}
            <div className={css.pair}>
              {measure(t.grid,settings.grid,n=>editSettings({grid:n}),"grid",.001)}
              {measure(t.radius,settings.radius,n=>editSettings({radius:n}),"radius")}
              {measure(t.gap,gap,setGap,"gap")}
            </div>
            <small>{t.plane} · {t[settings.view==="iso"?"xy":settings.view]}</small>
            {tool("defaults",t.defaults,()=>{setCapture(undefined);setFeature(undefined);setSettings({...initialSettings,view:settings.view});setSnap(true);setGuard(true);setGap(0);})}
          </>}
          {tab==="array"&&<>
            <small>{t.arrayTip}</small><h3>{t.quantity} · X / Y / Z</h3>
            <div className={css.triplet} dir="ltr">{axes.map(k=>number(k.toUpperCase(),counts[k],n=>setCounts(v=>({...v,[k]:n})),k))}</div>
            <h3>{t.spacing}</h3>
            <div className={css.triplet} dir="ltr">{axes.map(k=>measure(k.toUpperCase(),pitch[k],n=>setSpacing(v=>({...v,[k]:n})),k,k==="z"?0:gap))}</div>
            <strong>{t.quantity} · {selection.length*counts.x*counts.y*counts.z}</strong>
            <small>{t.stock}</small>
            <button type="button" className={css.primary} data-testid="studio-make-array" disabled={!available||!selectedBox||selection.some(i=>!loose(i)||i.staged)} onClick={array}>{t.copies}</button>
          </>}
          {tab==="pallet"&&<>
            {!canBuild&&!selectedDeck&&decks.length>0&&<button type="button" className={css.accent} onClick={()=>chooseDeck(decks[0])}>{labels.choose} · {decks.length}</button>}
            {canBuild&&<>
            <label className={css.field}>{labels.base}
              <select value={catalogId} data-testid="studio-deck-catalog" onChange={e=>{
                const c=catalog.find(p=>p.id===e.target.value);setCatalogId(e.target.value);
                if(c)setDeck({length:c.length,width:c.width,height:c.height,tare:c.tare,limit:c.limit});
              }}>
                <option value="">{labels.custom}</option>
                {catalog.map(c=><option key={c.id} value={c.id}>{c.title} · {m.dimensions(c.length,c.width,c.height)}</option>)}
              </select>
            </label>
            <div className={css.pair}>
              {[[1200,1000],[1200,800],[1100,1100],[1140,1140]].map(([l,w])=>tool("deck-"+l+"-"+w,m.dimensions(l,w),()=>{setCatalogId("");setDeck({...deck,length:l,width:w});},undefined,deck.length===l&&deck.width===w))}
            </div>
            <div className={css.pair}>
              {(["length","width","height","tare","limit"]as const).map(k=>measure(t[k],deck[k],n=>{if(k!=="limit"&&k!=="tare")setCatalogId("");setDeck(v=>({...v,[k]:n}));},k,k==="tare"?0:.001,k==="tare"||k==="limit"?"kg":"mm"))}
            </div>
            <small>{labels.verify}</small>
            <button type="button" className={css.primary} data-testid="studio-new-pallet" onClick={createDeck} disabled={decks.length>=200}>{labels.create}</button>
            <small>{t.palletHint}</small>
            <button className={css.accent} type="button" data-testid="studio-add-pallet" disabled={!available||!selection.every(loose)||!!doc.source?.palletization||!!request.floorPallets||request.mode==="single"} onClick={deckAdd}>{t.pallet}</button>
            {tool("unpack",t.unpack,unpack,undefined,undefined,!!doc.source?.palletization||selectedDeck?.presetId!=="studio")}
            </>}
            {!canBuild&&<small>{decks.length?t.fixed:t.locked}</small>}
          </>}
        </div>
        <small className={css.foot}>{t.draft}</small>
      </aside>
    </div>
    {confirm&&<dialog aria-label={confirm.message} className={css.confirm} ref={confirmRef} onCancel={e=>{e.stopPropagation();setConfirm(null);}}>
      <strong>{confirm.message}</strong>
      <div className={css.row}><button type="button" onClick={()=>setConfirm(null)}>{t.cancel}</button>
        <button type="button" data-testid="studio-confirm" className={css.primary} onClick={()=>{setConfirm(null);confirm.go();}}>{t.confirmAction}</button></div>
    </dialog>}
    {editing&&<PalletDesk deck={editing} boxes={deckRows(items,editing)} plan={doc.source} products={request.products}
      stock={doc.source?.palletization?undefined:spareCartons(items)} initialGap={gap} headroom={size.z-editing.z-editing.dz}
      onClose={()=>setEditing(undefined)} onApply={(rows,inset)=>{
        const next=applyDeck(items,editing,rows,inset,rules,!!doc.source?.palletization);
        const fixed=doc.source?.palletization;
        const source=fixed?arrangePallet(doc.source!,request.products,editing.id,rows,inset):doc.source;
        const edited=fixed?[...new Set([...(doc.edited??[]),editing.id])]:doc.edited;
        commit({...doc,source,items:next,edited},[editing.id]);setEditing(undefined);
        setTab("pallet");setSide(editing.staged?"bay":"inside");setDock(null);setFocus(n=>n+1);
      }}/>}
  </dialog>;
}
