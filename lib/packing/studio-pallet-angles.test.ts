import {describe,it,expect} from "vitest";
import {emptyDeck,placeInside,replaceItems} from "./studio-actions";
import {rotate,rotateBy,validPlacement} from "./studio-geometry";
import {applyDeck,arrangePallet,deckRows,deckSpace,localCartons,putCartons,spareCartons,turnCartons,uprightDeck,type Carton,type Deck} from "./studio-pallet";
import {studioItems,studioPlan} from "./studio-plan";
import {auditPackingResult} from "./result-audit";
import {captureRevisedDecks} from "./revised-pallet-layout";
import {DEFAULT_PALLET_BUILD} from "./loading-workflow";
import {packLoadingWorkflow} from "./pack-loading";
import type {PackingRequest,ProductInput} from "./types";

const product:ProductInput={id:"p",sku:"Carton",name:"A",length:400,width:100,height:200,weight:10,quantity:3,priority:50,rotationPolicy:"upright",stackable:true,maxStackLayers:3,maxTopLoadKg:100,color:"#013456"};
const req:PackingRequest={workflow:"direct",mode:"mixed",strategy:"maximum",clearance:0,
  container:{id:"c",name:"C",length:5000,width:2500,height:2500,doorWidth:2500,doorHeight:2500,maxWeight:10000},products:[product]};
const spec={length:1200,width:800,height:120,tare:25,limit:60};
const rules={gap:0,size:{x:spec.length,y:spec.width,z:900},guard:true,obstacles:[]};
const deck=emptyDeck(spec,"studio-pallet-1",1);
const stock=spareCartons(studioItems(req));
const first=putCartons([],[stock[0]],req.products,rules,spec.limit)[0];
const turn=(rows:Carton[],angle:number)=>turnCartons(rows,angle,req.products,rules);
const oblique=turn([first],45)[0];

describe("local pallet rotation",()=>{
  it("slides a corner carton in by the minimum translation and keeps the actual model dimensions",()=>{
    expect(oblique.yawDeg).toBe(45);
    expect(oblique.unrotated).toEqual([400,100,200]);
    expect(oblique.x+oblique.dx/2).toBeCloseTo(200,5);
    expect(oblique.y).toBe(0);
    expect(validPlacement([oblique],[],rules)).toBe(true);
    expect(()=>turnCartons([first],15,[{...product,rotationPolicy:"fixed"}],rules)).toThrow("orientation");
    expect(()=>turnCartons([first],45,[product],{...rules,size:{...rules.size,y:350}})).toThrow("invalid");
    expect(()=>turn([{...first,locked:true}],15)).toThrow("locked");
  });
  it("turns a rigid selection without changing separations or heights",()=>{
    const rows=[{...first,x:200,y:230},{...first,id:stock[1].id,x:580,y:470,z:50}];
    const rotated=turn(rows,37.125),restored=turn(rotated,-37.125);
    restored.forEach((b,i)=>{
      expect(b.x).toBeCloseTo(rows[i].x,5);expect(b.y).toBeCloseTo(rows[i].y,5);
      expect(b.z).toBe(rows[i].z);expect(b.yawDeg).toBeUndefined();expect(b.unrotated).toBeUndefined();
    });
    const edge=turn(rows.map(b=>({...b,y:b.y-180})),37.125);
    expect(Math.min(...edge.map(b=>b.y))).toBe(0);
    expect(Math.hypot(edge[1].x-edge[0].x,edge[1].y-edge[0].y)).toBeCloseTo(Math.hypot(380,240),5);
  });
  it("allows empty corners to overlap, but enforces real collisions even on a staged pallet",()=>{
    const near=(distance:number)=>({...oblique,id:stock[1].id,y:oblique.y+distance*Math.SQRT2});
    const local=[oblique,near(101)];
    expect(local[1].y).toBeLessThan(oblique.dy);
    const next=applyDeck([...stock,deck],deck,local,0,rules,false);
    expect(deckRows(next,deck).map(b=>b.yawDeg)).toEqual([45,45]);
    for(const b of [near(99.9),{...near(101),dx:1},{...near(101),x:1100}])
      expect(()=>applyDeck([...stock,deck],deck,[oblique,b],0,rules,false)).toThrow("invalid");
    expect(()=>applyDeck([...stock,deck],deck,local,0,{...rules,gap:2},false)).toThrow("invalid");
  });
  it("retains a staged carton's angle and clears both fields when reset",()=>{
    const tilted=rotateBy([stock[0]],17.5,req.products);
    const local=putCartons([],spareCartons(tilted),req.products,rules,spec.limit);
    expect(local[0].yawDeg).toBe(17.5);
    const next=applyDeck([...tilted,deck],deck,turn(local,-17.5),0,rules,false);
    const [b]=deckRows(next,deck);
    expect(b.yawDeg).toBeUndefined();expect(b.unrotated).toBeUndefined();
    expect([b.dx,b.dy,b.dz]).toEqual([400,100,200]);
  });
  it("does not stack onto an empty AABB corner",()=>{
    const base={...oblique,x:0};
    const r={...rules,size:{x:360,y:360,z:900}};
    const small={...stock[1],dx:100,dy:100};
    expect(()=>putCartons([base],[small],req.products,r,spec.limit)).toThrow("pallet");
    const supported=putCartons([base],[{...small,dx:60,dy:60}],req.products,r,spec.limit)[1];
    expect(supported.z).toBe(200);
    expect(supported.x+30).toBeCloseTo(base.dx/2,6);
  });
  it.each([0,1,2,3])("round trips a local yaw and inset through %i quarter turns plus an oblique deck",quarters=>{
    let current:Deck=deck;
    for(let j=0;j<quarters;j++)current=rotate([current],req.products)[0] as Deck;
    const d=uprightDeck(rotateBy([current],27.25,req.products)[0] as Deck);
    expect(deckSpace(d,undefined,900).size).toEqual(rules.size);
    const original={...oblique,x:173,y:92};
    const after=applyDeck([...stock,d],d,[original],12,rules,false);
    const p=after.find(i=>i.kind==="pallet") as Deck;
    const [b]=localCartons(p,deckRows(after,p),12);
    expect(b.x).toBeCloseTo(173,5);expect(b.y).toBeCloseTo(92,5);expect(b.z).toBeCloseTo(0,5);
    expect(b.yawDeg).toBe(45);expect(b.unrotated).toEqual(original.unrotated);
    expect(b.orientation).toBe(original.orientation);
  });
  it.each([0,27.25])("retains a 37.125° carton on a %i° deck through free placement and formal review",angle=>{
    const original=turn([{...first,x:400,y:250}],37.125);
    const staged=applyDeck([...stock,deck],deck,original,0,rules,false);
    const group=staged.filter(i=>i.group===deck.group);
    const placed=placeInside(rotateBy(group,angle,req.products),[],{...rules,size:{x:5000,y:2500,z:2500}});
    const plan=studioPlan(req,replaceItems(staged,placed));
    expect(plan.metrics.loadedCount).toBe(1);
    expect(plan.metrics.grossWeight).toBe(35);
    expect(auditPackingResult(plan,req.products).hasErrors).toBe(false);
    const [row]=localCartons(plan.pallets![0],plan.placements,0);
    expect(row.x).toBeCloseTo(original[0].x,5);
    expect(row.y).toBeCloseTo(original[0].y,5);
    expect(row.yawDeg).toBe(37.125);expect(row.unrotated).toEqual([400,100,200]);
    const updated=arrangePallet(plan,req.products,deck.id,turn([row],15),0);
    expect(localCartons(updated.pallets![0],updated.placements,0)[0].yawDeg).toBe(52.125);
    const saved=captureRevisedDecks(updated,req.products);
    expect(saved?.units[0].cartons[0].yawDeg).toBe(52.125);
  });
  it("keeps opposite diagonals distinct even if the AABB and stock ID are unchanged",()=>{
    const products=[{...product,quantity:1}];
    const plan=packLoadingWorkflow({...req,products,workflow:"pallet-only",palletBuild:{...DEFAULT_PALLET_BUILD,
      config:{...DEFAULT_PALLET_BUILD.config,length:1200,width:800,height:120,maxCargoHeight:400,weight:25}}});
    const p=plan.pallets![0];
    const rows=localCartons(p,plan.placements,0);
    const diagonal=turn(rows,45);
    const a=arrangePallet(plan,products,p.id,diagonal,0);
    const b=arrangePallet(a,products,p.id,diagonal.map(v=>({...v,yawDeg:315})),0);
    expect(localCartons(p,a.placements,0)[0].yawDeg).toBe(45);
    expect(localCartons(p,b.placements,0)[0].yawDeg).toBe(315);
    const c=arrangePallet(b,products,p.id,rows,0);
    expect(c.placements[0].yawDeg).toBeUndefined();expect(c.placements[0].unrotated).toBeUndefined();
  });
});
