"use client";

import {LocalFilePicker} from "./local-file-picker";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { ArrowDown, ArrowUp, Barcode, Box, Copy, Download, ExternalLink, Frame, ImagePlus, Package, Pencil, QrCode, Redo2, Trash2, Type, Undo2, Upload } from "lucide-react";
import { MARK_FACES, MARK_IMAGE_LIMIT, MARK_MAX_ELEMENTS, MARK_SAFE_AREA, isCode39, keepMarkOnBoard, markArtworkUrl, markBoardSvg, markElement, outsideMarkSafeArea, parseMarkArtwork, resolveMarkBoard, markFaceDimensions, markProjectText, parseMarkProject, MARK_PROJECT_LIMIT, type MarkArtwork, type MarkBoard, type MarkElement, type MarkFace, type MarkKind } from "../lib/packing/shipping-mark-artwork";
import { SHIPPING_MARK_SYMBOLS } from "../lib/packing/shipping-mark-symbols";
import { parseShippingMark, type ShippingMark } from "../lib/packing/shipping-mark";
import type { ProductInput } from "../lib/packing/types";
import Link from "next/link";
import { FeatureDialog } from "./feature-dialog";
import { ShippingMark3DPreview } from "./shipping-mark-3d-preview";
import { NumericInput } from "./numeric-input";
import { tr, useLanguage } from "./language";
import { getLanguageMeta } from "../lib/packing/ui-registry";
import { markLanguage } from "../lib/packing/mark-language";
import { bindMarkBulkInput } from "./mark-bulk-input";
import {CodeGeneratorDialog} from "./code-generator-dialog";
import {codeLayout,type CodeConfig,type CodeType} from "../lib/packing/code-generator";
import {codePlacement,markCodeIssues} from "../lib/packing/shipping-mark-artwork";
import {withPngPhysicalSize} from "../lib/packing/png-print";
import {BATCH_MARKS_MAX_BYTES, BATCH_MARKS_MAX_EXPORT_BYTES, renderBatchTemplateForRow, utf8ByteLength, validateBatchBoardsBinding, type BatchBindingError, type BatchMarkResult, type BatchMarkRow} from "../lib/packing/batch-marks";
import {exportBatchZipInWorker, parseBatchMarksInWorker} from "../lib/packing/batch-marks-client";

const BOXSTUDIO_MARKS = "https://boxstudio-sigma.vercel.app/marks";
type Bounds = Pick<ProductInput,"sku"|"length"|"width"|"height"|"weight">;
type History = { past: MarkArtwork[]; current: MarkArtwork; future: MarkArtwork[] };
type Drag = { face: MarkFace; id: string; startX: number; startY: number; original: MarkElement; mode:"move"|"resize"|"rotate" };

// Restrict file names, not SKU values printed in the document.
const safeFilename = (s:string) => s.replace(/[^\p{L}\p{M}\p{N}_.-]+/gu,"-").replace(/^\.+/,"").slice(0,75)||"SKU";
const escapeHtml = (s:string) => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
class MarkNotice extends Error {}

function faceLabel(face: MarkFace) {
  return {front:tr("正唛 (+W)","Front (+W)"),side:tr("右侧唛 (+L)","Right Side (+L)"),back:tr("背面 (−W)","Back (−W)"),oppositeSide:tr("左侧/另一侧 (−L)","Opposite Side (−L)"),top:tr("顶面 (+H)","Top (+H)"),bottom:tr("底面 (−H)","Bottom (−H)")}[face];
}
function kindLabel(kind: MarkKind) {
  return {text:tr("文字","Text"),image:tr("图片","Image"),qr:tr("二维码","QR code"),barcode:tr("条码","Barcode"),code:tr("编码","Code"),symbol:tr("搬运图标","Handling symbol"),frame:tr("边框","Frame")}[kind];
}
function emptyBoard(width:number,height:number):MarkBoard {
  return {width:Math.min(250,Math.max(20,width)),height:Math.min(80,Math.max(20,height)),elements:[]};
}
function initialArtwork(mark:ShippingMark|undefined,product:Bounds):MarkArtwork {
  if(mark?.artwork)return mark.artwork;
  const front=emptyBoard(product.length,product.height);
  if(mark?.image){
    front.elements.push({...markElement("image",mark.image,front.width-12,mark.text?(front.height-12)*.45:front.height-12)});
  }
  if(mark?.text){
    const y=mark.image ? Math.round(front.height*.54) : 6;
    const fontSize=Math.max(2,Math.min(10,(front.height-y-4)/Math.max(1,mark.text.split(/\r?\n/).length*1.25)));
    front.elements.push({...markElement("text",mark.text,front.width-12,front.height-y-4),y,fontSize});
  }
  return {front,side:emptyBoard(product.width,product.height)};
}

async function importMarkImage(file:File) {
  if(!(/\.(png|jpe?g|webp|svg)$/i.test(file.name)||/^image\/(png|jpeg|webp|svg\+xml)$/i.test(file.type))||file.size>8*1024*1024)throw new Error();
  // Image decoding keeps imported SVG in image mode. Persist only raster pixels.
  const url=URL.createObjectURL(file);
  try {
    const image=new Image();
    image.src=url;
    await image.decode();
    const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
    if(!ctx||!image.naturalWidth||!image.naturalHeight)throw new Error();
    for(const max of [1000,720,480,320]){
      const scale=Math.min(1,max/Math.max(image.naturalWidth,image.naturalHeight));
      canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const data=canvas.toDataURL("image/webp",.95);
      if(data.length<=MARK_IMAGE_LIMIT)return {data,width:image.naturalWidth,height:image.naturalHeight};
    }
    throw new Error();
  }finally{URL.revokeObjectURL(url);}
}

function downloadMark(blob: Blob, filename: string) {
  const url=URL.createObjectURL(blob),anchor=document.createElement("a");
  anchor.href=url;anchor.download=filename;anchor.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),3000);
}

function ShippingMarkStudio({mark, product, onApply, onClose}:{
  mark?:ShippingMark;product:Bounds;onApply:(mark?:ShippingMark)=>void;onClose:()=>void;
}) {
  const language=useLanguage();
  const labels=markLanguage(language);
  const meta=getLanguageMeta(language);
  const [history,setHistory]=useState<History>(()=>({past:[],current:initialArtwork(mark,product),future:[]}));
  const [face,setFace]=useState<MarkFace>("front"),[selected,setSelectedId]=useState("");
  const [invalidFields,setInvalidFields]=useState<Set<string>>(()=>new Set());
  const setSelected=(id:string)=>{setSelectedId(id);setInvalidFields(new Set());};
  const numericValidity=(key:string,valid:boolean)=>setInvalidFields(previous=>{
    if(previous.has(key)===!valid)return previous;
    const next=new Set(previous);
    if(valid)next.delete(key);else next.add(key);
    return next;
  });
  const [draft,setDraft]=useState<MarkElement>(),[grid,setGrid]=useState(true),[snapMm,setSnapMm]=useState(5);
  const [error,setError]=useState(""),[busy,setBusy]=useState(false),[showSymbols,setShowSymbols]=useState(false);
  const [codeDialog,setCodeDialog]=useState<{element?:MarkElement;type?:CodeType}>();
  const artwork=history.current;
  const boards=useMemo(()=>Object.fromEntries(MARK_FACES.map(f=>{const dims=markFaceDimensions(f,product);return [f,resolveMarkBoard(artwork,f)??emptyBoard(dims.width,dims.height)];})) as Record<MarkFace,MarkBoard>,[artwork,product]);
  const board=boards[face];
  const [batchOpen,setBatchOpen]=useState(false);
  const [batchCsv,setBatchCsv]=useState(()=>{
    const sku=/[",\n\r]/.test(product.sku)?'"'+product.sku.replaceAll('"','""')+'"':product.sku;
    return `SKU,PO,CARTON_NO,QTY,GW\n${sku},PO-2026-001,1/20,12,${product.weight} kg\n${sku},PO-2026-001,2/20,12,${product.weight} kg`;
  });
  const [customTemplate,setBatchTemplate]=useState<string>();
  const batchTemplate=customTemplate??`SKU: {{SKU}}\n${labels.order}: {{PO}}\n${labels.carton}: {{CARTON_NO}}\n${tr("数量","Quantity")}: {{QTY}} | ${tr("毛重","Gross weight")}: {{GW}}`;
  const [batchAllFaces,setBatchAllFaces]=useState(false);
  const [batchPage,setBatchPage]=useState(0);
  const [batchUploadError,setBatchUploadError]=useState("");
  const batchField=useRef<HTMLTextAreaElement>(null);
  useEffect(()=>{
    if (!batchOpen || !batchField.current) return;
    return bindMarkBulkInput(batchField.current,text=>{
      setBatchUploadError("");
      setBatchCsv(text);
    });
  },[batchOpen]);
  const [batchExportProgress,setBatchExportProgress]=useState<{done:number;total:number;mode:string}|null>(null);
  const batchExportAbortRef=useRef<AbortController|null>(null);
  const [batchTemplateBoards,setBatchTemplateBoards]=useState<Partial<Record<MarkFace,MarkBoard>>>({});
  const effectiveTemplateBoards=useMemo(()=>Object.fromEntries(MARK_FACES.map(f=>[f,batchTemplateBoards[f]??boards[f]])) as Record<MarkFace,MarkBoard>,[batchTemplateBoards,boards]);
  const [batchParseState,setBatchParseState]=useState<{
    csv:string;
    template:string;
    boardsRef:Record<MarkFace,MarkBoard>|null;
    result:BatchMarkResult;
    bindingErrors:BatchBindingError[];
  }>({
    csv:"",
    template:"",
    boardsRef:null,
    result:{headers:[],rows:[],rendered:[],errors:[],hasStructuralError:false},
    bindingErrors:[],
  });
  const batchParsing=batchParseState.csv!==batchCsv||batchParseState.template!==batchTemplate||batchParseState.boardsRef!==effectiveTemplateBoards;
  const batchResult=batchParseState.result;
  const batchBindingErrors=batchParseState.bindingErrors;

  useEffect(()=>{
    const ac=new AbortController();
    void parseBatchMarksInWorker({
      csvText:batchCsv,
      template:batchTemplate,
      boardsByFace:effectiveTemplateBoards,
      targetFaces:[...MARK_FACES],
      signal:ac.signal,
    }).then(out=>{
      if(ac.signal.aborted)return;
      setBatchParseState({csv:batchCsv,template:batchTemplate,boardsRef:effectiveTemplateBoards,result:out.result,bindingErrors:out.bindingErrors});
    }).catch((err:unknown)=>{
      if(ac.signal.aborted||(err instanceof DOMException&&err.name==="AbortError"))return;
      setBatchParseState({
        csv:batchCsv,
        template:batchTemplate,
        boardsRef:effectiveTemplateBoards,
        result:{headers:[],rows:[],rendered:[],errors:[{rowNumber:1,message:err instanceof Error?err.message:"Batch parse failed."}],hasStructuralError:true},
        bindingErrors:[],
      });
    });
    return ()=>{ac.abort();};
  },[batchCsv,batchTemplate,effectiveTemplateBoards]);

  const batchHeaderLookup=useMemo(()=>new Map(batchResult.headers.map(h=>[h.toUpperCase(),h])),[batchResult.headers]);
  const batchRowByNumber=useMemo(()=>new Map(batchResult.rows.map(r=>[r.rowNumber,r])),[batchResult.rows]);
  const totalBatchErrors=batchResult.errors.length+batchBindingErrors.length;
  const batchBlocked=batchParsing||totalBatchErrors>0||Boolean(batchResult.hasStructuralError)||batchResult.rendered.length===0||batchExportProgress!==null;
  const BATCH_PAGE_SIZE=10;
  const batchTotalPages=Math.max(1,Math.ceil(batchResult.rendered.length/BATCH_PAGE_SIZE));
  const safeBatchPage=Math.min(batchPage,batchTotalPages-1);
  const batchPageRows=batchResult.rendered.slice(safeBatchPage*BATCH_PAGE_SIZE,(safeBatchPage+1)*BATCH_PAGE_SIZE);

  const bindBoardForBatchRowStrict=(targetBoard:MarkBoard,row:BatchMarkRow|undefined,fallbackText:string,appendFallback:boolean,targetFace:MarkFace):MarkBoard=>{
    if(!row)return targetBoard;
    let boundAny=false;
    const mapped=targetBoard.elements.map(el=>{
      if((el.kind==="text"||el.kind==="qr"||el.kind==="barcode"||el.kind==="code")&&(el.value.includes("{{")||el.value.includes("}}"))){
        const resolved=renderBatchTemplateForRow(el.value,row.variables,batchHeaderLookup);
        if(resolved.errors.length>0){
          throw new MarkNotice(`${labels.row} ${row.rowNumber} · ${faceLabel(targetFace)} · ${kindLabel(el.kind)} · ${labels.diagnostic(resolved.errors[0])}`);
        }
        boundAny=true;
        return {...el,value:resolved.text};
      }
      return el;
    });
    if(boundAny||!appendFallback)return {...targetBoard,elements:mapped};
    if(mapped.length>=MARK_MAX_ELEMENTS)return {...targetBoard,elements:mapped};
    const item=markElement("text",fallbackText,Math.max(20,targetBoard.width-16),Math.max(20,targetBoard.height-16));
    return {...targetBoard,elements:[...mapped,{...item,x:8,y:8,fontSize:Math.max(4,Math.min(10,Math.floor(targetBoard.height/8)))}]};
  };

  const applyBatchRowToBoard=(rowNumber:number,text:string)=>{
    if(batchBlocked)return;
    const preflight=validateBatchBoardsBinding(batchResult.rows,batchResult.headers,effectiveTemplateBoards,[...MARK_FACES]);
    if(preflight.length>0){
      setBatchParseState(prev=>({...prev,bindingErrors:preflight}));
      return;
    }
    const row=batchRowByNumber.get(rowNumber);
    const sourceBoard=batchTemplateBoards[face]??board;
    const hasPlaceholders=sourceBoard.elements.some(el=>(el.kind==="text"||el.kind==="qr"||el.kind==="barcode"||el.kind==="code")&&(el.value.includes("{{")||el.value.includes("}}")));
    if(hasPlaceholders&&row){
      if(!batchTemplateBoards[face]){
        setBatchTemplateBoards(prev=>({...prev,[face]:sourceBoard}));
      }
      try{
        const bound=bindBoardForBatchRowStrict(sourceBoard,row,text,false,face);
        record({...history.current,[face]:bound});
      }catch(err){
        setBatchUploadError(err instanceof MarkNotice?err.message:tr("图层变量绑定失败。","Layer variable binding failed."));
      }
      return;
    }
    const item=markElement("text",text,Math.max(20,board.width-16),Math.max(20,board.height-16));
    add({...item,x:8,y:8,fontSize:Math.max(4,Math.min(10,Math.floor(board.height/8)))});
  };

  const restoreBatchTemplateOnFace=()=>{
    const saved=batchTemplateBoards[face];
    if(!saved)return;
    setBatchTemplateBoards(prev=>{const next={...prev};delete next[face];return next;});
    record({...history.current,[face]:saved});
  };


  const exportBatchSvgZip=async()=>{
    if(batchBlocked)return;
    const preflight=validateBatchBoardsBinding(batchResult.rows,batchResult.headers,effectiveTemplateBoards,[...MARK_FACES]);
    if(preflight.length>0){
      setBatchParseState(prev=>({...prev,bindingErrors:preflight}));
      setBatchUploadError(tr("检测到箱面图层模板变量错误，已阻断导出。","Board layer template errors detected; export blocked."));
      return;
    }
    const ac=new AbortController();
    batchExportAbortRef.current=ac;
    const targetFaces:MarkFace[]=batchAllFaces?[...MARK_FACES]:[face];
    const total=batchResult.rendered.length;
    setBatchUploadError("");
    setBatchExportProgress({done:0,total,mode:"zip"});
    try{
      const entries:Array<{path:string;svg:string}>=[];
      const manifest:Array<{rowNumber:number;sku:string;files:string[]}>=[];
      let runningBytes=0;
      const CHUNK=25;
      for(let i=0;i<total;i++){
        if(ac.signal.aborted)return;
        const r=batchResult.rendered[i];
        const row=batchRowByNumber.get(r.rowNumber);
        const rowFiles:string[]=[];
        const padIdx=String(i+1).padStart(4,"0");
        const skuStem=safeFilename(r.sku);
        for(const f of targetFaces){
          const sourceFaceBoard=effectiveTemplateBoards[f];
          const resolvedBoard=bindBoardForBatchRowStrict(sourceFaceBoard,row,r.text,f===face,f);
          const svgText=markBoardSvg(resolvedBoard);
          runningBytes+=utf8ByteLength(svgText);
          if(runningBytes>BATCH_MARKS_MAX_EXPORT_BYTES){
            throw new MarkNotice(tr("导出 SVG 总体积超过 64 MiB 安全预算，请分批导出。","Exported SVG payload exceeds the 64 MiB safety budget. Split into smaller batches."));
          }
          const fname=`${labels.title}/${padIdx}-${skuStem}-${safeFilename(faceLabel(f))}.svg`;
          entries.push({path:fname,svg:svgText});
          rowFiles.push(fname);
        }
        manifest.push({rowNumber:r.rowNumber,sku:r.sku,files:rowFiles});
        if((i+1)%CHUNK===0||i===total-1){
          setBatchExportProgress({done:i+1,total,mode:"zip"});
          await new Promise(res=>window.setTimeout(res,0));
        }
      }
      if(ac.signal.aborted)return;
      const manifestJson=JSON.stringify({productSku:product.sku,faces:targetFaces,count:manifest.length,rows:manifest},null,2);
      const {bytes}=await exportBatchZipInWorker({
        entries,
        manifestJson,
        maxUncompressedBytes:BATCH_MARKS_MAX_EXPORT_BYTES,
        signal:ac.signal,
      });
      if(ac.signal.aborted)return;
      downloadMark(new Blob([bytes as BlobPart],{type:"application/zip"}),`${safeFilename(product.sku)}-${labels.title}-${total}.zip`);
    }catch(err){
      if(ac.signal.aborted||(err instanceof DOMException&&err.name==="AbortError"))return;
      setBatchUploadError(err instanceof MarkNotice?err.message:tr("批量 SVG ZIP 导出失败，请重试。","Batch SVG ZIP export failed. Please retry."));
    }finally{
      batchExportAbortRef.current=null;
      setBatchExportProgress(null);
    }
  };

  const exportBatchPrintHtml=async()=>{
    if(batchBlocked)return;
    const preflight=validateBatchBoardsBinding(batchResult.rows,batchResult.headers,effectiveTemplateBoards,[...MARK_FACES]);
    if(preflight.length>0){
      setBatchParseState(prev=>({...prev,bindingErrors:preflight}));
      setBatchUploadError(tr("检测到箱面图层模板变量错误，已阻断导出。","Board layer template errors detected; export blocked."));
      return;
    }
    const ac=new AbortController();
    batchExportAbortRef.current=ac;
    const total=batchResult.rendered.length;
    setBatchUploadError("");
    setBatchExportProgress({done:0,total,mode:"print"});
    try{
      const cards:string[]=[];
      let runningBytes=0;
      const CHUNK=25;
      for(let i=0;i<total;i++){
        if(ac.signal.aborted)return;
        const r=batchResult.rendered[i];
        const row=batchRowByNumber.get(r.rowNumber);
        const resolvedBoard=bindBoardForBatchRowStrict(effectiveTemplateBoards[face],row,r.text,true,face);
        const cardHtml=`<section class="sheet"><h3>#${i+1} · ${labels.row} ${r.rowNumber} · ${escapeHtml(r.sku)} (${resolvedBoard.width}×${resolvedBoard.height} mm)</h3>${markBoardSvg(resolvedBoard)}</section>`;
        runningBytes+=utf8ByteLength(cardHtml);
        if(runningBytes>BATCH_MARKS_MAX_EXPORT_BYTES){
          throw new MarkNotice(tr("打印页总体积超过 64 MiB 安全预算，请分批导出。","Batch print sheet exceeds the 64 MiB safety budget. Split into smaller batches."));
        }
        cards.push(cardHtml);
        if((i+1)%CHUNK===0||i===total-1){
          setBatchExportProgress({done:i+1,total,mode:"print"});
          await new Promise(res=>window.setTimeout(res,0));
        }
      }
      if(ac.signal.aborted)return;
      const html=`<!doctype html><html lang="${meta.htmlLang}" dir="${meta.dir}"><head><meta charset="utf-8"><title>${safeFilename(product.sku)} ${labels.title} (${total})</title><style>@page{margin:8mm;}body{font-family:system-ui,sans-serif;margin:16px;background:#f8fafc;color:#0f172a;}.sheet{background:#fff;border:1px solid #cbd5e1;padding:10px;margin-bottom:14px;page-break-inside:avoid;}h3{margin:0 0 8px;font-size:12px;color:#334155;}svg{max-width:100%;height:auto;display:block;}@media print{body{background:#fff;margin:0;}.sheet{border:none;page-break-after:always;}}</style></head><body>${cards.join("\n")}</body></html>`;
      downloadMark(new Blob([html],{type:"text/html;charset=utf-8"}),`${safeFilename(product.sku)}-${labels.title}-${total}.html`);
    }catch(err){
      if(ac.signal.aborted||(err instanceof DOMException&&err.name==="AbortError"))return;
      setBatchUploadError(err instanceof MarkNotice?err.message:tr("批量打印页导出失败，请重试。","Batch print sheet export failed. Please retry."));
    }finally{
      batchExportAbortRef.current=null;
      setBatchExportProgress(null);
    }
  };

  const exportBatchJson=async()=>{
    if(batchBlocked)return;
    const preflight=validateBatchBoardsBinding(batchResult.rows,batchResult.headers,effectiveTemplateBoards,[...MARK_FACES]);
    if(preflight.length>0){
      setBatchParseState(prev=>({...prev,bindingErrors:preflight}));
      setBatchUploadError(tr("检测到箱面图层模板变量错误，已阻断导出。","Board layer template errors detected; export blocked."));
      return;
    }
    const ac=new AbortController();
    batchExportAbortRef.current=ac;
    const total=batchResult.rendered.length;
    setBatchUploadError("");
    setBatchExportProgress({done:0,total,mode:"json"});
    try{
      const payload:Array<{rowNumber:number;sku:string;text:string;variables:Record<string,string>}>=[];
      const CHUNK=100;
      for(let i=0;i<total;i++){
        if(ac.signal.aborted)return;
        const r=batchResult.rendered[i];
        const row=batchRowByNumber.get(r.rowNumber);
        payload.push({rowNumber:r.rowNumber,sku:r.sku,text:r.text,variables:row?{...row.variables}:{}});
        if((i+1)%CHUNK===0||i===total-1){
          setBatchExportProgress({done:i+1,total,mode:"json"});
          await new Promise(res=>window.setTimeout(res,0));
        }
      }
      if(ac.signal.aborted)return;
      const jsonText=JSON.stringify(payload,null,2);
      if(utf8ByteLength(jsonText)>BATCH_MARKS_MAX_EXPORT_BYTES){
        throw new MarkNotice(tr("JSON 导出体积超过 64 MiB 安全预算。","JSON export exceeds the 64 MiB safety budget."));
      }
      downloadMark(new Blob([jsonText],{type:"application/json"}),`${safeFilename(product.sku)}-${labels.title}-${total}.json`);
    }catch(err){
      if(ac.signal.aborted||(err instanceof DOMException&&err.name==="AbortError"))return;
      setBatchUploadError(err instanceof MarkNotice?err.message:tr("批量 JSON 导出失败。","Batch JSON export failed."));
    }finally{
      batchExportAbortRef.current=null;
      setBatchExportProgress(null);
    }
  };
  const imageInput=useRef<HTMLInputElement>(null), replaceImageInput=useRef<HTMLInputElement>(null), projectInput=useRef<HTMLInputElement>(null);
  const svg=useRef<SVGSVGElement>(null),drag=useRef<Drag>(null);
  const current=draft??board.elements.find(e=>e.id===selected);
  const visualBoard=draft?{...board,elements:board.elements.map(e=>e.id===draft.id?draft:e)}:board;
  const previewBoards=draft?{...boards,[face]:visualBoard,
    ...(face==="front"&&!artwork.back?{back:visualBoard}:{}),
    ...(face==="side"&&!artwork.oppositeSide?{oppositeSide:visualBoard}:{})}:boards;
  const source=markArtworkUrl(visualBoard);
  const faceDimensions=markFaceDimensions(face,product);
  const oversized=board.width>faceDimensions.width||board.height>faceDimensions.height;
  const warnings=board.elements.filter(e=>outsideMarkSafeArea(e,board));
  const full=board.elements.length>=MARK_MAX_ELEMENTS;
  const codeIssues=MARK_FACES.flatMap(f=>markCodeIssues(boards[f]).map(issue=>`${faceLabel(f)} · ${tr(...issue.split(" / ") as [string,string])}`));
  const codeVariables=useMemo(()=>({sku:product.sku,weight:product.weight,length:product.length,width:product.width,height:product.height}),[product]);

  const record=(next:MarkArtwork)=>{
    try {
      const valid=parseMarkArtwork(next);
      setHistory(h=>({current:valid,past:[...h.past.slice(-19),h.current],future:[]}));
      setError("");
      return true;
    }catch{
      setError(tr("唛头图层或图片超过限制。请减少图层或使用较小的图片。","The artwork exceeds the layer or image limits. Remove a layer or use a smaller image."));
      return false;
    }
  };
  const setBoard=(next:MarkBoard)=>{if(batchTemplateBoards[face]){setBatchTemplateBoards(prev=>{const copy={...prev};delete copy[face];return copy;});}return record({...history.current,[face]:next});};
  const replace=(element:MarkElement)=>setBoard({...board,elements:board.elements.map(e=>e.id===element.id?keepMarkOnBoard(element,board):e)});
  const add=(element:MarkElement)=>{
    if(full)return;
    const shift=board.elements.length%5*3;
    const next=keepMarkOnBoard({...element,x:element.x+shift,y:element.y+shift},board);
    if(setBoard({...board,elements:[...board.elements,next]}))setSelected(next.id);
  };
  const insertCode=(config:CodeConfig)=>{
    try{
      if(full&&!codeDialog?.element)return tr("图层数量已达上限。","Layer limit reached.");
      const original=codeDialog?.element;
      const element=codePlacement(board,{...(original??markElement("code",config.value,config.width,config.height)),kind:"code",value:config.value,width:config.width,height:config.height,angle:0,codeType:config.codeType,codeShowText:config.showText},!!original);
      if(setBoard({...board,elements:original?board.elements.map(e=>e.id===original.id?element:e):[...board.elements,element]})){setSelected(element.id);return;}
      return tr("无法保存编码图层。","Could not save the code layer.");
    }catch(e){const message=e instanceof Error?e.message:String(e);return message.includes(" / ")?tr(...message.split(" / ") as [string,string]):message;}
  };
  const changeSize=(dimension:"width"|"height",value:number)=>{
    if(board[dimension]===value)return;
    const next={...board,[dimension]:value};
    setBoard({...next,elements:next.elements.map(e=>keepMarkOnBoard(e,next))});
  };
  const remove=()=>{
    if(current&&setBoard({...board,elements:board.elements.filter(e=>e.id!==current.id)}))setSelected("");
  };
  const order=(direction:number)=>{
    if(!current)return;
    const list=[...board.elements],index=list.findIndex(e=>e.id===current.id),next=index+direction;
    if(next>=0&&next<list.length){
      [list[index],list[next]]=[list[next],list[index]];
      setBoard({...board,elements:list});
    }
  };
  const undo=(redo:boolean)=>{
    setDraft(undefined);setError("");setInvalidFields(new Set());
    setHistory(h=>{
      if(redo){const [current,...future]=h.future;return current?{past:[...h.past,h.current],current,future}:h;}
      const current=h.past.at(-1);
      return current?{past:h.past.slice(0,-1),current,future:[h.current,...h.future]}:h;
    });
  };
  const switchFace=(next:MarkFace)=>{if(busy||invalidFields.size||drag.current)return;setFace(next);setSelected("");setDraft(undefined);setError("");};
  const addTemplate=(kind:"shipping"|"code")=>{
    if(board.elements.length>MARK_MAX_ELEMENTS-2)return;
    const width=board.width-12,height=board.height-12;
    const details=`SKU: ${product.sku.slice(0,100)}\n${tr("毛重","Gross weight")}: ${product.weight} kg\n${tr("尺寸","Dimensions")}: ${product.length} × ${product.width} × ${product.height} mm`;
    const columns=Math.max(24,...details.split("\n").map(line=>Array.from(line).length));
    const elements=kind==="shipping"?[
      markElement("frame","",width,height),
      {...markElement("text",details,width-6,height-6),x:9,y:9,fontSize:Math.max(1,Math.min(12,(height-6)/5,(width-6)/columns))},
    ]:[
      {...markElement("text",product.sku.slice(0,160),width*.58,height*.6),y:Math.max(6,board.height*.23),fontSize:Math.min(14,height*.35,width*.06)},
      {...markElement("qr",product.sku.slice(0,120),width*.38,height),x:board.width-6-width*.38},
    ];
    if(setBoard({...board,elements:[...board.elements,...elements.map(e=>keepMarkOnBoard(e,board))]}))setSelected(elements.at(-1)!.id);
  };
  const startDrag=(event:PointerEvent<SVGElement>,element:MarkElement,mode:Drag["mode"])=>{
    if(event.button!==0)return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    svg.current?.focus();
    setSelected(element.id);
    drag.current={face,id:element.id,startX:event.clientX,startY:event.clientY,original:element,mode};
  };
  const moveDrag=(event:PointerEvent<SVGSVGElement>)=>{
    const start=drag.current,rect=svg.current?.getBoundingClientRect();
    if(!start||!rect?.width||start.face!==face)return;
    const round=(v:number)=>snapMm?Math.round(v/snapMm)*snapMm:Math.round(v*10)/10;
    const dx=(event.clientX-start.startX)*board.width/rect.width;
    const dy=(event.clientY-start.startY)*board.height/rect.height;
    if(!draft&&Math.hypot(event.clientX-start.startX,event.clientY-start.startY)<2)return;
    const e=start.original;
    let candidate: MarkElement;
    if (start.mode === "move") {
      candidate = { ...e, x: round(e.x + dx), y: round(e.y + dy) };
    } else if (start.mode === "rotate") {
      const cx = rect.left + ((e.x + e.width / 2) / board.width) * rect.width;
      const cy = rect.top + ((e.y + e.height / 2) / board.height) * rect.height;
      const deg = Math.round((Math.atan2(event.clientY - cy, event.clientX - cx) * 180) / Math.PI + 90);
      const norm = ((deg + 180) % 360 + 360) % 360 - 180;
      candidate = { ...e, angle: snapMm ? Math.round(norm / 15) * 15 : norm };
    } else {
      // Project pointer delta onto element's local rotated axes so resize works at ANY angle!
      const rad = (-e.angle * Math.PI) / 180;
      const ldx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const ldy = dx * Math.sin(rad) + dy * Math.cos(rad);
      candidate = {
        ...e,
        width: Math.max(1, Math.min(board.width - e.x, round(e.width + ldx))),
        height: Math.max(1, Math.min(board.height - e.y, round(e.height + ldy))),
      };
    }
    const next=keepMarkOnBoard(candidate,board);
    if(next.kind==="code"){try{codeLayout({codeType:next.codeType!,value:next.value,width:next.width,height:next.height,showText:next.codeShowText!==false});}catch{return;}}
    setDraft(next);
  };
  const finishDrag=()=>{
    if(drag.current&&draft&&drag.current.id===draft.id)replace(draft);
    drag.current=null;setDraft(undefined);
  };
  const addImage=async(file?:File,target?:MarkElement)=>{
    if(!file||busy||(!target&&full))return;
    setBusy(true);setError("");
    try{
      const imported=await importMarkImage(file);
      if(target?.kind==="image"){
        const scale=Math.min(target.width/imported.width,target.height/imported.height);
        const width=imported.width*scale,height=imported.height*scale;
        replace({...target,value:imported.data,width,height,x:target.x+(target.width-width)/2,y:target.y+(target.height-height)/2});
      }else{
        const scale=Math.min((board.width-12)/imported.width,(board.height-12)/imported.height);
        add(markElement("image",imported.data,Math.max(1,imported.width*scale),Math.max(1,imported.height*scale)));
      }
    }catch{setError(tr("无法读取图片。请上传不超过 8 MB 的 PNG、JPEG、WebP 或 SVG。","Upload a readable PNG, JPEG, WebP or SVG up to 8 MB."));}
    finally{setBusy(false);}
  };
  const importProject=async(file?:File)=>{
    if(!file)return;
    setBusy(true);setError("");
    try{
      if(file.size>MARK_PROJECT_LIMIT)throw new Error();
      if(record(parseMarkProject(await file.text())))setSelected("");
    }catch{setError(tr("请选择 CargoFit 唛头 JSON。BoxStudio 文件请先导出 SVG 或 PNG，再导入到对应画板。","Choose a CargoFit mark JSON. For BoxStudio, export an SVG or PNG and import it into the desired artboard."));}
    finally{setBusy(false);}
  };
  const exportAs=async(format:"svg"|"png"|"json")=>{
    // A rejected draft leaves the last valid artwork in history. Never export that
    // snapshot as if the invalid dimensions currently shown had been accepted.
    if(busy||invalidFields.size>0)return;
    const name=safeFilename(product.sku);
    const stem=`${name}-${safeFilename(faceLabel(face))}`;
    setBusy(true);setError("");
    try {
      if(format!=="json"&&MARK_FACES.some(f=>markCodeIssues(boards[f]).length))throw Error(tr("请先移开覆盖编码的图层，并保留安全边距。","Clear overlapping layers and preserve the code safe margin before export."));
      if(format==="json")downloadMark(new Blob([markProjectText(history.current)],{type:"application/json"}),`${name}-${labels.title}.json`);
      if(format==="svg")downloadMark(new Blob([markBoardSvg(board)],{type:"image/svg+xml"}),`${stem}.svg`);
      if(format==="png"){
        const pixels=Math.min(8192,Math.round(Math.max(board.width,board.height)*300/25.4));
        const url=URL.createObjectURL(new Blob([markBoardSvg(board,pixels)],{type:"image/svg+xml"}));
        try {
          const image=new Image();image.src=url;await image.decode();
          const canvas=document.createElement("canvas");canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
          canvas.getContext("2d")!.drawImage(image,0,0);
          const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error()),"image/png"));
          downloadMark(new Blob([withPngPhysicalSize(new Uint8Array(await blob.arrayBuffer()),board.width,board.height) as BlobPart],{type:"image/png"}),`${stem}.png`);
        }finally{URL.revokeObjectURL(url);}
      }
    }catch{setError(tr("导出失败，请重试或改用 SVG。","Export failed. Retry or choose SVG."));}
    finally{setBusy(false);}
  };
  const apply=()=>onApply(parseShippingMark({artwork:history.current}));
  const safe=MARK_SAFE_AREA;

  return <FeatureDialog wide title={tr("唛头设计工作台","Shipping mark studio")} subtitle={product.sku} onClose={onClose}
    footer={<><p role="status">{error||codeIssues[0]||(invalidFields.size?tr("请修正当前标红的数字。","Correct the highlighted numbers."):tr("应用后仍需在货物设置中保存。SVG 保留毫米尺寸。","Apply the marks, then save Cargo settings. SVG retains physical dimensions."))}</p><button type="button" className="button" onClick={onClose}>{tr("取消","Cancel")}</button><button type="button" className="button primary" disabled={busy||invalidFields.size>0||MARK_FACES.some(f=>markCodeIssues(boards[f]).length)} onClick={apply}>{tr("应用到当前 SKU","Apply to SKU")}</button></>}>
    <div className="mark-studio" aria-busy={busy} onPaste={event=>{
      const file=Array.from(event.clipboardData.files).find(item=>item.type.startsWith("image/"));
      if(file){event.preventDefault();void addImage(file);}
    }}>
      <div className="mark-studio-top">
        <div className="mark-face-switch" role="group" aria-label={tr("唛头画板","Mark artboards")}>
          {MARK_FACES.map(f=><button type="button" key={f} className="button" aria-pressed={face===f} disabled={busy||invalidFields.size>0} onClick={()=>switchFace(f)}><Box size={15}/><span>{faceLabel(f)}<small>{boards[f].width} × {boards[f].height} mm</small></span></button>)}
        </div>
        <div className="mark-actions">
          {(face==="back"||face==="oppositeSide")&&history.current[face]!==undefined&&<button type="button" className="button small" disabled={busy||invalidFields.size>0} onClick={()=>{const next={...history.current};delete next[face];if(record(next))setSelected("");}}>{tr("恢复相对面继承","Restore opposite-face inheritance")}</button>}
          <button type="button" className="button small" disabled={busy} onClick={()=>projectInput.current?.click()}><Upload size={14}/>{tr("载入 JSON","Import JSON")}</button>
          <details className="mark-export"><summary className="button small"><Download size={14}/>{tr("导出","Export")}</summary>
            <div>{(["svg","png","json"] as const).map(format=><button key={format} type="button" className="button small" disabled={busy||invalidFields.size>0} onClick={event=>{event.currentTarget.closest("details")!.open=false;void exportAs(format);}}>{format.toUpperCase()} · {format==="json"?tr("全部画板","All artboards"):faceLabel(face)}</button>)}</div>
          </details>
        </div>
      </div>
      <p className="mark-face-note">{tr("背面与另一侧默认继承正唛与侧唛；编辑后独立保存。空画板显示默认 SKU。顶底面独立。六面精确贴标仅适用于普通矩形箱。","Back and opposite side inherit front and side until edited. Empty artboards show the default SKU. Top and bottom are independent. Exact six-face placement applies to rectangular cartons only.")}</p>
      <input ref={imageInput} hidden type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";void addImage(file);}}/>
      <input ref={replaceImageInput} hidden type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";if(current?.kind==="image")void addImage(file,current);}}/>
      <input ref={projectInput} hidden type="file" accept="application/json,.json" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";void importProject(file);}}/>
      <div className="mark-workgrid">
        <section className="mark-stage-panel" aria-label={tr("设计画布","Design canvas")}>
          <div className="mark-toolbar">
            <div className="mark-actions" role="group" aria-label={tr("添加图层","Add layer")}>
              <button type="button" className="button small" disabled={busy||full} onClick={()=>add(markElement("text",product.sku.slice(0,120),Math.max(12,board.width*.55),Math.max(10,board.height*.25)))}><Type size={15}/>{kindLabel("text")}</button>
              <button type="button" className="button small" disabled={busy||full} onClick={()=>imageInput.current?.click()}><ImagePlus size={15}/>{tr("上传 Logo／图片","Upload logo or image")}</button>
              <button type="button" className="button small" disabled={busy||full} onClick={()=>setCodeDialog({type:"qrcode"})}><QrCode size={15}/>{kindLabel("qr")}</button>
              <button type="button" className="button small" disabled={busy||full} onClick={()=>setCodeDialog({})}><Barcode size={15}/>{tr("条码生成器","Code generator")}</button>
              <button type="button" className="button small" disabled={busy||full} onClick={()=>add(markElement("frame","",board.width-12,board.height-12))}><Frame size={15}/>{kindLabel("frame")}</button>
            </div>
            <button type="button" className="button small" disabled={busy||full} aria-expanded={showSymbols} onClick={()=>setShowSymbols(v=>!v)}><Package size={15}/>{tr("搬运图标","Handling symbols")}</button>
            <div className="mark-actions" role="group" aria-label={tr("编辑历史","Edit history")}>
              <button type="button" className="button small" aria-label={tr("撤销","Undo")} disabled={busy||!history.past.length} onClick={()=>undo(false)}><Undo2 size={16}/></button>
              <button type="button" className="button small" aria-label={tr("重做","Redo")} disabled={busy||!history.future.length} onClick={()=>undo(true)}><Redo2 size={16}/></button>
            </div>
          </div>
          {showSymbols&&<div className="mark-symbol-library" role="group" aria-label={tr("上传的唛头图标库","Uploaded shipping mark symbols")}>
            {SHIPPING_MARK_SYMBOLS.map(symbol=>{
              const size=Math.min(board.width,board.height)*.45;
              const element=markElement("symbol",symbol.id,size,size);
              const icon={width:40,height:40,elements:[{...element,x:2,y:2,width:36,height:36}]};
              return <button type="button" key={symbol.id} className="button small" disabled={busy||full} onClick={()=>{add(element);setShowSymbols(false);}}>
                <span className="mark-symbol-thumbnail" aria-hidden="true" style={{backgroundImage:`url("${markArtworkUrl(icon)}")`}}/>
                <span>{tr(symbol.zh,symbol.en)}</span>
              </button>;
            })}
          </div>}
          <div className="mark-stage" onDragOver={event=>{
            if(event.dataTransfer.types.includes("Files")){event.preventDefault();event.dataTransfer.dropEffect="copy";}
          }} onDrop={event=>{
            if(!event.dataTransfer.files.length)return;
            event.preventDefault();
            void addImage(event.dataTransfer.files[0]);
          }}>
            <svg ref={svg} tabIndex={0} aria-label={faceLabel(face)} viewBox={`0 0 ${board.width} ${board.height}`}
              style={{width:`min(100%, ${420 * board.width/board.height}px)`}}
              onPointerDown={()=>setSelected("")} onPointerMove={moveDrag} onPointerUp={finishDrag}
              onPointerCancel={()=>{drag.current=null;setDraft(undefined);}}
              onKeyDown={event=>{
                const offsets:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
                const delta=offsets[event.key];
                if(!current||busy)return;
                if(delta){event.preventDefault();const step=event.shiftKey?5:1;replace({...current,x:current.x+delta[0]*step,y:current.y+delta[1]*step});}
                if(event.key==="Delete"){event.preventDefault();remove();}
              }}>
              <image href={source} width={board.width} height={board.height} pointerEvents="none"/>
              {grid&&<><defs><pattern id="mark-studio-grid" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="#0d766b" strokeOpacity=".25" strokeWidth=".35"/></pattern></defs>
                <rect width={board.width} height={board.height} fill="url(#mark-studio-grid)" pointerEvents="none"/></>}
              <rect x={safe} y={safe} width={board.width-safe*2} height={board.height-safe*2} fill="none" stroke="#4b8881" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" pointerEvents="none"/>
              {visualBoard.elements.map(e=><rect key={e.id} x={e.x} y={e.y} width={e.width} height={e.height} transform={`rotate(${e.angle} ${e.x+e.width/2} ${e.y+e.height/2})`} fill="transparent" stroke={selected===e.id?"#087e74":"none"} strokeWidth="1.5" vectorEffect="non-scaling-stroke" className="mark-hit" onPointerDown={event=>{if(!busy)startDrag(event,e,"move");}}/>)}
              {current && (
                <g transform={`rotate(${current.angle} ${current.x + current.width / 2} ${current.y + current.height / 2})`}>
                  <circle
                    cx={current.x + current.width}
                    cy={current.y + current.height}
                    r={Math.max(board.width, board.height) * 0.014}
                    fill="#087e74"
                    stroke="white"
                    vectorEffect="non-scaling-stroke"
                    className="mark-resize"
                    onPointerDown={(event) => { if (!busy) startDrag(event, current, "resize"); }}
                  />
                  {current.kind !== "code" && (
                    <>
                      <line
                        x1={current.x + current.width / 2}
                        y1={current.y}
                        x2={current.x + current.width / 2}
                        y2={Math.max(0, current.y - Math.max(board.width, board.height) * 0.04)}
                        stroke="#087e74"
                        strokeWidth="1"
                        vectorEffect="non-scaling-stroke"
                      />
                      <circle
                        cx={current.x + current.width / 2}
                        cy={Math.max(0, current.y - Math.max(board.width, board.height) * 0.04)}
                        r={Math.max(board.width, board.height) * 0.013}
                        fill="#f59e0b"
                        stroke="white"
                        vectorEffect="non-scaling-stroke"
                        style={{ cursor: "grab" }}
                        onPointerDown={(event) => { if (!busy) startDrag(event, current, "rotate"); }}
                      />
                    </>
                  )}
                </g>
              )}
            </svg>
          </div>
          <div className="mark-stage-footer">
            <span>{board.width} × {board.height} mm · {tr("安全边距","Safe margin")} {safe} mm</span>
            <div className="mark-actions"><label><input type="checkbox" checked={grid} onChange={e=>setGrid(e.target.checked)}/>{tr("网格","Grid")}</label>
              <label>{tr("吸附步长","Snap interval")} <select aria-label={tr("唛头吸附步长","Artwork snap interval")} value={snapMm} onChange={e=>setSnapMm(Number(e.target.value))}>
                <option value={0}>{tr("关闭","Off")}</option>{[1,2,5,10].map(mm=><option key={mm} value={mm}>{mm} mm</option>)}
              </select></label></div>
          </div>
        </section>
        <aside className="mark-inspector">
          <section>
            <h3>{faceLabel(face)} · {tr("画板","Artboard")}</h3>
            <div className="mark-property-grid">
              {(["width","height"] as const).map(field=><label key={`${face}-${field}`}>{field==="width"?tr("宽度 mm","Width mm"):tr("高度 mm","Height mm")}<NumericInput ariaLabel={field==="width"?tr("画板宽度","Artboard width"):tr("画板高度","Artboard height")} value={board[field]} min={20} max={2000} precision={1} showError onValidityChange={v=>numericValidity("board-"+field,v)} onValueChange={v=>{if(!busy)changeSize(field,v);}}/></label>)}
            </div>
            <div className="mark-actions">
              {[250,200].map(w=><button key={w} className="button small" type="button" disabled={busy} onClick={()=>{const next={...board,width:w,height:w*.32};setBoard({...next,elements:board.elements.map(e=>keepMarkOnBoard(e,next))});}}>{w} × {w*.32}</button>)}
              <button className="button small" type="button" disabled={busy||board.elements.length>MARK_MAX_ELEMENTS-2} onClick={()=>addTemplate("shipping")}>{tr("运输字段","Shipping fields")}</button>
              <button className="button small" type="button" disabled={busy||board.elements.length>MARK_MAX_ELEMENTS-2} onClick={()=>addTemplate("code")}>{tr("SKU + QR","SKU + QR")}</button>
            </div>
            {oversized&&<p className="mark-warning">{tr("画板大于当前箱面。普通箱体三维预览会等比缩小，导出仍按画板尺寸；请核对实际贴标空间。","The artboard exceeds this carton face. The rectangular 3D preview scales it down; export retains artboard dimensions. Verify the actual label space.")}</p>}
            {warnings.length>0&&<p className="mark-warning">{warnings.length} {tr("个图层超出安全边距","layers cross the safe margin")}</p>}
          </section>
          <section>
            <h3>{tr("图层","Layers")} <small>{board.elements.length}/{MARK_MAX_ELEMENTS}</small></h3>
            {board.elements.length===0&&<p>{tr("添加文字、图片或模板开始排版。","Add text, an image or a template to start.")}</p>}
            <div className="mark-layer-list" role="group" aria-label={tr("选择图层","Select layer")}>
              {[...board.elements].reverse().map(e=><button key={e.id} type="button" className="button small" disabled={busy} aria-pressed={e.id===selected} onClick={()=>setSelected(e.id)}>{e.kind==="code"?e.codeType:kindLabel(e.kind)}{(e.kind==="text"||e.kind==="qr"||e.kind==="barcode"||e.kind==="code")&&<span>{e.value.split("\n")[0]}</span>}</button>)}
            </div>
            {current&&<div className="mark-layer-props" key={current.id}>
              {current.kind==="image"&&<button type="button" className="button small" disabled={busy} onClick={()=>replaceImageInput.current?.click()}><ImagePlus size={14}/>{tr("替换图片","Replace image")}</button>}
              {current.kind==="code"&&<button type="button" className="button" onClick={()=>setCodeDialog({element:current})}>{tr("编辑编码、尺寸与文字","Edit code, size and caption")}</button>}
              {(current.kind==="text"||current.kind==="qr")&&<label>{current.kind==="qr"?tr("二维码内容","QR content"):kindLabel("text")}<textarea rows={current.kind==="text"?3:2} maxLength={current.kind==="qr"?160:480} disabled={busy} value={current.value} onChange={e=>replace({...current,value:e.target.value})}/></label>}
              {current.kind==="barcode"&&<label>Code 39
                <input maxLength={32} disabled={busy} value={current.value} onChange={e=>{
                  const value=e.target.value.toUpperCase();
                  if(isCode39(value))replace({...current,value});
                  else setError(tr("Code 39 支持大写字母、数字、空格及 - . $ / + %。","Code 39 supports uppercase letters, digits, spaces and - . $ / + %."));
                }}/></label>}
              <div className="mark-property-grid">
                {(["x","y",...(current.kind==="code"?[]:["width","height","angle"] as const),...(current.kind==="text"?["fontSize"] as const:[])] as const).map(field=>{
                  const label={x:"X mm",y:"Y mm",width:tr("宽 mm","W mm"),height:tr("高 mm","H mm"),angle:tr("角度 °","Angle °"),fontSize:tr("字号 mm","Type size mm")}[field];
                  return <label key={field}>{label}<NumericInput ariaLabel={label} value={current[field]} min={field==="angle"?-180:field==="x"||field==="y"?0:1}
                    max={field==="angle"?180:field==="fontSize"?250:field==="x"?board.width-current.width:field==="y"?board.height-current.height:field==="width"?board.width-current.x:board.height-current.y} precision={1} showError onValidityChange={v=>numericValidity(current.id+"-"+field,v)} onValueChange={v=>{if(!busy)replace({...current,[field]:v});}}/></label>;
                })}
              </div>
              {(current.kind==="text"||current.kind==="frame"||current.kind==="symbol")&&<div className="mark-actions"><label>{tr("颜色","Color")} <input type="color" aria-label={tr("图层颜色","Layer color")} disabled={busy} value={current.color} onChange={e=>replace({...current,color:e.target.value})}/></label>{current.kind==="text"&&<label><input type="checkbox" checked={current.bold} disabled={busy} onChange={e=>replace({...current,bold:e.target.checked})}/>{tr("粗体","Bold")}</label>}</div>}
              <div className="mark-actions">
                <button type="button" className="button small" disabled={busy} onClick={()=>replace({...current,x:(board.width-current.width)/2})}>{tr("水平居中","Center X")}</button>
                <button type="button" className="button small" disabled={busy} onClick={()=>replace({...current,y:(board.height-current.height)/2})}>{tr("垂直居中","Center Y")}</button>
                <button type="button" className="button small" aria-label={tr("上移图层","Raise layer")} disabled={busy||board.elements.at(-1)?.id===current.id} onClick={()=>order(1)}><ArrowUp size={14}/></button>
                <button type="button" className="button small" aria-label={tr("下移图层","Lower layer")} disabled={busy||board.elements[0]?.id===current.id} onClick={()=>order(-1)}><ArrowDown size={14}/></button>
                <button type="button" className="button small" aria-label={tr("复制图层","Duplicate layer")} disabled={busy||full} onClick={()=>add({...current,id:crypto.randomUUID(),x:current.x+3,y:current.y+3})}><Copy size={14}/></button>
                <button type="button" className="button small" aria-label={tr("删除图层","Delete layer")} disabled={busy} onClick={remove}><Trash2 size={14}/></button>
              </div>
            </div>}
          </section>
          <section className="mark-batch-panel" aria-label={tr("内置批量唛头 CSV/TSV 渲染", "Built-in batch shipping mark CSV/TSV renderer")}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:6}}>
              <h3 style={{margin:0}}>{tr("批量唛头 (CSV/TSV)","Batch marks (CSV/TSV)")}</h3>
              <button type="button" className="button small" onClick={()=>setBatchOpen(v=>!v)}>
                {batchOpen?tr("收起","Hide"):tr("展开批量导入","Open batch import")}
              </button>
            </div>
            {batchOpen&&<div style={{display:"grid",gap:6,marginTop:8}}>
              <label style={{fontSize:11}}>
                {tr("导入 CSV/TSV 文件（≤5 MB，≤10,000 行）","Import CSV/TSV file (≤5 MB, ≤10,000 rows)")}
                <LocalFilePicker type="file" accept=".csv,.tsv,.txt" onChange={async e=>{
                  const f=e.target.files?.[0];
                  e.target.value="";
                  if(!f)return;
                  setBatchUploadError("");
                  if(f.size>BATCH_MARKS_MAX_BYTES){
                    setBatchUploadError(tr("文件超过 5 MB 安全上限，请拆分后导入。","File exceeds the 5 MB safety limit. Split the file and retry."));
                    return;
                  }
                  try{
                    const text=await f.text();
                    setBatchCsv(text);
                  }catch{
                    setBatchUploadError(tr("无法读取所选文件，工作区数据未受影响。","Could not read the selected file. Workspace data is intact."));
                  }
                }}/>
              </label>
              {batchUploadError&&<p style={{margin:0,fontSize:11,color:"#b91c1c"}} role="alert">{batchUploadError}</p>}
              <label style={{fontSize:11}}>
                {tr("批量数据（首行为字段名，支持引号逗号与多行）","Batch table (header row first; quoted commas & multiline supported)")}
                <textarea ref={batchField} rows={4} spellCheck={false} autoCorrect="off" value={batchCsv} onChange={e=>{setBatchUploadError("");setBatchCsv(e.target.value);}} style={{fontFamily:"monospace",fontSize:11}}/>
              </label>
              <label style={{fontSize:11}}>
                {tr("模板变量（如 {{SKU}} {{PO}}，也支持画板图层直接写 {{变量}} 绑定六面）","Template variables (e.g. {{SKU}} {{PO}}; board layers with {{VAR}} also bind across faces)")}
                <textarea rows={3} spellCheck={false} autoCorrect="off" value={batchTemplate} onChange={e=>setBatchTemplate(e.target.value)} style={{fontFamily:"monospace",fontSize:11}}/>
              </label>
              <label style={{fontSize:11,display:"flex",alignItems:"center",gap:6}}>
                <input type="checkbox" checked={batchAllFaces} onChange={e=>setBatchAllFaces(e.target.checked)}/>
                {tr("ZIP 导出绑定全部 6 面（未勾仅当前面）","Bind all 6 faces in SVG ZIP export (unchecked: current face only)")}
              </label>
              <div style={{fontSize:11,color:totalBatchErrors?"#b91c1c":"#0f766e",fontWeight:600}}>
                {batchParsing
                  ? tr("正在后台 Worker 线程解析与校验六面变量…","Parsing & validating six-face variables in background Worker…")
                  : `${tr("有效行","Valid rows")}: ${batchResult.rendered.length} · ${tr("校验错误","Validation errors")}: ${totalBatchErrors}`}
              </div>
              {batchResult.errors.length>0&&<ul style={{margin:0,paddingLeft:16,fontSize:11,color:"#b91c1c"}}>
                {batchResult.errors.slice(0,8).map((err,idx)=><li key={`csv-${idx}`}>{labels.row} {err.rowNumber} · {labels.diagnostic(err.message)}</li>)}
                {batchResult.errors.length>8&&<li>{tr("另有 {0} 条表格错误未展开", "+{0} more table errors", [batchResult.errors.length-8])}</li>}
              </ul>}
              {batchBindingErrors.length>0&&<ul style={{margin:0,paddingLeft:16,fontSize:11,color:"#b91c1c"}} role="alert">
                {batchBindingErrors.slice(0,8).map((err,idx)=><li key={`bind-${idx}`}>{labels.row} {err.rowNumber} · {faceLabel(err.face as MarkFace)} · {kindLabel(err.layerKind as MarkKind)} ({err.layerId.slice(0,8)}) · {labels.diagnostic(err.message)}</li>)}
                {batchBindingErrors.length>8&&<li>{tr("另有 {0} 条箱面绑定错误未展开", "+{0} more board binding errors", [batchBindingErrors.length-8])}</li>}
              </ul>}
              {batchTemplateBoards[face]&&<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",fontSize:11,gap:6}}>
                <span style={{color:"#0f766e"}}>{tr("已保留原画板变量模板（切换记录不丢失）","Original board template preserved across row switches")}</span>
                <button type="button" className="button small" onClick={restoreBatchTemplateOnFace}>{tr("恢复模板","Restore template")}</button>
              </div>}
              {batchResult.rendered.length>0&&<>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",fontSize:11,gap:6}}>
                  <span>{tr("第","Page")} {safeBatchPage+1} / {batchTotalPages} ({safeBatchPage*BATCH_PAGE_SIZE+1}–{Math.min((safeBatchPage+1)*BATCH_PAGE_SIZE,batchResult.rendered.length)} / {batchResult.rendered.length})</span>
                  <div className="mark-actions">
                    <button type="button" className="button small" disabled={safeBatchPage<=0} onClick={()=>setBatchPage(p=>Math.max(0,p-1))}>{tr("上一页","Prev")}</button>
                    <button type="button" className="button small" disabled={safeBatchPage>=batchTotalPages-1} onClick={()=>setBatchPage(p=>Math.min(batchTotalPages-1,p+1))}>{tr("下一页","Next")}</button>
                  </div>
                </div>
                <div style={{display:"grid",gap:4,maxHeight:150,overflowY:"auto"}}>
                  {batchPageRows.map(r=><div key={r.rowNumber} style={{border:"1px solid var(--line,#cbd5e1)",borderRadius:6,padding:6,fontSize:11,display:"flex",justifyContent:"space-between",gap:6,alignItems:"center"}}>
                    <pre style={{margin:0,whiteSpace:"pre-wrap",fontSize:10,flex:1}}>{r.text}</pre>
                    <button type="button" className="button small" disabled={busy||full||batchBlocked} onClick={()=>applyBatchRowToBoard(r.rowNumber,r.text)}>{tr("载入画板","Apply")}</button>
                  </div>)}
                </div>
              </>}
              {batchExportProgress&&<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",fontSize:11,gap:6}}>
                <span>{tr("正在导出","Exporting")} {batchExportProgress.done} / {batchExportProgress.total}…</span>
                <button type="button" className="button small" onClick={()=>{batchExportAbortRef.current?.abort();}}>{tr("取消","Cancel")}</button>
              </div>}
              <div className="mark-actions">
                <button type="button" className="button small primary" disabled={batchBlocked} onClick={()=>void exportBatchSvgZip()}>
                  <Download size={14}/>{tr("导出独立 SVG 压缩包 (.zip)","Export SVG ZIP (.zip)")} ({batchResult.rendered.length})
                </button>
                <button type="button" className="button small" disabled={batchBlocked} onClick={()=>void exportBatchPrintHtml()}>
                  <Download size={14}/>{tr("批量打印页 (.html)","Print sheet (.html)")}
                </button>
                <button type="button" className="button small" disabled={batchBlocked} onClick={()=>void exportBatchJson()}>
                  <Download size={14}/>{tr("数据 (.json)","Data (.json)")}
                </button>
              </div>
            </div>}
          </section>
          <section className="mark-studio-bridge">
            <Link className="button small primary" href="/tools/carton-box-designer">{tr("内置纸箱制版与刀模工作台 (FEFCO)", "Built-in Carton & Dieline Studio")}</Link>
            <a className="button small" href={BOXSTUDIO_MARKS} target="_blank" rel="noopener noreferrer"><ExternalLink size={14}/>{tr("外部 BoxStudio 参考","External BoxStudio reference")}</a>
          </section>
        </aside>
        <div className="mark-live-preview">
          <ShippingMark3DPreview boards={previewBoards} activeFace={face} productDims={product} onSelectFace={switchFace}/>
        </div>
      </div>
      {codeDialog&&<CodeGeneratorDialog key={codeDialog.element?.id??codeDialog.type??"new"} variables={codeVariables} editing={!!codeDialog.element} initial={codeDialog.element?{codeType:codeDialog.element.codeType!,value:codeDialog.element.value,width:codeDialog.element.width,height:codeDialog.element.height,showText:codeDialog.element.codeShowText!==false}:codeDialog.type?{codeType:codeDialog.type,value:product.sku,width:40,height:40,showText:false}:undefined} onInsert={insertCode} onClose={()=>setCodeDialog(undefined)}/>}
    </div>
  </FeatureDialog>;
}

export function ShippingMarkEditor({mark,product,onChange}:{mark?:ShippingMark;product:Bounds;onChange:(mark?:ShippingMark)=>void}) {
  useLanguage();
  const [open,setOpen]=useState(false);
  const faces=mark?.artwork?MARK_FACES.filter(f=>!!resolveMarkBoard(mark.artwork,f)?.elements.length):[];
  return <section className="mark-entry" aria-label={tr("自定义箱标与唛头","Custom carton label and shipping mark")}>
    <div><h3>{tr("箱标与唛头","Carton shipping marks")}</h3>
      <p>{faces.length?faces.map(faceLabel).join(" · "):mark?.text||mark?.image?tr("已保存自定义唛头","Custom mark saved"):tr("当前箱面显示 SKU","Carton faces display the SKU")}</p>
    </div>
    <div className="mark-actions">
      {mark&&<button type="button" className="button small" onClick={()=>onChange(undefined)}>{tr("恢复默认 SKU","Restore default SKU")}</button>}
      <button type="button" className="button small" onClick={()=>setOpen(true)}><Pencil size={14}/>{tr("设计六面唛头","Design six-face marks")}</button>
    </div>
    {open&&<ShippingMarkStudio mark={mark} product={product} onClose={()=>setOpen(false)} onApply={next=>{onChange(next);setOpen(false);}}/>}
  </section>;
}
