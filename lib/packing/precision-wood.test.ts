import {describe,expect,it} from "vitest";
import {DEFAULT_PACKAGING,packagingGeometryOptions,baseMeasurements,packagingHeight,packagingParts,applyBaseMeasurements,withBottomDeck} from "./packaging";
import {parseFloorPalletConfig} from "./floor-pallets";
import {packLoadingWorkflow} from "./pack-loading";
import {packPalletCargo} from "./palletize";
import {DEFAULT_PALLET_BUILD} from "./loading-workflow";
import {BASE_PRESETS,ENCLOSURE_PRESETS,withBasePreset,withCatalogPallet,withEnclosurePreset} from "./packaging-presets";
import {palletBaseModel} from "./pallet-base-library";
import {auditPackingResult} from "./result-audit";
import {parseWorkspaceBackup,restoreWorkspaceForEditing,restoreWorkspacePlans,serializeWorkspaceBackup,type WorkspaceInputs} from "./workspace-file";
import type {FloorPalletConfig,PackingRequest,ProductInput} from "./types";

const base:FloorPalletConfig={length:1000,width:800,height:100,weight:35,maxLoad:600,presetId:"custom",name:"Measured",count:0,gap:0,layout:"auto",allowFloorCargo:false,maxCargoHeight:400,packaging:DEFAULT_PACKAGING};
const crate={...base,packaging:{...DEFAULT_PACKAGING,enclosure:"slatted" as const,wallThickness:40,lidThickness:18}};
const item:ProductInput={id:"sku",sku:"WOOD-TEST",name:"Wood QA carton",length:920,width:720,height:400,quantity:1,weight:10,priority:50,rotationPolicy:"fixed",allowedOrientations:["LWH"],stackable:false,maxStackLayers:1,color:"#875732"};
const request:PackingRequest={workflow:"palletized",strategy:"practical",mode:"mixed",products:[item],clearance:0,container:{id:"qa",name:"QA",length:1200,width:1000,height:700,doorHeight:518,doorWidth:1000,maxWeight:1500},palletBuild:{...DEFAULT_PALLET_BUILD,maxPallets:2,config:crate}};
const cAt=(supportHeight:number)=>applyBaseMeasurements(crate,{...baseMeasurements(1000,800,100,crate.packaging),deckThickness:18,bottomThickness:18,bearerThickness:18,supportHeight,deckBoardWidths:[100,120,140,120,100],deckGap:40,runnerGap:220,blockColumns:4,blockGap:80,supportLength:100,supportWidth:100});
const blind=(height:number)=>packLoadingWorkflow({...request,palletBuild:{...request.palletBuild!,config:cAt(height)}});
describe("measured precision geometry reaches the packing solver",()=>{
 it("controls exact door acceptance through the combined wooden parts and lid",()=>{
  expect([45.999,46,46.001].map(n=>packagingHeight(cAt(n)))).toEqual([517.999,518,518.001]);
  expect([45.999,46].map(n=>blind(n).metrics.loadedCount)).toEqual([1,1]);
  expect(()=>blind(46.001)).toThrow(/door height/);
 });
 it("matches actual board widths and spacings and rejects a false total",()=>{
  const c=parseFloorPalletConfig(cAt(46)),m=c.packaging!.measurements!;
  const parts=packagingParts(c.length,c.width,c.height,c.packaging,c.maxCargoHeight);
  const decks=parts.filter(q=>q.kind==="board"&&q.z+q.dz===100);
  expect(decks.map(q=>q.dy)).toEqual([100,120,140,120,100]);
  expect(decks.map(q=>q.y)).toEqual([30,170,330,510,670]);
  expect(parts.filter(q=>q.kind==="block")).toHaveLength(12);
  expect(Math.max(...parts.map(q=>q.z+q.dz))).toBe(518);
  expect(()=>parseFloorPalletConfig({...c,height:99})).toThrow(/summed component/);
  expect(()=>parseFloorPalletConfig(applyBaseMeasurements(c,{...m,deckGap:80}))).toThrow(/Deck boards or gaps/);
  expect(()=>parseFloorPalletConfig(applyBaseMeasurements(c,{...m,blockGap:240}))).toThrow(/Block rows/);
  const withGrid=withBottomDeck(c,"grid");
  expect(withGrid.packaging!.measurements!.bottomThickness).toBe(18);
  expect(withBottomDeck(c,"none").height).toBe(82);
 });
 it("checks both old and new measurement fields and does not count hollow spots as contact",()=>{
  const plank=withBasePreset(base,BASE_PRESETS.find(p=>p.id==="skid-plank-2")!);
  const sparse=applyBaseMeasurements({...plank,packaging:{...plank.packaging!,deckBoards:2,transverseDeck:undefined}},{...baseMeasurements(1000,800,100,plank.packaging!),deckThickness:18,bottomThickness:0,deckBoardWidth:80,supportHeight:82});
  const cartons=[{...item,length:1000,width:100,height:150,quantity:8}],bad=packPalletCargo(request,sparse,200,cartons);
  expect(bad.violation).toMatch(/No contact with the measured deck/);
  const legacy=packPalletCargo(request,{...sparse,packaging:{...sparse.packaging!,measurements:{...sparse.packaging!.measurements!,supportHeight:undefined}}},200,cartons);
  expect(legacy.violation).toMatch(/No contact with the measured deck/);
  expect(()=>packLoadingWorkflow({...request,products:cartons,palletBuild:{...request.palletBuild!,config:sparse,maxPallets:1}})).toThrow(/No contact/);
  const wider=applyBaseMeasurements(sparse,{...sparse.packaging!.measurements!,deckBoardWidth:120});
  const retry=packPalletCargo(request,wider,200,cartons);
  expect(retry.violation).toBeUndefined();
  expect(retry.plan.placements.length).toBe(2);
 });
 it("recovers archived inputs but never a historically floating coordinate plan",()=>{
   const basePreset=withBasePreset(base,BASE_PRESETS.find(p=>p.id==="skid-plank-2")!);
   const unmeasured={...basePreset,maxCargoHeight:150,packaging:{...basePreset.packaging!,deckBoards:2,transverseDeck:undefined}};
   const carton={...item,length:1000,width:100,height:150,quantity:8};
   const local={...request,products:[carton],palletBuild:{...request.palletBuild!,config:unmeasured,maxPallets:1}};
   const plan=packLoadingWorkflow(local);
   expect(plan.metrics.loadedCount).toBe(8);
   // Historical solver records were canonicalized before being saved. A raw
   // editor object has a different field order from the archived spatial spec.
   const legacy=parseFloorPalletConfig({...unmeasured,packaging:{...unmeasured.packaging,measurements:{...baseMeasurements(1000,800,100,unmeasured.packaging),deckThickness:18,deckBoardWidth:80,source:"Synthetic",revision:"old"}}});
   const inputs:WorkspaceInputs={...local,mode:"mixed",strategy:"practical",palletBuild:{...local.palletBuild,config:legacy},practicalTargetPercent:95,customContainers:[],targetVolumePercent:85,targetWeightPercent:90,lengthUnit:"mm",weightUnit:"kg"};
   const historical={...plan,palletBuild:inputs.palletBuild,palletization:{...plan.palletization!,config:legacy},pallets:plan.pallets!.map(p=>({...p,packaging:legacy.packaging}))};
   const backup=serializeWorkspaceBackup(inputs,plan.engineVersion,historical);
   expect(auditPackingResult(historical,[carton]).checks.find(c=>c.id==="packaging")?.state).toBe("fail");
   expect(()=>restoreWorkspacePlans(backup,parseWorkspaceBackup(backup))).toThrow(/No contact with the measured deck/);
   const recovered=restoreWorkspaceForEditing(backup);
   expect(recovered.discardedMeasuredDeckCoordinates).toBe(true);
   expect(recovered.inputs.palletBuild?.config.packaging?.measurements?.deckBoardWidth).toBe(80);
   expect(recovered.plan).toBeNull();
   const malformed=JSON.parse(backup);malformed.coordinatePlan.placements[0].x=-50;
   expect(()=>restoreWorkspaceForEditing(JSON.stringify(malformed))).toThrow();
   const tampered=JSON.parse(backup);tampered.coordinatePlan.pallets[0].packaging.measurements.deckBoardWidth=81;
   expect(()=>restoreWorkspaceForEditing(JSON.stringify(tampered))).toThrow(/Packaging structure does not match its specification/);
 });
 it("spans both solid runners with every crosswise board and validates the length axis",()=>{
  const c=withBasePreset(base,BASE_PRESETS.find(p=>p.id==="skid-plank-2")!);
  const m={...baseMeasurements(c.length,c.width,c.height,c.packaging!),deckThickness:18,supportHeight:72,deckGap:10,
    deckBoardWidths:[85,95,105,115,105,95,85]};
  const cfg=parseFloorPalletConfig(applyBaseMeasurements(c,m));
  const parts=packagingParts(cfg.length,cfg.width,cfg.height,cfg.packaging);
  const boards=parts.filter(x=>x.kind==="board"),beams=parts.filter(x=>x.kind==="block");
  expect(boards.map(x=>x.dx)).toEqual(m.deckBoardWidths);
  expect(packagingGeometryOptions(cfg.packaging)).toMatchObject({transverseDeck:true,deckMaterial:"wood"});
  const model=palletBaseModel("epal-1")!;
  const catalog=parseFloorPalletConfig(withCatalogPallet(cfg,model));
  expect(catalog.packaging!.transverseDeck).toBeUndefined();
  expect(catalog.packaging!.measurements).toBeUndefined();

  expect(beams.length).toBe(2);
  for(const board of boards)for(const beam of beams){
    expect(board.y<=beam.y&&board.y+board.dy>=beam.y+beam.dy).toBe(true);
    expect(board.z).toBe(beam.z+beam.dz);
  }
  expect(()=>parseFloorPalletConfig(applyBaseMeasurements(c,{...m,deckGap:70}))).toThrow(/Deck boards or gaps/);
  const sparse=applyBaseMeasurements({...c,packaging:{...c.packaging!,deckBoards:2}},{...m,deckGap:undefined,deckBoardWidths:[120,120]});
  const retry=packPalletCargo(request,sparse,200,[{...item,length:100,width:800,height:150,quantity:10}]);
  expect(retry.violation).toBeUndefined();
  expect(retry.plan.placements.length).toBe(2);
 });
 it("templates preserve separate timber/plywood finish and wall options",()=>{
  const c=withBasePreset(base,BASE_PRESETS.find(p=>p.id==="skid-solid-3")!);
  const p=packagingParts(c.length,c.width,c.height,c.packaging);
  expect(p).toHaveLength(4);expect(p.filter(x=>x.finish==="plywood")).toHaveLength(1);
  expect(p.filter(x=>x.kind==="block").every(x=>x.z===0&&x.dx===1000)).toBe(true);
  for(const id of ["frame-cross-open","frame-three-diagonal","collar-single","slatted-open"]){
   const item=withEnclosurePreset(c,ENCLOSURE_PRESETS.find(x=>x.id===id)!);
   expect(parseFloorPalletConfig(item).packaging!.lid).toBe(false);
  }
 });
});
