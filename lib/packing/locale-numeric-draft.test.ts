import {expect,it} from "vitest";
import {parseNumericDraft} from "./numeric-draft";
it("accepts ungrouped local decimals without changing the canonical number",()=>{
  for(const [text,locale] of [["41,732","de"],["41,732","fr"],["٤١٫٧٣٢","ar"],["41.732","de"]]){
    expect(parseNumericDraft(text,{locale})).toEqual({state:"valid",value:41.732});
  }
  expect(parseNumericDraft("1.234,5",{locale:"de"})).toEqual({state:"invalid"});
  expect(parseNumericDraft("1,000",{locale:"en"})).toEqual({state:"invalid"});
  expect(parseNumericDraft("١٬٠٠٠",{locale:"ar"})).toEqual({state:"invalid"});
  expect(parseNumericDraft("-2,5",{locale:"fr",min:-10})).toEqual({state:"valid",value:-2.5});
  expect(parseNumericDraft("3,0",{locale:"fr",integer:true})).toEqual({state:"invalid"});
});
