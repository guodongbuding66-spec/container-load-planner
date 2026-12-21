import {renderToStaticMarkup} from "react-dom/server";
import {expect,it} from "vitest";
import {ViewportEngineeringReview} from "./result-overview";
import {SUPPORTED_LANGUAGES} from "../lib/packing/translate-ui";
import {viewportReviewLabels} from "../lib/packing/ui-viewport-review";
import {pack} from "../lib/packing/engine";
import type {PlanReview} from "../lib/packing/plan-review";

const render=(state:PlanReview["state"],checks:PlanReview["checks"],requested=3)=>{
 const plan=pack({
  mode:"mixed",workflow:"direct",strategy:"maximum",clearance:0,
  container:{id:"qa-review",name:"Review fixture",length:300,width:100,height:100,doorWidth:100,doorHeight:100,maxWeight:200},
  products:[{id:"q",sku:"QA-REVIEW",name:"Carton",length:100,width:100,height:100,weight:1,quantity:requested,priority:50,rotationPolicy:"fixed",stackable:false,maxStackLayers:1,color:"#284a62"}],
 });
 expect(plan.validation.valid).toBe(true);
 expect(plan.metrics.loadedCount).toBe(3);
 const review:PlanReview={checks,state,passed:checks.filter(c=>c.state==="pass").length,failed:checks.filter(c=>c.state==="fail").length,unverified:checks.filter(c=>c.state==="unverified").length};
 return renderToStaticMarkup(<ViewportEngineeringReview plan={plan} review={review} pending={false} auditError={false} onReview={()=>{}}/>);
};
const securing:PlanReview["checks"][number]={id:"securing",state:"unverified",scope:["",""],model:"fixture",items:[]};
it("preserves the engineering warning even when all three cartons fit geometrically",()=>{
 const html=render("unverified",[securing]);
 expect(html).toContain("工程复核 · 仍需复核");
 expect(html).toContain("status-badge-warning");
 expect(html).toContain("查看复核");
});
it("reported required-carton shortage stays visible with valid geometry",()=>{
 const html=render("fail",[{...securing,id:"data",state:"fail",items:["mustLoadShortage:QA-REVIEW:1"]},securing],4);
 expect(html).toContain("工程复核 · 复核存在失败项");
 expect(html).toContain("status-badge-danger");
});
it("a passing model check is not presented as release approval",()=>{
 const html=render("pass",[{...securing,state:"pass"}]);
 expect(html).toContain("适用模型检查通过");
 expect(html).toContain("不替代现场安全验收");
 expect(html).not.toContain("status-badge-success");
});
it("has distinct geometry, engineering and keyboard jump labels for all 14 locales",()=>{
 const all=SUPPORTED_LANGUAGES.map(({code})=>viewportReviewLabels(code));
 expect(all.length).toBe(14);
 for(const group of all){expect(group).toHaveLength(3);expect(group.every(x=>x.trim()===x&&x.length>0)).toBe(true);expect(new Set(group).size).toBe(3);}
});
