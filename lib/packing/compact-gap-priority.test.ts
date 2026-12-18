import {expect,it} from "vitest";
import {preferTighterCargoBlock,closeLongitudinalCargoGaps} from "./compact-gap-priority";
import {improvesGapReport} from "./row-shifts";
import type {PlacedBox} from "./types";
import {hasBlockingInternalCargoGap,scanTransportGaps} from "./transport-gaps";
const container={length:1200,width:300,loadingAccess:"rear" as const};
const row=(xs:number[])=>xs.map((x,i)=>({x,y:0,z:0,dx:250,dy:300,dz:300,id:String(i),sku:"A"}));
it("flags three 60 mm voids on one path even though no individual void reaches the threshold",()=>{
 const b=row([0,310,620,930]),g=scanTransportGaps(b,{...container,length:1180},0);
 expect(g).toMatchObject({largestInternalMm:60,maxCumulativeMm:180,complete:true});
 expect(hasBlockingInternalCargoGap(g)).toBe(true);
});
it("prioritizes closing internal breaks and refuses to worsen full-face wall or end exposure",()=>{
 const before=scanTransportGaps(row([0,300,600,900]),container,0);
 const sample={...before,largestInternalMm:300,maxCumulativeMm:360,largestClearTravelMm:300,floorEndMm:200,broadEndMm:200,longEndAreaMm2:0};
 const tighter={...sample,largestInternalMm:100,maxCumulativeMm:130,largestClearTravelMm:100};
 expect(preferTighterCargoBlock(sample,tighter)).toBe(true);
 expect(preferTighterCargoBlock(sample,{...tighter,broadEndMm:240})).toBe(false);
 expect(preferTighterCargoBlock(sample,{...tighter,complete:false})).toBe(false);
 expect(preferTighterCargoBlock(tighter,{...tighter,maxCumulativeMm:160})).toBe(false);
});

it("physically closes a 350 mm transverse-spanning middle break without moving it to the door",()=>{
 const container={id:"fixture",name:"Fixture",length:2100,width:300,height:600,doorWidth:300,doorHeight:600,maxWeight:100};
 const placements=row([50,650,900]).map(b=>({...b,productId:"A",name:"Carton A",weight:10,orientation:"LWH",rotationPolicy:"fixed",color:"#334455",layer:1,volume:1})) as PlacedBox[];
 const before=scanTransportGaps(placements,container,0);
 const [next]=closeLongitudinalCargoGaps({placements,container,clearance:0});expect(next).toBeDefined();
 expect(next.map(p=>[p.id,p.y,p.z,p.dx,p.dy,p.dz])).toEqual(placements.map(p=>[p.id,p.y,p.z,p.dx,p.dy,p.dz]));
 expect(next.map(p=>p.x)).toEqual([400,650,900]);expect(placements.map(p=>p.x)).toEqual([50,650,900]);
 const after=scanTransportGaps(next,container,0);
 expect(before.largestInternalMm).toBe(350);expect(after.largestInternalMm).toBe(0);
 expect(after.broadEndMm).toBe(before.broadEndMm);
 expect(closeLongitudinalCargoGaps({placements:placements.map((p,i)=>i===0?{...p,locked:true}:p),container,clearance:0})).toEqual([]);
});


it.each(["openPatchSideMm","openPatchEndMm"] as const)("does not trade a reduced internal void for an increased %s",key=>{
 const report=scanTransportGaps(row([0,300,600,900]),container,0);
 const before={...report,largestInternalMm:300,maxCumulativeMm:360,largestClearTravelMm:300,openPatchSideMm:0,openPatchEndMm:0};
 const improvement={...before,largestInternalMm:100,maxCumulativeMm:120,largestClearTravelMm:100};
 const movedVoid={...improvement,[key]:600};
 expect(preferTighterCargoBlock(before,improvement)).toBe(true);
 expect(improvesGapReport(before,improvement)).toBe(true);
 expect(preferTighterCargoBlock(before,movedVoid)).toBe(false);
 expect(improvesGapReport(before,movedVoid)).toBe(false);
});
