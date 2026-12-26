import {describe,expect,it} from "vitest";
import {displayContainer,displayZone} from "./display-examples";
import {localizedDownloadReplacer} from "./download-labels";
import {TRANSPORT_PRESETS} from "./transport-library";
import {SUPPORTED_LANGUAGES,translateDiagnostic,translateUi} from "./translate-ui";
import {prepareUiLanguage} from "./ui-supplement";
import {contourZones,uldProfile} from "./uld-profile";
import {decodeLocalizedWorkspace} from "./workspace-labels";

describe("transport preset labels",()=>{
  const reefer=TRANSPORT_PRESETS.find(c=>c.id==="20rf")!;
  const uld=TRANSPORT_PRESETS.find(c=>c.id==="air-ld345-akh")!;
  const stepped={...uld,exclusions:contourZones(uldProfile(uld)!,500)};
  const all=[...TRANSPORT_PRESETS,stepped];
  for (const {code} of SUPPORTED_LANGUAGES) {
    it(code+" localizes all presets, notes and reserved zones and restores canonical identities",async()=>{
      await prepareUiLanguage(code);
      const backup=JSON.stringify(all,localizedDownloadReplacer(code,true));
      expect(JSON.stringify(decodeLocalizedWorkspace(backup))).toEqual(JSON.stringify(all));
      const translated:typeof all=JSON.parse(JSON.stringify(all,localizedDownloadReplacer(code)));
      expect(translated).toHaveLength(all.length);
      if (!["ja","zh","zh-TW"].includes(code)) expect(backup).not.toMatch(/[\u3400-\u9fff]/u);
      for(const [i,c] of all.entries()) {
        expect(displayContainer(c,code)).toBe(translateUi(c.name,code));
        expect(translated[i].name).toBe(displayContainer(c,code));
        if(c.specificationNote)expect(translated[i].specificationNote).toBe(translateDiagnostic(c.specificationNote,code));
        for(const [n,z] of (c.exclusions??[]).entries()) {
          const label=displayZone(z,code);
          expect(translated[i].exclusions![n]).toEqual({...z,name:label});
          expect(label.length).toBeLessThanOrEqual(100);
          if(z.id.startsWith("uld-contour-"))expect(label).toContain(String(Number(z.id.at(-1))+1));
        }
      }
    });
  }

  it("retains customer labels even when the preset ID is reused or a saved label is edited",()=>{
    const row={...reefer,name:"托盘",specificationNote:"保存",exclusions:[{...reefer.exclusions![0],name:"工作区"}]};
    expect(JSON.parse(JSON.stringify(row,localizedDownloadReplacer("en",true)))).toEqual(row);
    expect(displayZone({id:"customer",name:reefer.exclusions![0].name},"en")).toBe(reefer.exclusions![0].name);
    const file=JSON.parse(JSON.stringify(reefer,localizedDownloadReplacer("en",true)));
    file.name="New name";
    file.specificationNote="Updated specification";
    file.exclusions[0].name="Customer clearance";
    expect(decodeLocalizedWorkspace(JSON.stringify(file))).toEqual({
      ...reefer,name:file.name,specificationNote:file.specificationNote,
      exclusions:[{...reefer.exclusions![0],name:file.exclusions[0].name},reefer.exclusions![1]],
    });
  });
});
