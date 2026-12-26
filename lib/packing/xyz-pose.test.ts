import {describe,expect,it} from "vitest";
import {Euler,Vector3} from "three";
import {studioItems,studioPlan} from "./studio-plan";
import {rotateOnAxis,validPlacement} from "./studio-geometry";
import {studioWorldPointToLocal,studioLocalPointToWorld,referenceYaw,rotateStudioTo} from "./studio-rotation";
import {emptyDeck,placeInside} from "./studio-actions";
import {applyDeck,putCartons,spareCartons,turnCartons,localCartons} from "./studio-pallet";
import {bodyContactArea,bodiesOverlap} from "./cargo-body";
import {parseWorkspaceBackup,restoreWorkspacePlans,serializeWorkspaceBackup,type WorkspaceInputs} from "./workspace-file";
import {parseCsvRecords,buildPlacementCsv} from "./csv";
import {buildReadablePlacementCsv} from "./readable-placement-csv";
import {SUPPORTED_LANGUAGES} from "./ui-registry";
import {restorePackingSnapshot} from "./engine";
import {auditPackingResult} from "./result-audit";
import type {ProductInput} from "./types";
import {localizedDownloadReplacer} from "./download-labels";
import {sceneRotation} from "./scene-pose";
import {shapePolygons} from "./plan-projection";

const product:ProductInput={id:"a",sku:"A",name:"A",color:"#445566",length:400,width:100,height:200,quantity:1,
  priority:50,weight:10,stackable:true,maxStackLayers:2,maxTopLoadKg:100,rotationPolicy:"any"};
const inputs:WorkspaceInputs={mode:"mixed",strategy:"maximum",workflow:"direct",clearance:10,practicalTargetPercent:80,
  container:{id:"c",name:"C",length:5000,width:2500,height:2500,doorWidth:2400,doorHeight:2400,maxWeight:10000},
  products:[product],customContainers:[],targetVolumePercent:100,targetWeightPercent:100,lengthUnit:"mm",weightUnit:"kg"};
const stock=studioItems(inputs);
const item={...stock[0],staged:false,x:500,y:500,z:0};
const angles={rollDeg:15.125,pitchDeg:12,yawDeg:37.125};
const [b]=rotateStudioTo([item],angles);
b.z=0;
const rules={gap:0,size:{x:1000,y:800,z:900},guard:true,obstacles:[]};
describe("signed XYZ",()=>{
  it("uses the same centre and handedness in both scenes and all three projections",()=>{
    const w=studioLocalPointToWorld(b,[400,100,200]);
    const local=studioWorldPointToLocal(b,w);
    local.forEach((n,i)=>expect(n).toBeCloseTo([400,100,200][i],9));
    const v=new Vector3(200,100,50).applyEuler(new Euler(...sceneRotation(b)));
    [v.x,v.z,v.y].forEach((n,i)=>expect(n).toBeCloseTo(w[i]-[700,550,b.dz/2][i],8));
    for(const view of ["top","side","door"] as const){
      const points=shapePolygons(b as typeof item & {kind:"box"},view,{})[0];
      expect(points.length).toBe(6);
    }
    expect(referenceYaw({x:0,y:0,z:0},{x:0,y:1,z:1},"x")).toBe(45);
    expect(referenceYaw({x:0,y:0,z:0},{x:1,y:0,z:1},"y")).toBe(45);
  });
  it("enforces direction permissions, genuine support, and exact contact at 90°",()=>{
    for(const rotationPolicy of ["fixed","upright"] as const){
      const bounded={...product,rotationPolicy};
      expect(()=>rotateOnAxis([item],30,[bounded],"x")).toThrow();
      expect(()=>studioPlan({...inputs,products:[bounded]},[b])).toThrow();
    }
    const [a]=rotateOnAxis([item],90,[product],"x");
    expect([a.dx,a.dy,a.dz,a.z]).toEqual([400,200,100,0]);
    const stable=studioPlan(inputs,[a]);
    expect(auditPackingResult(stable,[product]).checks.find(i=>i.id==="strength")?.state).toBe("pass");
    expect(bodyContactArea({...a,z:100},a)).toBeCloseTo(80000,5);
    expect(bodyContactArea({...b,z:b.dz},b)).toBe(0);
    expect(bodiesOverlap(a,{...a,z:100})).toBe(false);
    expect(bodiesOverlap(a,{...a,z:99.99})).toBe(true);
    expect(validPlacement([a],[{...a,id:"2",z:99.9}],rules)).toBe(false);
    expect(rotateOnAxis([a],0,[product],"z",true)[0].unrotated).toBeUndefined();
  });
  it("keeps a group rigid through both gimbal poles and an inverse turn",()=>{
    const second={...b,id:"second",x:1500,y:200,z:200};
    for(const pitchDeg of [90,270]){
      const pair=rotateStudioTo([item,second],{rollDeg:11,pitchDeg,yawDeg:23});
      const back=rotateStudioTo(pair,{});
      const point=studioLocalPointToWorld(back[1],[99,84,14]);
      studioLocalPointToWorld(second,[99,84,14]).forEach((n,i)=>expect(point[i]).toBeCloseTo(n,6));
    }
  });
  it("keeps all three angles on a turned pallet",()=>{
    const deck=emptyDeck({length:1000,width:800,height:120,tare:25,limit:60},"studio-pallet-1",1);
    const rows=putCartons([],spareCartons(stock),[product],rules,60);
    const turned=turnCartons(turnCartons(turnCartons(rows,15.125,[product],rules,"x"),12,[product],rules,"y"),37.125,[product],rules,"z");
    const group=applyDeck([...stock,deck],deck,turned,0,rules,false);
    const loaded=placeInside(group,[],rules);
    expect(()=>rotateOnAxis(loaded,30,[product],"y")).toThrow("level");
    const next=rotateOnAxis(loaded,25,[product],"z",false,{x:4980,y:2480,z:2480});
    expect(()=>studioPlan(inputs,next)).toThrow("access");
    const plan=studioPlan(inputs,next.map(i=>({...i,y:i.y+100})));
    expect(plan.placements[0]).toMatchObject({...angles,yawDeg:62.125,palletIds:[deck.id]});
    expect(plan.metrics.grossWeight).toBe(35);
    const [carton]=localCartons(next.find(i=>i.kind==="pallet")!,next.filter(i=>i.kind==="box"),0);
    expect(carton).toMatchObject(angles);
  });
  it("keeps real volume, rejects malformed poses and flags unsupported tilt",()=>{
    const plan=studioPlan(inputs,[b]);
    expect(plan.metrics.loadedVolume).toBe(8000000);
    const review=auditPackingResult(plan,[product]);
    expect(review.hasErrors).toBe(false);
    expect(review.checks.find(i=>i.id==="strength")?.state).toBe("unverified");
    for(const patch of [{dz:b.dz+1},{pitchDeg:NaN},{rollDeg:360},{unrotated:undefined}])
      expect(()=>restorePackingSnapshot(inputs,{...plan,placements:[{...plan.placements[0],...patch}]})).toThrow();
  });
  it.each(SUPPORTED_LANGUAGES.map(m=>m.code))("restores XYZ and exports in %s",language=>{
    const plan=studioPlan(inputs,[b]);
    const file=serializeWorkspaceBackup(inputs,plan.engineVersion,plan,undefined,localizedDownloadReplacer(language,true));
    const after=restoreWorkspacePlans(file,parseWorkspaceBackup(file))!;
    expect(after.placements[0]).toMatchObject({...angles,unrotated:[400,100,200]});
    for(const csv of [buildPlacementCsv(after),buildReadablePlacementCsv(after,language)]){
      const [head,row]=parseCsvRecords(csv);
      expect(["Rx","Ry","Rz"].map(k=>Number(row[head.indexOf(k+" (°)")]))).toEqual(Object.values(angles));
    }
  });
});
