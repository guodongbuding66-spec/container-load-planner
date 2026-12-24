import {describe,it,expect} from "vitest";
import ExcelJS from "exceljs";
import {readBusinessWorkbook} from "./business-manifest";
import {planManifest} from "./manifest-fleet";
import {manifestClearances} from "./manifest-clearances";
import {manifestCopy} from "./manifest-copy";
import {auditAccess} from "./access";
import {auditMultiStopLifo,multiStopReportToCsv} from "./multi-stop-auditor";
import {suggestGapFill} from "./trade-optimizers";
import {gapFillBlock} from "./gap-fill-eligibility";

async function sample(change?:(sheet:ExcelJS.Worksheet)=>void){
  const b=new ExcelJS.Workbook();
  const s=b.addWorksheet("A1");
  s.addRow(["","Varianten-ID","Item No.","QTY","Pallet","单箱体积","材质","Carton Size (cm)","","","","G.W (kg)","N.W (kg)","箱数","总毛重","总净重","CBM"]);
  s.mergeCells("H1:J1");
  s.addRow(["","007","A",{formula:"2*E2",result:4},2,{formula:"H2*I2*J2/1000000",result:1},"",100,100,100,"1/2","12",10,4,{formula:"L2*N2+20*E2",result:88},40,2,"2 套/托"]);
  s.addRow(["","007","A",4,null,.125,"",50,50,50,"55",5,4,4,20,16,.5,"散装"]);
  s.addRow(["","In Total","","","","","","","","","","","",{formula:"SUM(N2:N3)",result:8},108,56,2.5]);
  s.mergeCells("D2:D3");
  b.addWorksheet("B").addRow(["Unknown"]);
  change?.(s);
  return readBusinessWorkbook(new Uint8Array(await b.xlsx.writeBuffer()).buffer);
}
const settings={containerId:"20gp",limit:3,clearance:10,stops:{}};
describe("manifest intake and floor-only fleet",()=>{
  it("finds the header below empty merged titles in a wide delivery workbook",async()=>{
    const b=new ExcelJS.Workbook();
    const s=b.addWorksheet("Order");
    s.mergeCells("B1:Q1");
    s.addRow(["","Varianten-ID","Item No.","QTY","Pallet","单箱体积","材质","Carton Size (cm)","","","","G.W (kg)","N.W (kg)","箱数","总毛重","总净重","CBM","","卸货站次","目的地","实测长 (mm)","实测宽 (mm)","实测高 (mm)","长膨胀 (%)","宽膨胀 (%)","高膨胀 (%)"]);
    s.mergeCells("H2:J2");
    s.addRow(["","007","A",4,null,.125,"",50,50,50,"1/1",5,4,4,20,16,.5,"散装",1,"A",495,508,501,2,0,1]);
    s.addRow(["","In Total","","","","","","","","","","","",4,20,16,.5]);
    const [sheet]=await readBusinessWorkbook(new Uint8Array(await b.xlsx.writeBuffer()).buffer);
    expect(sheet.error).toBeUndefined();
    expect(sheet.rows[0].product).toMatchObject({
      orderLine:{stop:1,destination:"A"},
      dimensionAllowance:{measured:{length:495,width:508,height:501},axisPercent:{length:2,width:0,height:1}}
    });
  });
  it("keeps pallets grounded in loose mode and never fabricates an upper load certificate",async()=>{
    const [sheet]=await sample();
    const loose=planManifest(sheet,{...settings,stackMode:"loose"});
    const plan=loose.result.loads[0].plan;
    expect(plan.placements.filter(p=>p.productId===sheet.rows[0].product.id).every(p=>p.z===0)).toBe(true);
    expect(loose.stacked).toBe(2);
    expect(manifestClearances(plan)).toMatchObject({tiers:2,topKg:5,headroom:plan.container.doorHeight-1000});
    const blocked=planManifest(sheet,{...settings,stackMode:"loose",stacking:{3:{layers:2,topKg:0}}});
    expect(blocked.stacked).toBe(0);
    expect(manifestClearances(blocked.result.loads[0].plan).topKg).toBe(0);
    expect(planManifest(sheet,settings).stacked).toBe(0);
  });
  it("conserves child counts and embedded tare, including duplicate SKU and separate sheets",async()=>{
    const [sheet,other]=await sample();
    expect(sheet.error).toBeUndefined();
    expect(other.error).toBeTruthy();
    expect(sheet.totals).toEqual({cartons:8,pallets:2,loose:4,units:6,volume:2.5,gross:108,net:56,tare:40});
    expect(sheet.rows[0].product).toMatchObject({weight:44,sku:"007",quantity:2,stackable:false});
    expect(sheet.rows[1].uncertainPart).toBe(true);
    expect(new Set(sheet.rows.map(r=>r.product.id)).size).toBe(2);
    const {result,review,unload}=planManifest(sheet,settings);
    const p=result.loads[0].plan;
    expect(p.metrics.grossWeight).toBe(108);
    expect(p.placements).toHaveLength(6);
    expect(p.placements.every(b=>!b.z&&b.y>=6)).toBe(true);
    expect(result.complete).toBe(true);
    expect(unload[0]).toHaveLength(6);
    expect(review).toMatchObject({unassigned:6,pathIssues:0});
    const lifo=auditMultiStopLifo(p);
    expect(lifo).toMatchObject({status:"missing",directUnloadablePct:null,lifoCompliant:null});
    for(const lang of ["zh","zh-TW","en","de","fr","es","pt","ja","ko","ar","ru","it","pl","nl"] as const){
      const copy=manifestCopy(lang);
      expect(Object.values(copy).every(x=>x&&x.length>0)).toBe(true);
      expect(multiStopReportToCsv(lifo,lang)).not.toContain("100%");
    }
  });
  it("replays the real stop sequence in both directions",async()=>{
    const [sheet]=await sample();
    const {result,review}=planManifest(sheet,{...settings,stops:{2:1,3:2}});
    expect(review).toMatchObject({pathIssues:0,unassigned:0});
    expect(auditAccess(result.loads[0].plan)).toMatchObject({complete:true,valid:true});
  });
  it("retains pending rows at the vehicle limit and blocks supplemental orders",async()=>{
    const [sheet]=await sample();
    sheet.rows[0].product.quantity=40;sheet.rows[0].cartons=80;
    const {result}=planManifest(sheet,{...settings,limit:1});
    expect(result.complete).toBe(false);
    const input=sheet.rows.map(r=>r.product);
    const plan=result.loads[0].plan;
    expect(gapFillBlock(plan,input)?.reason).toBe("pending");
    expect(suggestGapFill(plan,input,{strategy:"max_volume"}).suggestions).toEqual([]);
    expect(plan.placements.length+result.remaining.reduce((n,p)=>n+p.quantity,0)).toBe(44);
  });
  for(const [address,value] of [
    ["R2","10 套/托"],["F2",{formula:"H2*I2*J2/1000000",result:99}],
    ["F2",{formula:"OTHER!A1",result:1}],["F2",{formula:"F2",result:1}],
    ["F2",{formula:"H2*I2*J2/1000000"}],["O4",120],["D2",5],["E2",3],["H1","Size (in)"],
    ["H2",-5],["M2",13],["N2",4.1],["R2","散装"],["B3",""]
  ] as const){
    it("rejects unresolved or inconsistent data at "+address+" "+JSON.stringify(value),async()=>{
      const [sheet]=await sample(s=>{s.getCell(address).value=value;});
      expect(sheet.error).toBeTruthy();
      expect(sheet.rows).toEqual([]);
      expect(()=>planManifest(sheet,settings)).toThrow();
    });
  }
  it("rejects trailing cargo after a total instead of silently dropping it",async()=>{
    const [sheet]=await sample(s=>{s.addRow(["","continued"]);});
    expect(sheet.error).toEqual("B5");
  });
});
