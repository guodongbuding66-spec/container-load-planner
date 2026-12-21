import {expect,it} from "vitest";
import {exportActionKeys,translateWorkbenchExportAction} from "./ui-workbench-export-actions";
import {SUPPORTED_LANGUAGES,translateUi} from "./translate-ui";
// These are the components' actual keys. Five calls resolve ENGLISH without an explicit fallback.
const source=[
 "定位复核失败项","查看待核验项目","查看工程热力图","方案查看器","下载 PDF","导出外贸装箱单 (PL)","分享装柜草案","扫码分享给工厂 (Crew View)",
 "三维坐标与装载清单","打印指导书","方案 JSON","导出坐标 CSV","查看箱位明细","条箱位 · 导出包含完整方案","坐标 CSV 与工作区 JSON 使用固定单位 mm / kg",
 "本方案工程复核尚未完成，暂不可导出或签发。","复核未通过 · 限草稿导出","等待复核 · 限草稿导出",
 "导出分层：校验未通过（导出与正式签发均已阻断）","导出分层：复核通过（含未装余货，建议核对后签发）","导出分层：复核通过，可执行正式导出与现场签发",
] as const;
const implicit=new Set([4,8,9,10,11]);
for(const {code} of SUPPORTED_LANGUAGES)it("localizes actual export entry points and release states in "+code,()=>{
 expect(source.length).toBe(exportActionKeys.length);
 for(const [i,english] of exportActionKeys.entries()) {
   const text=translateUi(source[i],code,implicit.has(i)?undefined:english);
   if(code==="zh"||code==="en")expect(text).toBe(code==="zh"?source[i]:english);
   else {
    expect(text,code+": "+english).toBe(translateWorkbenchExportAction(english,code));
    expect(text,code+": "+english).not.toBe(english);
    expect(text.trim()).not.toBe("");
    if(english==="Plan JSON")expect(text).toContain("JSON");
    if(english==="Export coordinate CSV")expect(text).toContain("CSV");
    expect(translateWorkbenchExportAction("__proto__",code)).toBeUndefined();
   }
 }
 expect(translateUi("QA-PAYLOAD/0.35",code)).toBe("QA-PAYLOAD/0.35");
});
