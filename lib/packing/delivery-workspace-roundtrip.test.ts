import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {deliveryIdentityState,deliveryPlanSignature,deliveryUnitBindings,issueDeliveryIdentity,type DeliveryIdentity} from "./delivery-identity";
import {restoreWorkspaceForEditing,serializeIssuedWorkspaceBackup,serializeWorkspaceBackup,type WorkspaceInputs} from "./workspace-file";
import {DEFAULT_LOADING_RULES} from "./loading-rules";
import {packLoadingWorkflow} from "./pack-loading";
import {emptyFieldRecords,assertFieldRecordsContext,mergeFieldRecords,recordsFromJournal} from "./field-records";
import {appendFieldEvent,fieldTotals,unitTicket,verifyUnitTicket} from "./field-journal";
import type {PlacedBox} from "./types";

type Snapshot={loadingRules?:WorkspaceInputs["loadingRules"]|null;placements:PlacedBox[];deliveryIdentity:DeliveryIdentity};
type Backup={inputs:WorkspaceInputs;coordinatePlan:Snapshot;coordinatePlans:Record<string,Snapshot>};
// Actual pre-fix Russian UI download from the managed Chromium acceptance test:
// four synthetic cartons on a single pallet, no customer nor physical freight data.
const oldBytes=readFileSync(new URL("./fixtures/field-legacy-default-v1.json",import.meta.url),"utf8");
const old=()=>JSON.parse(oldBytes) as Backup;
const restore=(file:Backup|string)=>restoreWorkspaceForEditing(typeof file==="string"?file:JSON.stringify(file)).plan!;
const editBoth=(file:Backup,fn:(s:Snapshot)=>void)=>{
  fn(file.coordinatePlan);for(const p of Object.values(file.coordinatePlans))fn(p);
  return file;
};

describe("registered coordinate backups are portable with or without explicit loading rules",()=>{
 it("restores an actual legacy download with precisely the same unchanged revision, signature and five unit IDs",()=>{
  const raw=old(),p=restore(oldBytes);
  expect(raw.coordinatePlan).not.toHaveProperty("loadingRules");
  expect(raw.inputs.loadingRules).toEqual(DEFAULT_LOADING_RULES);
  expect(p.loadingRules).toBeUndefined();
  expect(p.validation.valid).toBe(true);
  expect(deliveryIdentityState(p)).toBe("current");
  expect(deliveryPlanSignature(p)).toBe("b1e190ab92400b25");
  expect(p.deliveryIdentity).toEqual(raw.coordinatePlan.deliveryIdentity);
  expect(deliveryUnitBindings(p).map(u=>u.unitId)).toEqual(raw.coordinatePlan.deliveryIdentity.units.map(u=>u.unitId));
  const target=p.deliveryIdentity!.units.find(u=>u.kind==="carton")!.unitId;
  const inSource=unitTicket(p,target),inCopy=restore(serializeIssuedWorkspaceBackup(raw.inputs,p.engineVersion,p));
  expect(verifyUnitTicket(inCopy,JSON.stringify(inSource)).unitId).toBe(target);
  const left=recordsFromJournal(appendFieldEvent(p,emptyFieldRecords(p).current,target,"load",{id:"fixture-load",deviceId:"fixture-source"}).journal);
  const right=recordsFromJournal(appendFieldEvent(inCopy,emptyFieldRecords(inCopy).current,target,"missing",{id:"fixture-missing",deviceId:"fixture-restored"}).journal);
  expect(()=>assertFieldRecordsContext(inCopy,left)).not.toThrow();
  const merged=mergeFieldRecords(inCopy,left,right);
  expect(merged.current.events.map(e=>e.id).sort()).toEqual(["fixture-load","fixture-missing"]);
  expect(fieldTotals(inCopy,merged.current).conflicts).toBe(1);
  expect(mergeFieldRecords(inCopy,merged,right)).toEqual(merged);
 });
 it.each(["direct","pallet-only"] as const)("retains original rule representations and exact registry in backup or fallback text for %s",workflow=>{
  const input:WorkspaceInputs={...old().inputs,workflow,practicalTargetPercent:88};
  for(const rules of [undefined,DEFAULT_LOADING_RULES,{...DEFAULT_LOADING_RULES,cargoOrder:"large-first" as const}]){
   const i={...input,loadingRules:rules},p=issueDeliveryIdentity(packLoadingWorkflow({...i,practicalTargetUtilization:.88}));
   const form={...i,loadingRules:rules??DEFAULT_LOADING_RULES};
   for(const file of [serializeIssuedWorkspaceBackup(form,p.engineVersion,p),serializeWorkspaceBackup(form,p.engineVersion,p)]){
    const raw=JSON.parse(file) as Backup,b=restore(raw);
    expect(raw.coordinatePlan.loadingRules).toEqual(rules??null);
    expect(deliveryIdentityState(b)).toBe("current");
    expect(b.deliveryIdentity).toEqual(p.deliveryIdentity);
    expect(deliveryPlanSignature(b)).toBe(deliveryPlanSignature(p));
   }
  }
 });
 it("does not downgrade a legacy plan that already used explicit default rules",()=>{
  const input=old().inputs,p=issueDeliveryIdentity(packLoadingWorkflow({...input,practicalTargetUtilization:.88}));
  const file=JSON.parse(serializeIssuedWorkspaceBackup(input,p.engineVersion,p)) as Backup;
  const restored=restore(editBoth(file,s=>{delete s.loadingRules;}));
  expect(restored.loadingRules).toEqual(DEFAULT_LOADING_RULES);
  expect(deliveryPlanSignature(restored)).not.toBe("b1e190ab92400b25");
  expect(deliveryIdentityState(restored)).toBe("current");
  expect(restored.deliveryIdentity).toEqual(p.deliveryIdentity);
 });
 it("preserves each alternative’s own rule representation, without changing strategy or active registry",()=>{
  const input=old().inputs;
  const a=restore(oldBytes),i={...input,strategy:"practical" as const};
  const b=issueDeliveryIdentity(packLoadingWorkflow({...i,practicalTargetUtilization:.88}));
  const file=serializeWorkspaceBackup(input,a.engineVersion,a,{maximum:a,practical:b}),raw=JSON.parse(file) as Backup;
  expect(raw.coordinatePlans.maximum.loadingRules).toBeNull();
  expect(raw.coordinatePlans.practical.loadingRules).toEqual(DEFAULT_LOADING_RULES);
  const restored=restore(raw);
  expect(restored.strategy).toBe("maximum");
  expect(restored.deliveryIdentity).toEqual(a.deliveryIdentity);
  expect(restored.strategyPlans!.practical!.deliveryIdentity).toEqual(b.deliveryIdentity);
  for(const p of Object.values(restored.strategyPlans!))expect(deliveryIdentityState(p!)).toBe("current");
 });
 it.each([
  {...DEFAULT_LOADING_RULES,layout:"deep-first" as const},
  {...DEFAULT_LOADING_RULES,search:"deep" as const},
  {...DEFAULT_LOADING_RULES,cargoOrder:"small-first" as const},
  {...DEFAULT_LOADING_RULES,supportByType:{carton:.7}},
  {...DEFAULT_LOADING_RULES,supportByType:{}},
  {...DEFAULT_LOADING_RULES,extraConstraint:"untested"},
 ])("does not recover legacy defaults or silently drop mismatched explicit rules: %j",changed=>{
  const input=old();input.inputs.loadingRules=changed;
  expect(deliveryIdentityState(restore(input))).toBe("draft");
  expect(()=>restore(editBoth(input,s=>{s.loadingRules=null;}))).toThrow(/Archived position loading rules/u);
  const good=restore(oldBytes);
  expect(()=>serializeIssuedWorkspaceBackup(input.inputs,good.engineVersion,good)).toThrow(/Nothing was issued or downloaded/u);
 });
 it("still rejects altered saved bindings, including on the legacy-default compatibility path",()=>{
  const raw=editBoth(old(),s=>{s.deliveryIdentity.units[0].fingerprint="0000000000000000";});
  expect(()=>restore(raw)).toThrow(/Invalid delivery identity or revision record/u);
 });
 it("keeps a changed version checksum or a still-valid repositioning draft, and rejects invalid coordinates",()=>{
  const changedSignature=editBoth(old(),s=>{s.deliveryIdentity.signature="0000000000000000";});
  expect(deliveryIdentityState(restore(changedSignature))).toBe("draft");
  const changedCoordinates=editBoth(old(),s=>{[s.placements[0].id,s.placements[1].id]=[s.placements[1].id,s.placements[0].id];});
  const moved=restore(changedCoordinates);
  expect(moved.validation.valid).toBe(true);
  expect(deliveryIdentityState(moved)).toBe("draft");
  expect(()=>serializeIssuedWorkspaceBackup(changedCoordinates.inputs,moved.engineVersion,moved)).toThrow(/Nothing was issued or downloaded/u);
  const invalid=editBoth(old(),s=>{s.placements[0].x=-100;});
  expect(()=>restore(invalid)).toThrow(/归档坐标未通过当前校验/u);
 });
});
