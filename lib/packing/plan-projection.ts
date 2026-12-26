import {hasTilt} from "./rotation-math";
import {palletLoadEnvelope} from "./unit-envelope";
import {siteExclusionBoxes} from "./site-exclusions";
import { cargoShapeProjections, type CargoProjectionView } from "./cargo-shape-geometry";
import { placedPackagingParts } from "./packaging";
import {beforeYaw,scenePart} from "./scene-pose";
import {studioLocalPointToWorld} from "./studio-rotation";
import type { OrientationCode, PackingResult, PlacedBox, PlacedPallet } from "./types";

export function projectBox(box: PlacedBox, view: CargoProjectionView) {
  if (view === "top") return { x: box.x, y: box.y, width: box.dx, height: box.dy, depth: box.z };
  if (view === "side") return { x: box.x, y: box.z, width: box.dx, height: box.dz, depth: box.y };
  return { x: box.y, y: box.z, width: box.dy, height: box.dz, depth: box.x };
}

/** Millimetre coordinates with an upward vertical axis in side/door views. */
export function shapePolygons(box: PlacedBox, view: CargoProjectionView, details: PackingResult["cargoDetails"]) {
  const p = projectBox(box, view);
  const polygons=cargoShapeProjections(box.supportOnly ? {} : details?.[box.productId] ?? {}, box.orientation as OrientationCode, view, box.orientationSigns,box);
  if(view==="top"&&!hasTilt(box)&&box.yawDeg&&box.unrotated){
    const [dx,dy]=box.unrotated;
    return polygons.map(poly=>poly.map(([x,y])=>{
      const [u,v]=studioLocalPointToWorld(box,[(x+.5)*dx,(y+.5)*dy,0]);
      return [u,v] as [number,number];
    }));
  }
  return polygons
    .map(poly => poly.map(([x, y]) => [p.x + (x + .5) * p.width, p.y + (y + .5) * p.height] as [number, number]));
}

export type ProjectionBox = PlacedBox & { displayOpacity?: number };

/** Visual packaging parts have zero mass here; accounting always uses the original pallet tare once. */
export function projectionBoxes(pallets: PlacedPallet[], cargo: PlacedBox[]): ProjectionBox[] {
  return [...pallets.filter(p=>p.measuredEnvelope).map((p):PlacedBox=>({...p,...palletLoadEnvelope(p,cargo.filter(b=>b.palletIds?.includes(p.id))),id:`measured-envelope/${p.id}`,productId:p.id,sku:p.name,name:p.name,color:"#b87522",orientation:"LWH",weight:0,layer:1,supportOnly:true,palletIds:[p.id]})),...pallets.flatMap(p => placedPackagingParts(beforeYaw(p)).map((b, i): ProjectionBox => ({ ...scenePart(p,b),
    id: `${p.id}:part:${i}`, productId: p.id, sku: p.name, name: p.name, color: p.packaging?.color ?? "#b49b79",
    orientation: "LWH", weight: 0, layer: 1, supportOnly: true, palletIds: [p.id], displayOpacity: p.packaging?.opacity,
  }))), ...cargo];
}

export function planProjection(plan: PackingResult, view: CargoProjectionView) {
  const width = Math.max(1, view === "door" ? plan.container.width - plan.clearance * 2 : plan.container.length - plan.clearance * 2);
  const height = Math.max(1, view === "top" ? plan.container.width - plan.clearance * 2 : plan.container.height - plan.clearance);
  const shapes = [...siteExclusionBoxes(plan.container,plan.clearance),...projectionBoxes(plan.pallets ?? [], plan.placements)]
    .map(box => ({ box, polygons: shapePolygons(box, view, plan.cargoDetails), depth: projectBox(box, view).depth }))
    .sort((a, b) => a.depth - b.depth);
  return { width, height, shapes };
}

export function projectionPath(polygons: [number, number][][], view: CargoProjectionView, height: number) {
  return polygons.map(poly => poly.map(([x, y], i) => `${i ? "L" : "M"}${x},${view === "top" ? y : height - y}`).join(" ") + "Z").join(" ");
}
