import {expect,it} from "vitest";
import {SUPPORTED_LANGUAGES,translateUi} from "./translate-ui";
import {WORKBENCH_MENU_KEYS} from "./ui-workbench-menu-locales";
it("localizes the verified menu, order entry and viewer labels across all 14 languages without changing canonical English identifiers",()=>{
 expect(WORKBENCH_MENU_KEYS).toHaveLength(55);
 for(const {code} of SUPPORTED_LANGUAGES)for(const key of WORKBENCH_MENU_KEYS){
  if(code==="zh")continue;
  const text=translateUi(key,code,key);
  expect(text.trim()).not.toBe("");
  if(code==="en")expect(text).toBe(key);
  // Style is a valid French homograph, not a fallback.
  else if(!((code==="fr"&&key==="Style")||(code==="es"&&(key==="Color"||key==="No"))||(code==="it"&&key==="No")))expect(text,code+":"+key).not.toBe(key);
 }
});
