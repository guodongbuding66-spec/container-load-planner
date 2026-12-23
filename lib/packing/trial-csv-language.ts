import type {UiLanguage} from "./ui-locales.ts";
import {translateUi} from "./translate-ui.ts";

// Preserve the original boolean API for integrations consuming machine fields.
export type ReportLanguage = boolean | UiLanguage;
export function reportLabel(language:ReportLanguage,zh:string,en:string){
  return typeof language==="boolean" ? (language?en:zh) : translateUi(zh,language,en);
}
export function reportHeaders(language:ReportLanguage,zh:string[],en:string[]){
  return en.map((label,i)=>reportLabel(language,zh[i],label));
}
const states:Record<string,[string,string]>={
  "preview-not-applied":["试算未采用","Preview - not applied"],
  "incomplete-quotes":["报价不完整","Incomplete quotes"],quoted:["已报价","Quoted"],
  "fill-units":["补齐整托","Fill pallets"],"loose":["散箱","Loose cartons"],
  "increase-loose":["增加散箱","Add loose cartons"],"reduce-loose":["减少散箱","Reduce loose cartons"],
  ordered:["按顺序","In order"],compact:["紧凑","Compact"],quick:["快速","Quick"],
  detailed:["详细","Detailed"],joint:["联合","Joint"],adaptive:["自适应","Adaptive"],
  practical:["现场","Practical"],"quantity-first":["数量优先","Quantity first"],
  pass:["通过","Passed"],fail:["不通过","Failed"],unverified:["未核验","Unverified"],
  "row-reduced":["订单行数量减少","Order row quantity reduced"],unavailable:["不可用","Unavailable"],
};
export function reportValue(language:ReportLanguage,code:string){
  if(typeof language==="boolean"||!Object.hasOwn(states,code))return code;
  return reportLabel(language,...states[code]);
}
export function reportBool(language:ReportLanguage,value:boolean){
  return typeof language==="boolean"?String(value):
    value?reportLabel(language,"是","Yes"):reportLabel(language,"否","No");
}
