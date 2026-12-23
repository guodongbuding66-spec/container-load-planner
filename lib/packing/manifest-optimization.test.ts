import {describe,expect,it} from "vitest";
import type {ManifestRow,ManifestSheet} from "./business-manifest";
import {planManifest} from "./manifest-fleet";
import {buildKitBlocks} from "./manifest-kits";
import {compactTail,denseTrial,improveTail,rebalance,refillPartial,repairBalance,stackLimit,trial,type Bundle} from "./manifest-search";
import {CONTAINER_PRESETS} from "./presets";

const small=CONTAINER_PRESETS.find(c=>c.id==="20gp")!;
const large=CONTAINER_PRESETS.find(c=>c.id==="40hq")!;
const settings={containerId:large.id,limit:12,clearance:10,stops:{},keepKits:true};

function item(i:number,length=3000,height=1000,weight=50,stop=1,quantity=1):ManifestRow{
  const id="item-"+i;
  const volume=length*2200*height*quantity/1e9;
  return {row:i,part:"1/1",cartons:quantity,pallets:0,gross:quantity*weight,net:quantity*weight,volume,
    tare:0,uncertainPart:false,product:{id,name:"Product "+i,sku:id,length,width:2200,height,weight,
      color:"#138579",priority:50,quantity,rotationPolicy:"upright",stackable:false,maxStackLayers:1,
      orderLine:{customer:"",destination:"",orderReference:"batch",batch:"",lineReference:id,stop}}};
}
function sheet(...rows:ManifestRow[]):ManifestSheet{
  const gross=rows.reduce((n,r)=>n+r.gross,0),volume=rows.reduce((n,r)=>n+r.volume,0);
  const units=rows.reduce((n,r)=>n+r.product.quantity,0),cartons=rows.reduce((n,r)=>n+r.cartons,0);
  const pallets=rows.reduce((n,r)=>n+r.pallets,0);
  return {name:"synthetic",rows,totals:{cartons,units,pallets,loose:units-pallets,gross,net:gross,tare:0,volume}};
}
function bundle(row:ManifestRow):Bundle{
  return {id:row.row,lines:[{product:row.product,units:row.product.quantity}],stop:row.product.orderLine!.stop,
    cartons:row.cartons,sets:0};
}

describe("physical manifest improvements",()=>{
  it("avoids stranding an oversized six-pallet remainder when two four-unit groups fit",()=>{
    const rows=[[8,1],[10,2],[1,0],[8,1],[7,1],[4,2]].map(([cartons,pallets],i)=>{
      const r=item(i+1,1400,600,50,1,pallets||cartons);
      r.product.name="Mixed stock";r.cartons=cartons;r.pallets=pallets;
      r.part=i<3?"1/2":"2/2";
      return r;
    });
    const input=sheet(...rows),snapshot=structuredClone(input);
    const blocks=buildKitBlocks(input);
    expect(blocks.map(b=>b.sets)).toEqual([9,10]);
    expect(blocks.map(b=>b.rows.reduce((n,r)=>n+r.units,0))).toEqual([4,4]);
    const z=planManifest(input,{...settings,containerId:small.id,limit:2});
    expect(z.result.complete).toBe(true);
    expect(z.counts.flat().reduce((n,b)=>n+b.sets,0)).toBe(19);
    expect(input).toEqual(snapshot);
  });

  it("keeps inherited stops, loads the last stop first and allows an explicit override",()=>{
    const input=sheet(item(1,2200,800,30,1),item(2,2200,800,30,2));
    const original=structuredClone(input);
    const p=planManifest(input,settings);
    expect(p.review).toMatchObject({pathIssues:0,pathUnverified:0,unassigned:0});
    const boxes=p.result.loads[0].plan.placements;
    expect(boxes.map(b=>b.productId)).toEqual(["item-2","item-1"]);
    expect(p.unload[0]).toEqual(boxes.map(b=>b.id).reverse());
    const swapped=planManifest(input,{...settings,stops:{1:2,2:1}});
    expect(swapped.result.loads[0].plan.placements.map(b=>b.productId)).toEqual(["item-1","item-2"]);
    expect(input).toEqual(original);
  });

  it("uses carton density under a fleet cap without splitting a kit or changing stock",()=>{
    const heavy=item(1,5700,2000,1200),a=item(2,2650),b=item(3,2650);
    for(const [i,r] of [a,b].entries()){
      r.product.name="Pair";r.part=(i+1)+"/2";r.pallets=1;r.cartons=20;
    }
    const input=sheet(heavy,a,b),snapshot=structuredClone(input);
    const z=planManifest(input,{...settings,limit:1,containerId:small.id});
    expect(z.counts[0]).toEqual([{key:"kit-2",name:"Pair",sets:20}]);
    expect(z.result.remaining.map(r=>r.quantity)).toEqual([1,0,0]);
    expect(z.result.complete).toBe(false);
    expect(z.result.loads[0].plan.placements).toHaveLength(2);
    expect(z.review.pathIssues).toBe(0);
    expect(input).toEqual(snapshot);
  });

  it("rebuilds two bins when one full reservation makes a 20GP tail feasible",()=>{
    const bins=[[1,2,3],[4,5]].map((ids,i)=>{
      const items=ids.map(id=>bundle(item(id)));
      return trial(items,large,10,i,1).loads[0];
    });
    const source={loads:bins,unplaced:[],moved:0};
    const snapshot=structuredClone(source);
    const result=compactTail(source,10,small);
    expect(result.loads.map(l=>l.container.id)).toEqual(["40hq","20gp"]);
    expect(result.loads.map(l=>l.boxes.length)).toEqual([4,1]);
    expect(result.moved).toBe(1);
    expect(new Set(result.loads.flatMap(l=>l.boxes.map(b=>b.id))).size).toBe(5);
    expect(source).toEqual(snapshot);
    const partial=compactTail({...source,unplaced:[bundle(item(6))]},10,small);
    expect(partial.loads.map(l=>l.container.id)).toEqual(["40hq","40hq"]);
    const group={...bundle(item(4,3000,1000,50,1,2)),kit:"K",sets:1};
    const intact=trial([group],large,10,0,1).loads[0];
    const fixed=compactTail({...source,loads:[bins[0],intact]},10,small);
    expect(fixed.loads.map(l=>l.container.id)).toEqual(["40hq","40hq"]);
  });

  it("only exchanges stock under a dispatch cap after both incoming groups physically fit",()=>{
    const first={...bundle(item(1,5500)),cartons:4,sets:2};
    const waiting=[2,3].map(i=>({...bundle(item(i,2750)),cartons:4,sets:2}));
    const original={...trial([first],small,10,0,1),unplaced:waiting};
    const improved=refillPartial(original,10);
    expect(improved.loads[0].boxes.map(b=>b.productId)).toEqual(["item-2","item-3"]);
    expect(improved.unplaced).toEqual([first]);
    const fewer=refillPartial({...original,unplaced:waiting.map(b=>({...b,sets:0}))},10);
    expect(fewer.loads).toEqual(original.loads);
    const tooHigh=refillPartial({...original,unplaced:[waiting[0],{...bundle(item(4,2750,2300)),cartons:4,sets:2}]},10);
    expect(tooHigh.loads).toEqual(original.loads);
    expect(original.unplaced).toEqual(waiting);
  });

  it("exchanges tall and flat reservations without losing floor area or creating phantom units",()=>{
    const loads=[[1,2,3,4],[5,6]].map((ids,i)=>trial(ids.map(id=>bundle(item(id,2400,i?100:1500))),
      i?small:large,10,0,1).loads[0]);
    const initial={loads,unplaced:[],moved:0},snapshot=structuredClone(initial);
    const improved=improveTail(initial,10);
    expect(improved.moved).toBeGreaterThan(0);
    expect(improved.loads.map(l=>l.area)).toEqual(loads.map(l=>l.area));
    expect(improved.loads[1].boxes.some(b=>b.dz===1500)).toBe(true);
    expect(improved.loads.flatMap(l=>l.boxes.map(b=>b.productId)).sort())
      .toEqual(loads.flatMap(l=>l.boxes.map(b=>b.productId)).sort());
    expect(initial).toEqual(snapshot);
  });

  it("rechecks the door and cumulative stack rating for the actual tail container",()=>{
    const row=item(1,2700,1200,10,1,4);
    const p={...row.product,stackable:true,maxTopLoadKg:10,maxStackLayers:3};
    expect(stackLimit(p,large,10)).toBe(2);
    expect(stackLimit(p,small,10)).toBe(1);
    expect(stackLimit({...p,maxTopLoadKg:0},large,10)).toBe(1);
    expect(stackLimit({...p,maxTopLoadKg:10-1e-10},large,10)).toBe(1);
    expect(stackLimit({...p,height:500,weight:.1,maxTopLoadKg:.3,maxStackLayers:4},large,10)).toBe(4);
    const b={...bundle(row),lines:[{product:p,units:4}]};
    const result=denseTrial([b],large,10,2,small);
    expect(result.loads[0].container.id).toBe("40hq");
    expect(result.loads[0].boxes.filter(p=>p.z>0)).toHaveLength(2);
  });

  it("can repair station-dependent mass bias with real cross-vehicle exchanges",()=>{
    const rows=[item(1,3000,800,500,2),item(2,3000,800,500,2),item(3,3000,800,20,1),item(4,3000,800,20,1),
      item(5,3000,800,20,2),item(6,3000,800,20,2),item(7,3000,800,500,1),item(8,3000,800,500,1)];
    const groups=[rows.slice(0,4),rows.slice(4)];
    const loads=groups.map((rows,i)=>rebalance(trial(rows.map(bundle),large,10,0,1).loads[0],10,i+1));
    const result=repairBalance({loads,unplaced:[],moved:0},10);
    expect(result.moved).toBeGreaterThan(0);
    for(const l of result.loads){
      const x=l.boxes.reduce((s,b)=>s+b.weight*(b.x+b.dx/2),0)/l.boxes.reduce((s,b)=>s+b.weight,0);
      expect(Math.abs(x/(large.length-20)-.5)).toBeLessThan(.1);
      const order=l.boxes.slice().sort((a,b)=>a.x-b.x).map(b=>rows.find(r=>r.product.id===b.productId)!.product.orderLine!.stop);
      expect(order).toEqual(order.slice().sort((a,b)=>b-a));
    }
  });
});
