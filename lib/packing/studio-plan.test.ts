import {describe,expect,it} from "vitest";
import {studioItems,studioPlan} from "./studio-plan";
import {parseWorkspaceBackup,restoreWorkspacePlans,serializeWorkspaceBackup,type WorkspaceInputs} from "./workspace-file";
import {packLoadingWorkflow} from "./pack-loading";
import {DEFAULT_PALLET_BUILD} from "./loading-workflow";
import {auditPackingResult} from "./result-audit";
import {restorePackingSnapshot} from "./engine";
import {rotate} from "./studio-geometry";
import {editPlan} from "./plan-edit";
import type {PackingRequest,ProductInput} from "./types";
import type {StudioItem} from "./studio-types";

const product:ProductInput={id:"a",sku:"SKU",name:"A",length:400,width:300,height:200,
  weight:10,quantity:3,priority:50,rotationPolicy:"upright",stackable:true,
  maxStackLayers:2,maxTopLoadKg:20,color:"#255667"};
const request:PackingRequest={mode:"mixed",strategy:"practical",workflow:"direct",clearance:10,
  container:{id:"one",name:"One",length:5000,width:2200,height:2500,doorWidth:2100,doorHeight:2400,maxWeight:1500},
  products:[product]};
const place=(item:StudioItem,x=200,y=200,z=0):StudioItem=>({...item,x,y,z,staged:false});
const base:Extract<StudioItem,{kind:"pallet"}>={kind:"pallet",staged:false,presetId:"studio",id:"studio-pallet-one",
  name:"P-1",x:100,y:100,z:0,dx:900,dy:700,dz:120,weight:22,maxLoad:800,orientation:"LWH"};
function on(item:StudioItem,p=base,x=p.x+30,z=p.dz):StudioItem{
  if(item.kind!=="box")throw Error("box");
  return {...item,x,y:p.y+40,z,palletIds:[p.id],staged:false,group:p.id};
}

describe("manual stock and adoption",()=>{
  it("keeps the staging area outside every load metric and resumes the same order without duplicating boxes",()=>{
    const items=studioItems(request);
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({staged:true,x:0,y:0,z:0,orientation:"LWH"});
    expect(()=>studioPlan(request,items)).toThrow("empty");
    items[0]=place(items[0]);
    items[1].x=8500;
    const before=structuredClone(items),plan=studioPlan(request,items);
    expect(items).toEqual(before);
    expect(plan.summaries[0]).toMatchObject({loaded:1,requested:3,unloaded:2});
    expect(plan.metrics).toMatchObject({loadedCount:1,requestedCount:3,grossWeight:10});
    const resume=studioItems(request,plan);
    expect(resume.filter(b=>b.staged)).toHaveLength(2);
    expect(new Set(resume.map(b=>b.id)).size).toBe(3);
    resume[1]=place(resume[1],1200);
    expect(studioPlan(request,resume,plan).metrics.grossWeight).toBe(20);
  });
  it("initializes the first allowed orientation and refuses a disallowed turn or a forged identity",()=>{
    const req={...request,products:[{...product,allowedOrientations:["WLH" as const]}]};
    const items=studioItems(req);
    expect(items[0]).toMatchObject({dx:300,dy:400,dz:200,orientation:"WLH"});
    const a=place(items[0]);
    expect(studioPlan(req,[a]).placements[0].orientation).toBe("WLH");
    expect(()=>studioPlan(req,[{...a,dx:400,dy:300,orientation:"LWH"}])).toThrow("invalid");
    expect(()=>studioPlan(req,[{...a,weight:0}])).toThrow("stock");
    expect(()=>studioPlan(req,[a,a])).toThrow("stock");
    expect(()=>studioPlan(req,[{...a,id:"foreign"}])).toThrow("stock");
    expect(()=>studioItems({...request,products:[{...product,quantity:1_000_000}]})).toThrow("limit");
  });
  it("rejects overlap, floating, overload, excluded regions, and movement of locked cartons",()=>{
    const [a,b]=studioItems(request).map(i=>place(i));
    expect(()=>studioPlan(request,[a,b])).toThrow("invalid");
    expect(()=>studioPlan(request,[{...a,z:1}])).toThrow("invalid");
    expect(()=>studioPlan({...request,container:{...request.container,maxWeight:9}},[a])).toThrow("capacity");
    const zone={id:"zone",name:"Zone",kind:"obstacle" as const,x:100,y:100,z:0,dx:500,dy:500,dz:500};
    expect(()=>studioPlan({...request,container:{...request.container,exclusions:[zone]}},[a])).toThrow("invalid");
    const plan=studioPlan(request,[a]);
    plan.placements[0].locked=true;
    expect(()=>studioPlan(request,[{...a,x:600}],plan)).toThrow("locked");
    const restricted={...request,products:[{...product,maxTopLoadKg:9}]};
    expect(()=>studioPlan(restricted,[a,{...b,z:200}])).toThrow("invalid");
  });
  it("keeps order-line identities despite equal SKUs and releases only complete sets",()=>{
    const req={...request,products:[{...product,setCode:"K",unitsPerSet:2,quantity:4},
      {...product,id:"b",setCode:"K",unitsPerSet:1,quantity:2}]};
    const items=studioItems(req);
    const second=items.filter(b=>b.kind==="box"&&b.setNumber===2).map((i,n)=>place(i,200+n*500));
    expect(second).toHaveLength(3);
    expect(()=>studioPlan(req,second.slice(0,2))).toThrow("kit");
    const result=studioPlan(req,second);
    expect(result.placements.map(b=>b.setNumber)).toEqual([1,1,1]);
    expect(result.placements.map(b=>b.setItemNumber)).toEqual([1,2,3]);
    expect(result.summaries.map(b=>b.unloaded)).toEqual([2,1]);
    expect(studioItems(req,result).filter(b=>b.kind==="box"&&b.staged&&b.setNumber===2)).toHaveLength(3);
  });
  it("retains implied kit demand without inventing unrelated automatic stock",()=>{
    const req={...request,products:[{...product,setCode:"K",unitsPerSet:1,quantity:2},
      {...product,id:"b",setCode:"K",unitsPerSet:2,quantity:0,autoQuantity:true},
      {...product,id:"c",quantity:0,autoQuantity:true}]};
    const items=studioItems(req);
    expect(items).toHaveLength(6);
    expect(items.filter(b=>b.kind==="box"&&b.productId==="b")).toHaveLength(4);
    expect(items.filter(b=>b.kind==="box"&&b.productId==="c")).toHaveLength(0);
    const first=items.filter(b=>b.kind==="box"&&b.setNumber===1).map((i,n)=>place(i,200+500*n));
    expect(studioPlan(req,first).summaries.map(b=>b.unloaded)).toEqual([1,2,0]);
  });
  it("rejects a delivery where the early stop is blocked",()=>{
    const req={...request,products:[{...product,quantity:1},{...product,id:"b",quantity:1}],
      delivery:{a:{stop:1,customer:"",destination:""},b:{stop:2,customer:"",destination:""}}};
    const [a,b]=studioItems(req);
    expect(()=>studioPlan(req,[place(a),place(b,1200)])).toThrow("access");
    expect(studioPlan(req,[place(b),place(a,1200)]).validation.valid).toBe(true);
  });
});

describe("physical pallets",()=>{
  it("preserves deck geometry, assigned upper layers, tare, actual load rating and loose stock through recovery",()=>{
    const [a,b,c]=studioItems(request);
    const result=studioPlan(request,[base,on(a),on(b,base,base.x+30,320),place(c,1800)]);
    expect(result.workflow).toBe("palletized");
    expect(result.pallets![0]).toMatchObject({x:100,y:100,dx:900,dy:700,dz:120,weight:22,maxLoad:800});
    expect(result.placements.filter(b=>b.palletIds?.includes(base.id))).toHaveLength(2);
    expect(result.metrics.grossWeight).toBe(52);
    expect(result.palletBuild?.looseQuantities).toEqual({a:1});
    const local={...request,workflow:result.workflow,palletBuild:result.palletBuild};
    expect(auditPackingResult(restorePackingSnapshot(local,result),local.products).hasErrors).toBe(false);
    const inputs:WorkspaceInputs={...local,strategy:"practical",customContainers:[],lengthUnit:"mm",weightUnit:"kg",
      targetVolumePercent:100,targetWeightPercent:100,practicalTargetPercent:85};
    const file=serializeWorkspaceBackup(inputs,result.engineVersion,result);
    const next=restoreWorkspacePlans(file,parseWorkspaceBackup(file));
    expect(next?.metrics.grossWeight).toBe(52);
  });
  it("keeps different deck recipes distinct and rejects missing, overloaded or fictitious bases",()=>{
    const [a,b]=studioItems(request),other={...base,id:"studio-pallet-2",name:"P-2",x:1500,dx:1100,weight:40,maxLoad:500};
    const result=studioPlan(request,[base,on(a),other,on(b,other)]);
    expect(result.metrics.grossWeight).toBe(82);
    expect(result.palletization?.specifications?.map(s=>s.config.length)).toEqual([900,1100]);
    expect(result.summaries[0].unloaded).toBe(1);
    const local={...request,workflow:result.workflow,palletBuild:result.palletBuild};
    const resumed=studioItems(local,result).map(item=>item.staged?place(item,3400):item);
    expect(studioPlan(local,resumed,result).metrics.grossWeight).toBe(92);
    expect(()=>studioPlan(request,[{...base,maxLoad:9},on(a)])).toThrow("capacity");
    expect(()=>studioPlan(request,[on(a)])).toThrow("pallet");
    expect(()=>studioPlan(request,[base,place(a,1200)])).toThrow("pallet");
    expect(()=>studioPlan(request,[base,on(a,base,1300)])).toThrow();
    expect(()=>studioPlan({...request,container:{...request.container,maxWeight:31}},[base,on(a)])).toThrow("capacity");
  });
  it("moves an existing prebuilt unit rigidly, without dropping the grouping or changing its recipe",()=>{
    const req={...request,workflow:"palletized" as const,palletBuild:structuredClone(DEFAULT_PALLET_BUILD)};
    const source=packLoadingWorkflow(req);
    const items=studioItems(req,source);
    const pallet=items.find(i=>i.kind==="pallet")!;
    expect(items.every(item=>item.group===pallet.group)).toBe(true);
    const shifted=items.map(item=>({...item,x:item.x+(pallet.x>100?-50:50),y:item.y+200-pallet.y}));
    const next=studioPlan(req,shifted,source);
    expect(next.pallets![0].x).toBe(shifted[0].x);
    expect(next.metrics.grossWeight).toBe(source.metrics.grossWeight);
    expect(()=>studioPlan(req,shifted.slice(1),source)).toThrow("pallet");
    expect(()=>studioPlan(req,shifted.map((v,i)=>i===1?{...v,x:v.x+1}:v),source)).toThrow("pallet");
  });
  it("retains configured floor decks and does not move their canonical positions",()=>{
    const req={...request,floorPallets:{...DEFAULT_PALLET_BUILD.config,count:1}};
    const items=studioItems(req);
    const pallet=items.find(i=>i.kind==="pallet")!;
    const box=items.find(i=>i.kind==="box")!;
    const placed=place(box,pallet.x+100,pallet.y+100,pallet.dz);
    const result=studioPlan(req,[pallet,placed]);
    expect(result.placements[0].palletIds).toEqual([pallet.id]);
    expect(result.metrics.grossWeight).toBe(10+pallet.weight);
    expect(()=>studioPlan(req,[{...pallet,x:pallet.x+10},placed])).toThrow("pallet");
  });
  it("counts tare once and compares decimal payload limits without rounding",()=>{
    const req={...request,products:[{...product,weight:.1}],container:{...request.container,maxWeight:.3}};
    const pallet={...base,weight:.2,maxLoad:.1};
    const cargo=on(studioItems(req)[0],pallet);
    expect(studioPlan(req,[pallet,cargo]).metrics.grossWeight).toBe(.3);
    expect(()=>studioPlan(req,[{...pallet,weight:.200001},cargo])).toThrow("capacity");
  });
  it("never treats an uncommitted deck as payload or splits a kit across pallets",()=>{
    const [a]=studioItems(request);
    const plan=studioPlan(request,[{...base,staged:true,x:-4000},place(a)]);
    expect(plan.pallets).toEqual([]);
    expect(plan.metrics.grossWeight).toBe(10);
    const req={...request,products:[{...product,setCode:"K",unitsPerSet:1,quantity:1},
      {...product,id:"b",setCode:"K",unitsPerSet:1,quantity:1}]};
    const [b,c]=studioItems(req);
    expect(()=>studioPlan(req,[base,on(b),place(c,1500)])).toThrow();
    const accepted=studioPlan(req,[base,on(b),on(c,base,550)]);
    expect(accepted.setSummaries[0].loadedSets).toBe(1);
  });
  it("accepts a true rotation of an adopted studio deck",()=>{
    const [a]=studioItems(request);
    const source=studioPlan(request,[base,on(a)]);
    const req={...request,workflow:source.workflow,palletBuild:source.palletBuild};
    const rotated=editPlan(source,req.products,[base.id],"pallet",{x:0,y:0,z:0},0,0,true);
    const engineRotation=studioPlan(req,studioItems(req,rotated),source);
    expect(engineRotation.pallets![0].dx).toBe(700);
    const fromStudio=rotate(studioItems(req,source).filter(i=>!i.staged),req.products);
    const actual=studioPlan(req,fromStudio,source);
    expect(actual.placements).toEqual(engineRotation.placements);
    expect(actual.pallets).toEqual(engineRotation.pallets);
  });
});
