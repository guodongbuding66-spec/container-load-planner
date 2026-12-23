import {it,expect} from "vitest";
import {EMPTY_ORDER_LINE} from "./order-lines";
import {allocateFleet} from "./fleet";
import {parseFleetBackup,serializeFleetBackup} from "./fleet-file";
import {fleetChargeText,fleetReport} from "./fleet-readable";
import {fleetTailFixture} from "../../tests/fleet-tail-fixture";
import {issueFleetVehicle} from "./fleet-field";
import {CONTAINER_PRESETS,SAMPLE_PRODUCTS} from "./presets";
import {DEFAULT_PALLET_BUILD} from "./loading-workflow";
import {SUPPORTED_LANGUAGES} from "./ui-registry";
import {prepareUiLanguage} from "./ui-supplement";
import type {PackingRequest} from "./types";

const container=CONTAINER_PRESETS[2];
const product={...SAMPLE_PRODUCTS[0],orderLine:{...EMPTY_ORDER_LINE,customer:"Demo",destination:"Demo",orderReference:"AB-123"},quantity:3,length:300,width:200,height:100};
const options=[{container,cost:100,available:3}];
const charges=["Preparing 2 additional units","Dismantling 3 units","Rebuilding 4 units"].map((label,i)=>({
 id:"optimization-"+(i+1)+(i===1?"-dismantle":"-rebuild"),label,category:"rework" as const,basis:"order" as const,
 amount:5,currency:"USD",source:"QA REF 0192"
}));
const pricing={currency:"USD",packaging:{primary:10},charges};
function sample(pallet:boolean){
 const request:PackingRequest={mode:"mixed",workflow:pallet?"palletized":"direct",strategy:"maximum",
  ...(pallet?{palletBuild:{...DEFAULT_PALLET_BUILD,config:{...DEFAULT_PALLET_BUILD.config,presetId:"epal-1", name:"EPAL 1 Euro wooden pallet"}}}:{}),
  products:[product],container,clearance:10};
 const prices=pallet?pricing:{...pricing,packaging:{}};
 const result=allocateFleet(request,options,3,"count",undefined,prices);
 return {request,options,limit:3,objective:"count" as const,result,pricing:prices};
}
for(const {code} of SUPPORTED_LANGUAGES)it("restores native order, price, inventory and issued revision in "+code,async()=>{
 await prepareUiLanguage(code);
 const issued=issueFleetVehicle(fleetTailFixture(),0);
 expect(parseFleetBackup(serializeFleetBackup(issued,code),issued.request)).toEqual(parseFleetBackup(serializeFleetBackup(issued),issued.request));
 for(const pallet of [false,true]){
  const source=sample(pallet);
  const legacy=serializeFleetBackup(source);
  expect(legacy).not.toContain("_fleetLabelsVersion");
  const text=serializeFleetBackup(source,code);
  expect(JSON.parse(text)._fleetLabelsVersion).toBe(1);
  if(!["zh","zh-TW","ja"].includes(code))expect(text.match(/[^"]*[\u3400-\u9fff][^"]*/gu)).toBeNull();
  if(code!=="en"){
   expect(text).not.toContain("EPAL 1 Euro wooden pallet");
   expect(text).not.toContain("Preparing 2 additional units");
   expect(fleetReport(source.result,code)).not.toContain("Preparing 2 additional units");
  }
  expect(text).toContain("QA REF 0192");
  expect(text).toContain("AB-123");
  expect(parseFleetBackup(text,source.request)).toEqual(parseFleetBackup(legacy,source.request));
  expect(serializeFleetBackup(source)).toEqual(legacy);
 }
});
it("preserves user text and rejects a changed input after localization",()=>{
 const source=sample(false);
 expect(fleetChargeText({id:"custom",label:"Preparing 2 additional units"},"de")).toBe("Preparing 2 additional units");
 const edited=JSON.parse(serializeFleetBackup(source,"en"));
 edited.request.products[0].name="My change";
 expect(()=>parseFleetBackup(JSON.stringify(edited),source.request)).toThrow(/differs/);
});