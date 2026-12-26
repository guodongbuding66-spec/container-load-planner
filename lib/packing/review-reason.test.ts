import {describe,expect,it} from "vitest";
import {localizedReleaseReason} from "./download-labels";
import {REVIEW_TITLES} from "./plan-review";
import {SUPPORTED_LANGUAGES,translateUi} from "./translate-ui";
import {prepareUiLanguage} from "./ui-supplement";

describe("localized formal release reasons",()=>{
  const zh="工程复核存在 2 项未核验（path / securing），可导出或分享带标记的草案。完成复核后再正式签发。";
  const en="Engineering review has 2 unverified check(s) (path / securing). Export or share a marked draft. Complete review before formal release.";
  for(const {code} of SUPPORTED_LANGUAGES)it(code,async()=>{
    await prepareUiLanguage(code);
    const {reason}=localizedReleaseReason(code,zh,en);
    expect(reason).toEqual(translateUi(zh,code,en));
    expect(reason).toEqual(translateUi(en,code));
    expect(reason).not.toMatch(/path \/ securing|\{\d+\}|undefined/);
    for(const key of ["path","securing"] as const){
      const [name,english]=REVIEW_TITLES[key];
      const label=translateUi(name,code,english);
      expect(reason).toContain(label);
      if(code!=="en")expect(label).not.toEqual(english);
    }
    const failed="工程复核存在 2 项失败，可导出或分享带标记的草案。处理失败项后再正式签发。";
    const label=translateUi(failed,code);
    expect(label).toContain("2");
    if(code!=="en")expect(label).not.toMatch(/Failed checks/);
    if(!["zh","zh-TW","ja"].includes(code))expect(label).not.toMatch(/[\u3400-\u9FFF]/);
    expect(translateUi("QA / path / securing",code)).toBe("QA / path / securing");
  });
});
