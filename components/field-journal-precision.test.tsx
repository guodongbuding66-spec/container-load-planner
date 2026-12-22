import {renderToStaticMarkup} from "react-dom/server";
import {expect,it} from "vitest";
import {FieldJournalWorkspace} from "./field-journal-panel";
import {setAppLanguage} from "./language";
import {WorkbenchUnits} from "./workbench-units";
import {pack} from "../lib/packing/engine";
import {issueDeliveryIdentity} from "../lib/packing/delivery-identity";
import {unitTicket} from "../lib/packing/field-journal";
import {emptyFieldRecords} from "../lib/packing/field-records";
import {reportMeasures} from "../lib/packing/report-units";
import {SUPPORTED_LANGUAGES,translateUi} from "../lib/packing/translate-ui";
import {translateFieldJournal} from "../lib/packing/ui-field-journal";

const plan=issueDeliveryIdentity(pack({
 mode:"mixed",strategy:"maximum",clearance:0,
 container:{id:"p",name:"QA",length:1000,width:1000,height:1000,doorWidth:1000,doorHeight:1000,maxWeight:50},
 products:[{id:"qa",sku:"QA-FIELD-RU",name:"Carton",length:200,width:150,height:100,weight:10,quantity:1,rotationPolicy:"fixed",stackable:false,maxStackLayers:0,priority:50,color:"#667788"}],
}));
const ticket=JSON.stringify(unitTicket(plan,plan.deliveryIdentity!.units[0].unitId!));
const fieldLabels=[["已确认装载","Loading confirmed"],["尚未确认装载","Loading not confirmed"],["缺件","Missing unit"],["缺箱","Missing cartons"],["分支末端事件 ID","Event heads"]] as const;
it.each(SUPPORTED_LANGUAGES.map(x=>x.code))("keeps field state context correct for %s",code=>{
 const rows=fieldLabels.map(([zh,en])=>translateUi(zh,code,en));
 if(code==="zh"||code==="en")expect(rows).toEqual(fieldLabels.map(x=>x[code==="zh"?0:1]));
 else {
  fieldLabels.forEach((x,i)=>expect(rows[i]).not.toBe(x[1]));
  expect(translateFieldJournal("Pending",code)).toBeUndefined();
  expect(translateFieldJournal("Loaded",code)).toBeUndefined();
  expect(translateFieldJournal("Missing",code)).toBeUndefined();
  expect(translateUi("待付款",code,"Pending")).not.toBe(rows[1]);
 }
 expect(new Set(rows).size).toBe(rows.length);
});
it("changes the Russian field-journal table's captions and actual dimensions/weights to in/lb",()=>{
 const measures=reportMeasures({lengthUnit:"in",weightUnit:"lb"});
 expect(measures.l(25.4)).toBe("1");
 expect(measures.w(.45359237)).toBe("1");
 setAppLanguage("ru");
 try{
  const label=translateUi("尺寸 mm／kg","ru","Size mm / kg");
  expect(measures.label(label)).toBe("Габариты, in / масса, lb");
  const html=renderToStaticMarkup(<WorkbenchUnits.Provider value={{lengthUnit:"in",weightUnit:"lb"}}>
   <FieldJournalWorkspace plan={plan} initialTicket={ticket} disabled={false} getRecords={()=>emptyFieldRecords(plan)}/>
  </WorkbenchUnits.Provider>);
  expect(html).toContain("<th>Габариты, in / масса, lb</th>");
  expect(html).toContain("<th>XYZ in</th>");
  expect(html).toContain(`${measures.lengths([200,150,100]," × ")} / ${measures.w(10)}`);
  expect(html).not.toContain("Габариты, мм / масса, кг");
  expect(html).toContain("Загрузка не подтверждена");
  expect(html).toContain("Недостающие коробки");
  expect(html).toContain("из плана, а не с весов");
 }finally{setAppLanguage("zh");}
});
