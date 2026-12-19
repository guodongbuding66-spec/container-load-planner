import {crateStructure} from "./crate-structure";
import {crateEvidenceKey} from "./crate-bearing";
import { describe,expect,it } from "vitest";
import {crateVisualParts,frameSceneBasis} from "./crate-frame-visual";
import {DEFAULT_PACKAGING,packagingMassCenter,packagingParts,packagingReservations,parsePackaging,placedPackagingParts} from "./packaging";
import {ENCLOSURE_PRESETS,withEnclosurePreset} from "./packaging-presets";
import type {FloorPalletConfig,PlacedPallet} from "./types";

const base:FloorPalletConfig={length:1000,width:800,height:100,weight:28,maxLoad:500,presetId:"custom",name:"Frame",maxCargoHeight:400,count:1,gap:0,layout:"auto",allowFloorCargo:false,packaging:DEFAULT_PACKAGING};
const pallet=(id:string,quarterTurns:0|1|2|3=0):PlacedPallet=>{
 const c=withEnclosurePreset(base,ENCLOSURE_PRESETS.find(p=>p.id===id)!);
 const rotate=quarterTurns%2;
 const spec=parsePackaging(c.packaging);
 return {id,name:c.name,presetId:c.presetId,x:23,y:41,z:16,dx:rotate?c.width:c.length,dy:rotate?c.length:c.width,dz:c.height,quarterTurns,orientation:rotate?"WLH":"LWH",weight:c.weight,maxLoad:c.maxLoad,enclosureHeight:c.height+c.maxCargoHeight!+(spec.lid?spec.lidThickness??spec.wallThickness:0),packaging:spec};
};
describe("physical bounds remain separate from detailed wooden rendering",()=>{
  for(const [name,count] of [["frame-diagonal",4],["slatted-cross",8]] as const)for(const turn of [0,1,2,3] as const){
    it(`${name} ${turn*90} degrees: bounded braces, untouched tare and reservation`,()=>{
      const p=pallet(name,turn), legacy={...p,packaging:{...p.packaging!,frameBracing:undefined}};
      expect(placedPackagingParts(p)).toEqual(placedPackagingParts(legacy));
      expect(packagingReservations(p)).toEqual(packagingReservations(legacy));
      expect(packagingMassCenter(p)).toEqual(packagingMassCenter(legacy));
      expect(crateVisualParts(p,false)).toEqual(placedPackagingParts(p));
      const layers=crateVisualParts(p),extras=layers.filter(b=>b.detailKind);
      expect(extras.filter(b=>b.detailKind==="brace")).toHaveLength(count);
      expect(extras.filter(b=>b.detailKind==="joint")).toHaveLength(count*2);
      expect(extras.filter(b=>b.detailKind==="fastener")).toHaveLength(8);
      const t=p.packaging!.wallThickness;
      for(const b of extras){
        const basis=frameSceneBasis(b.visualAxes!);
        const coords=[-1,1].flatMap(i=>[-1,1].flatMap(j=>[-1,1].map(k=>{
          const center=[b.x+b.dx/2-p.x,b.z+b.dz/2-p.z,b.y+b.dy/2-p.y];
          const v=[i,j,k].map((s,n)=>s*b.visualSize![n]/2);
          const [x,z,y]=center.map((c,d)=>c+basis.reduce((s,a,n)=>s+a[d]*v[n],0));
          return {x,y,z};
        })));
        expect(coords.every(c=>c.x>=-1e-8&&c.y>=-1e-8&&c.x<=p.dx+1e-8&&c.y<=p.dy+1e-8&&c.z>=p.dz-1e-8&&c.z<=p.dz+400+1e-8)).toBe(true);
        expect(coords.every(c=>c.x<=t+1e-8)||coords.every(c=>c.x>=p.dx-t-1e-8)||coords.every(c=>c.y<=t+1e-8)||coords.every(c=>c.y>=p.dy-t-1e-8)).toBe(true);
      }
    });
  }
  it("keeps rails on the correct face when a board has a square plan footprint",()=>{
    const p={...pallet("frame-diagonal"),dx:300,dy:500,enclosureHeight:700,packaging:{...pallet("frame-diagonal").packaging!,wallThickness:100}};
    const rails=crateVisualParts(p).filter(b=>b.kind==="wall"&&!b.detailKind&&b.bearingRole!=="post");
    expect(rails.filter(b=>b.dx===100&&b.dy===42)).toHaveLength(4);
    expect(rails.filter(b=>b.dx===42&&b.dy===300)).toHaveLength(4);
  });
  it("ties placed bearing height to the independently set lid and distinguishes legacy evidence",()=>{
    const c:FloorPalletConfig={...base,packaging:{...DEFAULT_PACKAGING,base:"corner-feet",enclosure:"slatted",wallThickness:40,lidThickness:18}};
    for(const orientation of ["LWH","WLH"] as const){
      const top=crateStructure(c,{orientation,x:125,y:230,z:55});
      expect(top.complete).toBe(true);expect(top.paths.map(x=>x.topZ)).toEqual([573,573,573,573]);
    }
    expect(JSON.parse(crateEvidenceKey(c)).lidGeometryRevision).toBe(2);
  });
  it("does not add details to old styles or impossibly short bays",()=>{
    const p=pallet("frame");expect(crateVisualParts(p)).toEqual(placedPackagingParts(p));
    const s={...pallet("frame-diagonal"),enclosureHeight:128};expect(crateVisualParts(s).some(b=>b.detailKind)).toBe(false);
    expect(()=>parsePackaging({...DEFAULT_PACKAGING,frameBracing:"cross"})).toThrow();
    expect(packagingParts(1000,800,100,DEFAULT_PACKAGING)).toHaveLength(20);
  });
});
