import {describe,expect,it} from "vitest";
import {studioItems,studioPlan} from "./studio-plan";
import {rotateBy} from "./studio-geometry";
import {bodyContactArea,bodiesOverlap} from "./cargo-body";
import {parseWorkspaceBackup,restoreWorkspacePlans,serializeWorkspaceBackup,type WorkspaceInputs} from "./workspace-file";
import {parseCsvRecords,buildPlacementCsv} from "./csv";
import {buildReadablePlacementCsv} from "./readable-placement-csv";
import {buildPackingListLines,createPackingListWorkbook} from "./packing-list-export";
import {SUPPORTED_LANGUAGES} from "./ui-registry";
import {fieldPlanFingerprint} from "./execution";
import {restorePackingSnapshot} from "./engine";
import {auditPackingResult} from "./result-audit";
import type {PackingRequest,ProductInput} from "./types";
import {poseColumns} from "./pose-export";
import {localizedDownloadReplacer} from "./download-labels";

const product:ProductInput={id:"a",sku:"A",name:"A",color:"#445566",length:400,width:100,height:200,quantity:1,
  priority:50,weight:10,stackable:true,maxStackLayers:2,maxTopLoadKg:100,rotationPolicy:"upright"};
const inputs:WorkspaceInputs={mode:"mixed",strategy:"maximum",workflow:"direct",clearance:10,practicalTargetPercent:80,
  container:{id:"c",name:"C",length:5000,width:2500,height:2500,doorWidth:2400,doorHeight:2400,maxWeight:10000},
  products:[product],customContainers:[],targetVolumePercent:100,targetWeightPercent:100,lengthUnit:"mm",weightUnit:"kg"};
const request:PackingRequest=inputs;
const item={...studioItems(request)[0],staged:false,x:500,y:500,z:0};
const angle=37.125;
const [b]=rotateBy([item],angle,request.products);
const plan=studioPlan(request,[b]);

describe("formal rotated plan",()=>{
  it("uses the true volume and rejects forged bounds or prohibited orientations",()=>{
    expect(plan.metrics.loadedVolume).toBe(8_000_000);
    expect(buildPackingListLines(plan,[product])[0].totalCbm).toBeCloseTo(.008,8);
    expect(auditPackingResult(plan,[product]).hasErrors).toBe(false);
    for(const patch of [{dx:b.dx+1},{yawDeg:NaN},{yawDeg:0},{unrotated:undefined},{unrotated:[100,400,200]}])
      expect(()=>restorePackingSnapshot(request,{...plan,placements:[{...plan.placements[0],...patch}]})).toThrow();
    expect(()=>studioPlan({...request,products:[{...product,rotationPolicy:"fixed"}]},[b])).toThrow();
    expect(fieldPlanFingerprint(plan)).not.toEqual(fieldPlanFingerprint({...plan,placements:plan.placements.map(v=>({...v,yawDeg:360-angle}))}));
  });
  it("distinguishes physical contact from overlap of world bounds",()=>{
    const [a]=rotateBy([item],45,[product]);
    const offset=(d:number)=>({...a,y:a.y+d*Math.SQRT2});
    expect(bodiesOverlap(a,offset(100))).toBe(false);
    expect(bodiesOverlap(a,offset(99.99))).toBe(true);
    expect(bodyContactArea({...offset(110),z:200},a)).toBeCloseTo(0,5);
    expect(bodyContactArea({...offset(40),z:200},a)).toBeCloseTo((400-40)*(100-40),5);
    const two={...request,products:[{...product,quantity:2}]};
    const second=studioItems(two)[1];
    expect(()=>studioPlan(two,[a,{...offset(110),id:second.id,z:200}])).toThrow();
    expect(studioPlan(two,[a,{...a,id:second.id,z:200}]).placements[1].layer).toBe(2);
  });
  it("keeps three manually rotated upright cartons in the same packing orientation",()=>{
    const many={...request,strategy:"practical" as const,products:[{...product,quantity:3}]};
    const rows=studioItems(many).map((i,j)=>rotateBy([{...i,staged:false,x:300+800*j,y:600,z:0}],[15,37.125,69][j],many.products)[0]);
    expect(studioPlan(many,rows).placements.map(b=>b.yawDeg).sort((a,b)=>a!-b!)).toEqual([15,37.125,69]);
  });
  it.each(SUPPORTED_LANGUAGES.map(m=>m.code))("restores the signed pose in %s and includes centre and original size in both coordinate exports",language=>{
    const file=serializeWorkspaceBackup(inputs,plan.engineVersion,plan,undefined,localizedDownloadReplacer(language,true));
    const after=restoreWorkspacePlans(file,parseWorkspaceBackup(file))!;
    expect(after.placements[0]).toMatchObject({x:b.x,y:b.y,yawDeg:angle,unrotated:[400,100,200]});
    for(const csv of [buildPlacementCsv(after),buildReadablePlacementCsv(after,language)]){
      const [header,row]=parseCsvRecords(csv),i=header.indexOf(poseColumns[0]);
      expect(i).toBeGreaterThan(0);
      expect(row.slice(i,i+7).map(Number)).toEqual([angle,700,550,100,400,100,200]);
    }
  });
  it("writes the numerical angle sheet in the actual Excel document",async()=>{
    const buffer=await createPackingListWorkbook(plan,[product],{locale:"zh",localizedSheetNames:true});
    const ExcelJS=(await import("exceljs")).default;
    const wb=new ExcelJS.Workbook();
    await wb.xlsx.load(new Uint8Array(buffer).buffer);
    const ws=wb.getWorksheet("XYZ · Rz")!;
    expect(ws.getCell("L2").value).toBe(angle);
    expect(ws.getCell("P2").value).toBe(400);
  },15000);
});
