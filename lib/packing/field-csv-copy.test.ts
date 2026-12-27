import {describe,expect,it} from "vitest";
import {runInNewContext} from "node:vm";
import {pack} from "./engine";
import {CONTAINER_PRESETS} from "./presets";
import {issueDeliveryIdentity} from "./delivery-identity";
import {customerReport,offlineFieldHtml} from "./field-report";
import {appendOperation,emptyOperationRecords,operationCsv} from "./operations";
import {appendFieldEvent,emptyFieldJournal} from "./field-journal";
import {fieldEventsCsv} from "./field-delivery";
import {appendWeightMeasurement,emptyWeighingRecords,weighingCsv} from "./weighing";
import {parseCsvRecords} from "./csv";
import {prepareUiLanguage} from "./ui-supplement";
import {SUPPORTED_LANGUAGES,translateDiagnostic,translateUi} from "./translate-ui";
import {fieldCsvCopy} from "./field-csv-copy";
import {fieldGuideCopy} from "./field-guide-copy";
import {localizedPdfReviewScope} from "./pdf-review-locales";
import {askCargoFitCopilot,COPILOT_SUGGESTIONS} from "./copilot-assistant";
import {diagnosticText,matchedSuggestion} from "./copilot-copy";
import type {ProductInput} from "./types";

const product:ProductInput={id:"sku",sku:"TEST-QA",name:"TEST-QA",length:200,width:200,height:200,weight:10,quantity:2,priority:50,rotationPolicy:"fixed",stackable:true,maxStackLayers:0,color:"#338877"};
const products=[product],container=CONTAINER_PRESETS.find(p=>p.id==="20gp")!;
const plan=issueDeliveryIdentity(pack({mode:"mixed",strategy:"maximum",clearance:0,container,products}));
const log=appendOperation(plan,emptyOperationRecords(plan),"load:inspect","confirm","李","2026-qa");
const empty=emptyFieldJournal(plan);
const journal=appendFieldEvent(plan,empty,empty.context.atoms[0].id,"load",{deviceId:"qa",note:"=1+1"}).journal;
const weigh=appendWeightMeasurement(plan,emptyWeighingRecords(plan),{
  method:"gross-minus-tare",readingKg:3020,tareKg:3000,tareSource:"container plate",
  measuredAt:"2026-10-21T08:00:00.000Z",source:"Scale S1",reference:"Q1",note:"C1",
});
const before=JSON.stringify(plan);
const visible=(html:string)=>html.replace(/<script>[\s\S]*?<\/script>|<style>[\s\S]*?<\/style>|<[^>]+>/gu," ");
const replies=COPILOT_SUGGESTIONS.map(s=>askCargoFitCopilot(s.promptZh,plan,products));

it("retains the machine CSV contract if presentation copy is omitted",()=>{
  expect(operationCsv(plan,log)).toContain("taskZh,taskEn");
  expect(fieldEventsCsv(plan,journal)).toContain("scannedUnitId,action,affectedUnitId");
  expect(weighingCsv(plan,weigh)).toContain("gross-minus-tare,complete-load");
  expect(askCargoFitCopilot("40HQ",plan,products).intent).toBe("containers-roi");
});
for(const {code,dir,htmlLang} of SUPPORTED_LANGUAGES)describe(code,()=>{
  it("localizes pallet boundaries and loose reservations without interpreting SKU text",async()=>{
    await prepareUiLanguage(code);
    const sku="货品 / TEST-SS 验证: $&";
    const reserved=translateDiagnostic(sku+": loose cargo was not reserved / 未预留散装",code);
    const boundary=translateDiagnostic(sku+": cargo must remain within one complete pallet",code);
    expect(translateDiagnostic(sku,code)).toBe(sku);
    for(const issue of [reserved,boundary]){
      expect(issue.startsWith(sku+" · ")).toBe(true);
      const tail=issue.slice(sku.length+3);
      expect(tail).not.toContain(" / ");
      if(code!=="en")expect(tail).not.toMatch(/No cartons reserved|Carton exceeds/);
      if(!["zh","zh-TW","ja"].includes(code))expect(tail).not.toMatch(/[㐀-鿿]/u);
    }
  });
  it("localizes downloaded labels, all five review checks and offline progress without translating user data",async()=>{
    await prepareUiLanguage(code);
    const report=customerReport(plan,products,{language:code,customer:"李<QA>",order:"Q1",currency:"USD",freight:100});
    const offline=offlineFieldHtml(plan,products,null,code);
    const progress=runInNewContext(offline.split("<script>")[1].split("let hash=")[0]+";data.text;");
    expect(report).toContain("李&lt;QA&gt;");
    expect(progress.progress).toBe(fieldGuideCopy(code).progress);
    expect(progress.invalid).toBe(fieldGuideCopy(code).invalid);
    for(const html of [report,offline]){
      expect(html).toContain('lang="'+htmlLang+'" dir="'+dir+'"');
      expect(html.match(/data-review-check="/g)).toHaveLength(5);
      expect(visible(html)).toContain(product.sku);
      if(!["zh","zh-TW","ja"].includes(code))expect(visible(html).replaceAll("李","")).not.toMatch(/[\u3400-\u9fff]/u);
      if(code!=="en")expect(visible(html)).not.toMatch(/Container Loading Report|Offline loading guide|unload\/sku-|: unassigned|is unverified|read the guide by/i);
    }
    const gap=localizedPdfReviewScope(["","A gap of up to 50 mm was found between cartons. Verify gap filling or restraint and its effective capacity."],code);
    expect(gap).toContain("50 mm");
    if(code!=="en")expect(gap).not.toContain("A gap of up to");
    expect(JSON.stringify(plan)).toEqual(before);
  });
  it("uses one language per CSV and preserves source units, notes and identifiers",async()=>{
    await prepareUiLanguage(code);
    const copy=fieldCsvCopy(code),ops=operationCsv(plan,log,copy),field=fieldEventsCsv(plan,journal,new Map(),copy),weight=weighingCsv(plan,weigh,copy);
    for(const csv of [ops,field,weight]){
      const rows=parseCsvRecords(csv);
      expect(rows).toHaveLength(2);
      expect(rows[0]).toHaveLength(rows[1].length);
      expect(csv).not.toMatch(/taskZh|taskEn|,complete-load,|,gross-minus-tare,|,confirmed,|,none,/);
      if(!["zh","zh-TW","ja"].includes(code))expect(csv.replace("李","")).not.toMatch(/[\u3400-\u9fff]/u);
    }
    expect(ops).toContain("李");
    expect(ops).toContain(log.events[0].id);
    expect(field).not.toContain(",=1+1,");
    expect(weight).toContain("Scale S1");
    expect(copy.task({id:"load:install:x",phase:"loading",accessoryId:"x",requires:[],label:["安装附件：Kit：蓝","Install material: Kit：蓝"]})).toContain("Kit：蓝");
  });
  it("routes localized quick prompts by their declared meaning and retains every solver value",async()=>{
    await prepareUiLanguage(code);
    COPILOT_SUGGESTIONS.forEach((s,i)=>{
      expect(replies[i].intent).toBe(s.intent);
      expect(matchedSuggestion(translateUi(s.promptZh,code,s.promptEn),code)).toBe(s.intent);
      const data=diagnosticText(replies[i],plan,code);
      expect(data.metrics).toHaveLength(replies[i].metrics.length);
      if(!["zh","zh-TW","ja"].includes(code))expect(JSON.stringify(data)).not.toMatch(/[\u3400-\u9fff]/u);
      if(code!=="en")expect(JSON.stringify(data)).not.toMatch(/Results come from|No palletizable|Current 20GP|: unassigned|,complete-load,/);
    });
  });
});
