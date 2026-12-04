import { describe, expect, it } from "vitest";
import { pack } from "./engine";
import { CONTAINER_PRESETS } from "./presets";
import { editPlan, diagnoseMoveFailure, snapGroupTranslationDetailed } from "./plan-edit";
import { formatDimension, rulerGraduations } from "./scene-dimensions";
import { parseLoadingRules } from "./loading-rules";
import { parseViewPreferences } from "./view-preferences";
import { collidingSiteRegion, snapSiteRegionAxis, type SiteExclusion } from "./site-exclusions";
import type { PackingRequest, ProductInput } from "./types";

const container = CONTAINER_PRESETS.find(value=>value.id==="40hq")!;
const carton:ProductInput = {
  id:"qa-2box", sku:"SET-2BOX-QA", name:"Fixture", length:1000, width:500, height:340,
  quantity:48, weight:10, color:"#0f766e", stackable:true, rotationPolicy:"upright",
  maxStackLayers:0, priority:50, mustLoad:true,
};
const request:PackingRequest = { container, products:[carton], clearance:0, mode:"mixed", strategy:"maximum" };

describe("3D placement and ruler regression",()=>{
  it("offers a valid multi-layer alternative when all 48 cartons fit on the floor",()=>{
    const floor = pack({...request,loadingRules:{layout:"layers",search:"smart",cargoOrder:"auto"}});
    const layout = parseLoadingRules({layout:"compact-stacks",search:"smart",cargoOrder:"auto"});
    const stack = pack({...request,loadingRules:layout});
    expect(floor.validation.valid).toBe(true);
    expect(floor.placements.every(b=>b.layer===1)).toBe(true);
    expect(stack.validation.valid).toBe(true);
    expect(stack.metrics.loadedCount).toBe(48);
    expect(stack.placements.some(b=>b.layer>1&&b.z>0)).toBe(true);
    expect(stack.metrics.grossWeight).toBe(floor.metrics.grossWeight);
    const restricted = pack({...request,loadingRules:layout,products:[{...carton,bottomOnly:true}]});
    expect(restricted.validation.valid).toBe(true);
    expect(restricted.placements.every(b=>b.layer===1&&b.z===0)).toBe(true);
  });
  it("snaps to a nearby carton face and rejects every invalid physical commit",()=>{
    const products=[{...carton,quantity:2}];
    const plan=pack({...request,products});
    const [first,second]=plan.placements;
    const axis = "x";
    const raw = { x: second.x + second.dx - first.x + 12, y: second.y - first.y, z: 0 };
    const snap=snapGroupTranslationDetailed(plan,[first],raw,10,30);
    expect(snap.snaps).toEqual(expect.arrayContaining([expect.objectContaining({source:"box",axis})]));
    const overlap={x:second.x-first.x,y:second.y-first.y,z:second.z-first.z};
    expect(diagnoseMoveFailure(plan,products,[first.id],"selection",overlap).type).toBe("collision");
    expect(()=>editPlan(plan,products,[first.id],"selection",overlap)).toThrow();
    expect(()=>editPlan(plan,products,[first.id],"selection",{x:-13000,y:0,z:0})).toThrow();
    expect(plan.validation.valid).toBe(true);
  });
  it("keeps real subdivisions and gives unit and numerical precision separate controls",()=>{
    const span=12032;
    const close=rulerGraduations(span,1700,250);
    const far=rulerGraduations(span,200,250);
    expect(close[0].value).toBe(250);
    expect(far.length).toBeLessThan(close.length);
    expect(far.every(tick=>tick.value%250===0)).toBe(true);
    expect(close.some(tick=>!tick.major)).toBe(true);
    expect(formatDimension(12032,"cm",2)).toBe("1203.2 cm");
    expect(formatDimension(12032,"m",3)).toBe("12.032 m");
    expect(parseViewPreferences({dimensionRulerStep:250,dimensionPrecision:2,dimensionUnit:"m"}))
      .toMatchObject({dimensionRulerStep:250,dimensionPrecision:2,dimensionUnit:"m"});
    expect(parseViewPreferences({dimensionRulerStep:.125,dimensionPrecision:3}).dimensionRulerStep).toBe(.125);
    const fine=rulerGraduations(12,900,.125);
    expect(fine[0].value).toBe(.125);
    expect(fine.every(t=>Number.isInteger(t.value/.125))).toBe(true);
    expect(fine.length).toBeLessThan(181);
  });
  it("targets the nearest physically adjacent accessory face, and ignores reservations for collision", () => {
    const part: SiteExclusion = {id:"moving",name:"Accessory",kind:"obstacle",x:0,y:300,z:0,dx:100,dy:100,dz:100};
    const adjacent = {...part,id:"wall",x:637};
    const distant = {...part,id:"far",x:620,y:1000};
    const all = [distant, adjacent];
    const pos = {...part,x:519};
    const x = snapSiteRegionAxis(part,pos,"x",2000,50,all);
    expect(x).toBe(537);
    expect(snapSiteRegionAxis(part,pos,"x",2000,0,all)).toBe(519);
    expect(collidingSiteRegion({...part,x},all)).toBeUndefined();
    expect(collidingSiteRegion({...part,x:x+1},all)).toBe(adjacent);
    expect(collidingSiteRegion({...part,x:x+1},[{...adjacent,kind:"reserved"}])).toBeUndefined();
  });
});
