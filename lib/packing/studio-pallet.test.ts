import {describe,it,expect} from "vitest";
import {applyDeck,arrangePallet,deckRows,localCartons,putCartons,spareCartons,alignCartons,type Deck} from "./studio-pallet";
import {packLoadingWorkflow} from "./pack-loading";
import {emptyDeck,placeInside,replaceItems} from "./studio-actions";
import {rotate} from "./studio-geometry";
import {studioItems,studioPlan} from "./studio-plan";
import {DEFAULT_PALLET_BUILD} from "./loading-workflow";
import {captureRevisedDecks} from "./revised-pallet-layout";
import {capturePreparedPalletLayout} from "./prepared-pallet-layout";
import {auditPackingResult} from "./result-audit";
import {editPalletContents,palletLayoutTargets} from "./pallet-edit";
import type {PackingRequest,ProductInput} from "./types";
import {palletDeskCopy} from "./studio-pallet-copy";
import type {UiLanguage} from "./ui-registry";

const product:ProductInput={id:"p",sku:"Item",name:"A",length:400,width:300,height:200,weight:10,quantity:6,priority:50,rotationPolicy:"upright",stackable:true,maxStackLayers:2,maxTopLoadKg:100,color:"#013456"};
const req:PackingRequest={workflow:"direct",mode:"mixed",strategy:"maximum",clearance:0,
  container:{id:"c",name:"C",length:5000,width:2500,height:2500,doorWidth:2500,doorHeight:2500,maxWeight:10000},products:[product]};
const spec={length:1000,width:800,height:120,tare:25,limit:60};
const rules={gap:0,size:{x:spec.length,y:spec.width,z:900},guard:true,obstacles:[]};
const deck=emptyDeck(spec,"studio-pallet-1",1);
const stock=studioItems(req);
const loose=spareCartons(stock);
const layout=putCartons([],loose.slice(0,3),req.products,rules,spec.limit);
const prebuilt:PackingRequest={...req,workflow:"pallet-only",palletBuild:{...DEFAULT_PALLET_BUILD,maxPallets:2,primaryRule:{maxPallets:2,cartonLimit:3},config:{...DEFAULT_PALLET_BUILD.config,length:1000,width:800,height:120,maxCargoHeight:400,weight:25}}};

describe("pallet workspace",()=>{
  it("starts with a bare deck, consumes stock once and validates a complete group on loading",()=>{
    const staged=applyDeck([...stock,deck],deck,layout,0,rules,false);
    expect(spareCartons(staged)).toHaveLength(3);
    expect(staged.every(b=>b.staged)).toBe(true);
    const group=staged.filter(i=>i.group===deck.group);
    expect(group).toHaveLength(4);
    const loaded=placeInside(group,[],rules);
    const plan=studioPlan(req,replaceItems(staged,loaded));
    expect(plan.metrics.loadedCount).toBe(3);
    expect(plan.metrics.grossWeight).toBe(55);
    expect(plan.placements.every(b=>b.palletIds?.[0]===deck.id)).toBe(true);
    expect(auditPackingResult(plan,req.products).hasErrors).toBe(false);
    const saved=captureRevisedDecks(plan,req.products);
    expect(saved?.units[0].cartons).toHaveLength(3);
    const resumed=packLoadingWorkflow({...req,workflow:"palletized",palletBuild:plan.palletBuild,preparedPalletLayout:saved});
    expect(resumed.placements.filter(b=>b.palletIds?.length)).toHaveLength(3);
    expect(resumed.metrics.loadedCount).toBe(6);
    const after=applyDeck(staged,staged.find(i=>i.id===deck.id) as Deck,layout.slice(0,1),0,rules,false);
    expect(spareCartons(after)).toHaveLength(5);
    expect(new Set(after.map(v=>v.id)).size).toBe(after.length);
  });
  it("carries a real catalog base into the recipe, including rotated geometry, but never injects arbitrary parts",()=>{
    const epal=emptyDeck({...spec,length:1200,width:800,height:144,profile:"epal-1"},"studio-pallet-epal",1);
    const packed=applyDeck([...stock,epal],epal,layout,0,rules,false).filter(i=>i.group===epal.group);
    const loaded=placeInside(rotate(packed,req.products),[],{...rules,size:{x:2000,y:2000,z:2000}});
    const result=studioPlan(req,loaded);
    expect(result.pallets![0].packaging?.baseProfile).toBe("epal-1");
    expect(result.palletization?.config.packaging?.baseProfile).toBe("epal-1");
    expect(()=>emptyDeck({...spec,profile:"epal-1"},"studio-pallet-epal",1)).toThrow("pallet");
    expect(()=>studioPlan(req,loaded.map(i=>i.kind==="pallet"?{...i,packaging:{...i.packaging!,opacity:0}}:i))).toThrow();
  });
  it("round trips poses through 90, 180 and 270 degrees on a staged pallet",()=>{
    let items=applyDeck([...stock,deck],deck,layout,0,rules,false).filter(i=>i.group===deck.group);
    for(let i=0;i<3;i++){
      items=rotate(items,[product]);
      const d=items.find(i=>i.kind==="pallet")!;
      const rows=localCartons(d,deckRows(items,d),0);
      expect(rows.map(b=>[b.x,b.y,b.z,b.orientation])).toEqual(layout.map(b=>[b.x,b.y,b.z,b.orientation]));
      const edited=applyDeck(items,d,rows,0,rules,true);
      expect(deckRows(edited,d).map(b=>[b.dx,b.dy,b.dz,b.orientation])).toEqual(deckRows(items,d).map(b=>[b.dx,b.dy,b.dz,b.orientation]));
    }
  });
  it("refuses duplicate stock, disallowed overloads, edits to a measured unit, missing and foreign cartons",()=>{
    expect(()=>putCartons([],loose,req.products,rules,59.999)).toThrow("capacity");
    expect(()=>putCartons(layout,[loose[0]],req.products,rules,100)).toThrow("stock");
    expect(()=>emptyDeck({...spec,width:0},"bad",1)).toThrow("pallet");
    expect(()=>applyDeck(stock,{...deck,locked:true},layout,0,rules,false)).toThrow();
    expect(()=>applyDeck(stock,deck,[{...layout[0],id:"foreign"}],0,rules,false)).toThrow();
    const items=applyDeck([...stock,deck],deck,layout,0,rules,false);
    expect(()=>applyDeck(items,deck,layout.slice(1),0,rules,true)).toThrow();
    expect(()=>applyDeck(items,deck,[...layout,loose[3]],0,rules,true)).toThrow();
  });
  it("preserves a deliberate off-center automatic layout through preparation and copying",()=>{
    const original=packLoadingWorkflow(prebuilt),p=original.pallets![0];
    const on=original.placements.filter(b=>b.palletIds?.includes(p.id));
    const rows=localCartons(p,on,0);
    expect(rows).toHaveLength(3);
    const shifted=rows.map((b,i)=>({...b,x:100+i%2*400,y:100+Math.floor(i/2)*300,z:0,dx:400,dy:300,dz:200,orientation:"LWH" as const,orientationSigns:undefined}));
    const next=arrangePallet(original,[product],p.id,shifted,0);
    expect(next.palletization?.editRevision).toBe(1);
    expect(next.metrics.grossWeight).toBe(original.metrics.grossWeight);
    expect(next.placements.filter(b=>b.palletIds?.includes(p.id)).map(b=>b.id).sort()).toEqual(on.map(b=>b.id).sort());
    const targets=palletLayoutTargets(next,p.id).filter(t=>!t.issue).map(t=>t.id);
    expect(targets).toHaveLength(1);
    const copied=editPalletContents(next,[product],p.id,{type:"copy-layout",targetIds:targets});
    const layout=capturePreparedPalletLayout(copied);
    expect(layout.units.every(u=>Math.min(...u.cartons.map(b=>b.x))===100)).toBe(true);
    const rerun=packLoadingWorkflow({...prebuilt,preparedPalletLayout:layout});
    expect(capturePreparedPalletLayout(rerun).units.map(u=>u.cartons.map(b=>[b.x,b.y,b.z]).sort())).toEqual(layout.units.map(u=>u.cartons.map(b=>[b.x,b.y,b.z]).sort()));
  });
  it("keeps a manual arrangement when calculating a vehicle from the edited full order",()=>{
    const request={...prebuilt,workflow:"palletized" as const};
    const plan=packLoadingWorkflow(request);
    const p=plan.pallets![0],rows=localCartons(p,plan.placements.filter(b=>b.palletIds?.includes(p.id)),0);
    const moved=rows.map((b,i)=>({...b,x:50+i%2*400,y:50+Math.floor(i/2)*300,z:0,dx:400,dy:300,dz:200,orientation:"LWH" as const,orientationSigns:undefined}));
    const edited=arrangePallet(plan,[product],p.id,moved,0);
    const stored=captureRevisedDecks(edited,[product]);
    expect(stored?.units).toHaveLength(2);
    const rerun=packLoadingWorkflow({...request,preparedPalletLayout:stored});
    expect(rerun.metrics.loadedCount).toBe(plan.metrics.loadedCount);
    expect(rerun.pallets?.some(d=>localCartons(d,rerun.placements.filter(b=>b.palletIds?.includes(d.id)),0).some(b=>b.x===50&&b.y===50))).toBe(true);
    expect(captureRevisedDecks({...edited,pallets:[p]},[product])).toBeUndefined();
  });
  it("rejects overlaps, floating placements, locked pallets and edits after issuance",()=>{
    const plan=packLoadingWorkflow(prebuilt),p=plan.pallets![0];
    const rows=localCartons(p,plan.placements.filter(b=>b.palletIds?.includes(p.id)),0);
    for(const bad of [rows.slice(1),rows.map(b=>({...b,x:0,y:0,z:0})),rows.map(b=>({...b,z:b.z+1})),rows.map(b=>({...b,x:999}))])
      expect(()=>arrangePallet(plan,[product],p.id,bad,0)).toThrow();
    expect(()=>arrangePallet({...plan,pallets:plan.pallets!.map(q=>({...q,locked:true}))},[product],p.id,rows,0)).toThrow();
    expect(()=>arrangePallet({...plan,deliveryIdentity:{} as NonNullable<typeof plan.deliveryIdentity>},[product],p.id,rows,0)).toThrow();
    expect(alignCartons([rows[0]],"x",.5,rules)[0].x).toBe((spec.length-rows[0].dx)/2);
  });
  it("ships nonempty control labels in all supported languages",()=>{
    for(const lang of "zh zh-TW en de fr es pt ja ko ar ru it pl nl".split(" ") as UiLanguage[]){
      const text=Object.values(palletDeskCopy(lang));
      expect(text.every(s=>s.trim())).toBe(true);
      if(!lang.startsWith("zh")&&lang!=="ja")expect(text.join(" ")).not.toMatch(/[\u4e00-\u9fff]/);
    }
  });
});
