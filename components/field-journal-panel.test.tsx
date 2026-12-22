import {afterEach,it,expect,vi} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import {FieldJournalPanel,FieldJournalWorkspace} from "./field-journal-panel";
import {setAppLanguage} from "./language";
import {fieldEventsCsv} from "../lib/packing/field-delivery";
import {parseCsvRecords} from "../lib/packing/csv";
import {pack} from "../lib/packing/engine";
import {issueDeliveryIdentity} from "../lib/packing/delivery-identity";
import {appendFieldEvent,emptyFieldJournal,unitTicket} from "../lib/packing/field-journal";
import {emptyFieldRecords,fieldRecordsKey,migrateFieldRecords,recordsFromJournal} from "../lib/packing/field-records";
const raw=pack({mode:"mixed",strategy:"maximum",clearance:0,container:{id:"c",name:"C",length:1000,width:1000,height:1000,doorWidth:1000,doorHeight:1000,maxWeight:1000},products:[{id:"a",sku:"A",name:"A",length:200,width:200,height:200,weight:10,quantity:2,priority:50,rotationPolicy:"any",stackable:true,maxStackLayers:0,color:"#336677"}]});
const plan=issueDeliveryIdentity(raw);
afterEach(()=>{vi.stubGlobal("document",{documentElement:{lang:""}});setAppLanguage("zh");vi.unstubAllGlobals();});
it("explains separate persistence and blocks unissued plans",()=>{const h=renderToStaticMarkup(<FieldJournalPanel plan={raw} disabled={false}/>);expect(h).toContain("现场事件单独下载");expect(h).toContain("不能写入现场记录");expect(h).not.toContain("确认已装");});
it("shows the plan revision, empty counts and unit selection before confirmation",()=>{const h=renderToStaticMarkup(<FieldJournalWorkspace plan={plan} disabled={false}/>);expect(h).toContain(plan.deliveryIdentity!.revisionId);expect(h).toContain('aria-label="现场单元"');expect(h).not.toContain(">确认已装<");expect(h).toContain("不是称重结果");expect(h).toContain("扫描只选择单元");expect(h).toContain("导入并合并事件");expect(h).not.toContain('type="file" accept="image/*"');});
it("provides a recovery download instead of overwriting corrupted local records",()=>{vi.stubGlobal("localStorage",{getItem:()=>"broken JSON"});const h=renderToStaticMarkup(<FieldJournalWorkspace plan={plan} disabled={false}/>);expect(h).toContain("本机旧记录无法读取，尚未覆盖");expect(h).toMatch(/disabled=""[^>]*>导入并合并事件/);expect(h).toContain("下载原始数据");expect(h).not.toContain("已保存原始备份，开始空白记录");expect(h).toMatch(/disabled=""[^>]*>显示完整现场备份文本/);});
it("handles storage access denial without throwing during initialization",()=>{vi.stubGlobal("localStorage",{getItem:()=>{throw new Error("Storage denied");}});expect(()=>renderToStaticMarkup(<FieldJournalWorkspace plan={plan} disabled={false}/>)).not.toThrow();});
it("renders English controls and persistence boundaries",()=>{vi.stubGlobal("document",{documentElement:{lang:""}});setAppLanguage("en");const h=renderToStaticMarkup(<FieldJournalWorkspace plan={plan} disabled={false} getRecords={()=>emptyFieldRecords(plan)}/>);expect(h).toContain("Verify QR");expect(h).toContain("Download field-event JSON");expect(h).not.toMatch(/[\u3400-\u9fff]/u);});
it("shows a required explicit handover reason and never implies an empty new revision is unloaded",()=>{const b=issueDeliveryIdentity({...plan,delivery:{a:{customer:"New",destination:"Port",stop:1}}}),h=renderToStaticMarkup(<FieldJournalWorkspace plan={b} disabled={false} onLockLoaded={()=>{}}/>);expect(h).toContain("本版尚未关联上一版现场记录");expect(h).toContain("本机没有记录不能代表货物未装");expect(h).toMatch(/disabled=""[^>]*>从直接上一版迁移记录/);expect(h).toMatch(/disabled=""[^>]*>下载记录并锁定已装箱位/);});
it("renders immutable old-event provenance from the complete versioned cache",()=>{const id=plan.deliveryIdentity!.units[0].unitId,old=recordsFromJournal(appendFieldEvent(plan,emptyFieldJournal(plan),id,"load",{deviceId:"old-device"}).journal),b=issueDeliveryIdentity({...plan,delivery:{a:{customer:"New",destination:"Port",stop:1}}}),m=migrateFieldRecords(b,old,emptyFieldRecords(b),{deviceId:"d",reason:"Verified existing load"});vi.stubGlobal("localStorage",{getItem:(key:string)=>key===fieldRecordsKey(b.deliveryIdentity!)?JSON.stringify(m):null});const h=renderToStaticMarkup(<FieldJournalWorkspace plan={b} disabled={false} onLockLoaded={()=>{}}/>);expect(h).toContain("历史版本与迁移凭据");expect(h).toContain(plan.deliveryIdentity!.revisionId);expect(h).toContain("Verified existing load");expect(h).toContain("旧事件");expect(h).not.toContain("本版尚未关联上一版现场记录");});

it("restores retained events on a fresh mount despite missing or denied local storage",()=>{const j=appendFieldEvent(plan,emptyFieldJournal(plan),plan.deliveryIdentity!.units[0].unitId,"load",{deviceId:"memory-device"}).journal,retained=recordsFromJournal(j);for(const getItem of [()=>null,()=>{throw Error("Storage denied");}]){vi.stubGlobal("localStorage",{getItem});const h=renderToStaticMarkup(<FieldJournalWorkspace plan={plan} disabled={false} getRecords={()=>retained}/>);expect(h).toContain("已装箱: 1 / 2");expect(h).toContain("已恢复本页暂存现场记录");expect(h).not.toContain("本机旧记录无法读取");}});
it("prefers newer page events over an older saved cache and rejects unrelated retained records",()=>{const j=appendFieldEvent(plan,emptyFieldJournal(plan),plan.deliveryIdentity!.units[0].unitId,"load",{deviceId:"memory-device"}).journal;vi.stubGlobal("localStorage",{getItem:()=>JSON.stringify(emptyFieldRecords(plan))});const h=renderToStaticMarkup(<FieldJournalWorkspace plan={plan} disabled={false} getRecords={()=>recordsFromJournal(j)}/>);expect(h).toContain("已装箱: 1 / 2");const wrong={...recordsFromJournal(j),current:{...j,context:{...j.context,revisionId:"unrelated-revision"}}},bad=renderToStaticMarkup(<FieldJournalWorkspace plan={plan} disabled={false} getRecords={()=>wrong}/>);expect(bad).toContain("本机旧记录无法读取");expect(bad).toMatch(/disabled=""[^>]*>导入并合并事件/);});

it("preserves machine action values in records but displays actionable history labels",()=>{
 const unit=plan.deliveryIdentity!.units[0].unitId;
 const start=appendFieldEvent(plan,emptyFieldJournal(plan),unit,"load",{deviceId:"history-device",id:"history-load"}).journal;
 const reversed=appendFieldEvent(plan,start,unit,"unload",{deviceId:"history-device",id:"history-unload",note:"现场备注 QA"}).journal;
 const withMissing=appendFieldEvent(plan,reversed,unit,"missing",{deviceId:"history-device",id:"history-missing",note:"NO-FIND"}).journal;
 const beforeCsv=fieldEventsCsv(plan,withMissing),beforeJson=JSON.stringify(withMissing);
 const render=()=>renderToStaticMarkup(<FieldJournalWorkspace plan={plan} disabled={false} getRecords={()=>recordsFromJournal(withMissing)}/>);
 expect(render()).toContain('data-field-action="unload">撤回已装</span>');
 setAppLanguage("en");
 const h=render();
 expect(h).toContain('data-field-action="load">Confirm loaded</span>');
 expect(h).toContain('data-field-action="unload">Reverse loaded</span>');
 expect(h).toContain('data-field-action="missing">Record missing</span>');
 expect(h).toContain("现场备注 QA");
 expect(withMissing.events.map(e=>e.action)).toEqual(["load","unload","missing"]);
 expect(JSON.stringify(withMissing)).toBe(beforeJson);
 expect(fieldEventsCsv(plan,withMissing)).toBe(beforeCsv);
 const [headers,...rows]=parseCsvRecords(beforeCsv);
 expect(rows.map(row=>row[headers.indexOf("action")])).toEqual(["load","unload","missing"]);
});
it("shows a friendly known error for an invalid initial QR without switching into recovery mode",()=>{
 setAppLanguage("de");
 const b=renderToStaticMarkup(<FieldJournalWorkspace plan={plan} disabled={false} initialTicket={'{"test-bad":'}/>);
 expect(b).toContain("Der QR-Inhalt ist kein gültiges JSON.");
 expect(b).not.toContain("Download original field data");
 expect(b).not.toContain("Download raw data and start empty records");
});

it("blocks ordinary JSON, CSV and QR manifest downloads while corrupt records await the raw backup",()=>{
 vi.stubGlobal("localStorage",{getItem:()=>"synthetic damaged cache"});
 setAppLanguage("en");
 const ticket=JSON.stringify(unitTicket(plan,plan.deliveryIdentity!.units[0].unitId));
 const html=renderToStaticMarkup(<FieldJournalWorkspace plan={plan} disabled={false} initialTicket={ticket}/>);
 for(const text of ["Download field-event JSON","Download event CSV","Download QR and layer manifest"]){
  expect(html).toContain(`class="button" disabled="">${text}</button>`);
 }
 expect(html).toContain('class="button">Download original field data</button>');
 expect(html).toContain("Only the original data can be downloaded until recovery is complete.");
 expect(html).not.toContain("I saved the original backup");
});
