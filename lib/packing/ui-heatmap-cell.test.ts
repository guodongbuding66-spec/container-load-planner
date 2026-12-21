import {expect,it} from "vitest";
import {SUPPORTED_LANGUAGES} from "./ui-locales";
import {heatmapCellDisplay} from "./ui-heatmap-cell";
const cell={row:1,col:2,value:0,status:"unverified" as const,color:"#64748b",label:"缺抗压资料(未核验)"};
for(const {code} of SUPPORTED_LANGUAGES) it("localizes heatmap tooltip and selected caption "+code,()=>{
 const display=heatmapCellDisplay(cell,code);
 expect(display).toMatch(/^\[3, 2\] /);
 expect(display).not.toContain(cell.label);
 if(code==="de")expect(display).toContain("nicht geprüft");
 if(code==="ar")expect(display).toContain("لم يُتحقق");
 if(code!=="zh"&&code!=="zh-TW"&&code!=="ja")expect(display).not.toMatch(/\p{Script=Han}/u);
 expect(heatmapCellDisplay({...cell,status:"safe",label:"28.4 kg/m²"},code)).toContain("28.4 kg/m²");
});
