import { contourZones, doorLeft, uldProfile, ULD_PRESETS } from "./uld-profile";
import { transportWire } from "./uld-model";
import { availablePackingVolume, siteExclusionBoxes } from "./site-exclusions";
import { validateContainerInput } from "./engine";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { OrbitControls } from "three-stdlib";
import { TRANSPORT_PRESETS } from "./transport-library";
import { createTransportParts, DEFAULT_TRANSPARENCY, transportOpacity, transportSceneBounds } from "./transport-model";
import { projectModelPreview } from "./model-preview";
import { SceneCameraController } from "./scene-camera";
import type { CameraPresetView, CameraProjection } from "./camera-fit";

const truck = TRANSPORT_PRESETS.find(s => s.id === "truck-4.2")!;
describe("generic exterior transport geometry", () => {
  it("keeps every part outside usable cargo capacity for all presets", () => {
    for (const space of TRANSPORT_PRESETS) {
      const original = JSON.stringify(space), parts = createTransportParts(space);
      expect(parts.length).toBeGreaterThan(0);
      expect(parts.length).toBeLessThan(220);
      expect(createTransportParts(space,true).length).toBeLessThanOrEqual(parts.length);
      const cargoMin = [-space.length / 2, 0, -space.width / 2], cargoMax = [space.length / 2, space.height, space.width / 2];
      for (const p of parts) {
        expect(p.size.every(n => Number.isFinite(n) && n > 0), `${space.id}/${p.name}`).toBe(true);
        expect(p.position.every(Number.isFinite)).toBe(true);
        const overlaps = p.size.map((n,i) => Math.min(cargoMax[i],p.position[i]+n/2)-Math.max(cargoMin[i],p.position[i]-n/2));
        if (p.name==="uld-bevel") {
          // Its AABB overlaps the rectangular envelope. Every vertex must be
          // outside the inclined plane, hence so must the whole convex plate.
          const u=uldProfile(space)!;
          const left=p.position[2]<0;
          const wing=(u.width-u.base)/u.sides;
          expect(p.profile).toHaveLength(4);
          for (const [z,y] of p.profile!) {
            const fromEdge=u.width/2-(left?-1:1)*(p.position[2]+z);
            expect(fromEdge).toBeLessThanOrEqual(wing*(1-(p.position[1]+y)/495)+1e-7);
          }
          continue;
        }
        expect(overlaps.every(n => n > 1e-7), `${space.id}/${p.name} intrudes into cargo`).toBe(false);
      }
      expect(JSON.stringify(space)).toBe(original);
    }
  });
  it("distinguishes closed boxes, open-top, flat racks, flatbed trucks and reefers", () => {
    const names = (id:string) => createTransportParts(TRANSPORT_PRESETS.find(s=>s.id===id)!).map(p=>p.name);
    expect(names("20gp")).toEqual(expect.arrayContaining(["roof","rear-door","door-lock-rod","wall-rib"]));
    expect(names("20gp")).toEqual(expect.arrayContaining(["roof-rib","floor-crossmember","door-hinge"]));
    expect(createTransportParts(TRANSPORT_PRESETS.find(s=>s.id==="20gp")!,true).map(p=>p.name)).not.toContain("door-hinge");
    expect(names("20ot")).not.toContain("roof");
    expect(names("20fr")).toContain("rear-frame");
    expect(names("20fr")).not.toContain("side-wall");
    expect(names("truck-17.5")).toEqual(expect.arrayContaining(["cab","wheel","chassis"]));
    expect(names("truck-17.5")).not.toContain("side-wall");
    expect(names("20rf")).toContain("refrigeration-unit");
    expect(createTransportParts({...truck,length:NaN})).toEqual([]);
  });
  it("uses a semi-transparent default and handles slider endpoints", () => {
    expect(DEFAULT_TRANSPARENCY).toBe(65);
    expect(transportOpacity(DEFAULT_TRANSPARENCY)).toBeCloseTo(.35);
    expect(transportOpacity(0)).toBe(1);expect(transportOpacity(100)).toBe(0);
    expect(transportOpacity(-50)).toBe(1);expect(transportOpacity(150)).toBe(0);
    expect(transportOpacity(NaN)).toBeCloseTo(.35);
  });
  it("fits the complete truck, including cab and wheels, in both camera projections", () => {
    const bounds = transportSceneBounds(truck,.001,"model",0);
    expect(bounds.size[0]).toBeGreaterThan(truck.length*.001);
    expect(bounds.origin[1]).toBeLessThan(0);
    for (const projection of ["perspective","orthographic"] as CameraProjection[]) for (const view of ["perspective","top","side","door","bottom"] as CameraPresetView[]) for (const viewport of [{width:320,height:350},{width:1920,height:800}]) {
      const rig=new SceneCameraController(), camera=rig.cameras[projection], controls=new OrbitControls(camera);
      rig.update({containerSize:[truck.length*.001,truck.height*.001,truck.width*.001],sceneBounds:bounds,viewport,projection,view},controls);
      camera.updateMatrixWorld(true);
      for (const p of createTransportParts(truck)) for (const x of [-1,1]) for (const y of [-1,1]) for (const z of [-1,1]) {
        const v=new THREE.Vector3((p.position[0]+x*p.size[0]/2)*.001,(p.position[1]+y*p.size[1]/2)*.001,(p.position[2]+z*p.size[2]/2)*.001).project(camera);
        expect(Math.abs(v.x)).toBeLessThan(.86);expect(Math.abs(v.y)).toBeLessThan(.86);
        expect(v.z).toBeGreaterThan(-1);expect(v.z).toBeLessThan(1);
      }
      controls.dispose();
    }
    const wire=transportSceneBounds(truck,.001,"wireframe",0);
    expect(wire.origin).toEqual([0,0,0]);
    wire.size.forEach((n,i)=>expect(n).toBeCloseTo([4.2,2.3,2.3][i],10));
  });
  it("projects the same model geometry into finite, bounded SVG faces at opposing angles", () => {
    for (const space of TRANSPORT_PRESETS) for (const direction of [[1,.4,1],[-1,.4,-1],[.2,-1,1]] as [number,number,number][]) {
      const parts=createTransportParts(space),bounds=transportSceneBounds(space,1,"model",0);
      const {faces}=projectModelPreview(parts,bounds,direction,320,245);
      expect(faces.length).toBeGreaterThan(0);
      const partNames = new Set(parts.map(part => part.name));
      for (const face of faces) {
        expect(partNames.has(face.name)).toBe(true);
        expect(face.color).toMatch(/^#[0-9a-f]{6}$/);
        const pairs=face.points.split(" ").map(p=>p.split(",").map(Number));
        const outOfBounds = pairs.find(([x, y]) => !(x > 0 && x < 320 && y > 0 && y < 245));
        expect(outOfBounds, `${space.id}/${face.name}/${direction.join(",")}`).toBeUndefined();
      }
    }
  }, 15000);
});

describe("air and sea equipment profiles",()=>{
  it("uses inside dimensions, payload and offset opening for AKE",()=>{
    const c=ULD_PRESETS[0];
    expect([c.length,c.width,c.height,c.doorWidth,c.doorHeight,c.maxWeight]).toEqual([1390,1950,1570,1410,1500,1504]);
    expect(doorLeft(c)).toBe(5);
    expect(availablePackingVolume(c,0)).toBe(1390*1420*1570);
    expect(transportSceneBounds(c,1,"model").size).toEqual([1534,1626,2007]);
    expect(createTransportParts(c).find(p=>p.name==="uld-door")?.position[2]).toBe(-265);
    expect(validateContainerInput({...c,exclusions:undefined},0)).toBeTruthy();
    expect(uldProfile({...c,length:2007,width:1534,height:1626})).toBeUndefined();
  });
  it("keeps the rendered door and access path aligned after a custom door edit",()=>{
    const c={...ULD_PRESETS[0],id:"custom-draft",doorWidth:1000,doorHeight:1200};
    const parts=createTransportParts(c);
    expect(doorLeft(c)).toBe(210);
    expect(parts.find(p=>p.name==="uld-door")?.size).toEqual([12,1200,1000]);
    expect(parts.find(p=>p.name==="uld-header")?.position[1]).toBe(1210);
    expect(parts.filter(p=>p.name==="uld-strap").map(p=>p.size[1])).toEqual([1200,1200]);
    expect(validateContainerInput({...c,doorWidth:1421},0)).toBeTruthy();
  });
  for(const c of ULD_PRESETS) it(c.id+" uses the same contour for panels, wire and reserved zones",()=>{
    const p=uldProfile(c)!;
    expect(transportWire(c)).toHaveLength(3*(4+p.sides));
    expect(createTransportParts(c).filter(part=>part.name==="uld-bevel")).toHaveLength(p.sides);
    expect(c.maxWeight).toBe(p.gross-p.tare);
    if(!p.sides)return;
    const rise=507;
    const calibrated={...c,exclusions:contourZones(p,rise)};
    expect(validateContainerInput(calibrated,0)).toBeNull();
    expect(availablePackingVolume(calibrated,0)).toBeGreaterThan(availablePackingVolume(c,0));
    expect(transportWire(calibrated).flat().some(v=>v[1]===rise)).toBe(true);
    const zones=siteExclusionBoxes(calibrated,0);
    for (let h=0;h<rise;h++){
      const row=zones.filter(z=>z.z<=h&&h<z.z+z.dz);
      expect(row).toHaveLength(p.sides);
      for(const z of row)expect(z.dy).toBeGreaterThanOrEqual((p.width-p.base)/p.sides*(rise-h)/rise);
    }
  });
  it("separates OOG planning from roof height and retains actual open structures",()=>{
    const get=(id:string)=>TRANSPORT_PRESETS.find(c=>c.id===id)!;
    const parts=(id:string)=>createTransportParts(get(id));
    expect(get("40ot").height).toBe(2344);
    expect(get("40ot-oog")).toMatchObject({length:11552,width:2230,height:4000});
    expect(parts("40ot-oog").find(p=>p.name==="front-wall")?.size[1]).toBe(2344);
    expect(parts("40ot").some(p=>p.name==="rear-door")).toBe(true);
    expect(parts("40ht").some(p=>p.name==="removable-roof")).toBe(true);
    expect(parts("20fr").find(p=>p.name==="deck")?.size.slice(1)).toEqual([370,2438]);
    expect(parts("40fr").filter(p=>p.name==="side-rail").every(p=>p.position[1]===0)).toBe(true);
  });
});
