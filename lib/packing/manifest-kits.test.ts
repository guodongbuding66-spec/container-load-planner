import {describe, expect, it} from "vitest";
import type {ManifestRow, ManifestSheet} from "./business-manifest";
import {buildKitBlocks, buildKitGroups} from "./manifest-kits";
import {planManifest} from "./manifest-fleet";

function row(n:number, part:string, cartons:number, pallets=0, name="Kit A"):ManifestRow {
  const quantity=pallets||cartons;
  return {
    row:n,part,cartons,pallets,gross:cartons,net:cartons,volume:quantity,tare:0,uncertainPart:false,
    product:{
      id:"row-"+n, name, sku:"DUPLICATE", length:1000,width:1000,height:1000, weight:cartons/quantity,
      quantity, priority:50, rotationPolicy:"upright", stackable:false, maxStackLayers:1, color:"#006666",
      orderLine:{orderReference:"test",lineReference:String(n),customer:"",batch:"",destination:"",stop:0}
    }
  };
}

function manifest(...rows:ManifestRow[]):ManifestSheet {
  const cartons=rows.reduce((n,r)=>n+r.cartons,0);
  const pallets=rows.reduce((n,r)=>n+r.pallets,0);
  const loose=rows.reduce((n,r)=>n+(r.pallets?0:r.cartons),0);
  return {name:"Orders",rows,totals:{cartons,pallets,loose,units:pallets+loose,
    gross:cartons,net:cartons,volume:pallets+loose,tare:0}};
}

/** A separate count by source row and by part index catches accidental use
 * of pallet counts as units-per-set or SKU as the row identifier. */
function checkConservation(sheet:ManifestSheet) {
  const groups=buildKitGroups(sheet).groups;
  const blocks=buildKitBlocks(sheet);
  const counts=new Map<number,number>();
  for(const group of groups) {
    const selected=blocks.filter(b=>b.key===group.key);
    expect(selected.reduce((n,b)=>n+b.sets,0)).toBe(group.sets);
    expect(Math.min(...selected.map(b=>b.sets))).toBe(group.quantum);
    for(const block of selected) {
      const parts=Array(group.parts).fill(0);
      for(const unit of block.rows) {
        expect(Number.isSafeInteger(unit.units)&&unit.units>0).toBe(true);
        expect(group.rows).toContain(unit.row);
        const src=sheet.rows.find(r=>r.row===unit.row)!;
        counts.set(unit.row,(counts.get(unit.row)??0)+unit.units);
        const index=Number(src.part.split("/")[0])-1;
        parts[index]+=unit.units*src.cartons/src.product.quantity;
      }
      expect(parts).toEqual(Array(group.parts).fill(block.sets));
    }
  }
  for (const r of sheet.rows) expect(counts.get(r.row)).toBe(r.product.quantity);
  return blocks;
}

describe("kit groups in business workbooks",()=>{
  it("keeps multiple components of the same SKU and loose cartons in each atomic block",()=>{
    const sheet=manifest(row(4,"1/3",60,3),row(5,"2/3",60,3),row(6,"3/3",60));
    const snapshot=structuredClone(sheet);
    expect(buildKitGroups(sheet)).toEqual({
      groups:[{key:"kit-4",name:"Kit A",rows:[4,5,6],parts:3,sets:60,quantum:20}],
      conflicts:[],ungrouped:[],
    });
    const blocks=checkConservation(sheet);
    expect(blocks).toHaveLength(3);
    expect(blocks[0].rows).toEqual([{row:4,units:1},{row:5,units:1},{row:6,units:20}]);
    expect(sheet).toEqual(snapshot);
  });

  it("fills unequal intact pallet counts with loose components from the same part",()=>{
    const sheet=manifest(row(2,"1/2",68,4),row(3,"2/2",72,4),row(4,"1/2",12),row(5,"2/2",8));
    const blocks=checkConservation(sheet);
    expect(blocks.map(b=>b.sets)).toEqual([18,18,18,18,1,1,1,1,1,1,1,1]);
    expect(blocks[0].rows).toEqual([{row:2,units:1},{row:3,units:1},{row:4,units:1}]);
  });

  it("does not round off a remaining indivisible portion of a multi-row group",()=>{
    const sheet=manifest(row(2,"1/2",91,7),row(3,"2/2",84,6),row(4,"1/2",4),row(5,"2/2",11));
    expect(checkConservation(sheet).map(b=>b.sets)).toEqual([14,14,14,14,39]);
  });

  it("finds a smaller exact combination despite a non-matching largest pallet",()=>{
    const sheet=manifest(row(2,"1/2",8,1),row(3,"1/2",12,2),row(4,"2/2",8,1),row(5,"2/2",12,1));
    expect(checkConservation(sheet).map(b=>b.sets)).toEqual([12,8]);
  });

  it("preserves all physical units when a part cannot be split into smaller common loads",()=>{
    const sheet=manifest(row(1,"1/2",30,5),row(2,"2/2",30,3),row(3,"1/2",2,0,"B"),row(4,"2/2",2,0,"B"));
    expect(checkConservation(sheet).map(b=>b.sets)).toEqual([30,1,1]);
  });

  it("does not create kits from malformed, single or ambiguous labels",()=>{
    const sheet=manifest(row(1,"55",1),row(2,"",2),row(3,"3/2",2),row(4,"1/1",3),
      row(5,"1/2",4,0,"DUPLICATE"),row(6,"2/2",4,0,"DUPLICATE"),row(7,"1/2",4));
    sheet.rows[6].uncertainPart=true;
    expect(buildKitGroups(sheet)).toEqual({groups:[],ungrouped:[1,2,3,4,7],conflicts:[5,6]});
    expect(buildKitBlocks(sheet)).toEqual([]);
  });

  it.each(["missing", "unequal", "different totals", "different stops", "different batches", "different customers"])(
    "leaves inconsistent order rows unresolved (%s)",reason=>{
      const a=row(4,"1/2",2),b=row(5,"2/2",2);
      if (reason==="missing") b.part="1/2";
      if (reason==="unequal") b.product.quantity=b.cartons=3;
      if (reason==="different totals") b.part="2/3";
      if (reason==="different stops") b.product.orderLine!.stop=2;
      if (reason==="different batches") b.product.orderLine!.batch="second";
      if (reason==="different customers") b.product.orderLine!.customer="second";
      expect(buildKitGroups(manifest(a,b))).toEqual({groups:[],ungrouped:[],conflicts:[4,5]});
    });

  it("rejects invalid counts and duplicate row numbers without assigning partial kits",()=>{
    expect(buildKitGroups(manifest(row(1,"1/2",7,3),row(2,"2/2",7,1))).conflicts).toEqual([1,2]);
    expect(buildKitGroups(manifest(row(1,"1/2",7),row(1,"2/2",7))).conflicts).toEqual([1]);
    expect(buildKitGroups(manifest(row(1,"1/99999999999999999999999999",1))).conflicts).toEqual([1]);
  });

  it("conserves every source row across a deterministic mix of pallet sizes and tail counts",()=>{
    for(let count=5;count<=100;count+=5) {
      const rows:ManifestRow[]=[];
      for(const q of [3,7,11]) {
        const p=Math.floor(count/q);
        const part=([3,7,11].indexOf(q)+1)+"/3";
        if(p)rows.push(row(rows.length+1,part,p*q,p));
        if(count%q)rows.push(row(rows.length+1,part,count%q));
      }
      checkConservation(manifest(...rows));
    }
  });
});

describe("kit admission, stacking and tail repacking",()=>{
  const settings={containerId:"40hq",limit:15,clearance:10,stops:{},keepKits:true,allowSmallTail:true};
  it.each(["","55","1/1","3/2"])("blocks an ambiguous companion in a known kit (%s)", part=>{
    const sheet=manifest(row(1,"1/2",5),row(2,"2/2",5),row(3,part,1));
    expect(buildKitGroups(sheet)).toEqual({groups:[],ungrouped:[],conflicts:[1,2,3]});
    expect(()=>planManifest(sheet,settings)).toThrow();
  });

  it("prevents admission when a complete kit is assigned to different unload stops",()=>{
    const sheet=manifest(row(1,"1/2",5),row(2,"2/2",5));
    expect(()=>planManifest(sheet,{...settings,stops:{1:1,2:2}})).toThrow();
    expect(()=>planManifest(sheet,{...settings,stops:{1:1}})).toThrow();
  });

  it("preserves every component when the complete group fits a smaller container",()=>{
    const sheet=manifest(row(1,"1/2",8,2),row(2,"2/2",8));
    const {result,counts}=planManifest(sheet,settings);
    expect(result.complete).toBe(true);
    expect(result.loads.map(l=>l.plan.container.id)).toEqual(["20gp"]);
    expect(result.loads[0].plan.placements).toHaveLength(10);
    expect(counts[0]).toEqual([{key:"kit-1",name:"Kit A",sets:8}]);
  });

  it("rolls an oversized bundle back completely while allowing unrelated units",()=>{
    const sheet=manifest(row(1,"1/2",12,1),row(2,"2/2",12),row(3,"1/1",1,0,"Loose"));
    const {result}=planManifest(sheet,{...settings,containerId:"20gp"});
    expect(result.complete).toBe(false);
    expect(result.loads.flatMap(l=>l.plan.placements.map(p=>p.productId))).toEqual(["row-3"]);
    expect(result.remaining.map(p=>p.quantity)).toEqual([1,12,0]);
  });

  it("permits stacks only when height, support and top weight are all satisfied",()=>{
    const sheet=manifest(row(1,"1/2",12,1),row(2,"2/2",12));
    const noRating=planManifest(sheet,{...settings,containerId:"20gp",stacking:{2:{layers:4,topKg:0}}});
    expect(noRating.stacked).toBe(0);
    expect(noRating.result.remaining.map(p=>p.quantity)).toEqual([1,12]);
    const loaded=planManifest(sheet,{...settings,containerId:"20gp",stacking:{2:{layers:4,topKg:1}}});
    expect(loaded.result.complete).toBe(true);
    expect(loaded.stacked).toBe(6);
    const boxes=loaded.result.loads[0].plan.placements;
    for(const [index,b] of boxes.entries()){
      if(!b.z)continue;
      expect(b.z).toBe(1000);
      const lower=boxes.slice(0,index).find(a=>a.productId===b.productId&&a.x===b.x&&a.y===b.y&&a.z===0)!;
      expect(lower).toBeDefined();
      expect(loaded.unload[0].indexOf(b.id)).toBeLessThan(loaded.unload[0].indexOf(lower.id));
    }
  });

  it("keeps each partial container and its unallocated tail balanced by part",()=>{
    const sheet=manifest(row(1,"1/2",28,7),row(2,"2/2",28));
    const {result}=planManifest(sheet,{...settings,containerId:"20gp",limit:2});
    expect(result.complete).toBe(false);
    expect(result.loads).toHaveLength(2);
    for(const {plan} of result.loads){
      const first=plan.placements.filter(b=>b.productId==="row-1").length;
      const second=plan.placements.filter(b=>b.productId==="row-2").length;
      expect(first*4).toBe(second);
    }
    expect(result.remaining[0].quantity*4).toBe(result.remaining[1].quantity);
  });
});
