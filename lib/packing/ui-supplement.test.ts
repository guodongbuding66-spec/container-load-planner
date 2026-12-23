import {describe,it,expect} from "vitest";
import {prepareUiLanguage} from "./ui-supplement";
import {SUPPORTED_LANGUAGES,translateDiagnostic,translateUi} from "./translate-ui";
import {buildFleetTailCsv,type FleetTailReport} from "./fleet-tail";
import {PALLET_BASE_LIBRARY} from "./pallet-base-library";
import {displayExample,displayPallet} from "./display-examples";
import {humanExportFilename} from "./export-locales";

describe("workbench language packs",()=>{
  for(const {code} of SUPPORTED_LANGUAGES)it(code+" keeps identifiers and localizes solver output and trial exports",async()=>{
    const first=prepareUiLanguage(code);
    expect(prepareUiLanguage(code)).toBe(first);
    await first;
    expect(prepareUiLanguage(code)).toBeUndefined();
    const name="User / 客户 - $&";
    expect(displayExample("custom","GRID-01",name,code)).toBe(name);
    expect(translateDiagnostic(name,code)).toBe(name);
    for(const {id,label} of PALLET_BASE_LIBRARY){
      const stock={presetId:id,name:label[1]};
      expect(displayPallet(stock,code)).toBe(translateUi(label[0],code,label[1]));
      if(code!=="en")expect(displayPallet(stock,code)).not.toBe(label[1]);
      expect(displayPallet({...stock,name},code)).toBe(name);
      expect(displayPallet({...stock,presetId:"custom"},code)).toBe(label[1]);
      expect(stock.name).toBe(label[1]);
    }
    const availability={de:"verfügbar",pt:"disponíveis",it:"disponibili",nl:"beschikbaar"};
    if(Object.hasOwn(availability,code))expect(translateUi("个可用",code,"available")).toBe(availability[code as keyof typeof availability]);
    expect(translateUi("x",code,"toString")).toBe(code==="zh"?"x":"toString");
    const term=translateUi("当前第 {0} 箱",code,"Current carton {0}");
    expect(term.match(/\{0\}/g)).toHaveLength(1);
    if(code!=="en")expect(term).not.toContain("Current carton");
    const message=translateDiagnostic("整托按可堆叠进行空间预排，已检查层数、整托完整承托和已录入上压；未录入的结构额定值仍待核对 / Stackable-unit space estimate; layer limits, complete support and entered top loads checked; missing structural ratings remain unverified",code);
    if(code!=="en")expect(message).not.toContain("Stackable-unit space estimate");
    if(code!=="zh")expect(message).not.toContain("整托按可堆叠进行空间预排");
    const csv=buildFleetTailCsv({candidates:[]} as unknown as FleetTailReport,code);
    expect(csv).not.toMatch(/undefined|\[object Object\]/);
    if(code!=="en")expect(csv).not.toContain("Loaded cartons");
    if(code!=="zh")expect(csv).not.toContain("逐行不减量");
    expect(humanExportFilename(code,"plan","20GP","DRAFT_UNVERIFIED")).toMatch(/20GP\.json$/);
    expect(humanExportFilename(code,"plan","20GP","DRAFT_UNVERIFIED")).not.toContain("DRAFT_UNVERIFIED");
  });
});
