import {expect,it} from "vitest";
import {buildPlacementCsv,parseCsvRecords} from "./csv";
import {restorePackingSnapshot} from "./engine";
import {DEMO_PRODUCTS,isDemoOrder} from "./demo-order";
import {CONTAINER_PRESETS} from "./presets";
import {TRANSPORT_PRESETS} from "./transport-library";
import {prepareUiLanguage} from "./ui-supplement";
import {displayZone,displayDemoField} from "./display-examples";
import {buildReadablePlacementCsv,readablePlacementLabels,localizePlacementCsv,placementHeaders} from "./readable-placement-csv";
import {SUPPORTED_LANGUAGES} from "./ui-locales";
import type {PackingRequest} from "./types";
const request:PackingRequest={
 mode:"mixed",strategy:"maximum",workflow:"direct",clearance:0,
 container:{id:"c",name:"Fixture",length:1000,width:1000,height:1000,doorWidth:1000,doorHeight:1000,maxWeight:2000},
 products:[{id:"qa",sku:"QA-30",name:"=QA, sample\r\ncarton",length:304.800123,width:250,height:200,quantity:1,weight:42.512345,
 rotationPolicy:"fixed",stackable:false,maxStackLayers:1,priority:50,color:"#123456",
 orderLine:{orderReference:"ORDER-42",lineReference:"LINE-1",batch:"Batch β",customer:"Buyer A",destination:"Hamburg",stop:3}}],
};
const fixture=(x:number)=>restorePackingSnapshot(request,{strategy:"maximum",workflow:"direct",placements:[{
 id:"c1",productId:"qa",sku:"QA-30",x,y:0,z:0,dx:304.800123,dy:250,dz:200,layer:1,weight:42.512345,orientation:"LWH",
}]});
const plan=fixture(0.0000001);
it("retains fixed-schema compatibility and localized summary row precision",()=>{
 const legacy=buildPlacementCsv(plan,"DRAFT_UNVERIFIED");
 expect(parseCsvRecords(legacy)[0]).toContain("签发状态");
 const coordinateRow=parseCsvRecords(legacy)[1];
 for(const {code} of SUPPORTED_LANGUAGES){
  const [header,row]=parseCsvRecords(buildReadablePlacementCsv(plan,code,"DRAFT_UNVERIFIED"));
  expect(header).toHaveLength(25);expect(new Set(header).size).toBe(25);
  expect(row).toHaveLength(header.length);
  expect(row.slice(0,3)).toEqual(coordinateRow.slice(0,3));
  expect(row[2]).toBe("'=QA, sample\r\ncarton");
  expect(row[7]).toBe("1e-7");
  expect(row.slice(10,16)).toEqual(["304.800123","250","200","LWH","1","42.512345"]);
  expect(row[22]).not.toBe("DRAFT_UNVERIFIED");
  expect(row[22].length).toBeGreaterThan(3);
  expect(row.slice(23)).toEqual(["qa","Batch β"]);
  expect(new Set(readablePlacementLabels(code)).size).toBe(2);
  if(code!=="zh"&&code!=="zh-TW"&&code!=="ja")expect(header.join()).not.toMatch(/\p{Script=Han}/u);
 }
 expect(buildPlacementCsv(plan,"DRAFT_UNVERIFIED")).toBe(legacy);
});
it("uses the requested header and readable row type, without changing the legacy export",()=>{
 const [de,rowDe]=parseCsvRecords(buildReadablePlacementCsv(plan,"de"));
 const [ar,rowAr]=parseCsvRecords(buildReadablePlacementCsv(plan,"ar"));
 expect(de.slice(10,16)).toEqual(["Länge (mm)","Breite (mm)","Höhe (mm)","Ausrichtung","Lage","Gewicht (kg)"]);
 expect(rowDe[3]).toBe("Fracht");expect(ar[2]).toBe("المنتج");expect(rowAr[3]).toBe("بضاعة");
 expect(parseCsvRecords(buildPlacementCsv(plan))[1][15]).toBe("cargo");
 expect(rowDe.slice(20,22)).toEqual(["Direktbeladung","Fahrzeugbeladung"]);
 expect(rowAr.slice(20,22)).toEqual(["تحميل مباشر","تحميل المركبة"]);
 expect(parseCsvRecords(buildReadablePlacementCsv(plan,"de","DRAFT_REVIEW_FAILED"))[1][22]).toBe("Entwurf: Prüfung nicht bestanden");
});

it("keeps a tolerated negative numeric coordinate numeric in the display report",()=>{
 const negative=fixture(-0.0000001);
 expect(negative.validation.valid).toBe(true);
 const rows=parseCsvRecords(buildReadablePlacementCsv(negative,"de","DRAFT_UNVERIFIED"));
 expect(rows[1][7]).toBe("-1e-7");
});

it("localizes detailed headings without altering machine cells, protected user text or optional column order",()=>{
 const negative=fixture(-0.0000001);
 const raw=buildPlacementCsv(negative,"DRAFT_UNVERIFIED");
 const [keys,...data]=parseCsvRecords(raw);
 for(const {code} of SUPPORTED_LANGUAGES){
  const labels=placementHeaders(code);
  expect(labels.size).toBe(70);
  expect(new Set(labels.values()).size,code).toBe(70);
  if(!["zh","zh-TW","ja"].includes(code))expect([...labels.values()].join()).not.toMatch(/\p{Script=Han}/u);
  const [header,...rows]=parseCsvRecords(localizePlacementCsv(raw,negative,code,true));
  expect(header).toEqual(keys.map(k=>labels.get(k)));
  expect(rows).toEqual(data);
  expect(header).toHaveLength(data[0].length);
 }
});

it("localizes the confirmed demo after splitting and preserves real Demo customer text",()=>{
 const order=structuredClone(DEMO_PRODUCTS);
 const first={...order[0],quantity:1};
 const partial=restorePackingSnapshot({...request,container:CONTAINER_PRESETS[2],products:[first]},{
  strategy:"maximum",workflow:"direct",placements:[{
   id:"c1",productId:first.id,sku:first.sku,x:0,y:0,z:0,dx:first.length,dy:first.width,dz:first.height,
   layer:1,weight:first.weight,orientation:"LWH",
  }],
 });
 expect(isDemoOrder([first])).toBe(false);
 expect(isDemoOrder(order)).toBe(true);
 const edited=order.map((p,i)=>i===0?first:p);
 expect(isDemoOrder(edited)).toBe(false);
 for(const {code} of SUPPORTED_LANGUAGES){
  const pair=(example:boolean)=>parseCsvRecords(buildReadablePlacementCsv(partial,code,undefined,example))[1].slice(17,19);
  const translated=displayDemoField(first.id,"Demo",code);
  expect(pair(isDemoOrder(order))).toEqual([translated,translated]);
  expect(pair(isDemoOrder(edited))).toEqual(["Demo","Demo"]);
  if(code==="zh")expect(translated).not.toBe("Demo");
 }
});

it("localizes preset exclusions in both coordinate CSVs without rewriting their geometry or customer labels",async()=>{
  const preset=TRANSPORT_PRESETS.find(c=>c.id==="20rf")!;
  const [builtin,edited]=preset.exclusions!;
  const reefer={...plan,container:{...preset,exclusions:[builtin,{...edited,name:"托盘"}]}};
  const csv=buildPlacementCsv(reefer);
  const zoneData=parseCsvRecords(csv)[0].indexOf("柜内区域JSON");
  for (const {code} of SUPPORTED_LANGUAGES) {
    await prepareUiLanguage(code);
    const localized=displayZone(builtin,code);
    const records=parseCsvRecords(localizePlacementCsv(csv,reefer,code)).filter(row=>row[15]==="site-exclusion");
    expect(records.map(row=>row[2])).toEqual([localized,"托盘"]);
    expect(JSON.parse(records[0][zoneData])).toEqual({...builtin,name:localized});
    expect(JSON.parse(records[1][zoneData])).toEqual({...edited,name:"托盘"});
    const readable=parseCsvRecords(buildReadablePlacementCsv(reefer,code));
    expect(readable.filter(row=>row[1]?.startsWith("site-exclusion/")).map(row=>row[2])).toEqual([localized,"托盘"]);
  }
});
