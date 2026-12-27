import {describe,it,expect} from "vitest";
import {pack} from "./engine";
import {CONTAINER_PRESETS,SAMPLE_PRODUCTS} from "./presets";
import {SUPPORTED_LANGUAGES} from "./translate-ui";
import {prepareUiLanguage} from "./ui-supplement";
import {tradeDocumentCopy} from "./trade-document-copy";
import {buildVgmDeclarationHtml,buildShippingMarksHtml} from "./vgm-cog";

describe("trade print sheets",()=>{
  const products=[{...SAMPLE_PRODUCTS[0],id:"local-test",sku:"QR-123",name:"ACME <5>",quantity:3}];
  const plan=pack({workflow:"direct",mode:"mixed",strategy:"practical",container:CONTAINER_PRESETS[0],products,clearance:10});
  for (const {code,htmlLang,dir} of SUPPORTED_LANGUAGES) {
    it(code+" localizes VGM and marks, preserves typed values and flags missing data",async()=>{
      await prepareUiLanguage(code);
      const labels=tradeDocumentCopy(code);
      const blank={consignee:"",destination:"",origin:"",poNo:"",language:code};
      const marks=buildShippingMarksHtml(plan,products,blank);
      const vgm=buildVgmDeclarationHtml(plan,{containerNo:"",bookingNo:"",shipper:"",sealNo:"",language:code,method:"Method 2",tareWeightKg:2400});
      for (const html of [marks,vgm]){
        expect(html).toContain('lang="'+htmlLang+'" dir="'+dir+'"');
        expect(html).toContain(labels.draft);
        expect(html).toContain(labels.print);
        expect(html).not.toMatch(/MADE IN CHINA|BUYER IMPORT LLC|LOS ANGELES|PO-2026-001/);
        if(!["ja","zh","zh-TW"].includes(code))expect(html).not.toMatch(/[\u3400-\u9fff]/);
        if(code!=="en")expect(html).not.toMatch(/\b(MAIN MARK|SIDE MARK|NOT SPECIFIED|Print \/ Save PDF|DE[CS]LARATION|Method 2|DRAFT)\b/);
      }
      expect(vgm).toContain(labels.m2);
      expect(marks).toContain("QR-123");
      expect(marks).toContain("ACME &lt;5&gt;");
      const checked=buildShippingMarksHtml(plan,products,{...blank,consignee:"客户原文",destination:"H-123",poNo:"PO/42",origin:"EU & <original>"});
      for(const value of ["客户原文","H-123","PO/42","EU &amp; &lt;original&gt;"])expect(checked).toContain(value);
      expect(checked).not.toContain(labels.incomplete);
      const weighed=buildVgmDeclarationHtml(plan,{containerNo:"CN-42",bookingNo:"BK42",shipper:"ACME",sealNo:"SEAL-9",language:code,method:"Method 1",verifiedScaleWeightKg:4600,tareWeightKg:2400});
      expect(weighed).toContain(labels.m1);
      expect(weighed).toContain(labels.declaration);
      expect(weighed).toContain("SEAL-9");
      expect(weighed).not.toContain(labels.draftHint);
    });
  }
});