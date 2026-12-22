import {expect,it} from "vitest";
import {packLoadingWorkflow} from "./pack-loading";
import {DEFAULT_PALLET_BUILD} from "./loading-workflow";
import {DEFAULT_PACKAGING,bottomDeckKind,type BottomDeckKind,type PackagingSpec} from "./packaging";
import {unitContentsKey} from "./unit-envelope";
import {issueDeliveryIdentity} from "./delivery-identity";
import {emptyFieldJournal,unitTicket,unitTicketUrl} from "./field-journal";
import {fieldUnitHtml} from "./field-delivery";
import {fieldLabelCopy} from "./field-label-locales";
import {SUPPORTED_LANGUAGES} from "./ui-locales";
import type {UiLanguage} from "./ui-locales";

const input=packLoadingWorkflow({
 workflow:"pallet-only",mode:"mixed",strategy:"maximum",clearance:0,
 products:[{id:"sku-id",sku:'SKU <QA> & 1',name:"QA",length:400,width:300,height:200,weight:10,quantity:4,priority:50,rotationPolicy:"upright",stackable:true,maxStackLayers:0,maxTopLoadKg:1000,color:"#338877"}],
 container:{id:"c",name:"C",length:5000,width:2500,height:2500,doorWidth:2500,doorHeight:2500,maxWeight:10000},
 palletBuild:{...DEFAULT_PALLET_BUILD,maxPallets:1,config:{...DEFAULT_PALLET_BUILD.config,length:800,width:600,height:100,maxCargoHeight:400,weight:25}},
});
const deck=input.pallets![0],cargo=input.placements.filter(b=>b.palletIds?.includes(deck.id));
const provenance='QA <measurement> & "r1"';
const measured={version:1 as const,length:810,width:605,height:305,noseProtrusion:0,leftProtrusion:0,source:provenance,date:"2026-12-01",contentsKey:unitContentsKey(deck,cargo)};
const plan=issueDeliveryIdentity({...input,pallets:[{...deck,measuredEnvelope:measured}]}),journal=emptyFieldJournal(plan);
const id=journal.context.atoms.find(a=>a.kind==="pallet")!.id,origin="https://example.invalid";
const independentPrint:Record<UiLanguage,string>={zh:"打印","zh-TW":"列印",en:"Print",de:"Drucken",fr:"Imprimer",es:"Imprimir",pt:"Imprimir",ja:"印刷",ko:"인쇄",ar:"طباعة",ru:"Печать",it:"Stampa",pl:"Drukuj",nl:"Afdrukken"};

it.each(SUPPORTED_LANGUAGES)("writes the selected $code label without translating the ticket, the units or user evidence",async({code,htmlLang,dir})=>{
 const before=JSON.stringify([plan,journal]);
 const h=await fieldUnitHtml(plan,journal,id,origin,code,{lengthUnit:"in",weightUnit:"lb"}),copy=fieldLabelCopy(code);
 expect(h).toContain(`<html lang="${htmlLang}" dir="${dir}">`);
 expect(h).toContain(`>${independentPrint[code]}</button>`);
 for(const key of ["title","heading","bottom","envelope","cartons","scanHelp","association","layer","orderRow","cartonId"] as const){
  expect(h).toContain(copy[key]);
  if(code!=="en")expect(copy[key]).not.toBe(fieldLabelCopy("en")[key]);
 }
 expect(h).toContain(copy.deck[bottomDeckKind(deck.packaging,deck.dz)]);
 expect(h).toContain(`${copy.size} in / ${copy.weight} lb`);expect(h).toContain("15.748 × 11.811 × 7.874");
 expect(h).toContain("QA &lt;measurement&gt; &amp; &quot;r1&quot;");expect(h).toContain("SKU &lt;QA&gt; &amp; 1");
 expect(h).not.toMatch(/<measurement>|<QA>|<script\b/);
 expect(h).toContain(`<bdi dir="ltr">${id}</bdi>`); expect(h).toContain(plan.deliveryIdentity!.revisionId);
 const expected=await (await import("qrcode")).toString(unitTicketUrl(unitTicket(plan,id),origin),{type:"svg",errorCorrectionLevel:"M",margin:4,width:256});
 expect(h.match(/<svg[^]*?<\/svg>/)?.[0]).toBe(expected.trimEnd());
 expect(h).toContain("@media print");expect(h).toContain("thead{display:table-header-group}");expect(h).toContain("tr{break-inside:avoid}");
 expect(JSON.stringify([plan,journal])).toBe(before);
});
it("covers all five deck constructions and never substitutes the English description in other languages",()=>{
 const cases:[Partial<PackagingSpec>,number,BottomDeckKind][]=[
  [{base:"solid"},144,"solid"],[{base:"corner-feet"},144,"feet"],[{base:"block",bottomDeck:"grid"},144,"grid"],
  [{base:"block",bottomDeck:"none"},144,"none"],[{base:"block",bottomDeck:"runners"},144,"runners"],
  [{base:"block"},20,"solid"],
 ];
 for(const [partial,height,kind] of cases){
  const actual=bottomDeckKind({...DEFAULT_PACKAGING,...partial},height);expect(actual).toBe(kind);
  for(const {code} of SUPPORTED_LANGUAGES) {
   const d=fieldLabelCopy(code).deck;expect(d[actual].length).toBeGreaterThan(0);
   if(code!=="en")expect(d[actual]).not.toBe(fieldLabelCopy("en").deck[actual]);
  }
 }
});
it("preserves historical boolean callers' exact document choice",async()=>{
 expect(await fieldUnitHtml(plan,journal,id,origin,true)).toBe(await fieldUnitHtml(plan,journal,id,origin,"en"));
 expect(await fieldUnitHtml(plan,journal,id,origin,false)).toBe(await fieldUnitHtml(plan,journal,id,origin,"zh"));
});
