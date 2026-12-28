import {describe,expect,it} from "vitest";
import {CONTAINER_PRESETS,SAMPLE_PRODUCTS} from "./presets";
import {parseSmartCargoText,smartRowsToProducts} from "./smart-import";
import {packLoadingWorkflow} from "./pack-loading";
import type {PackingRequest} from "./types";
import {normalScenario,scenarioProduct} from "./mix-scenario";
import {scenarioCopy} from "./mix-scenario-copy";
import {workspaceKind} from "./workspace-kind";
import {draftWords} from "./mix-draft-copy";
import {SUPPORTED_LANGUAGES} from "./ui-registry";
import {DifferentMixSource,restoreMixDraft,saveMixDraft,type MixDraftState} from "./mix-draft";

const container=CONTAINER_PRESETS[0];
const request:PackingRequest={mode:"mixed",container,workflow:"direct",clearance:0,products:[{...SAMPLE_PRODUCTS[0],id:"base",quantity:2}]};
const plan=packLoadingWorkflow(request);
const [extra]=smartRowsToProducts(parseSmartCargoText("TEST-A\t1200\t800\t950\t52\t4","mm","kg").rows);
const state:MixDraftState={
  scope:"fill",extras:[{...extra,id:"mix-1",mustLoad:false}],edits:{"mix-1":{handling:"pallet",required:true,stop:1,group:"X"},base:{stop:2}},
  vehicles:[{container,enabled:true,price:"1234.40"},{container:CONTAINER_PRESETS[1],enabled:false,price:""}],limit:5,currency:"EUR",
};
const save=()=>saveMixDraft(request,plan,state);
const read=(s:string)=>restoreMixDraft(s,request,plan,state.vehicles);
describe("mix draft",()=>{
  it("applies loading margins to ratings only and grows current dimensions once",async()=>{
    const scenario={reservePct:10,verticalFactor:1.2,growthPct:1.5};
    const product={...extra,length:600,width:400,height:100,maxTopLoadKg:600,topLoadByVerticalAxis:{length:0,height:400}};
    expect(scenarioProduct(product,normalScenario)).toBe(product);
    const actual=scenarioProduct(product,scenario);
    expect(actual).toMatchObject({length:609,width:406,height:101.5,maxTopLoadKg:450,
      weight:product.weight,topLoadByVerticalAxis:{length:0,height:300}});
    expect(product).toMatchObject({length:600,height:100,maxTopLoadKg:600,topLoadByVerticalAxis:{length:0,height:400}});
    expect(scenarioProduct({...extra,maxTopLoadKg:undefined},scenario).maxTopLoadKg).toBeUndefined();
    expect(scenarioProduct({...product,cargoType:"crate"},scenario).length).toBe(600);
    const saved=await saveMixDraft(request,plan,{...state,scenario});
    expect((await read(saved)).scenario).toEqual(scenario);
    for(const s of [{verticalFactor:.9},{growthPct:-1},{reservePct:101},{verticalFactor:"1.2"},{other:2}]){
      await expect(read(JSON.stringify({...JSON.parse(saved),scenario:{...scenario,...s}}))).rejects.toThrow();
    }
    expect((await read(await save())).scenario).toBeUndefined();
  });
  it("has two distinct file types and separate scenario hints in every language",()=>{
    expect(Object.keys(scenarioCopy).sort()).toEqual(Object.keys(workspaceKind).sort());
    expect(Object.keys(workspaceKind)).toHaveLength(14);
    for(const key of Object.keys(scenarioCopy) as Array<keyof typeof scenarioCopy>){
      const [draft,full]=workspaceKind[key];
      expect(full).not.toEqual(draft);
      expect([draft,full].join("")).not.toMatch(/[<>:"/\|?*]/);
      expect(scenarioCopy[key].every(v=>!!v.trim())).toBe(true);
    }
  });
  it("preserves measured ratings separately, rejects relaxed source limits and invalid numbers",async()=>{
    const rated={...request,products:[{...request.products[0],maxTopLoadKg:400}]};
    const draft={...state,extras:[{...state.extras[0],maxTopLoadKg:0}],edits:{base:{maxTopLoadKg:350.25}}};
    const text=await saveMixDraft(rated,plan,draft);
    const restored=await restoreMixDraft(text,rated,plan,state.vehicles);
    expect(restored.edits.base.maxTopLoadKg).toBe(350.25);
    expect(restored.extras[0].maxTopLoadKg).toBe(0);
    expect(rated.products[0].maxTopLoadKg).toBe(400);
    for(const limit of [401,null,"10",-1,false,{}]){
      const src={...JSON.parse(text),edits:{base:{maxTopLoadKg:limit}}};
      await expect(restoreMixDraft(JSON.stringify(src),rated,plan,state.vehicles)).rejects.toThrow();
    }
    await expect(saveMixDraft(rated,plan,{...draft,edits:{"mix-1":{maxTopLoadKg:1}}})).rejects.toThrow();
    await expect(saveMixDraft(rated,plan,{...draft,extras:[{...extra,id:"mix-1",mustLoad:false,maxTopLoadKg:NaN}]})).rejects.toThrow();
  });
  it("keeps quantities, grouped extras and quotes but no source rows, placement or verdict",async()=>{
    const text=await save();
    expect(text).not.toMatch(/placements|loadedCount|products|metrics|palletBuild|audit/);
    expect(await read(text)).toEqual(state);
    const restored=await restoreMixDraft(text,request,{...plan,id:"other"},state.vehicles.slice().reverse());
    expect(restored.vehicles[1].container).toBe(container);
    expect(restored.vehicles[1].price).toBe("1234.40");
  });
  it("preserves both layout choices and accepts drafts created before layout comparison",async()=>{
    expect((await read(await save())).compareAuto).toBeUndefined();
    for(const compareAuto of [false,true]){
      const text=await saveMixDraft(request,plan,{...state,compareAuto});
      expect((await read(text)).compareAuto).toBe(compareAuto);
    }
  });
  it("round-trips the physical door allowance and accepts older drafts",async()=>{
    const old=await save();
    expect((await read(old)).topReserveMm).toBeUndefined();
    expect((await read(old)).rearReserveMm).toBeUndefined();
    for(const rearReserveMm of [0,.0001,602.125,1e6]){
      const text=await saveMixDraft(request,plan,{...state,rearReserveMm,headReserveMm:rearReserveMm,topReserveMm:rearReserveMm});
      expect((await read(text)).rearReserveMm).toBe(rearReserveMm);
      expect((await read(text)).topReserveMm).toBe(rearReserveMm);
      expect((await read(text)).headReserveMm).toBe(rearReserveMm);
    }
    for(const rearReserveMm of [-1,1e6+1,Infinity,NaN]){
      await expect(saveMixDraft(request,plan,{...state,topReserveMm:rearReserveMm})).rejects.toThrow();
      await expect(saveMixDraft(request,plan,{...state,rearReserveMm})).rejects.toThrow();
      await expect(saveMixDraft(request,plan,{...state,headReserveMm:rearReserveMm})).rejects.toThrow();
    }
    for(const bad of [null,false,-.1,"600",1000001,{},[]]){
      await expect(read(JSON.stringify({...JSON.parse(old),topReserveMm:bad}))).rejects.toThrow();
      await expect(read(JSON.stringify({...JSON.parse(old),rearReserveMm:bad}))).rejects.toThrow();
    }
  });
  it("rejects same names on a different order, packaging split, loaded quantity or changed vehicle",async()=>{
    const text=await save();
    await expect(restoreMixDraft(text,{...request,clearance:5},plan,state.vehicles)).rejects.toThrow(DifferentMixSource);
    await expect(restoreMixDraft(text,request,{...plan,placements:plan.placements.slice(1)},state.vehicles)).rejects.toThrow(DifferentMixSource);
    await expect(restoreMixDraft(text,request,{...plan,placements:plan.placements.map(b=>({...b,palletIds:["p"]}))},state.vehicles)).rejects.toThrow(DifferentMixSource);
    await expect(restoreMixDraft(text,request,plan,state.vehicles.map(v=>({...v,container:{...v.container,maxWeight:2}})))).rejects.toThrow(DifferentMixSource);
  });
  it("rejects invalid edits even if the order key matches",async()=>{
    const text=await save(),data=JSON.parse(text);
    for(const change of [
      {scope:"new"},{compareAuto:"false"},{schema:"other"},{limit:1.2},{currency:"UNKNOWN"},{edits:{"unknown-id":{stop:0}}},
      {edits:{base:{stop:1000}}},{edits:{base:{width:1}}},{edits:{base:{required:"false"}}},
      {extras:[...data.extras,...data.extras]},{extras:[{...data.extras[0],quantity:0}]},
      {extras:[{...data.extras[0],rotationPolicy:"any"}]},{extras:[{...data.extras[0],solidModel:{}}]},
      {vehicles:[data.vehicles[0],data.vehicles[0]]},{vehicles:[{...data.vehicles[0],price:"-10"},data.vehicles[1]]},
      {placements:[]},{plan:{id:"fake"}},
    ])await expect(read(JSON.stringify({...data,...change}))).rejects.toThrow();
    expect(await read(text)).toEqual(state);
  });
  it("has localized trial controls and validation messages",()=>{
    expect(Object.keys(draftWords).sort()).toEqual(SUPPORTED_LANGUAGES.map(v=>v.code).sort());
    for(const labels of Object.values(draftWords)){
      expect(labels).toHaveLength(7);
      expect(labels.every(v=>!!v.trim())).toBe(true);
    }
  });
});
