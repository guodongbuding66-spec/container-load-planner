import {it,expect} from "vitest";
import {REAR_PATH_COPY} from "./rear-path-copy";
import {SUPPORTED_LANGUAGES,translateUi} from "./translate-ui";
it("renders the straight rear-door scope in all advertised languages, including from saved Chinese text",()=>{
 for(const {code} of SUPPORTED_LANGUAGES){
  const expected=REAR_PATH_COPY[code];
  expect(translateUi(REAR_PATH_COPY.zh,code,REAR_PATH_COPY.en)).toBe(expected);
  expect(translateUi(REAR_PATH_COPY.zh,code)).toBe(expected);
  if(code!=="en")expect(expected).not.toBe(REAR_PATH_COPY.en);
 }
 expect(REAR_PATH_COPY["zh-TW"]).toContain("檢查");
});
