import { describe, expect, it } from "vitest";
import { analyzeFactoryCalibrationV2, fieldReading, parseCrewAuditCsv, validFieldReading, type FieldFeedbackRecord } from "./field-calibration";
import { calibrationText } from "./copilot-copy";
import { SUPPORTED_LANGUAGES } from "./translate-ui";

const sample=(index:number,actualCartons=99):FieldFeedbackRecord=>({
  id:"entry-"+index,recordedAt:new Date(2025,0,index+1).toISOString(),containerName:"40HQ",
  containerNo:"QA-"+index,plannedCartons:100,actualCartons,plannedWeightKg:4000,
  actualWeighedKg:null,plannedTailVoidMm:0,actualTailVoidMm:null,discrepancyCount:0,note:"",
});

describe("auditable historical load readings",()=>{
  it("keeps an explicit zero while rejecting missing or invalid counts and gross weights",()=>{
    expect(fieldReading("0","")).toEqual({actualCartons:0,actualWeighedKg:null});
    expect(fieldReading("8","42.5")).toEqual({actualCartons:8,actualWeighedKg:42.5});
    for(const invalid of [""," ","1.2","-1","Infinity","1e90","9a"])expect(fieldReading(invalid,"")).toBeUndefined();
    for(const invalid of ["0","-4","bad","Infinity"])expect(fieldReading("2",invalid)).toBeUndefined();
    expect(validFieldReading(sample(1,0))).toBe(true);
    expect(validFieldReading(sample(1,-1))).toBe(false);
  });
  it("never combines shipments, truncates a count or silently imports part of a CSV",()=>{
    const rows=["RecordType,ContainerNo,SealNo,SKU,PlannedQty,ScannedQty","SKU_SCAN,QA1,SL1,A,8,7"];
    for(const bad of ["SKU_SCAN,QA1,SL1,B,9,1.25","SKU_SCAN,QA2,SL1,B,8,3","SKU_SCAN,QA1,SL2,B,8,3",
      "SKU_SCAN,QA1,SL1,B,9,","SKU_SCAN,QA1,SL1,A,8,7","invalid,QA1,SL1,B,9,1","SKU_SCAN,QA1,SL1,B,-2,7"]){
      expect(()=>parseCrewAuditCsv([...rows,bad].join("\n"))).toThrow();
    }
    expect(parseCrewAuditCsv([...rows,"SKU_SCAN,QA1,SL1,B,4,0"].join("\n"))).toMatchObject({plannedCartons:12,actualCartons:7});
  });
  it("uses older loads to fit the model and keeps extreme holdout results in the error score",()=>{
    const original=Array.from({length:10},(_,i)=>sample(i));
    const good=analyzeFactoryCalibrationV2(original);
    const poor=analyzeFactoryCalibrationV2([...original.slice(0,9),sample(9,10)].reverse());
    expect(poor.learnedFillScaleFactor).toEqual(good.learnedFillScaleFactor);
    expect(poor.validationSetCount).toBe(3);
    expect(poor.outlierIds).not.toContain("entry-9");
    expect(poor.holdoutMaePct).toBeGreaterThan(100);
    expect(poor.meets3PctTarget).toBe(false);
    expect(analyzeFactoryCalibrationV2(original.slice().reverse())).toEqual(good);
  });
  it.each(SUPPORTED_LANGUAGES)("supplies localized feedback for $code",({code})=>{
    const copy=calibrationText(code);
    for(const name of ["invalidCsv","invalidReading","recorded","localOnly"] as const){
      expect(copy[name].length).toBeGreaterThan(3);
      if(code!=="en")expect(copy[name]).not.toBe(calibrationText("en")[name]);
      if(!["zh","zh-TW","ja"].includes(code))expect(copy[name]).not.toMatch(/[\u3400-\u9fff]/u);
    }
  });
});
