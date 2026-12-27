import {expect,it} from "vitest";
import {buildContainerAccessoryCsv,parseCsvRecords} from "./csv";
import {ACCESSORY_TYPES} from "./container-accessories";
import {pack} from "./engine";
import {SUPPORTED_LANGUAGES} from "./translate-ui";
import type {ContainerAccessory} from "./container-accessories";
import type {ContainerSpec,ProductInput} from "./types";
import type {SiteExclusion} from "./site-exclusions";
const product:ProductInput={id:"customer-order/ALI,77",sku:"SKU-DE-9",name:"Cargo",length:200,width:200,height:200,weight:10,quantity:8,priority:50,rotationPolicy:"fixed",stackable:true,maxStackLayers:0,color:"#338877"};
const accessory:ContainerAccessory={type:"timber",quantity:1,unitWeightKg:7.5,phase:"before-cargo",relatedProductIds:[product.id],afterAccessoryIds:[],source:'=User, "source"',revision:"rev-1",note:"@保留订单原文\n2nd line",support:{version:1,surface:"solid-rectangle",maxLoadKg:100}};
const exclusions:SiteExclusion[]=ACCESSORY_TYPES.map((type,i)=>({
 id:i===0?"timber-001":"a-"+i,name:i===0?"-Wood":`Name 产品 ${i}`,kind:i?"reserved":"obstacle",
 x:800,y:i*100,z:0,dx:87.25,dy:75,dz:100,
 accessory:i===0?accessory:{...accessory,support:undefined,type,unitWeightKg:0,phase:"after-cargo",afterAccessoryIds:["timber-001"]},
}));
const container:ContainerSpec={id:"c",name:"C",length:1000,width:1000,height:1000,doorWidth:1000,doorHeight:1000,maxWeight:35,exclusions};
const plan=pack({mode:"mixed",workflow:"direct",strategy:"maximum",clearance:0,container,products:[product]});
const parse=(text:string)=>parseCsvRecords(text);
const en=parse(buildContainerAccessoryCsv(plan,true,[product]));
const zh=parse(buildContainerAccessoryCsv(plan,false,[product]));
it("retains legacy default and booleans and keeps spreadsheet formula protection",()=>{
 expect(buildContainerAccessoryCsv(plan)).toBe(buildContainerAccessoryCsv(plan,false));
 expect(en[1][4]).toBe("obstacle");
 expect(zh[2][15]).toBe("after-cargo");
 expect(en[1][3]).toBe("'-Wood");
 expect(en[1][20]).toBe("'=User, \"source\"");
 expect(en[1][22]).toBe("'@保留订单原文\n2nd line");
 expect(en[1][24]).toBe(JSON.stringify(accessory.support));
 expect(en[2][17]).toBe(product.id);
 expect(en[2][19]).toBe(product.id);
});
it.each(SUPPORTED_LANGUAGES.map(({code})=>code))("uses %s for explicit accessory CSV while preserving schema and data",code=>{
 const rows=parse(buildContainerAccessoryCsv(plan,code,[product]));
 const unverified=parse(buildContainerAccessoryCsv(plan,code));
 expect(unverified[1][25]).toBe("");
 expect(unverified[1][26]).not.toBe(rows[1][26]);
 if(code!=="zh" && code!=="en") expect(unverified[1][26]).not.toBe("Unverified");
 expect(rows.length).toBe(7);
 expect(rows.every(row=>row.length===27)).toBe(true);
 expect(new Set(rows[0]).size).toBe(27);
 for(const [i,row] of rows.slice(1).entries()) {
  const unlocalized=en[i+1];
  for(let j=0;j<27;j++) if(![4,5,15,23,26].includes(j)) expect(row[j],`row ${i+1} col ${j}`).toBe(unlocalized[j]);
 }
 expect(rows[1][4]).not.toBe("obstacle");
 expect(rows[2][4]).not.toBe("reserved");
 expect(rows[1][15]).not.toBe("before-cargo");
 expect(rows[2][15]).not.toBe("after-cargo");
 expect(new Set(rows.slice(1).map(r=>r[5])).size).toBe(6);
 if(code==="en"||code==="zh") expect(rows[0]).toEqual(code==="en"?en[0]:zh[0]);
 if(code!=="zh"&&code!=="en") {
  for(const j of [0,3,4,5,6,7,8,15,16,17,18,19,20,22,23,24,25,26]) {
   // Some Japanese and Traditional Chinese terms are also written the same in Simplified Chinese.
   if(!(code==="ja" && [3,6].includes(j)) && !(code==="zh-TW" && j===16)) expect(rows[0][j], `source fallback at column ${j}`).not.toBe(zh[0][j]);
   expect(rows[0][j], `English fallback at column ${j}`).not.toBe(en[0][j]);
  }
  for(const j of [5,23,26]) expect(rows[1][j]).not.toBe(en[1][j]);
 }
});
it("checks actual localized headings and no false safety certification",()=>{
 const de=parse(buildContainerAccessoryCsv(plan,"de",[product]));
 const ar=parse(buildContainerAccessoryCsv(plan,"ar",[product]));
 expect(de[0][0]).toBe("Plan-ID");
 expect(de[1][4]).toBe("Physisches Material");
 expect(de[2][15]).toBe("Nach zugehöriger Ladung");
 expect(de[1][23]).toContain("nicht geprüft");
 expect(ar[0][5]).toBe("المادة");
 expect(ar[2][4]).toBe("حيز محجوز للتركيب");
 expect(ar[1][23]).toContain("غير متحقق منها");
});

it.each(SUPPORTED_LANGUAGES.map(({code})=>code))("keeps the protocol enums but localizes the fixed accessory download for %s",code=>{
 const readable=parse(buildContainerAccessoryCsv(plan,code,[product]));
 const fixed=parse(buildContainerAccessoryCsv(plan,code,[product],true));
 expect(fixed[0]).toEqual(readable[0]);
 expect(fixed.length).toBe(en.length);
 for(let i=1;i<fixed.length;i++){
  expect(fixed[i]).toEqual(readable[i].map((text,j)=>j===4||j===15?en[i][j]:text));
 }
 if(code==="zh"||code==="en")expect(fixed).toEqual(code==="zh"?zh:en);
 else expect(fixed[0]).not.toEqual(zh[0]);
});
