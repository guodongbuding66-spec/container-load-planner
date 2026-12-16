import {it,expect} from "vitest";
import {captureRatings,fillMissing,readRatings} from "./rating-library";
import {applyRatingDraft} from "./bearing-entry";
import {SAMPLE_PRODUCTS} from "./presets";
const a={...SAMPLE_PRODUCTS[0],id:"1",sku:"A",maxTopLoadKg:0,topLoadByVerticalAxis:{height:125,width:20}};
const empty={...a,id:"2",maxTopLoadKg:undefined,topLoadByVerticalAxis:undefined,quantity:0,autoQuantity:true};
const record=captureRatings([a],"QA-1");
it("restores exact specs including zero, skipping unknown, repeated and changed packages",()=>{
  const [saved]=readRatings(JSON.stringify([record]));
  const stage=fillMissing([empty],{},saved);
  expect(stage.filled).toBe(3);
  expect(applyRatingDraft([empty],stage.next)[0]).toMatchObject({maxTopLoadKg:0,quantity:0,autoQuantity:true,topLoadByVerticalAxis:{height:125,width:20}});
  for(const items of [[empty,{...empty,id:"3"}],[{...empty,length:empty.length+1}],[{...empty,weight:empty.weight+.1}],
      [{...empty,source:{system:"aftos" as const,skuId:"a",packageId:"b",orderId:"c"}}],[{...empty,packaging:{revision:"b",effectiveDate:"2026-01-01",notes:""}}],[{...empty,sku:"B"}]])
    expect(fillMissing(items,{},saved).filled).toBe(0);
});
it("keeps explicit edits, cleared fields and existing order ratings",()=>{
  const b={...empty,maxTopLoadKg:50};
  const stage=fillMissing([b],{"2":{height:"",width:"0"}},record);
  expect(stage.filled).toBe(0);
  expect(applyRatingDraft([b],stage.next)[0]).toMatchObject({maxTopLoadKg:50,topLoadByVerticalAxis:{width:0}});
  expect(captureRatings([a,{...a,id:"4"}],"QA").rows).toEqual([]);
});
it("rejects corrupt, duplicate and nondecimal archive values",()=>{
  expect(readRatings(null)).toEqual([]);
  for(const values of [{total:"-1"},{width:"1e6"},{bad:"0"},{height:""},{length:null}]){
    expect(()=>readRatings(JSON.stringify([{...record,rows:[{spec:"x",values}]}]))).toThrow();
  }
  expect(()=>readRatings(JSON.stringify([{...record,rows:record.rows.concat(record.rows)}]))).toThrow();
  expect(()=>captureRatings([a],"  ")).toThrow();
});
