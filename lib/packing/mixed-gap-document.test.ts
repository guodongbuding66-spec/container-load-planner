import {describe,expect,it} from "vitest";
import {pack,restorePackingSnapshot} from "./engine";
import type {PackingRequest,ProductInput} from "./types";
import {createPackingListWorkbook} from "./packing-list-export";
import {SUPPORTED_LANGUAGES} from "./ui-locales";
import {translateUi} from "./translate-ui";
import {draftStampLabel} from "./export-locales";
import {GAP_FINDING_SOURCE,gapFindingText} from "./gap-finding-copy";
import {mixedGapText} from "./mixed-gap-copy";

function fixture(fail:boolean){
 const box:ProductInput={id:"box",sku:"A <用户>",name:"Original / اسم",quantity:2,length:300,width:300,height:300,weight:10,priority:50,rotationPolicy:"fixed",stackable:false,maxStackLayers:0,maxTopLoadKg:0,color:"#116677"};
 const products:ProductInput[]=[box,{...box,id:"drum",sku:"B",quantity:1,width:290,cargoShape:"cylinder",shapeAxis:"H"}];
 const req:PackingRequest={products,workflow:"direct",mode:"mixed",strategy:"practical",clearance:0,container:{id:"test",name:"Original vessel",category:"container",loadingAccess:"rear",length:1500,width:590,height:320,doorHeight:320,doorWidth:590,maxWeight:100}};
 const seed=pack(req);let i=0;const plan=restorePackingSnapshot(req,{...seed,placements:seed.placements.map(b=>({...b,x:b.productId==="box"?(i++*(fail?600:300)):0,y:b.productId==="box"?0:300,z:0}))});
 expect(plan.validation.valid).toBe(true);
 return {products,plan};
}
describe("mixed gap release documents",()=>{
 it.each(SUPPORTED_LANGUAGES.map(l=>l.code))("preserves failed vs unverified reason, localized draft stamp and unmodified source data: %s",async lang=>{
  const Excel=(await import("exceljs")).default;
  for(const fail of [false,true]){
   const {products,plan}=fixture(fail);const before=JSON.stringify({products,plan});
   const wb=new Excel.Workbook(),bytes=await createPackingListWorkbook(plan,products,{locale:lang,draftStamp:"FORMAL_VALIDATED",releaseNote:"STALE APPROVAL",invoiceNo:"GD/001"});
   await wb.xlsx.load(bytes as never);
   const ws=wb.getWorksheet("PACKING LIST")!,stamp=fail?"DRAFT_REVIEW_FAILED":"DRAFT_UNVERIFIED";
   expect(wb.keywords).toBe(stamp);expect(wb.subject).toBe("Release Status: "+stamp);
   expect(ws.getCell("A3").text).toContain(draftStampLabel(stamp,lang));
   expect(ws.getCell("G3").text).toBe(fail?gapFindingText(lang,"internal"):mixedGapText(lang));
   expect(ws.getCell("G3").alignment.wrapText).toBe(true);expect(ws.getCell("L3").master.address).toBe("G3");
   expect(ws.getCell("G2").text).toContain("GD/001");
   expect(ws.getRows(5,2)!.map(r=>r.getCell(2).text)).toContain("A <用户>");
   expect(ws.getRows(5,2)!.map(r=>r.getCell(3).text)).toContain("Original / اسم");
   expect(ws.getCell("D7").value).toMatchObject({formula:"SUM(D5:D6)",result:3});
   expect(JSON.stringify({products,plan})).toBe(before);
  }
  for(const kind of ["internal","wall"] as const){
   const [zh,en]=GAP_FINDING_SOURCE[kind];
   expect(translateUi(zh,lang,en)).toBe(gapFindingText(lang,kind));
   if(lang!=="en")expect(gapFindingText(lang,kind)).not.toBe(en);
  }
 });
 it("preserves a stricter user-supplied failed stamp on an unverified plan",async()=>{
   const {products,plan}=fixture(false),Excel=(await import("exceljs")).default,wb=new Excel.Workbook();
   await wb.xlsx.load(await createPackingListWorkbook(plan,products,{locale:"fr",draftStamp:"DRAFT_REVIEW_FAILED"}) as never);
   expect(wb.keywords).toBe("DRAFT_REVIEW_FAILED");expect(wb.getWorksheet("PACKING LIST")!.getCell("G3").text).toBe(mixedGapText("fr"));
 });
});
