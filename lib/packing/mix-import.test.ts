import {describe, expect, it} from "vitest";
import {outsideEveryVehicle,parsePool} from "./mix-import";
import {CONTAINER_PRESETS} from "./presets";
import {mixWords} from "./mix-copy";
import {orderHeaders,ORDER_COLUMNS} from "./order-sheet-language";
import {smartRowsToProducts} from "./smart-import";
import {mixBearingHint} from "./mix-bearing-copy";
import {SUPPORTED_LANGUAGES} from "./ui-registry";

const container=CONTAINER_PRESETS.find(item=>item.id==="40hq")!;
const order="TEST-1\t1270\t660\t110\t21\t60\nTEST-2\t1540\t660\t110\t29\t40";
const header="SKU\tL (mm)\tW (mm)\tH (mm)\tG.W. (kg)\tQTY";
const read=(s:string)=>parsePool(s,"cm","kg","Stop","Quantity");

describe("step 8 paste and unit check",()=>{
  it("keeps zero, decimals and unknown ratings separate for all 14 localized order templates",()=>{
    for(const {code} of SUPPORTED_LANGUAGES){
      const rating=orderHeaders(code)[ORDER_COLUMNS.indexOf("maxTopLoadKg")];
      expect(mixBearingHint[code],code).toContain(rating);
      const text=header+"\t"+rating+"\n"+order.split("\n")[0]+"\t0\n"+order.split("\n")[1]+"\t483,95\nB\t300\t400\t500\t30\t1\t";
      const data=parsePool(text,"in","lb","Stop","Qty");
      expect(data.errorCount,code).toBe(0);
      const products=smartRowsToProducts(data.rows);
      expect(products.map(p=>p.maxTopLoadKg),code).toEqual([0,483.95,undefined]);
      expect(products.map(p=>p.weight)).toEqual([21,29,30]);
    }
  });
  it("reads limits independently of gross weight, by source row and never by SKU",()=>{
    const text="SKU;Top load (lb);L;W;H;Weight (kg);Qty\nA;10;10;20;30;60;2\nA;0;10;20;30;20;8";
    for (const name of ["实测承压", "最大承压", "承压上限", "允许承压", "单箱允许上压"]) {
      expect(read(text.replace("Top load (lb)",name+" (kg)")).rows[0].maxTopLoadKg).toBe(10);
    }
    const data=read(text);
    expect(data.rows[0]).toMatchObject({maxTopLoadKg:4.5359237,weightKg:60,quantity:2});
    expect(data.rows[1]).toMatchObject({maxTopLoadKg:0,weightKg:20,quantity:8});
    expect(read(text.replace("(lb)","(t)")).rows[0].maxTopLoadKg).toBe(10000);
    expect(()=>read(text.replace("(lb)","(oz)"))).toThrow("units");
  });
  it("rejects unsupported or malformed ratings rather than dropping a restriction",()=>{
    const text="SKU;maxTopLoadKg;L;W;H;Weight (kg);Qty\nA;10;10;20;30;60;2";
    for(const v of ["-1","NaN","1,234","12 lb","∞","12kgkg","1e6","10;42"]){
      expect(()=>read(text.replace("A;10;","A;"+v+";")),v).toThrow();
    }
    expect(()=>read(text.replace("maxTopLoadKg","maxTopLoadKg;上压限重 (kg)"))).toThrow("duplicate");
  });
  it("flags implausible dimensions until the operator chooses mm, without guessing a conversion",()=>{
    const cm=read(order);
    expect(cm.explicitLength).toBe(false);
    expect(cm.rows[0].lengthMm).toBe(12700);
    expect(cm.rows.every(r=>outsideEveryVehicle(r,[container]))).toBe(true);
    const mm=parsePool(order,"mm","kg","Stop","Quantity");
    expect(mm.explicitLength).toBe(false);
    expect(mm.rows.every(r=>!outsideEveryVehicle(r,[container]))).toBe(true);
    expect(mm.rows.map(r=>[r.lengthMm,r.widthMm,r.heightMm,r.weightKg,r.quantity])).toEqual([
      [1270,660,110,21,60],[1540,660,110,29,40],
    ]);
    expect(mm.rows.reduce((sum,r)=>sum+r.lengthMm*r.widthMm*r.heightMm*r.quantity,0)).toBe(10004280000);
  });
  it("keeps dimensions and mass explicitly declared by the user in all locales",()=>{
    for(const {code} of SUPPORTED_LANGUAGES){
      const t=mixWords(code);
      const table=header.replace("QTY",t.demand)+"\t"+t.stop+"\n"+order.split("\n")[0]+"\t3";
      const result=parsePool(table,"in","lb",t.stop,t.demand);
      expect(result.errorCount,code).toBe(0);
      expect(result.explicitLength&&result.explicitWeight,code).toBe(true);
      expect(result.rows[0],code).toMatchObject({sku:"TEST-1",weightKg:21,lengthMm:1270,unloadStop:3,quantity:60});
      expect(result.detectedLengthUnit,code).toBe("mm");
      expect(result.detectedWeightUnit,code).toBe("kg");
    }
  });
  it("keeps decimal commas in pool measurements without shifting the quantity column",()=>{
    for(const headerLine of [
      "SKU;L (mm);W (mm);H (mm);Weight (kg);Qty\nA;600,5;400;350;12,5;80",
      'SKU,L (mm),W (mm),H (mm),Weight (kg),Qty\nA,"600,5",400,350,"12,5",80',
      "SKU\tL (mm)\tW (mm)\tH (mm)\tWeight (kg)\tQty\nA\t600,5\t400\t350\t12,5\t80",
    ]){
      const result=read(headerLine);
      expect(result.errorCount).toBe(0);
      expect(result.rows[0]).toMatchObject({lengthMm:600.5,weightKg:12.5,quantity:80});
    }
    expect(read("SKU;L;W;H;Weight;Qty\nA;600;400;350;1,234;80").errorCount).toBe(1);
    expect(read("SKU;L;W;H;Weight;Qty\nA;600;400;350;0,125;80").rows[0].weightKg).toBeCloseTo(.125);
    expect(read("SKU,L,W,H,Weight,Qty\nA,600,400,350,12,5,80").errorCount).toBe(1);
  });
  it("distinguishes an explicit unit from a workbench fallback for each measure",()=>{
    const combined=read("ABC;1,27×0,66×0,11 m;21;2");
    expect(combined.rows[0]).toMatchObject({lengthMm:1270,widthMm:660,heightMm:110,weightKg:21});
    expect(combined.explicitLength).toBe(true);
    expect(combined.explicitWeight).toBe(false);
    const inches=read("ABC\t12 in\t10 in\t8 in\t2 lb\t5");
    expect(inches.explicitLength&&inches.explicitWeight).toBe(true);
    expect(inches.rows[0].lengthMm).toBeCloseTo(304.8);
    expect(inches.rows[0].weightKg).toBeCloseTo(.907);
  });
  it("rejects conflicting or unknown units, duplicate fields and broken stops",()=>{
    expect(()=>read(header.replace("W (mm)","W (cm)")+"\n"+order)).toThrow("units");
    expect(()=>read(header.replace("(kg)","(oz)")+"\n"+order)).toThrow("units");
    expect(()=>read(header+"\n"+order.replace("1270","1270 cm"))).toThrow("units");
    expect(()=>read(header+"\tW (mm)\n"+order)).toThrow("duplicate");
    expect(()=>read(header+"\tStop\n"+order.split("\n")[0]+"\t-1")).toThrow("#2");
  });
  it("does not preclude rotations or a larger selected vehicle and checks overweight cartons",()=>{
    const row=read("X\t15\t25\t300\t720\t10").rows[0];
    const small={...container,length:2000};
    expect(outsideEveryVehicle(row,[small])).toBe(true);
    expect(outsideEveryVehicle(row,[small,container])).toBe(false);
    expect(outsideEveryVehicle(row,[])).toBe(false);
    expect(outsideEveryVehicle(row,[{...container,maxWeight:719}])).toBe(true);
  });
});
