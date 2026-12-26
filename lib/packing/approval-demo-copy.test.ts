import {expect, it} from "vitest";
import {approvalDemoCopy} from "./approval-demo-copy";
import {SUPPORTED_LANGUAGES} from "./translate-ui";

it("labels each approval state, action, role and transition in all supported locales",()=>{
  expect(Object.keys(approvalDemoCopy).sort()).toEqual(SUPPORTED_LANGUAGES.map(({code})=>code).sort());
  for(const {code} of SUPPORTED_LANGUAGES){
    const copy=approvalDemoCopy[code];
    expect(copy.open).not.toBe(copy.close);
    expect(new Set(Object.values(copy.states)).size).toBe(5);
    expect(new Set(Object.values(copy.commands)).size).toBe(4);
    expect(Object.keys(copy.actions)).toHaveLength(7);
    expect(Object.keys(copy.roles)).toHaveLength(6);
    for(const value of Object.values(copy)){
      const labels=typeof value==="string"?[value]:Object.values(value);
      for(const label of labels){
        expect(label.trim(),code).not.toBe("");
        expect(label,code).not.toMatch(/pending_review|submit_review|APPROVED|DRAFT|REJECTED|replan_request/);
        if(!["zh","zh-TW","ja"].includes(code))expect(label,code).not.toMatch(/\p{Script=Han}/u);
        expect(label.split("(").length,code).toEqual(label.split(")").length);
      }
    }
  }
});
