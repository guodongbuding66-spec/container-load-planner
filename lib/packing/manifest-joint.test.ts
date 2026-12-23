import {describe,it,expect} from "vitest";
import type {ManifestSheet} from "./business-manifest";
import {planManifest} from "./manifest-fleet";
import {compactTail,trial,type Bundle} from "./manifest-search";
import {CONTAINER_PRESETS,SAMPLE_PRODUCTS} from "./presets";
import {fleetPositions,fleetReport,fleetWords} from "./fleet-readable";
import {parseCsvRecords} from "./csv";
import {jointCopy} from "./joint-load-copy";
import {displayContainer,displayExample} from "./display-examples";

function manifest(quantity=6):ManifestSheet {
  const rows=[0,1].map(i=>({
    row:i+5,cartons:quantity,pallets:0,gross:quantity*10,net:quantity*10,tare:0,volume:quantity*.5,part:"1/1",uncertainPart:false,
    product:{...SAMPLE_PRODUCTS[i],length:1000,width:1000,height:500,weight:10,quantity,rotationPolicy:"upright" as const,
      orderLine:{customer:"",destination:"",orderReference:"D",batch:"",lineReference:String(i),stop:0}}
  }));
  return {name:"S",rows,totals:{cartons:2*quantity,pallets:0,loose:2*quantity,units:2*quantity,gross:20*quantity,net:20*quantity,volume:quantity,tare:0}};
}
const base={clearance:10,limit:10,containerId:"40hq",stops:{5:1,6:2},keepKits:true};

describe("stack ratings, station order and tail placement",()=>{
  it.each([[0,0],[9.9999,0],[10,6],[19.99999,6],[20,8],[50,8]])("checks cumulative top mass of %d kg", (topKg,stacked)=>{
    const rule={layers:3,topKg};
    const p=planManifest(manifest(),{...base,stacking:{5:rule,6:rule}});
    expect(p.stacked).toBe(stacked);
    expect(p.review).toMatchObject({unassigned:0,pathIssues:0,pathUnverified:0});
    const boxes=p.result.loads[0].plan.placements;
    const sequence=p.unload[0].map(id=>boxes.find(b=>b.id===id)!.productId);
    expect(sequence).toEqual([...Array(6).fill(SAMPLE_PRODUCTS[0].id),...Array(6).fill(SAMPLE_PRODUCTS[1].id)]);
    boxes.forEach((b,i)=>{
      const above=boxes.filter(v=>v.x===b.x&&v.y===b.y&&v.z>b.z);
      expect(above.length*10).toBeLessThanOrEqual(topKg);
      for(const a of above){
        expect(a.productId).toEqual(b.productId);
        expect(boxes.indexOf(a)).toBeGreaterThan(i);
        expect(p.unload[0].indexOf(a.id)).toBeLessThan(p.unload[0].indexOf(b.id));
      }
    });
  });
  it("caps layers at the doorway and refuses incomplete inputs",()=>{
    const top={layers:10,topKg:100};
    const p=planManifest(manifest(),{...base,containerId:"20gp",stacking:{5:top,6:top}});
    expect(Math.max(...p.result.loads[0].plan.placements.map(b=>b.z+b.dz))).toBe(2000);
    for(const rule of [{layers:1.1,topKg:1},{layers:100,topKg:1},{layers:2,topKg:-1},{layers:2,topKg:NaN}]){
      expect(()=>planManifest(manifest(),{...base,stacking:{5:rule}})).toThrow();
    }
  });
  it("moves complete bundles into a previous container and preserves source trials",()=>{
    const container=CONTAINER_PRESETS[2];
    const input:Bundle[]=manifest().rows.map(({product},i)=>({id:i,lines:[{product,units:6}],stop:i+1,cartons:6,sets:0}));
    const loads=input.map(b=>trial([b],container,10,0,1).loads[0]);
    const combined=compactTail({loads,unplaced:[],moved:0},10);
    expect(combined.moved).toBe(6);
    expect(combined.loads).toHaveLength(1);
    expect(new Set(combined.loads[0].boxes.map(b=>b.id)).size).toBe(12);
    expect(loads.map(l=>l.boxes.length)).toEqual([6,6]);
    const incomplete=compactTail({loads:loads.slice(0,1),unplaced:input.slice(1),moved:0},10,CONTAINER_PRESETS[0]);
    expect(incomplete.loads[0].container.id).toBe("40hq");
  });
  it("flags an indivisible block too large for the floor and does not claim completion",()=>{
    const sheet=manifest(10);
    sheet.rows.forEach((r,i)=>{r.part=(i+1)+"/2";r.product.name="Kit";});
    sheet.rows[0].product.quantity=1;sheet.rows[0].pallets=1;sheet.rows[0].product.weight=100;
    sheet.rows[1].product.length=1500;
    const p=planManifest(sheet,{...base,stops:{},containerId:"20gp"});
    expect(p.overArea[0]).toMatchObject({name:"Kit",sets:10,required:16000000});
    expect(p.result.complete).toBe(false);
  });
  it("supplies every localized control and leaves user data intact",()=>{
    const {result}=planManifest(manifest(),base);
    for(const lang of ["zh","zh-TW","en","de","fr","es","pt","ja","ko","ar","ru","it","pl","nl"] as const){
      expect(fleetWords(lang).filter(Boolean)).toHaveLength(22);
      const coordinates=parseCsvRecords(fleetPositions(result,lang));
      expect(coordinates).toHaveLength(13);
      expect(coordinates.every(r=>r.length===coordinates[0].length)).toBe(true);
      expect(parseCsvRecords(fleetReport(result,lang))[0]).toHaveLength(11);
      if(lang!=="zh"&&lang!=="zh-TW"&&lang!=="ja"){
        expect(fleetReport(result,lang)).not.toMatch(/[一-龥]/);
        expect(fleetPositions(result,lang)).not.toMatch(/[一-龥]/);
      }
      expect(Object.values(jointCopy(lang)).every(v=>v?.trim())).toBe(true);
      expect(displayContainer({...CONTAINER_PRESETS[2],name:"客户柜"},lang)).toBe("客户柜");
      expect(displayExample("private","SHED-101","金属工具房主箱",lang)).toBe("金属工具房主箱");
    }
  });
});
