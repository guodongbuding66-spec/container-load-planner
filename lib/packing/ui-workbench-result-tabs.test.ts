import {it,expect} from "vitest";
import {SUPPORTED_LANGUAGES,translateUi} from "./translate-ui";
const rows=[
 ["装柜结果","Loading results"],["打托预览","Pallet preview"],["装柜预览","Load preview"],
 ["装载明细与复核","Breakdown & review"],["优化试算","Optimization"],["清单与导出","Manifests & exports"],
 ["底座实测与托盘载荷资料","Measured base and pallet load data"],["包装规格与库存","Packaging specifications and stock"],
 ["容量计算明细","Capacity breakdown"]
] as const;
for(const {code} of SUPPORTED_LANGUAGES) it("localizes active result and packaging controls in "+code,()=>{
 for(const [zh,en] of rows){
  const got=translateUi(zh,code,en);
  if(code==="zh"||code==="en")expect(got).toBe(code==="zh"?zh:en);
  else expect(got,en).not.toBe(en);
 }
 if(code==="de")expect(translateUi("装柜结果",code,"Loading results")).toBe("Beladeergebnisse");
 if(code==="ar")expect(translateUi("装柜结果",code,"Loading results")).toBe("نتائج التحميل");
 expect(translateUi("SKU-123.45",code)).toBe("SKU-123.45");
});
