import {it,expect} from "vitest";
import {applyRatingDraft,validRating,parseRatingBatch} from "./bearing-entry";
import {SAMPLE_PRODUCTS} from "./presets";

const a={...SAMPLE_PRODUCTS[0],id:"a",sku:"A",autoQuantity:true,quantity:0,maxTopLoadKg:400,topLoadByVerticalAxis:{height:30,width:20}};
const b={...a,id:"b",sku:"B"};
it("keeps blanks on paste, clears manually and preserves automatic counts and zero limits",()=>{
  const batch=parseRatingBatch("A\t0\r\nB\t\t10.25\t\t0",[a,b]);
  if(!batch.ok)throw Error(batch.issue);
  expect(batch.count).toBe(2);
  const [x,y]=applyRatingDraft([a,b],batch.values);
  expect(x).toMatchObject({maxTopLoadKg:0,autoQuantity:true,quantity:0});
  expect(y).toMatchObject({maxTopLoadKg:400,topLoadByVerticalAxis:{height:10.25,width:20,length:0}});
  const [z]=applyRatingDraft([y],{b:{total:"",width:" "}});
  expect(z.maxTopLoadKg).toBeUndefined();
  expect(z.topLoadByVerticalAxis).toEqual({height:10.25,length:0});
  expect(b.topLoadByVerticalAxis).toEqual({height:30,width:20});
});
it("rejects the whole batch on ambiguous, repeated, unknown or malformed rows",()=>{
  for(const [input,issue] of [["A\t1","duplicate"],["B\t-1","number"],["B\t1\t2","columns"],["B\t","empty"],["C\t10","sku"]])
    expect(parseRatingBatch("A\t0\n"+input,[a,b])).toEqual({ok:false,row:2,issue});
  expect(parseRatingBatch("A\t10",[a,{...b,sku:"A"}])).toMatchObject({ok:false,issue:"sku"});
});
it("shares strict decimal validation for typing and paste",()=>{
  for(const value of ["-1","0x20","1e4","Infinity","1,000","12kg","1.2.3"]){
    expect(validRating(value)).toBe(false);
    expect(()=>applyRatingDraft([a],{a:{total:value}})).toThrow();
    expect(parseRatingBatch("A\t"+value,[a]).ok).toBe(false);
  }
});
