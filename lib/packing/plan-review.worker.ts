import {reviewPlan,type PlanReviewEvidence} from "./plan-review";
import type {ResultAudit} from "./result-audit";
import type {PackingResult,ProductInput} from "./types";
self.onmessage=({data}:{data:{plan:PackingResult;products:ProductInput[];audit:ResultAudit;evidence?:PlanReviewEvidence}})=>{
  try{self.postMessage({report:reviewPlan(data.plan,data.products,data.audit,data.evidence)});}
  catch{self.postMessage({report:null});}
};
