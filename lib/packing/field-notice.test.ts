import {expect,it} from "vitest";
import {issueDeliveryIdentity} from "./delivery-identity";
import {pack,revisePackingResult} from "./engine";
import {appendFieldEvent,emptyFieldJournal,FieldEventError,parseFieldJournal,parseUnitTicket} from "./field-journal";
import {fieldCopy,describeFieldError,withFieldErrorCopy} from "./field-notice";
import {renderFieldNotice} from "./ui-field-notice-render";
import {emptyFieldRecords,fieldRecordsKey,legacyFieldJournalKey,migrateFieldRecords,parseFieldRecords,readFieldRecoverySnapshot,recordsFromJournal,replaceCorruptFieldRecords} from "./field-records";
import {fieldManifest} from "./field-delivery";
import {SUPPORTED_LANGUAGES} from "./translate-ui";

const product={id:"row",sku:"QA-{1}-$&",name:"Dummy",length:400,width:300,height:200,weight:10,quantity:3,priority:50,rotationPolicy:"upright" as const,stackable:true,maxStackLayers:0,color:"#338877"};
const plan=()=>issueDeliveryIdentity(pack({mode:"mixed",strategy:"maximum",clearance:0,products:[product],container:{id:"c",name:"C",length:5000,width:2500,height:2500,doorWidth:2500,doorHeight:2500,maxWeight:10000}}));
function caught(fn:()=>unknown){try{fn();}catch(error){return error;}throw new Error("expected an error");}
function cache(raw:Record<string,string>){
 const map=new Map(Object.entries(raw));
 const writes:[string,string][]=[];
 return {map,writes,getItem:(key:string)=>map.get(key)??null,setItem:(key:string,text:string)=>{writes.push([key,text]);map.set(key,text);}};
}
it("keeps native syntax error type and message, distinguishes QR and field files, and relocalizes the same descriptor",()=>{
 const malformed='{"very-private-invalid-marker":';
 const native=caught(()=>JSON.parse(malformed)) as SyntaxError;
 for(const parser of [parseUnitTicket,parseFieldJournal,parseFieldRecords]){
  const raw=caught(()=>parser(malformed));
  expect(raw).toBeInstanceOf(SyntaxError);expect((raw as Error).message).toBe(native.message);
  const notice=describeFieldError(raw);expect(notice.kind).toBe("copy");
  const english=renderFieldNotice(notice,"en");expect(english).toBe(parser===parseUnitTicket?"QR content is not valid JSON.":"The field records file is not valid JSON.");
  for(const {code} of SUPPORTED_LANGUAGES)if(code!=="en"){
   const rendered=renderFieldNotice(notice,code);expect(rendered).not.toBe(english);expect(rendered).not.toContain("very-private-invalid-marker");
  }
  expect(renderFieldNotice(notice,"en")).toBe(english);
 }
});
it("known boundaries do not rewrite other browser errors or user's message content",()=>{
 const raw=new Error("Photo read failed");
 expect(renderFieldNotice(describeFieldError(raw),"de")).toBe("Photo read failed");
 expect(withFieldErrorCopy(raw,fieldCopy("无法读取照片。","Photo read failed"))).toBe(raw);
 expect(renderFieldNotice(describeFieldError(raw),"de")).toBe("Das Foto konnte nicht gelesen werden.");
 expect(renderFieldNotice(describeFieldError("任意原文 {0}"),"ar")).toBe("任意原文 {0}");
 const a=plan(),unknown=caught(()=>fieldManifest(a,emptyFieldJournal(a),"unknown-unit"));
 expect((unknown as Error).message).toBe("Unknown unit");
 expect(renderFieldNotice(describeFieldError(unknown),"fr")).toBe("L’unité terrain est introuvable.");
});
it("both real retention failures preserve IDs and original bilingual error messages",()=>{
 const a=plan(),j=emptyFieldJournal(a),id=j.context.atoms[0].id;
 const withLoaded=recordsFromJournal(appendFieldEvent(a,j,id,"load",{deviceId:"device",id:"load-1"}).journal);
 const changed=issueDeliveryIdentity(revisePackingResult(a,a.placements.map(box=>({...box,y:box.y+500})),[product]));
 const l=caught(()=>migrateFieldRecords(changed,withLoaded,emptyFieldRecords(changed),{reason:"checked",deviceId:"device"})) as FieldEventError;
 expect(l instanceof FieldEventError).toBe(true);expect(l.fieldCopy.en).toContain("Loaded unit {0}");
 expect(l.en).toBe(`Loaded unit ${id} changed position, specification or contents; reverse its confirmation with a reason in the original revision first`);
 expect(l.message).toBe(`${l.zh} / ${l.en}`);
 const withMissing=recordsFromJournal(appendFieldEvent(a,j,id,"missing",{deviceId:"device",id:"missing-1"}).journal);
 const localId=a.deliveryIdentity!.units.find(unit=>unit.unitId===id)!.localId;
 const removed=issueDeliveryIdentity({...a,placements:a.placements.map(box=>box.id===localId?{...box,weight:box.weight+1}:box)});
 const m=caught(()=>migrateFieldRecords(removed,withMissing,emptyFieldRecords(removed),{reason:"checked",deviceId:"device"})) as FieldEventError;
 expect(m instanceof FieldEventError).toBe(true);expect(m.fieldCopy.en).toContain("Unit {0} with field status");expect(m.en).toBe(`Unit ${id} with field status was removed or changed; its records cannot be silently discarded`);
 for(const error of [l,m]) {
  const descriptor=describeFieldError(error);
  for(const {code} of SUPPORTED_LANGUAGES){
   const v=renderFieldNotice(descriptor,code);expect(v).toContain(id);expect(v).not.toContain("{0}");if(code!=="en")expect(v).not.toBe(error.en);
  }
  const untrusted=new FieldEventError(error.fieldCopy.zh,error.fieldCopy.en,["QA-{1}-$&"]);
  expect(renderFieldNotice(describeFieldError(untrusted),"de")).toContain("QA-{1}-$&");
 }
});
it("recovers exact corrupt primary and legacy bytes only after an explicit recovery call, and subsequent events really persist",()=>{
 const a=plan(),id=a.deliveryIdentity!,primary=fieldRecordsKey(id),legacy=legacyFieldJournalKey(id),invalid='\ufeffinvalid\nraw';
 for(const key of [primary,legacy]){
  const c=cache({[key]:invalid}),snap=readFieldRecoverySnapshot(id,c);
  expect(snap).toEqual({key,contents:invalid});expect(c.writes).toEqual([]);
  const empty=replaceCorruptFieldRecords(a,snap,c);
  expect(c.writes).toEqual([[primary,JSON.stringify(empty)]]);
  expect(parseFieldRecords(c.getItem(primary)!)).toEqual(empty);
  if(key===legacy)expect(c.getItem(legacy)).toBe(invalid);
  const next=appendFieldEvent(a,empty.current,empty.current.context.atoms[0].id,"load",{deviceId:"next-device",id:"next-event"}).journal;
  c.setItem(primary,JSON.stringify({...empty,current:next}));
  expect(parseFieldRecords(c.getItem(primary)!).current.events[0]).toMatchObject({id:"next-event",action:"load",changes:[{state:{loaded:true,condition:"none"}}]});
 }
});
it("never claims replacement when the snapshot changed, was readable, or storage refused/overwrote the write",()=>{
 const a=plan(),id=a.deliveryIdentity!,key=fieldRecordsKey(id),legacy=legacyFieldJournalKey(id),invalid="broken",valid=JSON.stringify(emptyFieldRecords(a));
 const changed=cache({[key]:invalid}),prev=readFieldRecoverySnapshot(id,changed)!;
 changed.map.set(key,valid);
 expect(()=>replaceCorruptFieldRecords(a,prev,changed)).toThrow("Local records changed");
 expect(changed.writes).toHaveLength(0);expect(changed.getItem(key)).toBe(valid);
 expect(()=>replaceCorruptFieldRecords(a,readFieldRecoverySnapshot(id,changed),changed)).toThrow("These local records can be read");
 const fromLegacy=cache({[legacy]:invalid}),old=readFieldRecoverySnapshot(id,fromLegacy);
 fromLegacy.map.set(key,valid);
 expect(()=>replaceCorruptFieldRecords(a,old,fromLegacy)).toThrow("Local records changed");
 expect(fromLegacy.writes).toHaveLength(0);expect(fromLegacy.getItem(legacy)).toBe(invalid);
 const c=cache({[key]:invalid}),snap=readFieldRecoverySnapshot(id,c);
 expect(()=>replaceCorruptFieldRecords(a,null,c)).toThrow("Nothing was replaced");
 const denied=new DOMException("Storage denied","QuotaExceededError");
 const underlying=caught(()=>replaceCorruptFieldRecords(a,snap,{getItem:c.getItem,setItem:()=>{throw denied;}}));
 expect(underlying).toBe(denied);expect(c.getItem(key)).toBe(invalid);
 expect(renderFieldNotice(describeFieldError(denied),"ko")).toBe("Storage denied");
 const raced=cache({[key]:invalid}),r=readFieldRecoverySnapshot(id,raced),other=valid+" ";
 expect(()=>replaceCorruptFieldRecords(a,r,{getItem:raced.getItem,setItem:(k)=>raced.setItem(k,other)})).toThrow("Recovery is still blocked");
 expect(raced.getItem(key)).toBe(other);
 expect(raced.writes).toHaveLength(1); // never roll back over a concurrent writer
});


it("localizes a malformed QR URL while preserving the original TypeError",()=>{
 const original=caught(()=>new URL("https://"));const actual=caught(()=>parseUnitTicket("https://"));
 expect(actual).toBeInstanceOf(TypeError);expect((actual as Error).message).toBe((original as Error).message);
 const notice=describeFieldError(actual);expect(notice.kind).toBe("copy");
 expect(renderFieldNotice(notice,"en")).toBe("The QR link is invalid.");
 for(const {code} of SUPPORTED_LANGUAGES)if(code!=="en")expect(renderFieldNotice(notice,code)).not.toBe("The QR link is invalid.");
});
