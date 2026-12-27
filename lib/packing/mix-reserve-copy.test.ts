import {expect,it} from "vitest";
import {endCaution,reserveCopy} from "./mix-reserve-copy";
import {SUPPORTED_LANGUAGES} from "./ui-registry";

it("labels the measured door gap, automatic mode and reserve failures in every workbench language",()=>{
  const languages=SUPPORTED_LANGUAGES.map(l=>l.code);
  expect(Object.keys(endCaution).sort()).toEqual([...languages].sort());
  expect(new Set(Object.values(endCaution)).size).toBe(languages.length);
  expect(Object.keys(reserveCopy).sort()).toEqual([...languages].sort());
  for(const lang of languages){
    const fields=reserveCopy[lang];
    expect(fields).toHaveLength(6);
    expect(fields[1]).toMatch(/[0٠]/);
    expect(fields.every(s=>s.trim().length>0)).toBe(true);
    if(!["zh","zh-TW","ja"].includes(lang)) expect(fields.join(" ")).not.toMatch(/[\u3400-\u9fff]/u);
  }
  for(const field of [0,1,2,3,5]){
    expect(new Set(languages.map(lang=>reserveCopy[lang][field])).size).toBe(languages.length);
  }
});
