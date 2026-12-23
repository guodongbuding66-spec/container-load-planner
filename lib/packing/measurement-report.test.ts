import {expect,it} from "vitest";
import {createMeasurementReport, measurementReportHtml} from "./measurement-report";
import { MEASUREMENT_COPY } from "./measurement-copy";
import { SUPPORTED_LANGUAGES } from "./ui-locales";
import { LENGTH_UNIT_OPTIONS, fromMillimeters } from "./units";
import {layoutMeasurementReport,wrapMeasurementText,MEASUREMENT_PAGE} from "./measurement-report-layout";
import {captureMeasurement} from "./saved-measurements";
import {EMPTY_SECTION} from "./inspection";
import {reportPlan,reportBox,solidRecord,wallRecord,reportOptions} from "../../tests/measurement-report-fixture";
const width=(s:string,size:number)=>[...s].length*size;
it.each(SUPPORTED_LANGUAGES)("exports $code in every length unit from a standalone snapshot", ({code,htmlLang,dir}) => {
  const local = MEASUREMENT_COPY[code];
  const userRecord = {...solidRecord(), name: "<QA> & 7"};
  const history = {...wallRecord(), scope:"0000000000000000",name:""};
  for (const { value: unit } of LENGTH_UNIT_OPTIONS) {
    const report = createMeasurementReport(reportPlan, [userRecord, history], {...reportOptions, language:code, unit});
    expect(report.entries[0].distance).toBe(fromMillimeters(500,unit).toFixed(3)+" "+unit);
    expect(report.entries[0].value.distance).toBe(500);
    expect(report.entries[0].status).toBe(local.currentNotice);
    expect(report.entries[1].status).toBe(local.staleNotice);
    const html = measurementReportHtml(report);
    expect(html).toContain('lang="'+htmlLang+'" dir="'+dir+'"');
    expect(html).toContain(local.htmlTitle);
    expect(html).toContain(local.shapes["u-profile"]);
    expect(html).toContain("&lt;QA&gt; &amp; 7");
    expect(html).not.toContain("<QA>");
    if(code!=="en")expect(html).not.toMatch(/Measurement review report|CURRENT:|REMEASURE:|Wall clearance|Raw values mm/);
    if(!["zh","zh-TW","ja"].includes(code))expect(html).not.toMatch(/[\u3400-\u9fff]/u);
    const pages=layoutMeasurementReport(report,width);
    const all=pages.flatMap(p=>p.blocks.filter(b=>b.kind==="text").map(b=>b.text)).join("");
    expect(all).toContain(local.title);
    expect(all).toContain(local.staleProjection);
    for(const page of pages)for(const b of page.blocks){
      expect(b.kind==="plot"?b.y+b.height:b.y+b.size).toBeLessThanOrEqual(MEASUREMENT_PAGE.bottom);
      if(b.kind==="text")expect(width(b.text,b.size)).toBeLessThanOrEqual(1600);
    }
  }
});
it("reports hidden current and stale records without filtering or mutating any source",()=>{const current={...solidRecord(),visible:false},old={...wallRecord(),scope:"0000000000000000"},before=JSON.stringify([reportPlan,current,old]),r=createMeasurementReport(reportPlan,[current,old],reportOptions);expect([r.currentCount,r.staleCount]).toEqual([1,1]);expect(r.entries[0].current).toBe(true);expect(r.entries[0].fields.some(f=>f.text.includes("Hidden; included"))).toBe(true);expect(r.entries[1].status).toContain("REMEASURE");expect(r.entries[1].value.distance).toBe(10);expect(JSON.stringify([reportPlan,current,old])).toBe(before);});
it("captures immutable geometry and locale before async rendering or input edits",()=>{const m=solidRecord(),plan=structuredClone(reportPlan),r=createMeasurementReport(plan,[m],reportOptions);m.name="Changed";m.points![0][0]+=1;m.surface![0].profile.shapeWallRatio=.3;plan.container.name="Changed";expect(r.entries[0].title).toBe("U opening");expect(r.entries[0].value.distance).toBe(500);expect(r.entries[0].record.surface![0].profile.shapeWallRatio).toBe(.25);expect(r.context.join()).not.toContain("Changed");});
it.each([["mm",3,"500.000 mm"],["cm",2,"50.00 cm"],["m",0,"1 m"]] as const)("formats %s using requested decimals while retaining raw millimetres",(unit,precision,distance)=>{const r=createMeasurementReport(reportPlan,[solidRecord()],{...reportOptions,unit,precision});expect(r.entries[0].distance).toBe(distance);expect(r.entries[0].fields.find(f=>f.text.startsWith("Raw values mm"))?.text).toContain("d 500");});
it("keeps section envelope provenance and artificial capture ranges explicit",()=>{const cut={...EMPTY_SECTION,axis:"z" as const,percent:10},b={...reportBox,dz:270},m=captureMeasurement(reportPlan,"points",[reportBox,reportBox],[[b.x,b.y,b.z],[b.x+b.dx,b.y+b.dy,b.z+b.dz]],"vertex","x-",cut,"Cut","cut",reportOptions.generatedAt,[b,b]),e=createMeasurementReport(reportPlan,[m],reportOptions).entries[0];expect(e.fields[0].text).toContain("Section envelope");expect(e.fields.filter(f=>f.text.startsWith("Capture XYZ"))).toHaveLength(2);expect(e.record.surface).toBeUndefined();});
it("does not equate a current record with successful layout or engineering acceptance",()=>{const r=createMeasurementReport({...reportPlan,validation:{...reportPlan.validation,valid:false}},[solidRecord()],reportOptions);expect(r.entries[0].current).toBe(true);expect(r.context.join()).toContain("Failed");expect(r.notes.join()).toContain("not access paths, bearing checks");});
it("prints shape, rotation, record time, IDs, source bounds and full precision coordinates",()=>{const m=solidRecord(),r=createMeasurementReport(reportPlan,[m],reportOptions),fields=r.entries[0].fields.map(f=>f.text).join("\n");for(const text of ["Solid snapshot: U profile | LWH","Shape parameters:",m.id,m.createdAt,m.targets[0].id,"Source XYZ; size:","Raw values mm:","Endpoint snaps: Vertex / Vertex"])expect(fields).toContain(text);});
it("fully translates static report text while preserving user names",()=>{const zh=createMeasurementReport(reportPlan,[solidRecord()],{...reportOptions,language:"zh"}),en=createMeasurementReport({...reportPlan,container:{...reportPlan.container,name:"Test container"}},[solidRecord()],reportOptions);expect(zh.entries[0].status).toContain("当前有效");expect(en.context.join()+en.notes.join()+en.entries.flatMap(e=>[e.status,...e.fields.map(f=>f.text)]).join()).not.toMatch(/[\u3400-\u9fff]/u);});
it.each([{precision:4},{precision:NaN},{unit:"invalid"},{language:"invalid"},{generatedAt:"bad"}])("rejects invalid export options %#",patch=>expect(()=>createMeasurementReport(reportPlan,[solidRecord()],{...reportOptions,...patch} as never)).toThrow());
it("rejects empty, excess, corrupt or forged records rather than emitting plausible distances",()=>{expect(()=>createMeasurementReport(reportPlan,[],reportOptions)).toThrow();expect(()=>createMeasurementReport(reportPlan,Array.from({length:21},(_,i)=>solidRecord(`m${i}`)),reportOptions)).toThrow();const m=solidRecord();m.points![0]=[500,50,900];expect(()=>createMeasurementReport(reportPlan,[m],reportOptions)).toThrow();});
it("wraps every Unicode codepoint and explicit newline without ellipsis or dropped text",()=>{const s="测量😀".repeat(30)+"\n"+"identifier".repeat(40),lines=wrapMeasurementText(s,200,26,false,width);expect(lines.join("")).toBe(s.replaceAll("\n",""));for(const l of lines)expect(width(l,26)).toBeLessThanOrEqual(200);expect(lines.join()).not.toContain("…");});
it("paginates all 20 records and long names/IDs, repeats stale status and stays inside printable bounds",()=>{const items=Array.from({length:20},(_,i)=>{const m=solidRecord(`m-${i}`);m.name=`${i}-`+"测".repeat(76);if(i===19){m.scope="0000000000000000";m.targets[0].id="长".repeat(300);m.targets[1].id="箱".repeat(300);}return m;}),r=createMeasurementReport(reportPlan,items,reportOptions),pages=layoutMeasurementReport(r,width);for(let i=0;i<20;i++){const matching=pages.filter(p=>p.entry===i),content=matching.flatMap(p=>p.blocks.filter(b=>b.kind==="text").map(b=>b.text)).join("");expect(matching.length).toBeGreaterThan(0);expect(content).toContain(items[i].name);if(i===19){expect(content).toContain("长".repeat(300));expect(content).toContain("箱".repeat(300));for(const page of matching)expect(page.blocks.some(b=>b.kind==="text"&&b.text.includes("REMEASURE"))).toBe(true);}}
  for(const page of pages)for(const b of page.blocks){expect(b.y).toBeGreaterThan(0);expect(b.kind==="plot"?b.y+b.height:b.y+b.size).toBeLessThanOrEqual(MEASUREMENT_PAGE.bottom);if(b.kind==="text")expect(width(b.text,b.size)).toBeLessThanOrEqual(1600);}
});

it("wraps English at complete words while preserving every space",()=>{const s="Every saved record remains clear and every status stays intact.",lines=wrapMeasurementText(s,260,26,false,width);expect(lines.join("")).toBe(s);expect(lines.flatMap(line=>line.trim().split(/\s+/).filter(Boolean))).toEqual(s.split(" "));for(const line of lines)expect(width(line,26)).toBeLessThanOrEqual(260);});
