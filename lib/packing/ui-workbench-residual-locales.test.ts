import {expect,it} from "vitest";
import {SUPPORTED_LANGUAGES,translateUi} from "./translate-ui";
const keys=["Troubleshooting guide","Interactive top view","Orthographic views","Carton labels","SKU summaries","Render quality","Cargo panel","Physical model","Loading diagnosis","Field calibration","Plan results","Solver comparison and estimate details","Unloaded cargo only","Per page","Validation and notes","Limits and supplies","FCL/LCL and documents","CoG, VGM and marks"] as const;
for(const {code} of SUPPORTED_LANGUAGES)it("renders 18 preview, review and optimization labels: "+code,()=>{
 for(const key of keys){
  const found=translateUi("原文",code,key);
  if(code==="en"||code==="zh")expect(found).toBe(code==="en"?key:"原文");
  else {expect(found,key).not.toBe(key);expect(found.trim(),key).not.toBe("");}
 }
 expect(translateUi("QA-PAYLOAD-89.1",code)).toBe("QA-PAYLOAD-89.1");
});
