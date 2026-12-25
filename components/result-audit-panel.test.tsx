import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PlanReviewPanel, ResultAuditPanel } from "./result-audit-panel";
import { reviewPlan } from "../lib/packing/plan-review";
import { CustomerReportPanel } from "./product-catalog";
import { packLoadingWorkflow } from "../lib/packing/pack-loading";
import { setAppLanguage } from "./language";
import type { ResultAudit } from "../lib/packing/result-audit";
const report:ResultAudit={checks:[{id:"quantities",state:"pass",message:["箱数一致","Carton counts agree"],items:[]},{id:"strength",state:"unverified",message:["缺少额定上压","Top-load rating is missing"],items:["SKU-A"]}],hasErrors:false,completeCoordinates:true,passed:1,failed:0,unverified:1};
beforeEach(()=>vi.stubGlobal("document",{documentElement:{lang:""}}));
afterEach(()=>{setAppLanguage("zh");vi.unstubAllGlobals();});
it("keeps consistent reports collapsed, with visible pending-data counts and no export warning",()=>{
  const html=renderToStaticMarkup(<ResultAuditPanel report={report}/>);
  expect(html).toContain("方案数据一致性");expect(html).not.toContain('open=""');
  expect(html).toContain("项待复核");expect(html).toContain('data-audit-state="unverified"');expect(html).toContain("SKU-A");expect(html).not.toContain('role="alert"');
});

it("shows five scoped review states in both languages without claiming all checks passed",()=>{
  const plan=packLoadingWorkflow({workflow:"direct",mode:"mixed",strategy:"maximum",clearance:0,container:{id:"t",name:"Test",length:100,width:100,height:100,doorWidth:100,doorHeight:100,maxWeight:10},products:[{id:"c",sku:"C",name:"C",length:100,width:100,height:100,weight:1,quantity:1,priority:50,rotationPolicy:"fixed",stackable:true,maxStackLayers:0,color:"#338877"}]});
  const review=reviewPlan(plan);
  const detailed=renderToStaticMarkup(<PlanReviewPanel report={{...review,checks:review.checks.map(c=>({
    ...c,items:c.id==="securing"?["largestInternalMm:3300","maxCumulativeMm:3300","screenMm:150"]:c.id==="data"?["mustLoadShortage:WH:1:4"]:c.items,
  }))}}/>);
  expect(detailed).not.toMatch(/largestInternalMm|maxCumulativeMm|screenMm|mustLoadShortage/);
  expect(detailed).toContain("WH:1 · 必装缺口 4");
  expect(detailed).toContain("最大内部空隙 3300 mm");
  const zh=renderToStaticMarkup(<PlanReviewPanel report={review}/>);expect(zh).toContain("项未核验");expect(zh).not.toContain("全部通过");
  expect(zh.match(/data-review-check=/g)).toHaveLength(5);expect(zh).toContain('data-review-check="securing" data-review-state="unverified"');
  setAppLanguage("en");const en=renderToStaticMarkup(<PlanReviewPanel report={review}/>);expect(en).toContain("Transport securing");expect(en).toContain("Unverified");expect(en).not.toMatch(/[\u3400-\u9fff]/u);
});
it("opens failed reports and explains the paused page exports in English without Chinese residue",()=>{
  setAppLanguage("en");
  const failed:ResultAudit={...report,checks:[{id:"quantities",state:"fail",message:["箱数不一致","Carton counts disagree"],items:["SKU-A"]}],hasErrors:true,passed:0,failed:1,unverified:0};
  const html=renderToStaticMarkup(<ResultAuditPanel report={failed}/>);
  expect(html).toContain('open=""');expect(html).toContain('role="alert"');expect(html).toContain("Plan exports on this page are paused");expect(html).toContain("Carton counts disagree");
  expect(html).not.toMatch(/[\u3400-\u9fff]/u);
});

it("prevents a customer report download while data-consistency exports are blocked",()=>{
  const plan=packLoadingWorkflow({workflow:"direct",mode:"mixed",strategy:"maximum",clearance:0,container:{id:"t",name:"Test",length:100,width:100,height:100,doorWidth:100,doorHeight:100,maxWeight:10},products:[{id:"c",sku:"C",name:"C",length:100,width:100,height:100,weight:1,quantity:1,priority:50,rotationPolicy:"fixed",stackable:true,maxStackLayers:0,color:"#338877"}]});
  const blocked=renderToStaticMarkup(<CustomerReportPanel plan={plan} products={[]} disabled/>),allowed=renderToStaticMarkup(<CustomerReportPanel plan={plan} products={[]}/>);
  expect(blocked).toMatch(/<button[^>]*disabled=""[^>]*>/u);expect(allowed).not.toContain('disabled=""');
});
