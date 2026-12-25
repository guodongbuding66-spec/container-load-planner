import {describe,expect,it} from "vitest";
import ExcelJS from "exceljs";
import {readBusinessWorkbook} from "./business-manifest";
import {manifestEnvelope} from "./manifest-envelope";
import {planManifest} from "./manifest-fleet";
import {buildDispatch,checkedCartons,moveCode,newLog,mergeLogs,nextMove,readLog,routeStops,scanMove,undoMove,unassignedHandlingUnits} from "./manifest-dispatch";
import {feedbackOrder,readFeedback,recommendation} from "./manifest-feedback";
import {manifestCopy} from "./manifest-copy";
import {operationsCopy} from "./operations-copy";
import {SUPPORTED_LANGUAGES} from "./ui-registry";

async function sample(change?:(s:ExcelJS.Worksheet)=>void){
  const book=new ExcelJS.Workbook(),s=book.addWorksheet("A");
  s.addRow(["","Varianten-ID","Item No.","QTY","Pallet","单箱体积","","Carton Size (cm)","","","","G.W (kg)","N.W (kg)","箱数","总毛重","总净重","CBM","Stop","目的地","实测长 (mm)","Measured W (mm)","实测高（mm）","Expansion L (%)","宽膨胀%","高膨胀%"]);
  s.addRow(["","A","A",4,2,1,"",100,100,100,"1/1",12,10,4,88,40,2,2,"B"]);
  s.addRow(["","B","B",4,null,.125,"",50,50,50,"1/1",5,4,4,20,16,.5,1,"A",495,508,501,0.02,0,1]);
  s.getCell("W3").numFmt="0.0%";
  s.addRow(["","Total","","","","","","","","","","","",8,108,56,2.5]);
  change?.(s);
  return (await readBusinessWorkbook(new Uint8Array(await book.xlsx.writeBuffer()).buffer))[0];
}
const settings={containerId:"40hq",limit:5,clearance:10,stops:{},keepKits:true,stackMode:"auto" as const};
const date="2026-11-20T20:08:01.000Z";
describe("manifest execution",()=>{
  it("preserves the supplier envelope, uses actuals as supplied and never shrinks conservative dimensions",async()=>{
    const s=await sample();
    expect(s.error).toBeUndefined();
    expect(s.rows[1].product.orderLine).toMatchObject({stop:1,destination:"A"});
    expect(manifestEnvelope(s,5,"nominal")).toBe(s);
    expect(manifestEnvelope(s,5,"measured").rows[1].product).toMatchObject({length:495,width:508,height:501});
    const projected=manifestEnvelope(s,5);
    expect(projected.rows[0]).toBe(s.rows[0]);
    expect(projected.rows[1].product).toMatchObject({length:510,width:508,height:505});
    expect(projected.totals.volume).toBeCloseTo(2+510*508*505*4/1e9,9);
    expect(s.rows[1].product.length).toBe(500);
    expect(s.totals.volume).toBe(2.5);
  });
  it("does not add an extra micron to a seven-percent Excel cell",async()=>{
    const s=await sample(sheet=>{sheet.getCell("W3").value=0.07;});
    expect(manifestEnvelope(s,0).rows[1].product.length).toBe(535);
  });
  it.each([["R2",0],["T3",null],["U3",-5],["Y3",101],["W2",2],["X1","Stop"]] as const)("rejects incomplete, duplicate or invalid columns %s",async(address,value)=>{
    expect((await sample(s=>{s.getCell(address).value=value;})).error).toBeTruthy();
  });
  it("checks each pallet once, rejects duplicates, wrong sequence and wrong trip, resumes and undoes",async()=>{
    const sheet=manifestEnvelope(await sample(),0);
    const plan=planManifest(sheet,settings);
    const dispatch=buildDispatch(sheet,plan);
    expect(dispatch.ready).toBe(true);
    const route=dispatch.routes[0];
    expect(routeStops(route).map(([stop,s])=>[stop,s.cartons])).toEqual([[1,4],[2,4]]);
    expect(route.load.length).toBe(6);
    let log=newLog(dispatch,"A","key","ABCDEF1234567890");
    const wrong=moveCode(log.id,route.load[1]);
    expect(scanMove(dispatch,log,0,wrong,date).error).toBe("mismatch");
    expect(scanMove(dispatch,log,0,moveCode("ABCDEF1234567891",route.load[0]),date).error).toBe("mismatch");
    const moves=[...route.load,...route.unload];
    for(const [n,m] of moves.entries()){
      expect(nextMove(route,n).move).toEqual(m);
      const code=moveCode(log.id,m);
      log=scanMove(dispatch,log,0,code,date).log!;
      if(n===0)expect(scanMove(dispatch,log,0,code,date).error).toBe("duplicate");
      log=readLog(JSON.stringify(log),dispatch,"A","key");
      if(n===5)expect(checkedCartons(route,log.times[0])).toEqual({loaded:8,unloaded:0});
    }
    expect(checkedCartons(route,log.times[0])).toEqual({loaded:8,unloaded:8});
    expect(nextMove(route,undoMove(log,0).times[0].length).move).toEqual(moves.at(-1));
    expect(mergeLogs(log,undoMove(log,0))).toEqual(log);
    expect(mergeLogs(undoMove(log,0),log)).toEqual(log);
    expect(()=>mergeLogs(log,{...log,id:"ABCDEF1234567899"})).toThrow();
    expect(()=>mergeLogs(log,{...log,times:[["2026-12-01T00:00:00.000Z"]]})).toThrow();
    expect(()=>readLog(JSON.stringify(log),dispatch,"A","other")).toThrow();
    expect(()=>readLog(JSON.stringify(log),dispatch,"B","key")).toThrow();
    plan.unload[0].reverse();
    expect(buildDispatch(sheet,plan).ready).toBe(false);
    expect(buildDispatch(sheet,planManifest(sheet,{...settings,stops:{2:0}})).ready).toBe(false);
  });
  it("does not learn from its own shipment, short loads or a different packaging specification",async()=>{
    const sheet=await sample(),row=sheet.rows[1];
    const orders=[5,10,18,60].map((extra,i)=>feedbackOrder(sheet,"o"+i,[8],[i===3?7:8],date,false,{3:{length:500+extra,width:499,height:501}}));
    const history=readFeedback(JSON.stringify(orders));
    expect(recommendation(history,row," O1 ",0).changed).toBe(false);
    expect(recommendation(history,row,"o5",0)).toEqual({count:3,rates:{length:3.6,width:0,height:1},changed:true});
    expect(recommendation(history,{...row,part:"2/2"},"o5",0).count).toBe(0);
    expect(recommendation(history,{...row,product:{...row.product,width:499}},"o5",0).count).toBe(0);
    expect(()=>readFeedback(JSON.stringify([...orders,orders[0]]))).toThrow();
    orders[0].samples[0].percent.width=100;
    expect(()=>readFeedback(JSON.stringify(orders))).toThrow();
    expect(()=>feedbackOrder(sheet,"O",[8],[7],date,true,{})).toThrow();
  });
  it("counts unassigned handling units separately from source rows and cartons even above the access audit budget",async()=>{
    const sheet=await sample();
    const plan=planManifest(sheet,{...settings,stops:{2:0}});
    expect(unassignedHandlingUnits(plan)).toBe(2);
    expect(buildDispatch(sheet,plan).missing).toBe(4);
    const load=plan.result.loads[0].plan;
    const unit=load.placements.find(b=>b.productId===sheet.rows[0].product.id)!;
    load.placements=Array.from({length:241},(_,i)=>({...unit,id:String(i)}));
    plan.review.unassigned=0;
    plan.review.pathUnverified=1;
    expect(unassignedHandlingUnits(plan)).toBe(241);
  });
  it.each(SUPPORTED_LANGUAGES)("keeps $code manifest headings distinct from prompts and storage notices",({code})=>{
    const c=operationsCopy(code),t=manifestCopy(code);
    const fields=Object.values({...c,...t});
    expect(fields.every(s=>s.trim().length>0)).toBe(true);
    expect(c.partCode).not.toBe(t.part);
    expect(c.planned).not.toBe(t.cartons);
    expect(c.storage).not.toBe(c.local);
    expect(new Set([t.stop,t.load,t.unload]).size).toBe(3);
    if(!["zh","zh-TW","ja"].includes(code))expect(fields.join(" ")).not.toMatch(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u);
    if(code!=="en")expect(fields.join(" ")).not.toMatch(/\b(Check part code|No stop assigned|Total pallet tare|Planned cartons|Saved on this device)\b/i);
  });
});
