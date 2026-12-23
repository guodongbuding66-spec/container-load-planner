import {describe,expect,it} from "vitest";
import {auditAccess,accessReviewLimit} from "./access";
import {pack} from "./engine";
import {DEFAULT_PALLET_BUILD} from "./loading-workflow";
import type {PlacedBox,PlacedPallet, ProductInput} from "./types";

const product:ProductInput={id:"one",sku:"A",name:"A",length:100,width:100,height:100,
  weight:20,quantity:1,priority:1,rotationPolicy:"fixed",stackable:true,maxStackLayers:3,color:"#237f71"};
const station=(stop:number)=>({customer:"",destination:"",stop});

function stacked(){
  const plan=pack({mode:"mixed",workflow:"direct",strategy:"practical",container:{id:"c",name:"C",
    length:500,width:300,height:500,doorWidth:300,doorHeight:500,maxWeight:2000},clearance:0,products:[product]});
  const pallet=(id:string,z:number):PlacedPallet=>({id,presetId:"p",name:"P",x:0,y:0,z,dx:100,dy:100,dz:20,maxLoad:200,weight:10,orientation:"LWH"});
  const box=(id:string,productId:string,x:number,z:number,palletId?:string):PlacedBox=>({
    ...plan.placements[0],id,productId,x,y:0,z,layer:1,palletIds:palletId?[palletId]:undefined});
  const base=box("a","one",0,20,"p1"),top=box("b","two",0,140,"p2");
  plan.workflow="palletized";
  plan.pallets=[pallet("p1",0),pallet("p2",120)];
  plan.placements=[base,top];
  plan.palletization={...DEFAULT_PALLET_BUILD};
  plan.delivery={one:station(1),two:station(1)};
  return {plan,base,top,box};
}

describe("operational replay at the rear door",()=>{
  it("rejects loading an elevated prepared pallet before the full unit supporting it",()=>{
    const {plan,base,top}=stacked();
    expect(auditAccess(plan).issues).toEqual([]);
    plan.placements=[top,base];
    const review=auditAccess(plan);
    expect(review.valid).toBe(false);
    expect(review.issues).toContainEqual({id:"p2",phase:"load",reason:"support",obstacles:["p1"]});
    expect(review.order.map(p=>p.id)).toEqual(["p2","p1"]);
    expect(review.order.map(p=>p.weight)).toEqual([30,30]);
    expect(accessReviewLimit(plan)).toBe(240);
  });

  it("separates loose order-row identifiers from identically named pallet identifiers",()=>{
    const {plan,base,box}=stacked();
    plan.pallets=plan.pallets!.slice(0,1);
    plan.placements=[base,box("loose","p1",100,0)];
    plan.delivery={one:station(1),p1:station(2)};
    const review=auditAccess(plan);
    expect(review.order.map(p=>p.id)).toEqual(["p1","loose"]);
    expect(review.issues).toContainEqual({id:"p1",phase:"unload",reason:"blocked",obstacles:["loose"]});
    expect(review.valid).toBe(false);
    expect(plan.delivery.p1.stop).toBe(2);
  });

  it("never assigns a partial pallet the stop of an unrelated loose row",()=>{
    const {plan,base,box}=stacked();
    plan.pallets=plan.pallets!.slice(0,1);
    plan.placements=[base,box("loose","p1",100,0)];
    plan.delivery={p1:station(1)};
    const review=auditAccess(plan);
    expect(review.complete).toBe(false);
    expect(review.issues).toContainEqual({id:"p1",phase:"unload",reason:"unassigned",obstacles:[]});
  });

  it("uses real support dependencies when a mixed manifest has cartons and unbroken pallet rows",()=>{
    const {plan,box}=stacked();
    plan.workflow="direct";
    plan.palletization=undefined;
    plan.pallets=undefined;
    plan.cargoDetails={one:{cargoType:"pallet"},two:{cargoType:"carton"}};
    const left=box("left","one",0,0),right=box("right","one",100,0),bridge=box("bridge","two",50,100);
    plan.placements=[left,right,bridge];
    const review=auditAccess(plan);
    expect(review.valid).toBe(true);
    expect(review.order.map(p=>p.id)).toEqual(["bridge","right","left"]);
    plan.placements=[left,bridge,right];
    expect(auditAccess(plan).issues).toContainEqual({id:"bridge",phase:"load",reason:"support",obstacles:["right"]});
    plan.delivery={one:station(1),two:station(2)};
    expect(auditAccess(plan).issues).toContainEqual({id:"right",phase:"unload",reason:"support",obstacles:["bridge"]});
  });
});
