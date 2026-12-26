import {expect,it} from "vitest";
import {measuredUnitFixture} from "../../tests/measured-unit-fixture";
import {deliveryIdentityState} from "./delivery-identity";
import {localizedDownloadReplacer} from "./download-labels";
import {canIssueMeasuredRepack,measuredRepackDraft} from "./measured-release";
import {computePlanFingerprint} from "./release-policy";
import {SUPPORTED_LANGUAGES} from "./ui-registry";
import {repackMeasuredUnits} from "./unit-envelope-repack";
import {restoreWorkspaceForEditing,type WorkspaceInputs} from "./workspace-file";

const setup=()=>{
  const {request,plan,document}=measuredUnitFixture();
  const candidate=repackMeasuredUnits(plan,document,request.products);
  const inputs:WorkspaceInputs={...request,clearance:0,strategy:"maximum",mode:"mixed",customContainers:[],
    practicalTargetPercent:(candidate.practicalTargetUtilization??0.9)*100,
    lengthUnit:"mm",weightUnit:"kg",targetVolumePercent:100,targetWeightPercent:100};
  return {inputs,plan,candidate};
};

it("checks the measured candidate independently of the issued source",()=>{
  const {inputs,plan,candidate}=setup();
  expect(deliveryIdentityState(plan)).toBe("current");
  expect(candidate.validation.valid).toBe(true);
  expect(canIssueMeasuredRepack(candidate,inputs.products)).toBe(false);
  expect(canIssueMeasuredRepack(plan,inputs.products)).toBe(false);
  const changed=structuredClone(candidate);
  changed.pallets![0].measuredEnvelope!.noseProtrusion+=1;
  expect(computePlanFingerprint(changed)).not.toBe(computePlanFingerprint(candidate));
});

it.each(SUPPORTED_LANGUAGES)("keeps the $code draft separate, restorable and unsigned",({code})=>{
  const {inputs,plan,candidate}=setup();
  const withOtherPlan={...candidate,deliveryIdentity:plan.deliveryIdentity,strategyPlans:{maximum:plan}};
  const data=measuredRepackDraft(inputs,candidate.engineVersion,withOtherPlan,localizedDownloadReplacer(code,true));
  expect(data).not.toContain(plan.deliveryIdentity!.revisionId);
  const restored=restoreWorkspaceForEditing(data).plan!;
  expect(deliveryIdentityState(restored)).toBe("unissued");
  expect(restored.placements).toEqual(candidate.placements);
  expect(restored.pallets).toEqual(candidate.pallets);
  expect(deliveryIdentityState(plan)).toBe("current");
});

it("does not write an ordinary or invalid layout as a measured draft",()=>{
  const {inputs,plan,candidate}=setup();
  expect(()=>measuredRepackDraft(inputs,plan.engineVersion,plan)).toThrow();
  candidate.validation.valid=false;
  expect(()=>measuredRepackDraft(inputs,candidate.engineVersion,candidate)).toThrow();
});
