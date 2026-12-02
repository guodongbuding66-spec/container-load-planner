import { describe, expect, it } from "vitest";
import { stressCase } from "./stress-corpus";
import { packLoadingWorkflow } from "./pack-loading";
import { validatePacking } from "./engine";
import { auditPackingResult } from "./result-audit";
import { buildIndependentCorpusBatch } from "./independent-test-corpus";

describe("v4.1.2 generated plan and corpus regression",()=>{
 it("rebuilds final support layer for stress case 422 without losing a kit",()=>{
  const {request}=stressCase(422);const result=packLoadingWorkflow(request);
  expect(result.metrics.loadedCount).toBe(36);expect(result.validation.valid).toBe(true);
  expect(validatePacking(result.placements,request.container,request.clearance,request.products).valid).toBe(true);
  expect(auditPackingResult(result,request.products).hasErrors).toBe(false);
 });
 it("uses exact batch size even for tiny inputs",()=>{for(const count of [1,2,12,36,60,120])expect(buildIndependentCorpusBatch(count)).toHaveLength(count);});
 it("does not recycle the embedded public example pool for large batches",()=>{
  const publicCases=buildIndependentCorpusBatch(1000).filter(c=>c.category==="public-standard");
  expect(publicCases.length).toBeLessThan(160);
  expect(new Set(publicCases.map(c=>JSON.stringify(c.request))).size).toBe(publicCases.length);
 });
});
