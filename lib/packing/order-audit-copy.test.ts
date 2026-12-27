import {describe,expect,it} from "vitest";
import {auditOrderInputs,autoFixOrderInputs} from "./order-data-auditor";
import {CONTAINER_PRESETS} from "./presets";
import {SUPPORTED_LANGUAGES,translateUi} from "./translate-ui";
import {prepareUiLanguage} from "./ui-supplement";
import type {ProductInput} from "./types";

const sku='SOURCE-{0}-$&';
const box:ProductInput={
  id:'qa',sku,name:'Sample',length:520,width:1080,height:800,weight:1,
  quantity:4,priority:5,color:'#008080',rotationPolicy:'upright',stackable:true,maxStackLayers:0,
};
const products=[
  {...box,setCode:'Q1',unitsPerSet:1},
  {...box,id:'small',setCode:'Q1',quantity:3,length:60,width:30,height:20,weight:25},
  {...box,id:'large',sku:'BIG',length:16000,weight:40000},
];
const audit=auditOrderInputs(products,CONTAINER_PRESETS[0],10);
const fixes=autoFixOrderInputs(products,["small"]);
const messages=[...audit.issues,...fixes.changes];

describe("localized order diagnostics",()=>{
  it("covers all check variants and both reviewed changes",()=>{
    expect(new Set(messages.map(item=>item.template[1])).size).toBe(11);
    expect(fixes.fixCount).toBe(2);
    expect(fixes.changesEn.join(" ")).toContain(sku);
    expect(fixes.fixedProducts[1].length).toBe(600);
  });
  for(const {code} of SUPPORTED_LANGUAGES)it(code+" preserves order values and localizes the entire message",async()=>{
    await prepareUiLanguage(code);
    for(const {template:[zh,en,slots],messageEn,messageZh} of messages){
      const localized=translateUi(zh,code,en);
      const value=localized.replace(/\{(\d+)\}/g,(_,n)=>String(slots[Number(n)]));
      if(code==="en")expect(value).toBe(messageEn);
      if(code==="zh")expect(value).toBe(messageZh);
      if(code!=="en")expect(localized).not.toBe(en);
      if(!["zh","zh-TW","ja"].includes(code))expect(localized).not.toMatch(/[\u3400-\u9fff]/u);
      if(messageEn.includes(sku))expect(value).toContain(sku);
    }
  });
});
