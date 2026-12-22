import {expect,it} from "vitest";
import {issueDeliveryIdentity} from "./delivery-identity";
import {pack} from "./engine";
import {appendFieldEvent,emptyFieldJournal} from "./field-journal";
import {emptyFieldRecords,fieldRecordsKey,migrateFieldRecords,parseFieldRecords,recordsFromJournal,retainFieldRecords} from "./field-records";
import {fieldCopy} from "./field-notice";
import {renderFieldNotice} from "./ui-field-notice-render";
import {SUPPORTED_LANGUAGES} from "./translate-ui";

function fixture(){
 const prior=issueDeliveryIdentity(pack({
  mode:"mixed",strategy:"maximum",clearance:0,
  container:{id:"c",name:"QA",length:5000,width:2500,height:2500,doorWidth:2500,doorHeight:2500,maxWeight:10000},
  products:[{id:"row",sku:"FIELD-QA",name:"Carton",length:400,width:300,height:200,weight:10,quantity:3,priority:50,rotationPolicy:"upright",stackable:true,maxStackLayers:0,color:"#338877"}],
 }));
 const init=emptyFieldJournal(prior),units=init.context.atoms.map(x=>x.id);
 const source=recordsFromJournal(appendFieldEvent(prior,init,units[0],"load",{deviceId:"qa-old",id:"old-event"}).journal);
 const current=issueDeliveryIdentity({...prior,delivery:{row:{customer:"QA revised",destination:"Port",stop:1}}});
 const blank=emptyFieldRecords(current);
 const options={reason:"QA",deviceId:"qa-a",at:"2026-12-21T00:00:00.000Z",id:"handover-qa"};
 const proposed=migrateFieldRecords(current,source,blank,options);
 const concurrent=recordsFromJournal(appendFieldEvent(current,blank.current,units[1],"damage",{deviceId:"qa-b",id:"concurrent-damage",note:"elsewhere"}).journal);
 return {current,source,blank,options,proposed,concurrent};
}

it("chooses the retained field snapshot on a saved handover with concurrent same-revision events",()=>{
 const {current,proposed,concurrent}=fixture();
 const key=fieldRecordsKey(current.deliveryIdentity!);
 let disk=JSON.stringify(concurrent);
 const storage={getItem:(k:string)=>k===key?disk:null,setItem:(k:string,v:string)=>{expect(k).toBe(key);disk=v;}};
 const retained=retainFieldRecords(current,proposed,storage);
 expect(retained.kind).toBe("saved");
 if(retained.kind!=="saved")throw new Error("expected verified retention");
 expect(parseFieldRecords(JSON.stringify(proposed)).current.events).toHaveLength(1);
 const downloadable=parseFieldRecords(JSON.stringify(retained.records,null,2));
 expect(downloadable).toEqual(parseFieldRecords(disk));
 expect(downloadable.history).toEqual(proposed.history);
 expect(downloadable.current.events).toHaveLength(2);
 expect(downloadable.current.events).toContainEqual(concurrent.current.events[0]);
});
it("returns the entire merged in-memory handover when write is refused, without claiming save",()=>{
 const {current,proposed,concurrent}=fixture(),raw=JSON.stringify(concurrent);
 const result=retainFieldRecords(current,proposed,{getItem:()=>raw,setItem:()=>{throw new DOMException("Write refused","QuotaExceededError");}});
 expect(result.kind).toBe("memory-only");
 if(result.kind!=="memory-only")throw new Error("expected retained memory");
 const downloadable=parseFieldRecords(JSON.stringify(result.records));
 expect(downloadable.current.events).toContainEqual(concurrent.current.events[0]);
 expect(downloadable.current.events).toHaveLength(2);
 expect(downloadable.history).toEqual(proposed.history);
 expect(parseFieldRecords(raw)).toEqual(concurrent);
});
it("does not write or produce an authoritative migration result for incompatible parallel handovers",()=>{
 const {current,source,blank,options,proposed}=fixture();
 const competing=migrateFieldRecords(current,source,blank,{...options,id:"another-handover",deviceId:"other-tab"});
 let writes=0;
 const result=retainFieldRecords(current,proposed,{getItem:()=>JSON.stringify(competing),setItem:()=>{writes++;}});
 expect(result.kind).toBe("merge-rejected");
 if(result.kind!=="merge-rejected")throw new Error("expected conflict");
 expect(result.error).toBeInstanceOf(Error);
 expect((result.error as Error).message).toContain("Handover provenance differs");
 expect(writes).toBe(0);
 expect(result).not.toHaveProperty("records");
});
it("keeps page records when reading storage is denied and requires a matching readback for saved status",()=>{
 const {current,proposed,concurrent}=fixture();
 let writes=0;
 const inaccessible=retainFieldRecords(current,proposed,{getItem:()=>{throw new Error("reads denied");},setItem:()=>{writes++;}});
 expect(inaccessible).toEqual({kind:"memory-only",records:proposed});
 expect(writes).toBe(0);
 const readbackFailure=retainFieldRecords(current,proposed,{getItem:()=>JSON.stringify(concurrent),setItem:()=>{writes++;}});
 expect(readbackFailure.kind).toBe("memory-only");
 expect(writes).toBe(1);
 if(readbackFailure.kind!=="memory-only")throw new Error("expected retained memory");
 expect(readbackFailure.records.current.events).toContainEqual(concurrent.current.events[0]);
});
it("localizes the no-save and restricted recovery notices without falling back to English",()=>{
 const cases=[
  fieldCopy("恢复完成前只能下载原始数据，不能下载普通现场备份。","Only the original data can be downloaded until recovery is complete."),
  fieldCopy("无法核实本机保存。请先下载本页保留的现场记录，再刷新或离开。","Local saving could not be verified. Download the field records retained on this page before refreshing or leaving."),
  fieldCopy("已开始下载本页保留的完整迁移备份，但无法核实本机保存。请先确认文件已保存，再刷新或离开，并核对当前冲突。","The complete handover backup retained on this page started downloading, but local saving could not be verified. Confirm the file was saved before refreshing or leaving, and review current conflicts."),
 ];
 for(const {code} of SUPPORTED_LANGUAGES)for(const value of cases){
  const text=renderFieldNotice(value,code);expect(text).toBeTruthy();
  if(code!=="en")expect(text).not.toBe(value.en);
 }
});
