import {describe,it,expect} from "vitest";
import type {StudioItem} from "./studio-types";
import {bounds,clashes,makeArray,members,origin,restingDelta,snapDrag,translated,validPlacement,type SnapKind,type SnapSettings} from "./studio-geometry";
import {addDeck,batches,placeInside,removeDeck,shelve} from "./studio-actions";
import {snapGroupTranslationDetailed} from "./plan-edit";
import type {PackingResult} from "./types";

function box(id:string,x=0,y=0,z=0,staged=false):Extract<StudioItem,{kind:"box"}>{
  return {id,kind:"box",productId:"p",name:"A",sku:"A",color:"#222222",x,y,z,dx:100,dy:100,dz:100,
    weight:5,orientation:"LWH",layer:1,staged};
}
const rules={size:{x:2000,y:1000,z:1200},gap:0,guard:true,obstacles:[]};
const a=box("a"),b=box("b",500,500,200);
const settings:SnapSettings={view:"xy",mode:"2.5D",features:["vertex"],lock:"all",radius:16,grid:50,base:"min"};
function snap(k:SnapKind,x:number,y:number,z=0,opts:Partial<SnapSettings>={}){
  return snapDrag([a],[b],{x,y,z},origin,rules,{...settings,features:[k],...opts});
}
describe("precise snaps",()=>{
  it("separates work-plane, projected and spatial vertices",()=>{
    expect(snap("vertex",492,507,0,{mode:"2D"}).kind).toBeUndefined();
    expect(snap("vertex",492,507).delta).toEqual({x:500,y:500,z:0});
    expect(snap("vertex",492,507,0,{mode:"3D"}).kind).toBeUndefined();
    expect(snap("vertex",492,507,195,{mode:"3D"}).delta).toEqual({x:500,y:500,z:200});
  });
  it("distinguishes edge, midpoint and centre in space",()=>{
    expect(snap("edge",531,497,207,{mode:"3D"}).target).toEqual({x:531,y:500,z:200});
    expect(snap("mid",554,497,207,{mode:"3D"}).target).toEqual({x:550,y:500,z:200});
    expect(snap("center",554,547,244,{mode:"3D"}).target).toEqual({x:550,y:550,z:250});
  });
  it("uses the chosen pivot and keeps locked axes fixed",()=>{
    expect(snap("grid",238,291,0,{base:"max",grid:80}).delta).toEqual({x:238,y:300,z:0});
    expect(snap("grid",246,291,0,{lock:"x"}).delta).toEqual({x:250,y:0,z:0});
    expect(snap("grid",238,291,0,{radius:0}).kind).toBeUndefined();
    expect(snap("grid",234,304,0,{base:"center",grid:70}).delta).toEqual({x:230,y:300,z:0});
  });
  it("snaps mating faces with a horizontal clearance, no vertical void",()=>{
    const settings3={...settings,features:["face" as const],mode:"3D" as const};
    const opts={...rules,gap:12.5};
    expect(snapDrag([a],[b],{x:389,y:500,z:200},origin,opts,settings3).delta.x).toBe(387.5);
    expect(snapDrag([a],[b],{x:500,y:500,z:298},origin,opts,settings3).delta.z).toBe(300);
    expect(clashes(box("c",387.5,500,200),b,12.5)).toBe(false);
    expect(clashes(box("c",387.51,500,200),b,12.5)).toBe(true);
  });
  it("keeps door clearance in the legacy step 7 editor",()=>{
    const plan={container:{length:2010,width:1000,height:1000,rearDoorClearanceMm:140},clearance:5,placements:[a]} as unknown as PackingResult;
    expect(snapGroupTranslationDetailed(plan,[a],{...origin,x:1757},0,10).delta.x).toBe(1760);
  });
});
describe("inventory, groups and supports",()=>{
  it("pages by intact groups, preserves transforms on transfer",()=>{
    const parts=Array.from({length:14},(_,i)=>box(String(i),i*100,0,0,true));
    parts[11].group=parts[12].group="stack";
    const rack=shelve(parts,2000);
    expect(batches(rack)).toHaveLength(13);
    const group=members(rack,["12"]);
    expect(group).toHaveLength(2);
    expect(bounds(placeInside(group,[a],rules))).toMatchObject({x:0,y:100,dx:200,dy:100});
  });
  it("uses existing stock with correct relative spacing and refuses shortages",()=>{
    const stock=[a,...Array.from({length:7},(_,i)=>box("b"+i,0,-150,0,true))];
    const make=(z:number)=>makeArray(stock,[a],{x:2,y:2,z},{x:20,y:25,z:0},rules,()=>"new");
    const copies=make(2);
    expect(new Set(copies.map(i=>i.id)).size).toBe(7);
    expect(bounds([a,...copies])).toMatchObject({dx:220,dy:225,dz:200});
    expect(()=>make(3)).toThrow("short");
    expect(stock.filter(i=>i.staged)).toHaveLength(7);
  });
  it("prevents collisions in a guarded layout and rejects a conflicting draft at handoff",()=>{
    const dup=translated([a],origin,false);
    expect(validPlacement(dup,[a],{...rules,guard:false})).toBe(false);
    expect(validPlacement([{...a,staged:true}],[a],rules)).toBe(true);
    expect(validPlacement([a],[],{...rules,obstacles:[a]})).toBe(false);
    expect(validPlacement([{...a,x:1900.01}],[],rules)).toBe(false);
    expect(restingDelta([box("c",0,0,350)],[a],rules).z).toBe(-250);
  });
  it("builds and moves a deck rigidly, counts tare and respects payload",()=>{
    const cfg={length:260,width:150,height:30,limit:10,tare:1.5};
    const selection=[a,box("c",100)];
    expect(()=>addDeck(selection,{...cfg,limit:9},"test",1)).toThrow("pallet");
    const full=addDeck(selection,cfg,"studio-pallet-1",1);
    const moved=translated(members(full,["c"]),{x:200,y:150,z:0},false);
    expect(bounds(moved)).toMatchObject({x:200,y:150,dx:260,dz:130});
    expect(moved.reduce((v,i)=>v+i.weight,0)).toBe(11.5);
    expect(removeDeck(moved).changed.map(i=>i.z)).toEqual([0,0]);
  });
});
