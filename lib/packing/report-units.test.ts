import { afterEach, describe, expect, it, vi } from "vitest";
import { runInNewContext } from "node:vm";
import { pack } from "./engine";
import { buildPlacementCsv, parseCsvRecords } from "./csv";
import { customerReport, offlineFieldHtml } from "./field-report";
import { fieldPlanFingerprint } from "./execution";
import { downloadPdfGuide } from "./pdf-guide";
import { reportMeasures } from "./report-units";
import type { LengthUnit, WeightUnit } from "./units";
import { parseWorkspaceBackup, serializeWorkspaceBackup, type WorkspaceInputs } from "./workspace-file";
import type { PackingRequest, ProductInput } from "./types";

// Dimensions have exact metric and imperial equivalents: 30 x 10 x 5 in,
// 2.5 x 5/6 x 5/12 ft. Leave unit-like customer text untouched.
const product:ProductInput={id:"test-mm-kg",sku:"SKU 100 kg / 254 mm",name:"QA",length:762,width:254,height:127,
  weight:45.359237,quantity:2,priority:50,rotationPolicy:"fixed",stackable:false,maxStackLayers:0,color:"#338877"};
const request:PackingRequest={mode:"mixed",strategy:"maximum",products:[product],clearance:0,
  container:{id:"TEST",name:"QA",length:3000,width:1000,height:1000,doorWidth:1000,doorHeight:1000,maxWeight:5000,
    exclusions:[{id:"z",name:"Source 254 mm / 10 kg",kind:"reserved",x:1524,y:254,z:0,dx:762,dy:254,dz:127}]}};
const dims:{unit:LengthUnit;value:string;position:string}[]=[
  {unit:"mm",value:"762 × 254 × 127",position:"1524 / 254 / 0"},
  {unit:"cm",value:"76.2 × 25.4 × 12.7",position:"152.4 / 25.4 / 0"},
  {unit:"m",value:"0.762 × 0.254 × 0.127",position:"1.524 / 0.254 / 0"},
  {unit:"in",value:"30 × 10 × 5",position:"60 / 10 / 0"},
  {unit:"ft",value:"2.5 × 0.8333 × 0.4167",position:"5 / 0.8333 / 0"},
];
const weights:{unit:WeightUnit;value:string}[]=[{unit:"kg",value:"90.72"},{unit:"lb",value:"200"},{unit:"t",value:"0.09072"}];
afterEach(()=>vi.unstubAllGlobals());

describe("display-only report units",()=>{
  for(const d of dims) for(const w of weights)it(`prints ${d.unit}/${w.unit}; stored coordinates and CSV stay canonical`,()=>{
    const plan=pack(request),before=JSON.stringify(plan),csv=buildPlacementCsv(plan);
    expect(plan.placements.length).toBe(2);
    const units={lengthUnit:d.unit,weightUnit:w.unit};
    for (const language of ["zh","en"] as const) {
      const html=customerReport(plan,[product],{language,customer:"Importer 20 kg",order:"QA",currency:"USD",freight:null,units});
      expect(html).toContain(`${w.value} ${w.unit}</p>`);
      expect(html).toContain(`<td>${d.position}</td><td>${d.value}</td>`);
      expect(html).toContain(`<th>XYZ ${d.unit}</th>`);
      expect(html).toContain("Source 254 mm / 10 kg");expect(html).toContain("Importer 20 kg");
      expect(html).toContain("kg/m²");expect(html).toContain("m³");
    }
    const guide=offlineFieldHtml(plan,[product],units);
    expect(guide).toContain(`<th>朝向尺寸 ${d.unit}</th>`);
    expect(guide).toContain(`<td>${d.value.replaceAll(" × ","×")}</td>`);
    const nodes=new Map<string,Record<string,unknown>>();
    const node=(id:string)=>{if(!nodes.has(id))nodes.set(id,{value:"box",setAttribute:vi.fn(),replaceChildren:vi.fn(),append:vi.fn()});return nodes.get(id)!;};
    const data=runInNewContext(guide.split("<script>")[1].split("</script>")[0]+";data;",{
      document:{getElementById:node,createElementNS:()=>({setAttribute:()=>{}})},localStorage:{getItem:()=>null,setItem:()=>{}}
    });
    expect(node("detail").textContent).toContain(`朝向 ${d.value} ${d.unit}`);
    (node("next").onclick as ()=>void)();expect(node("progress").textContent).toContain("1 / 2");
    expect(data.signature).toBe(fieldPlanFingerprint(plan));
    expect(data.plan.placements).toEqual(plan.placements);
    expect(buildPlacementCsv(plan)).toBe(csv);
    const csvRows=parseCsvRecords(csv);expect(csvRows[0].join(" ")).toMatch(/mm/);expect(csvRows.find(r=>r[15]==="site-exclusion")!.join()).toContain("1524");
    const inputs:WorkspaceInputs={mode:request.mode,strategy:plan.strategy,products:[product],clearance:0,container:request.container,
      customContainers:[],practicalTargetPercent:90,targetVolumePercent:90,targetWeightPercent:90,...units};
    const backup=serializeWorkspaceBackup(inputs,plan.engineVersion,plan),restored=parseWorkspaceBackup(backup);
    expect(restored.products[0]).toMatchObject({length:762,width:254,height:127,weight:45.359237});
    expect(restored).toMatchObject(units);
    expect(JSON.parse(backup).coordinatePlan.placements).toEqual(plan.placements);
    expect(JSON.stringify(plan)).toBe(before);
  });
  it("keeps unknown distinct from zero and rejects invalid display preferences",()=>{
    const u=reportMeasures({lengthUnit:"garbage",weightUnit:"constructor"} as unknown as Parameters<typeof reportMeasures>[0]);
    expect([u.lengthUnit,u.weightUnit,u.l(undefined),u.w(null),u.w(0)]).toEqual(["mm","kg","—","—","0"]);
    expect(reportMeasures({lengthUnit:"in",weightUnit:"lb"}).label("mm kg kg/m²")).toBe("in lb kg/m²");
  });
  it("uses matching lengths, masses, headers and human-readable release markings in the raster PDF",async()=>{
    const plan=pack(request),text:string[]=[];
    const ctx={fillText:(v:string)=>text.push(v),measureText:(v:string)=>({width:v.length*10}),
      fillRect:vi.fn(),strokeRect:vi.fn(),beginPath:vi.fn(),moveTo:vi.fn(),lineTo:vi.fn(),closePath:vi.fn(),stroke:vi.fn(),fill:vi.fn()};
    vi.stubGlobal("document",{fonts:{ready:Promise.resolve()},createElement:(tag:string)=>tag==="canvas"?{getContext:()=>ctx,toBlob:(cb:(b:Blob)=>void)=>cb(new Blob([new Uint8Array([255,216,255,217])]))}:{click:vi.fn()}});
    vi.stubGlobal("URL",{createObjectURL:()=>"blob:test",revokeObjectURL:vi.fn()});vi.stubGlobal("setTimeout",vi.fn());
    await downloadPdfGuide(plan,"en",[product],undefined,{lengthUnit:"in",weightUnit:"lb"});
    for(const item of ["30 × 10 × 5","60 / 10 / 0","200 lb","Weight lb",product.sku])expect(text).toContain(item);
    expect(text.some(v=>v.includes("X/Y/Z: in · lb")&&/Draft: review|Formal export/.test(v))).toBe(true);
  });
});
