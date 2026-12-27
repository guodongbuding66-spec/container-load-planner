import type {FieldCsvCopy} from "./field-csv-copy";
import {fieldCopy,withFieldErrorCopy} from "./field-notice";
import {reportMeasures,type ReportUnitSelection} from "./report-units";
import {bottomDeckKind} from "./packaging";
import {fieldLabelCopy} from "./field-label-locales";
import {getLanguageMeta,type UiLanguage} from "./ui-registry";
import {palletLoadEnvelope} from "./unit-envelope";
import {toCsvCell} from "./csv";
import {analyzeFieldJournal,assertFieldContext,unitTicket,unitTicketUrl,type FieldJournal} from "./field-journal";
import type {PackingResult} from "./types";
const esc=(v:unknown)=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));

/** A flat event CSV complements the lossless JSON; photos remain in JSON. */
export function fieldEventsCsv(plan:PackingResult,journal:FieldJournal,origins?:ReadonlyMap<string,{handoverId:string;revisionId:string;heads:string[]}>,copy?:FieldCsvCopy){
 assertFieldContext(plan,journal);
 const rows:unknown[][]=[copy?[...copy.events]:["planId","revision","revisionId","eventId","time","deviceId","scannedUnitId","action","affectedUnitId","loaded","condition","parentEventIds","note","photoNames"]];
 if(origins)rows[0].push(...(copy?.origins??["handoverId","sourceRevisionId","sourceEventHeads"]));
 for(const e of journal.events)for(const c of e.changes){const row:unknown[]=[journal.context.planId,journal.context.revision,journal.context.revisionId,e.id,e.at,e.deviceId,e.unitId,copy?.field(e.action)??e.action,c.id,c.state.loaded?1:0,copy?.condition[c.state.condition]??c.state.condition,c.parents.join(" | "),e.note,e.photos.map(p=>p.name).join(" | ")];if(origins){const source=origins.get(e.id);row.push(source?.handoverId??"",source?.revisionId??"",source?.heads.join(" | ")??"");}rows.push(row);}
 return rows.map(row=>row.map(v=>toCsvCell(v as string|number)).join(",")).join("\r\n");
}
export function fieldManifest(plan:PackingResult,journal:FieldJournal,unitId:string){
 assertFieldContext(plan,journal);const atom=journal.context.atoms.find(a=>a.id===unitId);if(!atom)throw withFieldErrorCopy(new Error("Unknown unit"),fieldCopy("找不到该现场单元。","The field unit could not be found."));
 const bindings=new Map(plan.deliveryIdentity!.units.map(u=>[u.unitId,u]));
 const ids=atom.kind==="pallet"?[...atom.children]:[atom.id];const boxes=new Map(plan.placements.map(b=>[b.id,b]));
 return {atom,rows:ids.map(id=>({unitId:id,box:boxes.get(bindings.get(id)!.localId)!})).sort((a,b)=>a.box.layer-b.box.layer||a.box.z-b.box.z||a.box.x-b.box.x||a.box.y-b.box.y),status:analyzeFieldJournal(journal).get(unitId)!};
}
export async function fieldUnitHtml(plan:PackingResult,journal:FieldJournal,unitId:string,origin:string,language:UiLanguage|boolean="zh",units?:Partial<ReportUnitSelection>|null){
 const u=reportMeasures(units);
 // Retain the historical boolean API for callers of the standalone exporter.
 const locale=typeof language==="boolean"?(language?"en":"zh"):language;
 const {htmlLang,dir}=getLanguageMeta(locale),t=fieldLabelCopy(locale);
 const {atom,rows}=fieldManifest(plan,journal,unitId),identity=plan.deliveryIdentity!;
 const qr=await import("qrcode");const link=unitTicketUrl(unitTicket(plan,unitId),origin),svg=await qr.toString(link,{type:"svg",errorCorrectionLevel:"M",margin:4,width:256});
 const binding=identity.units.find(u=>u.unitId===unitId)!,pallet=plan.pallets?.find(p=>p.id===binding.localId),box=plan.placements.find(b=>b.id===binding.localId);
 const measured=pallet?.measuredEnvelope?palletLoadEnvelope(pallet,rows.map(r=>r.box)):null;
 const exterior=pallet?`${u.lengths([pallet.dx,pallet.dy,Math.max(pallet.enclosureHeight??0,pallet.dz+Math.max(0,...rows.map(r=>r.box.z+r.box.dz-pallet.z-pallet.dz)))]," × ")} ${u.lengthUnit}`:box?`${u.lengths([box.dx,box.dy,box.dz]," × ")} ${u.lengthUnit}`:"";
 // Bidi isolates preserve the printed order of QR identifiers and coordinate triplets in RTL.
 const ltr=(v:unknown)=>`<bdi dir="ltr">${esc(v)}</bdi>`;
 const auto=(v:unknown)=>`<bdi dir="auto">${esc(v)}</bdi>`;
 return `<!doctype html><html lang="${htmlLang}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>${esc(t.title)}</title><style>body{font:15px system-ui;color:#163842;max-width:960px;margin:30px auto;padding:16px}p,td,th,h1,h2{overflow-wrap:anywhere}svg{width:256px;height:256px;max-width:100%}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bdd0d4;text-align:start;padding:8px}thead{display:table-header-group}tr{break-inside:avoid}@media print{body{margin:0;padding:0}button{display:none}}</style></head><body>
<h1>${esc(t.heading)}</h1><p>${ltr(identity.planId)} · ${ltr("v"+identity.revision)}<br>${ltr(identity.revisionId)}</p><h2>${ltr(unitId)}</h2>${svg}
${pallet?`<p>${esc(t.bottom)}: ${esc(t.deck[bottomDeckKind(pallet.packaging,pallet.dz)])}</p>`:""}${measured?`<p>${esc(t.envelope)}: ${ltr(u.lengths([measured.dx,measured.dy,measured.dz]," × ")+" "+u.lengthUnit)} · ${auto(pallet!.measuredEnvelope!.source)} · ${ltr(pallet!.measuredEnvelope!.date)}</p>`:""}
<p>${ltr(exterior)} · ${esc(t.cartons)}: ${rows.length} · ${ltr(u.w(atom.weightKg+(atom.kind==="pallet"?rows.reduce((n,r)=>n+r.box.weight,0):0))+" "+u.weightUnit)}</p>
<p>${esc(t.scanHelp)}</p><p>${esc(t.association)}</p><button onclick="window.print()">${esc(t.print)}</button>
<table><thead><tr><th>${esc(t.layer)}</th><th>SKU / ${esc(t.orderRow)}</th><th>${esc(t.cartonId)}</th><th>${ltr("XYZ "+u.lengthUnit)}</th><th>${esc(t.size)} ${u.lengthUnit} / ${esc(t.weight)} ${u.weightUnit}</th></tr></thead>
<tbody>${rows.map(({unitId,box:b})=>`<tr><td>${esc(b.layer)}</td><td>${auto(b.sku)}<br>${auto(b.productId)}</td><td>${ltr(unitId)}</td><td>${ltr(u.lengths([b.x,b.y,b.z]))}</td><td>${ltr(u.lengths([b.dx,b.dy,b.dz]," × "))}<br>${ltr(u.w(b.weight))}</td></tr>`).join("")}</tbody></table></body></html>`;
}
