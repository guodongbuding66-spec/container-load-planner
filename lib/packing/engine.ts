import {
  ENGINE_VERSION,
  fixedPlanSupportGeometry,
  type Orientation,
  type EffectiveContainer,
  EPS,
  MAX_VISIBLE_PLACEMENTS,
  PRACTICAL_SUPPORT_RATIO,
  recommendedPracticalTarget,
  practicalTarget,
  assertValidRequest,
  positive,
  rotationPolicy,
  maxStackLayers,
  effectiveContainer,
  getOrientations,
  getPracticalOrientations,
  canPassDoor,
  supportLevelKey,
  supportDetails,
  indexSupport,
  orderForLoading,
  calculateCenterOfGravity,
  validatePacking,
  buildSummaries,
  buildSetSummaries,
  calculateExecutionComplexity,
  combineStrategyResults,
  rebuildPlacementLayers,
  restorePackingSnapshot,
} from "./engine-core";
export {
  ENGINE_VERSION,
  MAX_VISIBLE_PLACEMENTS,
  DEFAULT_PRACTICAL_TARGET,
  PRACTICAL_TARGET_BY_CONTAINER,
  recommendedPracticalTarget,
  validateContainerInput,
  assertValidRequest,
  calculateReverseCounts,
  getOrientations,
  getPracticalOrientations,
  validatePacking,
  combineStrategyResults,
  retainOtherStrategy,
  rebuildPlacementLayers,
  revisePackingResult,
  restorePackingSnapshot,
} from "./engine-core";
import { SpatialIndex } from "./spatial-index";
import { payloadCapacity, payloadExceeds, payloadMass, scaledPayloadMasses } from "./payload-capacity";
import { doorLeft, uldProfile } from "./uld-profile";
import { orderDelivery } from "./order-lines";
import { palletDeckSupportGeometry } from "./deck-support";
import { accessorySupportGeometry, hasAccessorySupports } from "./accessory-support";
import { accessoryMassTerms, accessoryMassBoxes } from "./container-accessories";
import { hasLongSupportLimits } from "./long-support";
import { siteExclusionBoxes, availablePackingVolume } from "./site-exclusions";
import { packagingReservedVolume } from "./packaging";
import { shapeDetails, cargoShapeOf, isRectilinearShape } from "./cargo-shape";
import { cargoBodyParts, bodyContactArea, bodyVolumeRatio, bodiesOverlap, orientationAxes } from "./cargo-body";
import { modelRestError } from "./model-body";
import { buildSolidModel } from "./solid-model";
import { envelopeMetrics } from "./solid-utilization";
import { parseAccessConfig } from "./maneuver";
import { arrangeFloorPallets, palletAnchors, palletSupportProducts, assignPalletReferences, palletCargoCeiling, supportingPalletIds } from "./floor-pallets";
import { requiredSupport, applyTypeSupport } from "./loading-rules";
import { executionAudit } from "./execution";
import { improveFreshRows } from "./row-shifts";
import { compactOrderCandidates } from "./compact-order";
import { closeLongitudinalCargoGaps } from "./compact-gap-priority";
import { scanTransportGaps, addCartonRearHeightProfile, hasBlockingWallVoid, hasBlockingInternalCargoGap, TRANSPORT_GAP_REVIEW_MM } from "./transport-gaps";
import { continuousCartonRows } from "./continuous-carton-rows";
import { searchDualShoulder } from "./dual-shoulder-search";
import { bearingErrors, bearingLimit, bearingLoads, hasBearingRules, bearingStatus, contactArea } from "./bearing";
import { hardCuboidVolumeBound } from "./unloaded-volume-bound";
import { nestedDeltaHeight, isPermittedNestedPair, findDirectNestedParent } from "./nesting";
import { solveOptimal2DLayer, solveOptimal3DMixedOrientation } from "./layer-2d-optimal";
import { solveExactMultiSku2D } from "./multi-sku-exact-2d";
import { solveMultiSkuBlockPacking } from "./multi-sku-block-solver";
import { reviewVehicleEngineering } from "./vehicle-engineering";
import type { ContainerSpec, OrientationCode, PackingRequest, PackingResult, PackingStrategy, PlacedBox, PlacedPallet, ProductInput } from "./types";
import { collectSetGroups, normalizedSetCode as setCode, normalizedUnitsPerSet as unitsPerSet, retainsLoadedRows, selectProductsForMode } from "./set-utils";
import { estimateQuoteLoading } from "./quote-estimator";
import { roundedCartonVolumeCbm } from "./volume";


type Point = { x: number; y: number; z: number; envelope?: boolean };

function packingStrategy(request: PackingRequest): PackingStrategy {
  return request.strategy === "practical" ? "practical" : "maximum";
}

function mustLoad(product: ProductInput) {
  return product.mustLoad !== false;
}

function compareRequired(a: ProductInput, b: ProductInput) {
  return Number(mustLoad(b)) - Number(mustLoad(a));
}

/** Necessary first-item checks only; passing does not prove that an order can be packed. */
export function inspectCargoFit(product: ProductInput, container: ContainerSpec, clearance = 0, strategy: PackingStrategy = "maximum") {
  const effective = effectiveContainer(container, clearance);
  const allowed = strategy === "practical" ? getPracticalOrientations(product) : getOrientations(product);
  const inside = allowed.filter(o => o.dx <= effective.length + EPS && o.dy <= effective.width + EPS && o.dz <= effective.height + EPS);
  const through = allowed.filter(o => canPassDoor(o, effective));
  const fitting = inside.filter(o => canPassDoor(o, effective));
  const reasons: string[] = [];
  if (!inside.length) reasons.push("当前允许朝向的外接尺寸均超出柜内净空，请核对尺寸单位或更换装载空间。");
  if (!through.length) reasons.push("当前允许朝向均无法通过门洞，请核对尺寸单位、朝向或门洞尺寸。");
  if (inside.length && through.length && !fitting.length) reasons.push("没有同一个允许朝向同时满足柜内净空和门洞尺寸。");
  if (fitting.length && product.solidModel) {
    const boxes = fitting.map(o => makePlacement(product, 0, {x:0,y:0,z:0}, o));
    const rest = boxes.filter(b => !modelRestError(b, product));
    if (!rest.length) reasons.push("适配柜体的朝向均缺少有效平底、允许受托面或防滚固定；请添加真实底座／支架并确认防滚，或调整允许受托面和朝向。");
    else if (!rest.some(b => supportDetails(b, new Map(), new Map([[product.id, product]])).ratio + EPS >= requiredSupport(product, strategy))) reasons.push("适配柜体的底面无法稳定支撑货物重心，请调整部件位置、配重或支架。");
  }
  if(hasLongSupportLimits(product)&&fitting.length&&fitting.every(o=>supportDetails(makePlacement(product,0,{x:0,y:0,z:0},o),new Map(),new Map([[product.id,product]])).longSupportError))reasons.push("当前适配的允许朝向均不能使指定原始底面 H− 朝下 / No fitting allowed orientation keeps the specified H− bottom face down");
  if (product.weight > container.maxWeight) reasons.push("单件毛重超过装载空间最大载重，请核对重量单位或更换装载空间。");
  return { effective, reasons };
}

function overlaps(a: Pick<PlacedBox, "x" | "y" | "z" | "dx" | "dy" | "dz">, b: Pick<PlacedBox, "x" | "y" | "z" | "dx" | "dy" | "dz">) {
  return !(
    a.x + a.dx <= b.x + EPS ||
    b.x + b.dx <= a.x + EPS ||
    a.y + a.dy <= b.y + EPS ||
    b.y + b.dy <= a.y + EPS ||
    a.z + a.dz <= b.z + EPS ||
    b.z + b.dz <= a.z + EPS
  );
}

function isInside(point: Point, box: Pick<PlacedBox,"x"|"y"|"z"|"dx"|"dy"|"dz">) {
  return (
    point.x >= box.x - EPS &&
    point.x < box.x + box.dx - EPS &&
    point.y >= box.y - EPS &&
    point.y < box.y + box.dy - EPS &&
    point.z >= box.z - EPS &&
    point.z < box.z + box.dz - EPS
  );
}

function modelCandidatePoints(b:PlacedBox,p:ProductInput):Point[]{
  if(!p.solidModel)return [];
  const built=buildSolidModel(p.solidModel),gap=p.protectionGap??0,points:Point[]=[],axis=orientationAxes(b.orientation as OrientationCode,b.orientationSigns);
  for(const cell of built.display.slice(0,80))for(const v of cell.vertices.slice(0,48)){
    const world=axis.map(a=>a.negative?1-v[a.original]:v[a.original]);
    points.push({x:b.x+world[0]*b.dx+gap,y:b.y+world[1]*b.dy+gap,z:b.z});
  }
  const root=p.solidModel.parts[0];
  if(["cylinder","tube","polygon"].includes(root.kind)&&b.orientation[2]===root.axis){
    const extra=gap+2*built.error;
    points.push({x:b.x+b.dx*.5,y:b.y+b.dy*Math.sqrt(3)/2+extra,z:b.z},{x:b.x+b.dx*Math.sqrt(3)/2+extra,y:b.y+b.dy*.5,z:b.z});
  }
  return points.filter(p=>p.x>=0&&p.y>=0);
}

function preferredPracticalOrientation(product: ProductInput, container: EffectiveContainer) {
  let best: { orientation: Orientation; count: number } | undefined;
  for (const orientation of getPracticalOrientations(product)) {
    if (!canPassDoor(orientation, container)) continue;
    const nx = Math.floor(container.length / orientation.dx);
    const ny = Math.floor(container.width / orientation.dy);
    const physicalLayers = Math.floor(container.height / orientation.dz);
    const configuredLayers = maxStackLayers(product);
    const nz = product.bottomOnly || product.stackable === false
      ? Math.min(1, physicalLayers)
      : configuredLayers > 0
        ? Math.min(physicalLayers, configuredLayers)
        : physicalLayers;
    const count = nx * ny * nz;
    if (!best || count > best.count) best = { orientation, count };
  }
  return best?.orientation;
}

function orientationsForStrategy(product: ProductInput, container: EffectiveContainer, strategy: PackingStrategy) {
  if (strategy === "maximum") return getOrientations(product).filter((orientation) => canPassDoor(orientation, container));
  return getPracticalOrientations(product).filter((orientation) => canPassDoor(orientation, container));
}

function makePlacement(product: ProductInput, index: number, point: Point, orientation: Orientation, layer = 1): PlacedBox {
  return {
    id: `${product.id}-${index}`,
    productId: product.id,
    sku: product.sku,
    name: product.name,
    color: product.color,
    x: point.x,
    y: point.y,
    z: point.z,
    dx: orientation.dx,
    dy: orientation.dy,
    dz: orientation.dz,
    weight: product.weight,
    orientation: orientation.label,
    layer,
  };
}

type ZoneSlabOption = {
  orientation: Orientation;
  length: number;
  across: number;
  layers: number;
  capacity: number;
};

type ZoneSlabPlan = {
  option: ZoneSlabOption;
  quantity: number;
};

function zoneSlabOptions(
  product: ProductInput,
  container: EffectiveContainer,
  strategy: PackingStrategy,
) {
  const orientations = strategy === "practical" ? getPracticalOrientations(product) : getOrientations(product);
  return orientations.flatMap((orientation): ZoneSlabOption[] => {
    if (!canPassDoor(orientation, container)) return [];
    const across = Math.floor(container.width / orientation.dy);
    const physicalLayers = Math.floor(container.height / orientation.dz);
    const configuredLayers = maxStackLayers(product);
    const layers = product.bottomOnly || product.stackable === false
      ? Math.min(1, physicalLayers)
      : configuredLayers > 0
        ? Math.min(physicalLayers, configuredLayers)
        : physicalLayers;
    const capacity = across * layers;
    return capacity > 0 && orientation.dx <= container.length + EPS
      ? [{ orientation, length: orientation.dx, across, layers, capacity }]
      : [];
  });
}

/**
 * Unbounded dynamic programming over longitudinal slabs. Unlike the practical
 * fixed-grid solver, the theoretical solver may change orientation between
 * slabs and choose the shortest combination that carries the requested count.
 */
function minimumSlabPlan(
  product: ProductInput,
  container: EffectiveContainer,
  quantity: number,
  strategy: PackingStrategy,
): ZoneSlabPlan[] | null {
  if (quantity <= 0) return [];
  const options = zoneSlabOptions(product, container, strategy);
  if (!options.length) return null;

  const distance = new Float64Array(quantity + 1);
  distance.fill(Number.POSITIVE_INFINITY);
  distance[0] = 0;
  const previousQuantity = new Int32Array(quantity + 1);
  const previousOption = new Int16Array(quantity + 1);
  previousQuantity.fill(-1);
  previousOption.fill(-1);

  for (let loaded = 0; loaded < quantity; loaded += 1) {
    if (!Number.isFinite(distance[loaded])) continue;
    for (let optionIndex = 0; optionIndex < options.length; optionIndex += 1) {
      const option = options[optionIndex];
      const next = Math.min(quantity, loaded + option.capacity);
      const candidateLength = distance[loaded] + option.length;
      const currentOption = previousOption[next] >= 0 ? options[previousOption[next]] : undefined;
      const winsTie = Math.abs(candidateLength - distance[next]) <= EPS && (
        !currentOption ||
        option.capacity > currentOption.capacity ||
        (option.capacity === currentOption.capacity && option.orientation.label < currentOption.orientation.label)
      );
      if (candidateLength < distance[next] - EPS || winsTie) {
        distance[next] = candidateLength;
        previousQuantity[next] = loaded;
        previousOption[next] = optionIndex;
      }
    }
  }
  if (!Number.isFinite(distance[quantity])) return null;

  const reversed: ZoneSlabOption[] = [];
  let cursor = quantity;
  while (cursor > 0) {
    const optionIndex = previousOption[cursor];
    const previous = previousQuantity[cursor];
    if (optionIndex < 0 || previous < 0 || previous >= cursor) return null;
    reversed.push(options[optionIndex]);
    cursor = previous;
  }
  reversed.reverse();

  let remaining = quantity;
  return reversed.map((option) => {
    const placed = Math.min(option.capacity, remaining);
    remaining -= placed;
    return { option, quantity: placed };
  });
}

function slabPlanLength(plan: ZoneSlabPlan[] | null) {
  return plan ? plan.reduce((sum, slab) => sum + slab.option.length, 0) : Number.POSITIVE_INFINITY;
}

function maximumMultiplierBySlabDp(
  products: ProductInput[],
  container: EffectiveContainer,
  upperBound: number,
  strategy: PackingStrategy,
) {
  let low = 0;
  let high = Math.max(0, Math.floor(upperBound));
  while (low < high) {
    const candidate = Math.ceil((low + high) / 2);
    const requiredLength = products.reduce((sum, product) => {
      const plan = minimumSlabPlan(product, container, candidate * unitsPerSet(product), strategy);
      return sum + slabPlanLength(plan);
    }, 0);
    if (requiredLength <= container.length + EPS) low = candidate;
    else high = candidate - 1;
  }
  return low;
}

function buildSlabZonedPlan(
  request: PackingRequest,
  container: EffectiveContainer,
  products: ProductInput[],
  multiplier: number,
  strategy: PackingStrategy,
) {
  if (multiplier <= 0) return null;
  const zones = products.map((product) => ({
    product,
    plan: minimumSlabPlan(product, container, multiplier * unitsPerSet(product), strategy),
  }));
  if (zones.some((zone) => !zone.plan)) return null;
  zones.sort((a, b) => slabPlanLength(b.plan) - slabPlanLength(a.plan) || a.product.sku.localeCompare(b.product.sku));
  if (zones.reduce((sum, zone) => sum + slabPlanLength(zone.plan), 0) > container.length + EPS) return null;

  const placements: PlacedBox[] = [];
  let xOffset = 0;
  for (const zone of zones) {
    for (const slab of zone.plan!) {
      let remaining = slab.quantity;
      for (let layer = 0; layer < slab.option.layers && remaining > 0; layer += 1) {
        for (let across = 0; across < slab.option.across && remaining > 0; across += 1) {
          placements.push(makePlacement(
            zone.product,
            placements.length,
            {
              x: xOffset,
              y: across * slab.option.orientation.dy,
              z: layer * slab.option.orientation.dz,
            },
            slab.option.orientation,
            layer + 1,
          ));
          remaining -= 1;
        }
      }
      if (remaining > 0) return null;
      xOffset += slab.option.length;
    }
  }

  if (products.some((product) => setCode(product))) assignSetTrace(placements, products);
  const ordered = orderForLoading(placements);
  return validatePacking(ordered, request.container, request.clearance, products, strategy, request.mode).valid ? ordered : null;
}

type LayerPattern = {
  product: ProductInput;
  orientation: Orientation;
  nx: number;
  ny: number;
  capacity: number;
  coverageLength: number;
  coverageWidth: number;
  fullLayers: number;
  remainder: number;
};

function assignSetTrace(placements: PlacedBox[], products: ProductInput[]) {
  const code = setCode(products[0]);
  if (!code) return;
  let itemOffset = 0;
  for (const product of products) {
    const units = unitsPerSet(product);
    const productPlacements = placements.filter((box) => box.productId === product.id);
    productPlacements.forEach((box, index) => {
      box.setCode = code;
      box.setNumber = Math.floor(index / units) + 1;
      box.setItemNumber = itemOffset + (index % units) + 1;
    });
    itemOffset += units;
  }
}

/** Build identities for a fresh full-quantity carton trial only. Coordinates
 * are placeholders until the caller lays out and validates every carton. */
export function requestedUprightCartons(products:ProductInput[],limit:number):PlacedBox[]|undefined {
  let count=0;
  for(const product of products){
    if(product.autoQuantity||!Number.isSafeInteger(product.quantity)||product.quantity<0)return;
    count+=product.quantity;
    if(count>limit)return;
  }
  const boxes:PlacedBox[]=[];
  for(const product of products){
    if(!product.quantity)continue;
    const face=getPracticalOrientations(product).find(o=>o.label==="LWH");
    if(!face)return;
    for(let i=0;i<product.quantity;i++)boxes.push(makePlacement(product,boxes.length,{x:0,y:0,z:0},face));
  }
  for(const group of collectSetGroups(products).values()){
    const n=group[0].quantity/unitsPerSet(group[0]);
    if(!Number.isSafeInteger(n)||group.some(p=>p.quantity!==n*unitsPerSet(p)))return;
    assignSetTrace(boxes,group);
  }
  return boxes;
}

/**
 * Worker-friendly multi-carton layout: every SKU gets one contiguous
 * longitudinal zone and one fixed orientation. Cartons are filled floor-up in
 * that zone, so the loading crew never needs to alternate SKUs inside a row or
 * rely on another carton type for support.
 */
function buildPracticalZonedSet(
  request: PackingRequest,
  container: EffectiveContainer,
  products: ProductInput[],
  targetSets: number,
) {
  if (targetSets <= 0) return null;
  const zones: Array<{
    product: ProductInput;
    orientation: Orientation;
    nx: number;
    ny: number;
    nz: number;
    quantity: number;
    length: number;
  }> = [];

  for (const product of products) {
    const quantity = targetSets * unitsPerSet(product);
    let best: (typeof zones)[number] | undefined;
    for (const orientation of getPracticalOrientations(product)) {
      if (!canPassDoor(orientation, container)) continue;
      const ny = Math.floor(container.width / orientation.dy);
      const physicalLayers = Math.floor(container.height / orientation.dz);
      const configuredLayers = maxStackLayers(product);
      const nz = product.bottomOnly || product.stackable === false
        ? Math.min(1, physicalLayers)
        : configuredLayers > 0
          ? Math.min(physicalLayers, configuredLayers)
          : physicalLayers;
      const cartonsPerLengthStep = ny * nz;
      if (cartonsPerLengthStep <= 0) continue;
      const nx = Math.ceil(quantity / cartonsPerLengthStep);
      const length = nx * orientation.dx;
      if (length > container.length + EPS) continue;
      const candidate = { product, orientation, nx, ny, nz, quantity, length };
      if (
        !best ||
        candidate.length < best.length - EPS ||
        (Math.abs(candidate.length - best.length) <= EPS && candidate.nx < best.nx) ||
        (Math.abs(candidate.length - best.length) <= EPS && candidate.nx === best.nx && candidate.orientation.label < best.orientation.label)
      ) {
        best = candidate;
      }
    }
    if (!best) return null;
    zones.push(best);
  }

  // Put longer zones at the nose. This gives the crew a small number of large,
  // visually obvious blocks and leaves any unused length next to the doors.
  zones.sort((a, b) => b.length - a.length || a.product.sku.localeCompare(b.product.sku));
  if (zones.reduce((sum, zone) => sum + zone.length, 0) > container.length + EPS) return null;

  const placements: PlacedBox[] = [];
  let xOffset = 0;
  for (const zone of zones) {
    let remaining = zone.quantity;
    for (let z = 0; z < zone.nz && remaining > 0; z += 1) {
      for (let x = 0; x < zone.nx && remaining > 0; x += 1) {
        for (let y = 0; y < zone.ny && remaining > 0; y += 1) {
          placements.push(makePlacement(
            zone.product,
            placements.length,
            {
              x: xOffset + x * zone.orientation.dx,
              y: y * zone.orientation.dy,
              z: z * zone.orientation.dz,
            },
            zone.orientation,
            z + 1,
          ));
          remaining -= 1;
        }
      }
    }
    if (remaining > 0) return null;
    xOffset += zone.length;
  }

  const expectedCartons = products.reduce((sum, product) => sum + targetSets * unitsPerSet(product), 0);
  if (placements.length !== expectedCartons) return null;
  assignSetTrace(placements, products);
  const ordered = orderForLoading(placements);
  return validatePacking(ordered, request.container, request.clearance, products, "practical", request.mode).valid ? ordered : null;
}

function buildPracticalLayeredSet(
  request: PackingRequest,
  container: EffectiveContainer,
  products: ProductInput[],
  targetSets: number,
) {
  if (targetSets <= 0 || products.some((product) => product.bottomOnly || product.stackable === false)) return null;
  const patterns: LayerPattern[] = [];
  for (const product of products) {
    const orientation = preferredPracticalOrientation(product, container);
    if (!orientation) return null;
    const nx = Math.floor(container.length / orientation.dx);
    const ny = Math.floor(container.width / orientation.dy);
    const capacity = nx * ny;
    if (capacity <= 0) return null;
    const quantity = targetSets * unitsPerSet(product);
    patterns.push({
      product,
      orientation,
      nx,
      ny,
      capacity,
      coverageLength: nx * orientation.dx,
      coverageWidth: ny * orientation.dy,
      fullLayers: Math.floor(quantity / capacity),
      remainder: quantity % capacity,
    });
  }

  // A wider continuous footprint goes below a narrower one, so each successive
  // full layer remains fully supported without dunnage or suspended corners.
  const orderedPatterns = [...patterns].sort(
    (a, b) => b.coverageLength * b.coverageWidth - a.coverageLength * a.coverageWidth || b.orientation.dz - a.orientation.dz,
  );
  const placements: PlacedBox[] = [];
  let z = 0;
  let layer = 1;

  for (const pattern of orderedPatterns) {
    for (let layerIndex = 0; layerIndex < pattern.fullLayers; layerIndex += 1) {
      if (z + pattern.orientation.dz > container.height + EPS) return null;
      if (maxStackLayers(pattern.product) > 0 && layer > maxStackLayers(pattern.product)) return null;
      for (let y = 0; y < pattern.ny; y += 1) {
        for (let x = 0; x < pattern.nx; x += 1) {
          placements.push(makePlacement(
            pattern.product,
            placements.length,
            { x: x * pattern.orientation.dx, y: y * pattern.orientation.dy, z },
            pattern.orientation,
            layer,
          ));
        }
      }
      z += pattern.orientation.dz;
      layer += 1;
    }
  }

  const remainderItems = orderedPatterns.flatMap((pattern) =>
    Array.from({ length: pattern.remainder }, () => pattern),
  ).sort((a, b) => b.orientation.dx * b.orientation.dy - a.orientation.dx * a.orientation.dy);
  const expectedCartons = products.reduce((sum, product) => sum + targetSets * unitsPerSet(product), 0);
  const finalize = (remainderPlacements: PlacedBox[]) => {
    const candidate = [...placements, ...remainderPlacements];
    if (candidate.length !== expectedCartons) return null;
    assignSetTrace(candidate, products);
    const ordered = orderForLoading(candidate);
    return validatePacking(ordered, request.container, request.clearance, products, "practical", request.mode).valid
      ? ordered
      : null;
  };
  if (!remainderItems.length) return finalize([]);

  const supportLength = orderedPatterns.some((pattern) => pattern.fullLayers > 0)
    ? orderedPatterns.filter((pattern) => pattern.fullLayers > 0).at(-1)!.coverageLength
    : container.length;
  const supportWidth = orderedPatterns.some((pattern) => pattern.fullLayers > 0)
    ? orderedPatterns.filter((pattern) => pattern.fullLayers > 0).at(-1)!.coverageWidth
    : container.width;

  // First try the most compact option: mix every remainder on one level.
  const combinedRemainder: PlacedBox[] = [];
  let combinedFits = true;
  let points: Array<{ x: number; y: number }> = [{ x: 0, y: 0 }];
  for (const pattern of remainderItems) {
    if (z + pattern.orientation.dz > container.height + EPS ||
      (maxStackLayers(pattern.product) > 0 && layer > maxStackLayers(pattern.product))) {
      combinedFits = false;
      break;
    }
    const point = [...points]
      .sort((a, b) => a.y - b.y || a.x - b.x)
      .find((candidate) => {
        if (candidate.x + pattern.orientation.dx > supportLength + EPS || candidate.y + pattern.orientation.dy > supportWidth + EPS) return false;
        const candidateBox = makePlacement(pattern.product, -1, { ...candidate, z }, pattern.orientation, layer);
        return combinedRemainder.every((box) => !overlaps(candidateBox, box));
      });
    if (!point) {
      combinedFits = false;
      break;
    }
    const placed = makePlacement(
      pattern.product,
      placements.length + combinedRemainder.length,
      { ...point, z },
      pattern.orientation,
      layer,
    );
    combinedRemainder.push(placed);
    points = [
      ...points.filter((candidate) => !(candidate.x >= placed.x - EPS && candidate.x < placed.x + placed.dx - EPS && candidate.y >= placed.y - EPS && candidate.y < placed.y + placed.dy - EPS)),
      { x: placed.x + placed.dx, y: placed.y },
      { x: placed.x, y: placed.y + placed.dy },
    ].filter((candidate) => candidate.x < supportLength - EPS && candidate.y < supportWidth - EPS);
  }
  if (combinedFits) {
    const combined = finalize(combinedRemainder);
    if (combined) return combined;
  }

  // A shared tail layer can fail even when there is spare height. Keep each
  // SKU remainder in a dense, rectangular level, largest footprint first.
  // The normal practical validator still rejects any incomplete support,
  // overlap, boundary, layer-limit or door violation.
  const separateRemainder: PlacedBox[] = [];
  let separateZ = z;
  let separateLayer = layer;
  const remainderPatterns = orderedPatterns
    .filter((pattern) => pattern.remainder > 0)
    .sort((a, b) =>
      b.remainder * b.orientation.dx * b.orientation.dy - a.remainder * a.orientation.dx * a.orientation.dy ||
      b.coverageLength * b.coverageWidth - a.coverageLength * a.coverageWidth,
    );
  for (const pattern of remainderPatterns) {
    if (separateZ + pattern.orientation.dz > container.height + EPS) return null;
    if (maxStackLayers(pattern.product) > 0 && separateLayer > maxStackLayers(pattern.product)) return null;
    for (let index = 0; index < pattern.remainder; index += 1) {
      separateRemainder.push(makePlacement(
        pattern.product,
        placements.length + separateRemainder.length,
        {
          x: (index % pattern.nx) * pattern.orientation.dx,
          y: Math.floor(index / pattern.nx) * pattern.orientation.dy,
          z: separateZ,
        },
        pattern.orientation,
        separateLayer,
      ));
    }
    separateZ += pattern.orientation.dz;
    separateLayer += 1;
  }
  return finalize(separateRemainder);
}

function packSingleSet(
  request: PackingRequest,
  container: EffectiveContainer,
  products: ProductInput[],
  fieldPracticalSetLimit?: number,
) {
  const cartonsPerSet = products.reduce((sum, product) => sum + unitsPerSet(product), 0);
  const setVolume = products.reduce(
    (sum, product) => sum + product.length * product.width * product.height * unitsPerSet(product),
    0,
  );
  const setWeight = products.reduce((sum, product) => sum + product.weight * unitsPerSet(product), 0);
  const containerVolume = container.length * container.width * container.height;
  const targetVolume = packingStrategy(request) === "practical" ? containerVolume * practicalTarget(request) : containerVolume;
  const volumeBound = setVolume > 0 ? Math.max(1, Math.floor(targetVolume / setVolume)) : 0;
  const weightBound = setWeight > 0 ? payloadCapacity(request.container.maxWeight, products.map(p => [p.weight, unitsPerSet(p)] as const)) : volumeBound;
  const visibleBound = cartonsPerSet > 0 ? Math.floor(MAX_VISIBLE_PLACEMENTS / cartonsPerSet) : 0;
  const historicalBound = fieldPracticalSetLimit === undefined
    ? Number.MAX_SAFE_INTEGER
    : Math.max(0, Math.floor(fieldPracticalSetLimit));
  const planningSetBound = request.singleCartonLimit === undefined
    ? Number.MAX_SAFE_INTEGER
    : Math.max(0, Math.floor(request.singleCartonLimit / cartonsPerSet));
  const fieldCalibratedVolumeBound = fieldPracticalSetLimit === undefined
    ? volumeBound
    : Math.max(volumeBound, historicalBound);
  const requestedSets = Math.max(0, Math.min(
    fieldCalibratedVolumeBound,
    weightBound,
    visibleBound,
    historicalBound,
    planningSetBound,
  ));

  if (requestedSets <= 0) {
    return { placements: [] as PlacedBox[], warnings: ["当前柜型无法装入一套完整的多箱产品。"] };
  }

  if (packingStrategy(request) === "maximum") {
    const theoreticalSets = maximumMultiplierBySlabDp(products, container, requestedSets, "maximum");
    const theoreticalCandidate = buildSlabZonedPlan(request, container, products, theoreticalSets, "maximum");
    if (theoreticalCandidate && theoreticalSets === requestedSets) {
      return {
        placements: theoreticalCandidate,
        warnings: [
          `纵向分区动态规划已达到体积、载重与可视化共同限定的严格上限 ${requestedSets.toLocaleString()} 个完整套；已跳过不会增加数量的其余极限候选。`,
        ],
      };
    }
    let practicalSeed: PlacedBox[] | null = null;
    let practicalSeedSets = 0;
    for (let candidate = requestedSets; candidate >= Math.max(1, requestedSets - 500); candidate -= 1) {
      const zoned = buildPracticalZonedSet(request, container, products, candidate);
      const layered = zoned ? null : buildPracticalLayeredSet(request, container, products, candidate);
      practicalSeed = zoned ?? layered;
      if (practicalSeed) {
        practicalSeedSets = candidate;
        break;
      }
    }
    const candidateRequest: PackingRequest = {
      ...request,
      mode: "mixed",
      strategy: "maximum",
      products: products.map((product) => ({
        ...product,
        quantity: requestedSets * unitsPerSet(product),
      })),
    };
    const freeSpace = packMixed(candidateRequest, container);
    const freeSpaceSets = Math.min(
      ...products.map((product) =>
        Math.floor(freeSpace.placements.filter((box) => box.productId === product.id).length / unitsPerSet(product)),
      ),
    );
    const maximumCandidates = [
      theoreticalCandidate ? { placements: theoreticalCandidate, sets: theoreticalSets, method: "纵向分区动态规划" } : null,
      practicalSeed ? { placements: practicalSeed, sets: practicalSeedSets, method: "现场合法解下界" } : null,
      { placements: freeSpace.placements, sets: freeSpaceSets, method: "多起点自由空间搜索" },
    ].filter((candidate): candidate is { placements: PlacedBox[]; sets: number; method: string } => Boolean(candidate));
    maximumCandidates.sort((a, b) => b.sets - a.sets || a.method.localeCompare(b.method));
    const selected = maximumCandidates[0];
    return {
      placements: selected.placements,
      warnings: [
        ...freeSpace.warnings,
        `高密度参考算法独立比较纵向分区动态规划、多起点自由空间搜索，并以现场合法解作为搜索下界；采用“${selected.method}”的 ${selected.sets.toLocaleString()} 个完整套。该结果不是全局最优证明。`,
      ],
    };
  }

  let layeredCandidate: PlacedBox[] | null = null;
  let layeredCandidateSets = 0;
  let practicalCandidateMethod = "整层模块";
  {
    const minimumCandidate = Math.max(1, requestedSets - 500);
    for (let candidate = requestedSets; candidate >= minimumCandidate; candidate -= 1) {
      const zoned = buildPracticalZonedSet(request, container, products, candidate);
      const layered = zoned ? null : buildPracticalLayeredSet(request, container, products, candidate);
      const workerFriendly = zoned ?? layered;
      if (workerFriendly) {
        layeredCandidate = workerFriendly;
        layeredCandidateSets = candidate;
        practicalCandidateMethod = zoned ? "SKU 分区直码" : "整层模块";
        break;
      }
    }
  }
  if (layeredCandidate && layeredCandidateSets === requestedSets) {
    const warnings = [
      `${practicalCandidateMethod}方案已达到当前计划上限 ${requestedSets.toLocaleString()} 个完整套；已跳过不会增加数量的理论引导与自由空间候选。`,
    ];
    if (requestedSets === visibleBound) {
      warnings.push(`可视化已达到 ${MAX_VISIBLE_PLACEMENTS.toLocaleString()} 箱上限；实际最大套数可能更高。`);
    }
    return { placements: layeredCandidate, warnings };
  }
  const guidedSets = maximumMultiplierBySlabDp(products, container, requestedSets, "practical");
  const guidedCandidate = buildSlabZonedPlan(request, container, products, guidedSets, "practical");
  const candidateRequest: PackingRequest = {
    ...request,
    mode: "mixed",
    products: products.map((product) => ({
      ...product,
      quantity: requestedSets * unitsPerSet(product),
    })),
  };
  const output = packMixed(candidateRequest, container);
  const freeSpaceSets = Math.min(
    ...products.map((product) =>
      Math.floor(output.placements.filter((box) => box.productId === product.id).length / unitsPerSet(product)),
    ),
  );
  const practicalCandidates = [
    layeredCandidate ? { placements: layeredCandidate, sets: layeredCandidateSets, method: practicalCandidateMethod, guided: false } : null,
    guidedCandidate ? { placements: guidedCandidate, sets: guidedSets, method: "理论引导水平分区", guided: true } : null,
    { placements: output.placements, sets: freeSpaceSets, method: "现场自由空间", guided: false },
  ].filter((candidate): candidate is { placements: PlacedBox[]; sets: number; method: string; guided: boolean } => Boolean(candidate));
  practicalCandidates.sort((a, b) => b.sets - a.sets || Number(a.guided) - Number(b.guided) || a.method.localeCompare(b.method));
  const selected = practicalCandidates[0];
  if (selected && selected.placements !== output.placements) {
    return {
      placements: selected.placements,
      warnings: [
        ...output.warnings,
        selected.guided
          ? `已吸收极限算法中可安全落地的水平分区：采用 ${selected.sets.toLocaleString()} 个完整套，仅保留同高度 90° 转向、连续作业区和完整承托。`
          : `${selected.method}方案不低于其他现场候选，采用 ${selected.sets.toLocaleString()} 个完整套；保持连续作业区和完整承托。`,
      ],
    };
  }
  const warnings = [...output.warnings];
  const loadedSets = freeSpaceSets;
  if (requestedSets === visibleBound && loadedSets === visibleBound) {
    warnings.push(`可视化已达到 ${MAX_VISIBLE_PLACEMENTS.toLocaleString()} 箱上限；实际最大套数可能更高。`);
  }
  return { placements: output.placements, warnings };
}

function buildPracticalSingleSideStrip(
  request: PackingRequest,
  container: EffectiveContainer,
  product: ProductInput,
  maximumCount: number,
) {
  if (maximumCount <= 0 || rotationPolicy(product) === "fixed") return null;
  const orientations = getPracticalOrientations(product).filter((orientation) => canPassDoor(orientation, container));
  let best: { positions: Array<{ x: number; y: number; orientation: Orientation }>; layers: number; count: number } | undefined;

  for (const primary of orientations) {
    const nx = Math.floor(container.length / primary.dx);
    const ny = Math.floor(container.width / primary.dy);
    if (nx <= 0 || ny <= 0) continue;
    const primaryPositions = Array.from({ length: nx * ny }, (_, index) => ({
      x: (index % nx) * primary.dx,
      y: Math.floor(index / nx) * primary.dy,
      orientation: primary,
    }));

    for (const secondary of orientations) {
      // A second horizontal direction is easy to execute; tipping cartons to a
      // different height is intentionally excluded from the practical plan.
      if (secondary.dz !== primary.dz) continue;
      const strips: Array<Array<{ x: number; y: number; orientation: Orientation }>> = [];

      const rightStart = nx * primary.dx;
      const rightNx = Math.floor((container.length - rightStart) / secondary.dx);
      const rightNy = Math.floor(container.width / secondary.dy);
      strips.push(Array.from({ length: Math.max(0, rightNx * rightNy) }, (_, index) => ({
        x: rightStart + (index % Math.max(1, rightNx)) * secondary.dx,
        y: Math.floor(index / Math.max(1, rightNx)) * secondary.dy,
        orientation: secondary,
      })));

      const topStart = ny * primary.dy;
      const topNx = Math.floor(container.length / secondary.dx);
      const topNy = Math.floor((container.width - topStart) / secondary.dy);
      strips.push(Array.from({ length: Math.max(0, topNx * topNy) }, (_, index) => ({
        x: (index % Math.max(1, topNx)) * secondary.dx,
        y: topStart + Math.floor(index / Math.max(1, topNx)) * secondary.dy,
        orientation: secondary,
      })));

      for (const strip of strips) {
        const positions = [...primaryPositions, ...strip];
        const physicalLayers = Math.floor(container.height / primary.dz);
        const layers = maxAllowedLayersForOrientation(product, primary, physicalLayers);
        const count = Math.min(maximumCount, positions.length * layers);
        if (!best || count > best.count || (count === best.count && positions.length < best.positions.length)) {
          best = { positions, layers, count };
        }
      }
    }
  }

  if (!best || best.count <= 0) return null;
  const placements: PlacedBox[] = [];
  for (let layer = 0; layer < best.layers && placements.length < best.count; layer += 1) {
    for (const position of best.positions) {
      if (placements.length >= best.count) break;
      placements.push(makePlacement(
        product,
        placements.length,
        { x: position.x, y: position.y, z: layer * position.orientation.dz },
        position.orientation,
        layer + 1,
      ));
    }
  }
  const ordered = orderForLoading(placements);
  return validatePacking(ordered, request.container, request.clearance, [product], "practical", request.mode).valid ? ordered : null;
}

function maxAllowedLayersForOrientation(
  product: ProductInput,
  orient: Orientation,
  physicalLayers: number,
): number {
  if (physicalLayers <= 0) return 0;
  if (product.bottomOnly || product.stackable === false) return Math.min(1, physicalLayers);
  if (product.allowedAboveSkus !== undefined && !product.allowedAboveSkus.includes(product.sku)) {
    return Math.min(1, physicalLayers);
  }
  const configuredLayers = maxStackLayers(product);
  let nz = configuredLayers > 0 ? Math.min(physicalLayers, configuredLayers) : physicalLayers;
  const sample = makePlacement(product, 0, { x: 0, y: 0, z: 0 }, orient, 1);
  const limit = bearingLimit(sample, product);
  if (limit !== undefined && product.weight > EPS) {
    const maxByBearing = 1 + Math.floor((limit + EPS) / product.weight);
    nz = Math.min(nz, maxByBearing);
  }
  return nz;
}

function buildOptimal2DLayeredPlan(
  request: PackingRequest,
  container: EffectiveContainer,
  product: ProductInput,
  maxTotalCount: number,
  strategy: PackingStrategy,
): PlacedBox[] | null {
  if (strategy !== "maximum" || maxTotalCount <= 0) return null;
  if (product.protectionGap && product.protectionGap > 0) return null;
  if (product.cargoShape && product.cargoShape !== "box") return null;

  const allowed = orientationsForStrategy(product, container, strategy);
  if (allowed.length === 0) return null;

  const singleDeltaH = nestedDeltaHeight(product);

  // Group allowed orientations by vertical height dz
  const byDz = new Map<number, Orientation[]>();
  for (const orient of allowed) {
    const key = Math.round(orient.dz * 1000) / 1000;
    const list = byDz.get(key) ?? [];
    list.push(orient);
    byDz.set(key, list);
  }

  let bestBoxes: PlacedBox[] | null = null;

  for (const [, group] of byDz) {
    // Pick a canonical orientation pair (a, b) and optional 90-degree rotated twin (b, a)
    const primary = group[0];
    const rotatedTwin = group.find(
      (o) => Math.abs(o.dx - primary.dy) <= EPS && Math.abs(o.dy - primary.dx) <= EPS,
    );
    const canRotate90 = Boolean(rotatedTwin) && Math.abs(primary.dx - primary.dy) > EPS;

    const usesNesting = singleDeltaH > 0 && Math.abs(primary.dz - positive(product.height)) <= EPS;
    const physicalLayers = usesNesting
      ? (container.height >= primary.dz - EPS ? 1 + Math.floor((container.height - primary.dz + EPS) / singleDeltaH) : 0)
      : Math.floor((container.height + EPS) / primary.dz);
    const nz = maxAllowedLayersForOrientation(product, primary, physicalLayers);
    if (nz <= 0) continue;

    // Solve 2D layer layout
    let layerRects: Array<{ x: number; y: number; dx: number; dy: number; rotated: boolean }>;
    if (canRotate90) {
      layerRects = solveOptimal2DLayer(container.length, container.width, primary.dx, primary.dy, maxTotalCount);
    } else {
      const nx = Math.floor((container.length + EPS) / primary.dx);
      const ny = Math.floor((container.width + EPS) / primary.dy);
      layerRects = [];
      for (let ix = 0; ix < nx && layerRects.length < maxTotalCount; ix += 1) {
        for (let iy = 0; iy < ny && layerRects.length < maxTotalCount; iy += 1) {
          layerRects.push({ x: ix * primary.dx, y: iy * primary.dy, dx: primary.dx, dy: primary.dy, rotated: false });
        }
      }
    }

    if (layerRects.length === 0) continue;
    const totalCount = Math.min(layerRects.length * nz, maxTotalCount, MAX_VISIBLE_PLACEMENTS);
    if (bestBoxes && totalCount <= bestBoxes.length) continue;

    const boxes: PlacedBox[] = [];
    let idx = 0;
    for (let z = 0; z < nz && idx < totalCount; z += 1) {
      const zPos = usesNesting ? z * singleDeltaH : z * primary.dz;
      for (let i = 0; i < layerRects.length && idx < totalCount; i += 1) {
        const rect = layerRects[i];
        const orient = rect.rotated && rotatedTwin ? rotatedTwin : primary;
        const box = makePlacement(
          product,
          idx,
          { x: rect.x, y: rect.y, z: zPos },
          orient,
          z + 1,
        );
        if (usesNesting && z > 0) box.nestedDepth = z;
        boxes.push(box);
        idx += 1;
      }
    }

    if (validatePacking(boxes, request.container, request.clearance, [product], strategy, request.mode).valid) {
      bestBoxes = boxes;
    }
  }

  // 3D mixed-height guillotine + Z-slab DP when multiple vertical heights are allowed
  if (
    byDz.size >= 2 &&
    singleDeltaH <= EPS &&
    !hasBearingRules(product) &&
    !product.bottomOnly &&
    product.stackable !== false
  ) {
    const capLayers = maxStackLayers(product) > 0 ? maxStackLayers(product) : Number.MAX_SAFE_INTEGER;
    const raw3d = solveOptimal3DMixedOrientation(
      container.length,
      container.width,
      container.height,
      allowed,
      capLayers,
      Math.min(maxTotalCount, MAX_VISIBLE_PLACEMENTS),
      35,
    );
    if (raw3d.length > (bestBoxes?.length ?? 0)) {
      const orientByLabel = new Map(allowed.map((o) => [o.label, o]));
      const sorted3d = [...raw3d].sort((a, b) => a.z - b.z || a.x - b.x || a.y - b.y);
      const boxes3d: PlacedBox[] = [];
      for (let i = 0; i < sorted3d.length; i += 1) {
        const b = sorted3d[i];
        const orient = orientByLabel.get(b.label) ?? { dx: b.dx, dy: b.dy, dz: b.dz, label: b.label };
        let layer = 1;
        if (b.z > EPS) {
          let maxBelowLayer = 0;
          for (let j = 0; j < boxes3d.length; j += 1) {
            const below = boxes3d[j];
            if (
              Math.abs(below.z + below.dz - b.z) <= EPS &&
              b.x < below.x + below.dx - EPS &&
              b.x + b.dx > below.x + EPS &&
              b.y < below.y + below.dy - EPS &&
              b.y + b.dy > below.y + EPS
            ) {
              if (below.layer > maxBelowLayer) maxBelowLayer = below.layer;
            }
          }
          layer = maxBelowLayer + 1;
        }
        boxes3d.push(makePlacement(product, i, { x: b.x, y: b.y, z: b.z }, orient, layer));
      }
      if (validatePacking(boxes3d, request.container, request.clearance, [product], strategy, request.mode).valid) {
        bestBoxes = boxes3d;
      }
    }
  }

  return bestBoxes;
}

function packSingle(request: PackingRequest, container: EffectiveContainer, fieldPracticalSetLimit?: number) {
  const product = request.products[0];
  if (!product) return { placements: [] as PlacedBox[], warnings: ["请至少添加一个产品。"] };

  const productSet = setCode(product)
    ? request.products.filter((item) => setCode(item) === setCode(product))
    : [];
  if (productSet.length) return packSingleSet(request, container, productSet, fieldPracticalSetLimit);

  let best:
    | { orientation: Orientation; nx: number; ny: number; nz: number; count: number }
    | undefined;
  const strategy = packingStrategy(request);
  const containerVolume = container.length * container.width * container.height;
  const productVolume = product.length * product.width * product.height;
  const targetPracticalBound = strategy === "practical" && productVolume > 0
    ? Math.max(1, Math.floor((containerVolume * practicalTarget(request)) / productVolume))
    : Number.MAX_SAFE_INTEGER;
  const historicalBound = strategy === "practical" && fieldPracticalSetLimit !== undefined
    ? Math.max(0, Math.floor(fieldPracticalSetLimit))
    : Number.MAX_SAFE_INTEGER;
  const planningBound = request.singleCartonLimit === undefined
    ? Number.MAX_SAFE_INTEGER
    : Math.max(0, Math.floor(request.singleCartonLimit));
  const practicalBound = strategy === "practical" && fieldPracticalSetLimit !== undefined
    ? Math.max(targetPracticalBound, historicalBound)
    : targetPracticalBound;
  const weightBoundForProduct = product.weight > 0
    ? payloadCapacity(request.container.maxWeight, product.weight)
    : Number.MAX_SAFE_INTEGER;
  const physicalVolumeBound = productVolume > 0
    ? Math.floor(containerVolume / productVolume)
    : 0;
  const slabUpperBound = Math.min(
    strategy === "practical" ? practicalBound : physicalVolumeBound,
    historicalBound,
    planningBound,
    weightBoundForProduct,
    MAX_VISIBLE_PLACEMENTS,
  );
  const slabCount = maximumMultiplierBySlabDp([product], container, slabUpperBound, strategy);
  const slabCandidate = buildSlabZonedPlan(request, container, [product], slabCount, strategy);
  const workerSimpleMixedOrientation = strategy === "practical"
    ? buildPracticalSingleSideStrip(
        request,
        container,
        product,
        Math.min(practicalBound, historicalBound, planningBound, weightBoundForProduct, MAX_VISIBLE_PLACEMENTS),
      )
    : null;
  const singleDeltaH = nestedDeltaHeight(product);
  for (const orientation of orientationsForStrategy(product, container, strategy)) {
    const nx = Math.floor(container.length / orientation.dx);
    const ny = Math.floor(container.width / orientation.dy);
    const usesNesting = singleDeltaH > 0 && Math.abs(orientation.dz - positive(product.height)) <= EPS;
    const physicalLayers = usesNesting
      ? (container.height >= orientation.dz - EPS ? 1 + Math.floor((container.height - orientation.dz + EPS) / singleDeltaH) : 0)
      : Math.floor(container.height / orientation.dz);
    const nz = maxAllowedLayersForOrientation(product, orientation, physicalLayers);
    const geometric = nx * ny * nz;
    const weightBound = weightBoundForProduct;
    const columns = nx * ny;
    const volumeBudget = containerVolume * practicalTarget(request);
    const orientationPracticalBound = strategy === "practical" && usesNesting
      ? (volumeBudget < columns * productVolume
        ? Math.max(1, Math.floor(volumeBudget / productVolume))
        : columns + Math.floor((volumeBudget - columns * productVolume + EPS) / (orientation.dx * orientation.dy * singleDeltaH)))
      : practicalBound;
    const count = Math.min(geometric, weightBound, orientationPracticalBound, historicalBound, planningBound);
    if (!best || count > best.count) best = { orientation, nx, ny, nz, count };
  }

  if (!best || best.count <= 0) {
    return { placements: [] as PlacedBox[], warnings: [`${product.sku} 无允许方向可以通过门洞并装入柜内。`] };
  }

  const placements: PlacedBox[] = [];
  const actualCount = Math.min(best.count, MAX_VISIBLE_PLACEMENTS);
  const bestUsesNesting = singleDeltaH > 0 && Math.abs(best.orientation.dz - positive(product.height)) <= EPS;
  let index = 0;
  for (let z = 0; z < best.nz && index < actualCount; z += 1) {
    const zPos = bestUsesNesting ? z * singleDeltaH : z * best.orientation.dz;
    for (let y = 0; y < best.ny && index < actualCount; y += 1) {
      for (let x = 0; x < best.nx && index < actualCount; x += 1) {
        const box = makePlacement(
          product,
          index,
          { x: x * best.orientation.dx, y: y * best.orientation.dy, z: zPos },
          best.orientation,
          z + 1,
        );
        if (bestUsesNesting && z > 0) box.nestedDepth = z;
        placements.push(box);
        index += 1;
      }
    }
  }

  const warnings: string[] = [];
  if (best.count > MAX_VISIBLE_PLACEMENTS) {
    warnings.push(`理论规则排布为 ${best.count.toLocaleString()} 件；当前可视化最多生成 ${MAX_VISIBLE_PLACEMENTS.toLocaleString()} 个箱体。`);
  }
  const optimal2DCandidate = strategy === "maximum"
    ? buildOptimal2DLayeredPlan(
        request,
        container,
        product,
        Math.min(planningBound, weightBoundForProduct, MAX_VISIBLE_PLACEMENTS),
        strategy,
      )
    : null;
  const pureOrientationPlacements = strategy === "practical" ? orderForLoading(placements) : placements;
  const candidates = [
    { placements: pureOrientationPlacements, method: strategy === "practical" ? "单方向整齐网格" : "单方向三维网格", guided: false },
    workerSimpleMixedOrientation
      ? { placements: workerSimpleMixedOrientation, method: "主网格 + 连续侧条", guided: false }
      : null,
    slabCandidate
      ? { placements: slabCandidate, method: strategy === "practical" ? "理论引导水平分区" : "极限分区动态规划", guided: strategy === "practical" }
      : null,
    optimal2DCandidate
      ? { placements: optimal2DCandidate, method: "二维风车/精确混排", guided: false }
      : null,
  ].filter((candidate): candidate is { placements: PlacedBox[]; method: string; guided: boolean } => Boolean(candidate));
  candidates.sort((a, b) => b.placements.length - a.placements.length || Number(a.guided) - Number(b.guided) || a.method.localeCompare(b.method));
  const selected = candidates[0];
  if (selected.method === "主网格 + 连续侧条") {
    warnings.push("采用主网格 + 连续侧条补位：箱体只做水平 90° 转向、不侧翻，现场按两个清晰区域直码。");
  } else if (selected.guided && selected.placements.length > pureOrientationPlacements.length) {
    warnings.push("已吸收极限分区搜索中可安全执行的部分：只采用同高度水平转向、完整承托和连续纵向分区。");
  } else if (strategy === "maximum") {
    warnings.push("高密度参考算法已独立比较单方向三维网格与多方向纵向分区动态规划，不受现场经验装载率限制；该启发式结果不是全局最优证明。");
  }
  return {
    placements: selected.placements,
    warnings,
    theoreticalCount: Math.max(best.count, workerSimpleMixedOrientation?.length ?? 0, slabCount, optimal2DCandidate?.length ?? 0),
  };
}

/** A certified envelope grid is a starting solution, never a proof that cavities are exhausted. */
function solidGridSeed(request:PackingRequest,container:EffectiveContainer,fieldLimit?:number){
  const product=request.products[0],strategy=packingStrategy(request),gap=product.protectionGap??0;
  const allowed=orientationsForStrategy(product,container,strategy).filter(o=>!modelRestError(makePlacement(product,0,{x:0,y:0,z:0},o),product));
  let best:PlacedBox[]=[];
  const accepts=(boxes:PlacedBox[])=>boxes.length>best.length&&validatePacking(boxes,request.container,request.clearance,request.products,strategy,request.mode).valid;
  if(!gap&&allowed.length){
    const proposal=packSingle({...request,products:[{...product,allowedOrientations:allowed.map(o=>o.label as OrientationCode)}]},container,fieldLimit);
    if(!('theoreticalCount' in proposal&&typeof proposal.theoreticalCount==='number'&&proposal.theoreticalCount>proposal.placements.length)&&accepts(proposal.placements))best=proposal.placements;
  }
  const volume=product.length*product.width*product.height;
  const limit=Math.min(MAX_VISIBLE_PLACEMENTS,4000,request.singleCartonLimit??Infinity,product.weight>0?payloadCapacity(request.container.maxWeight,product.weight):Infinity,fieldLimit??Infinity,strategy==='practical'?Math.max(1,Math.floor(container.length*container.width*container.height*practicalTarget(request)/volume)):Infinity);
  for(const o of allowed){
    const nx=Math.floor((container.length+gap)/(o.dx+gap)),ny=Math.floor((container.width+gap)/(o.dy+gap));
    const nz=Math.min(Math.floor(container.height/o.dz),product.bottomOnly||product.stackable===false?1:maxStackLayers(product)||Infinity);
    if(nx*ny*nz<=best.length)continue;
    const boxes:PlacedBox[]=[];
    for(let z=0;z<nz&&boxes.length<limit;z++)for(let y=0;y<ny&&boxes.length<limit;y++)for(let x=0;x<nx&&boxes.length<limit;x++)boxes.push(makePlacement(product,boxes.length,{x:x*(o.dx+gap),y:y*(o.dy+gap),z:z*o.dz},o,z+1));
    if(accepts(boxes))best=boxes;
    else {const floor=boxes.filter(b=>b.z===0);if(accepts(floor))best=floor;}
  }
  return best.length?{placements:best,warnings:[] as string[]}:undefined;
}

type SortStrategy = (a: ProductInput, b: ProductInput) => number;

const strategies: SortStrategy[] = [
  (a, b) => compareRequired(a, b) || b.priority - a.priority || b.length * b.width * b.height - a.length * a.width * a.height,
  (a, b) => compareRequired(a, b) || b.priority - a.priority || b.length * b.width - a.length * a.width,
  (a, b) => compareRequired(a, b) || b.priority - a.priority || Math.max(b.length, b.width, b.height) - Math.max(a.length, a.width, a.height),
];

type ItemBatch = {
  items: ProductInput[];
  setCode?: string;
  setNumber?: number;
};

function buildItemBatches(request: PackingRequest, sort: SortStrategy) {
  const batches: ItemBatch[] = [];
  const groupedIds = new Set<string>();
  let itemCount = 0;

  for (const [code, products] of collectSetGroups(request.products)) {
    const sortedProducts = [...products].sort(sort);
    sortedProducts.forEach((product) => groupedIds.add(product.id));
    const requestedSets = Math.min(
      ...sortedProducts.map((product) => Math.floor(Math.max(0, product.quantity) / unitsPerSet(product))),
    );
    const bundle = sortedProducts.flatMap((product) =>
      Array.from({ length: unitsPerSet(product) }, () => product),
    );
    for (let index = 0; index < requestedSets && itemCount + bundle.length <= MAX_VISIBLE_PLACEMENTS; index += 1) {
      batches.push({ items: [...bundle], setCode: code, setNumber: index + 1 });
      itemCount += bundle.length;
    }
  }

  for (const product of [...request.products].sort(sort)) {
    if (groupedIds.has(product.id)) continue;
    const quantity = Math.min(MAX_VISIBLE_PLACEMENTS - itemCount, Math.max(0, Math.floor(product.quantity)));
    for (let index = 0; index < quantity; index += 1) batches.push({ items: [product] });
    itemCount += quantity;
    if (itemCount >= MAX_VISIBLE_PLACEMENTS) break;
  }

  return batches.sort((a, b) => sort(a.items[0], b.items[0]));
}

type RigidCandidateCheck = (candidate: PlacedBox, placed: readonly PlacedBox[]) => boolean;
function propagateBearingDelta(
  root: PlacedBox,
  rootNestedParent: PlacedBox | undefined,
  topLevels: Map<number, PlacedBox[]>,
  allBoxes: PlacedBox[],
  productMap: Map<string, ProductInput>,
  currentLoads: Map<string, number>,
  commit: boolean,
): boolean {
  if (root.z <= EPS && !rootNestedParent) return false;
  const deltaById = new Map<string, number>();
  const queue: PlacedBox[] = [root];
  deltaById.set(root.id, root.weight);

  // Check allowedAboveSkus on direct supports of root first
  if (rootNestedParent) {
    const parentProd = productMap.get(rootNestedParent.productId);
    if (parentProd?.allowedAboveSkus !== undefined && !parentProd.allowedAboveSkus.includes(root.sku)) {
      return true;
    }
  } else {
    const directBelow = (topLevels.get(supportLevelKey(root.z)) ?? []).filter((b) => b.id !== root.id);
    for (const sup of directBelow) {
      const supProd = productMap.get(sup.productId);
      if (supProd?.allowedAboveSkus !== undefined && contactArea(root, sup) > EPS && !supProd.allowedAboveSkus.includes(root.sku)) {
        return true;
      }
    }
  }

  // Topological downward propagation (strictly decreasing Z)
  const visited = new Set<string>([root.id]);
  while (queue.length > 0) {
    let maxIdx = 0;
    for (let i = 1; i < queue.length; i += 1) {
      if (queue[i].z > queue[maxIdx].z) maxIdx = i;
    }
    const cur = queue.splice(maxIdx, 1)[0];
    const delta = deltaById.get(cur.id) ?? 0;
    if (delta <= EPS) continue;

    const curProd = productMap.get(cur.productId);
    const nestedParent = cur.id === root.id
      ? rootNestedParent
      : (cur.nestedDepth ? findDirectNestedParent(cur, allBoxes, curProd) : undefined);

    if (nestedParent) {
      const nextDelta = (deltaById.get(nestedParent.id) ?? 0) + delta;
      deltaById.set(nestedParent.id, nextDelta);
      const limit = bearingLimit(nestedParent, productMap.get(nestedParent.productId));
      if (limit !== undefined && (currentLoads.get(nestedParent.id) ?? 0) + nextDelta > limit + 0.00001) {
        return true;
      }
      if (!visited.has(nestedParent.id)) {
        visited.add(nestedParent.id);
        queue.push(nestedParent);
      }
      continue;
    }

    if (cur.z <= EPS) continue;
    const below = (topLevels.get(supportLevelKey(cur.z)) ?? []).filter((b) => b.id !== cur.id);
    if (below.length === 0) continue;
    let totalArea = 0;
    const areas: number[] = [];
    for (let i = 0; i < below.length; i += 1) {
      const a = contactArea(cur, below[i]);
      areas.push(a);
      totalArea += a;
    }
    if (totalArea <= EPS) continue;

    const span = curProd?.longSupport;
    const bound = Boolean(span?.source && span.revision && span.maxSpanMm !== undefined && span.maxOverhangMm !== undefined);
    for (let i = 0; i < below.length; i += 1) {
      if (areas[i] <= EPS) continue;
      const sup = below[i];
      const share = bound ? delta : (delta * areas[i]) / totalArea;
      const nextDelta = (deltaById.get(sup.id) ?? 0) + share;
      deltaById.set(sup.id, nextDelta);
      const limit = bearingLimit(sup, productMap.get(sup.productId));
      if (limit !== undefined && (currentLoads.get(sup.id) ?? 0) + nextDelta > limit + 0.00001) {
        return true;
      }
      if (!visited.has(sup.id)) {
        visited.add(sup.id);
        queue.push(sup);
      }
    }
  }

  if (commit) {
    for (const [id, d] of deltaById) {
      if (id === root.id) continue;
      currentLoads.set(id, (currentLoads.get(id) ?? 0) + d);
    }
  }
  return false;
}

// Independent edges may delimit a free rectangle even though none of the
// original anchors owns its lower corner. Preserve the usual candidate pool.
function fixedIntersections(anchors: PlacedBox[], space: EffectiveContainer): Point[] {
  const result: Point[] = [];
  const keys = new Set<string>();
  for (const a of anchors) {
    const x = a.x + a.dx;
    if (x >= space.length) continue;
    for (const b of anchors) {
      const y = b.y + b.dy;
      if (y >= space.width || x > b.x+b.dx || y > a.y+a.dy) continue;
      const z = Math.max(a.z,b.z);
      if (z >= Math.min(a.z+a.dz,b.z+b.dz)) continue;
      const key = [x,y,z].join("/");
      if (keys.has(key)) continue;
      keys.add(key);
      result.push({x,y,z});
      if (result.length >= 96) return result;
    }
  }
  return result;
}

function packMixedWithStrategy(request: PackingRequest, container: EffectiveContainer, sort: SortStrategy, anchors: PlacedBox[] = [], candidateCheck?: RigidCandidateCheck, alignDoor = false) {
  const already = new Map<string, number>();
  anchors.forEach(b => already.set(b.productId, (already.get(b.productId) ?? 0) + 1));
  const batches = buildItemBatches({...request, products:request.products.map(p=>({...p,quantity:Math.max(0,p.quantity-(already.get(p.id)??0))}))}, sort);
  const usedSetNumbers = new Map<string, Set<number>>();
  for (const box of anchors) if (box.setCode && box.setNumber) {
    const used = usedSetNumbers.get(box.setCode) ?? new Set<number>();
    used.add(box.setNumber);
    usedSetNumbers.set(box.setCode, used);
  }
  const nextSetNumbers = new Map<string, number>();
  for (const batch of batches) if (batch.setCode) {
    const used = usedSetNumbers.get(batch.setCode);
    let next = nextSetNumbers.get(batch.setCode) ?? 1;
    while (used?.has(next)) next++;
    batch.setNumber = next;
    nextSetNumbers.set(batch.setCode, next + 1);
  }
  const placements: PlacedBox[] = anchors.map(b=>({...b}));
  let spatial = new SpatialIndex(container,Math.max(0,...request.products.map(p=>p.protectionGap??0)), EPS);
  let topLevels = new Map<number, PlacedBox[]>();
  const fixed=accessorySupportGeometry(request.container,request.clearance);
  const buildSupports=request.palletBuildStage?[...fixed.boxes,...anchors.filter(b=>b.supportOnly)]:[];
  const bearingProducts=[...request.products,...fixed.products];
  const hasAnyBearingRule = bearingProducts.some(hasBearingRules);
  const hasComplexBearingShape = bearingProducts.some((p) => (p.cargoShape && p.cargoShape !== "box") || p.longSupport);
  let currentBearingLoads = new Map<string, number>();
  const productMap = new Map(bearingProducts.map((product) => [product.id, product]));
  const orientationCache = new Map<string, Orientation[]>();
  const exclusions=siteExclusionBoxes(request.container,request.clearance);
  let points: Point[] = [{ x: 0, y: 0, z: 0, envelope: true }];
  // Kg use decimal input precision, never a length tolerance. Pre-scale only
  // distinct masses per pass. Keep the exact accumulator for kit rollback.
  const accessories=accessoryMassTerms(request.container);
  const masses=[...new Set([request.container.maxWeight,...request.products.map(p=>p.weight),...placements.map(b=>b.weight),...accessories.map(([kg])=>kg)])];
  const scaled=scaledPayloadMasses(masses);
  if (!scaled) throw Error("Invalid payload mass / 无效净载重或货物重量");
  const massUnits=new Map(masses.map((kg,i)=>[kg,scaled[i]] as const));
  const capacity=massUnits.get(request.container.maxWeight)!;
  let totalWeight=placements.reduce((a,b)=>a+massUnits.get(b.weight)!,BigInt(0))
    +accessories.reduce((a,[kg,qty])=>a+massUnits.get(kg)!*BigInt(qty),BigInt(0));
  let totalVolume = placements.reduce((n,b)=>{const p=productMap.get(b.productId);return n+b.dx*b.dy*(findDirectNestedParent(b,placements,p)?nestedDeltaHeight(p):b.dz)*bodyVolumeRatio(p??{});},0);
  let placementIndex = anchors.length ? 1 + Math.max(0,...placements.map(b=>Number(b.id.split("-").at(-1))||0)) : 0;
  const blockedSetCodes = new Set<string>();
  const strategy = packingStrategy(request);
  const layout = request.loadingRules?.layout;
  const compactStacks = layout === "compact-stacks";
  const deepFirst = layout === "deep-first" || (layout !== "layers" && strategy === "practical");
  const pointOrder = (a:Point,b:Point) => compactStacks ? (a.x-b.x || a.y-b.y || a.z-b.z)
    : deepFirst ? (a.x-b.x || a.z-b.z || a.y-b.y) : (a.z-b.z || a.y-b.y || a.x-b.x);
  // Coordinates are immutable within this pass, including copied points
  // whose envelope flag changes. Keep exact historical decimal bucketing.
  const cachedPointKeys = new WeakMap<Point, string>();
  const pointKey = (p:Point) => {
    const prior = cachedPointKeys.get(p);
    if (prior !== undefined) return prior;
    const key = `${p.x.toFixed(3)}|${p.y.toFixed(3)}|${p.z.toFixed(3)}`;
    cachedPointKeys.set(p,key);
    return key;
  };
  const selectPoints = (list:Point[],budget:number) => {
    const sorted=[...list].sort(pointOrder);
    const limit=Math.floor(budget/2);
    const essential:Point[]=[];
    for(const point of sorted){
      if(essential.length>=limit)break;
      if(point.envelope)essential.push(point);
    }
    const keys=new Set(essential.map(pointKey));
    const chosen=[...essential];
    for(const point of sorted){
      if(chosen.length>=budget)break;
      if(!keys.has(pointKey(point)))chosen.push(point);
    }
    // Retain the prior stable tie order and rule for non-essential aliases.
    return chosen.sort(pointOrder);
  };
  const volumeLimit = availablePackingVolume(request.container,request.clearance) * practicalTarget(request);

  const rebuildIndexes = () => {
    spatial = new SpatialIndex(container,Math.max(0,...request.products.map(p=>p.protectionGap??0)), EPS);
    topLevels = new Map<number, PlacedBox[]>();
    fixed.boxes.forEach(b=>indexSupport(topLevels,b,productMap));
    placements.forEach((box, index) => {
      spatial.add(box, index);
      indexSupport(topLevels,box,productMap);
    });
    currentBearingLoads = hasAnyBearingRule
      ? bearingLoads(fixed.boxes.length ? [...fixed.boxes, ...placements] : placements, bearingProducts)
      : new Map<string, number>();
  };

  rebuildIndexes();
  if (anchors.length||exclusions.length) {
    for(const b of [...anchors,...exclusions]){
      const product=productMap.get(b.productId),gap=product?.protectionGap??0;
      const additions:Point[]=[
        {x:b.x+b.dx+gap,y:b.y,z:b.z,envelope:true},{x:b.x,y:b.y+b.dy+gap,z:b.z,envelope:true},{x:b.x,y:b.y,z:b.z+b.dz,envelope:true},
        {x:0,y:b.y,z:b.z+b.dz,envelope:true},{x:b.x,y:0,z:b.z+b.dz,envelope:true},{x:b.x+b.dx+gap,y:0,z:0,envelope:true},
        ...(product?modelCandidatePoints(b,product):[]),
        ...(nestedDeltaHeight(product)>0 && Math.abs(b.dz-(product?.height??0))<=EPS?[{x:b.x,y:b.y,z:b.z+nestedDeltaHeight(product),envelope:true}]:[]),
      ];
      for(const point of additions)points.push(point);
      // Detailed curved models may contribute hundreds of points per anchor.
      // Stream into the bounded pool instead of creating a huge call-argument array.
      if(points.length>12800)points=selectPoints(points,strategy==='maximum'?3200:1600);
    }
    const unique=new Map(points.map(p=>[pointKey(p),p]));
    points=selectPoints([...unique.values()],strategy==='maximum'?3200:1600);
  }
  const corners = anchors.length > 1 && anchors.length <= 256 && !request.floorPallets &&
    !request.palletBuildStage && anchors.some(a => a.locked && !a.supportOnly)
    ? fixedIntersections(anchors, container) : [];
  const placeProduct = (product: ProductInput) => {
    const unitMass=massUnits.get(product.weight)!;
    if (totalWeight + unitMass > capacity) return false;
    let orientations = orientationCache.get(product.id);
    if (!orientations) {
      orientations = orientationsForStrategy(product, container, strategy).filter(o => !modelRestError(makePlacement(product, 0, {x:0,y:0,z:0}, o), product));
      orientationCache.set(product.id, orientations);
    }
    if (orientations.length === 0) return false;

    let best: { point: Point; orientation: Orientation; layer: number; score: number; palletIds: string[] } | undefined;
    const depthMultiplier = request.loadingRules?.search === "deep" ? 2 : 1;
    const candidateBudget = (strategy === "maximum" ? 2600 : 1200) * depthMultiplier;
    const retainedPointBudget = (strategy === "maximum" ? 3200 : 1600) * depthMultiplier;
    const candidatePoints = selectPoints(points,candidateBudget);
    // Every extra point goes through collision, support, kit, payload and bearing checks.
    if (corners.length) candidatePoints.push(...corners);
    // Straight floor insertion needs jamb-aligned points, even when no
    // existing carton edge happens to lie on the clear door opening.
    if (alignDoor && container.width > container.doorWidth + EPS) {
      const inset = doorLeft(request.container);
      const xs = new Set(candidatePoints.filter(p => p.z === 0).map(p => p.x));
      const ys = new Set([inset,...orientations.map(o=>inset+container.doorWidth-o.dy)]);
      for (const x of xs) for (const y of ys)
        if (y >= inset-EPS) candidatePoints.push({x,y,z:0});
    }
    for (const point of candidatePoints) {
      for (const orientation of orientations) {
        const candidate = makePlacement(product, placementIndex, point, orientation);
        const palletFloor = request.floorPallets && Math.abs(candidate.z - request.floorPallets.height) < EPS || buildSupports.some(b=>Math.abs(b.z+b.dz-candidate.z)<EPS&&contactArea(candidate,b)>EPS);
        if (request.floorPallets && !request.floorPallets.allowFloorCargo && candidate.z <= EPS) continue;
        if (
          candidate.x + candidate.dx > container.length + EPS ||
          candidate.y + candidate.dy > container.width + EPS ||
          candidate.z + candidate.dz > container.height + EPS ||
          (product.bottomOnly === true && candidate.z > EPS && !palletFloor)
        ) {
          continue;
        }
        const topPenalty = (deepFirst || compactStacks ? candidate.x : candidate.z) * 1_000_000_000;
        const sidePenalty = compactStacks ? candidate.y * 1_000_000 + candidate.z * 100
          : deepFirst ? candidate.z * 1_000_000 + candidate.y * 100
          : candidate.y * 1_000_000 + candidate.x * 100;
        const compactness = candidate.x + candidate.dx + candidate.y + candidate.dy + candidate.z + candidate.dz;
        const score = topPenalty + sidePenalty + compactness;
        if (best && score >= best.score) continue;
        const collides = spatial.firstMatch(candidate, index => {
          const other = placements[index];
          const otherProd = productMap.get(other.productId);
          return bodiesOverlap(candidate, other, product, otherProd) && !isPermittedNestedPair(candidate, other, product, otherProd);
        }) >= 0;
        if (collides||exclusions.some(b=>bodiesOverlap(candidate,b,product,undefined))) continue;
        const nestedParent = findDirectNestedParent(candidate, placements, product);
        if (strategy === "practical" && totalVolume > EPS) {
          const increment = product.length * product.width * (nestedParent ? nestedDeltaHeight(product) : product.height) * bodyVolumeRatio(product);
          if (totalVolume + increment > volumeLimit + EPS) continue;
        }
        const support = nestedParent
          ? { ratio: 1, layer: nestedParent.layer + 1, longSupportError: undefined }
          : supportDetails(candidate, topLevels, productMap);
        const palletIds = nestedParent?.palletIds ?? supportingPalletIds(candidate, topLevels.get(supportLevelKey(candidate.z)) ?? []);
        if (request.floorPallets && palletIds.length && candidate.z + candidate.dz > palletCargoCeiling(request.container, request.clearance, request.floorPallets) + EPS) continue;
        const layerLimit = maxStackLayers(product);
        if (support.longSupportError || support.ratio + EPS < requiredSupport(product, strategy) || (layerLimit > 0 && support.layer > layerLimit)) continue;
        if (hasAnyBearingRule && (hasComplexBearingShape ? bearingErrors([...fixed.boxes, ...placements, candidate], bearingProducts).length > 0 : propagateBearingDelta(candidate, nestedParent, topLevels, placements, productMap, currentBearingLoads, false))) continue;

        if (candidateCheck && !candidateCheck(candidate, placements)) continue;
        if (!best || score < best.score) best = { point, orientation, layer: support.layer, score, palletIds };
      }
    }

    if (!best) return false;
    const placedParent = findDirectNestedParent(makePlacement(product, placementIndex, best.point, best.orientation, best.layer), placements, product);
    const placedDeltaH = nestedDeltaHeight(product);
    const placed: PlacedBox = {
      ...makePlacement(product, placementIndex, best.point, best.orientation, best.layer),
      palletIds: best.palletIds.length ? best.palletIds : undefined,
      ...(placedParent ? { nestedDepth: (placedParent.nestedDepth ?? 0) + 1 } : {}),
    };
    placements.push(placed);
    spatial.add(placed, placements.length - 1);
    totalWeight += unitMass;
    const effVolHeight = placedParent && placedDeltaH > 0 ? placedDeltaH : product.height;
    totalVolume += product.length * product.width * effVolHeight * bodyVolumeRatio(product);
    placementIndex += 1;
    indexSupport(topLevels,placed,productMap);
    if (hasAnyBearingRule && !hasComplexBearingShape) propagateBearingDelta(placed, placedParent, topLevels, placements, productMap, currentBearingLoads, true);

    const additions: Point[] = [
      ...cargoBodyParts(placed,product).flatMap(b=>[{x:b.x,y:b.y,z:b.z+b.dz},{x:b.x+b.dx+(product.protectionGap??0),y:b.y,z:b.z},{x:b.x,y:b.y+b.dy+(product.protectionGap??0),z:b.z}]),
      ...modelCandidatePoints(placed,product),
      ...(placedDeltaH > 0 && Math.abs(placed.dz - positive(product.height)) <= EPS ? [{ x: placed.x, y: placed.y, z: placed.z + placedDeltaH, envelope: true }] : []),
      { x: placed.x + placed.dx+(product.protectionGap??0), y: placed.y, z: placed.z, envelope: true },
      { x: placed.x, y: placed.y + placed.dy+(product.protectionGap??0), z: placed.z, envelope: true },
      { x: placed.x, y: placed.y, z: placed.z + placed.dz, envelope: true },
    ];
    const next = [...points.filter((point) => !cargoBodyParts(placed,product).some(b=>isInside(point,b))).map(point=>point.envelope&&isInside(point,placed)?{...point,envelope:false}:point), ...additions].filter(
      (point) => point.x < container.length - EPS && point.y < container.width - EPS && point.z < container.height - EPS,
    );
    const unique = new Map<string,Point>();
    for(const point of next){const key=pointKey(point),old=unique.get(key);if(!old||point.envelope&&!old.envelope)unique.set(key,point);}
    points = selectPoints([...unique.values()],retainedPointBudget);
    return true;
  };

  const failedProductRevision = new Map<string, number>();
  const cartonLimit = request.palletCartonLimit ?? Infinity;
  for (const batch of batches) {
    const slots = cartonLimit - (placements.length - anchors.length);
    if (slots <= 0) break;
    if (batch.items.length > slots) continue;
    if (batch.setCode && blockedSetCodes.has(batch.setCode)) continue;
    const batchVolume = batch.items.reduce((sum, product) => sum + product.length * product.width * product.height * bodyVolumeRatio(product), 0);
    if (strategy === "practical" && !batch.items.some(p => nestedDeltaHeight(p) > 0) && totalVolume > EPS && totalVolume + batchVolume > volumeLimit + EPS) {
      if (batch.setCode) blockedSetCodes.add(batch.setCode);
      continue;
    }
    if (!batch.setCode) {
      const product = batch.items[0];
      // Identical cargo cannot succeed while coordinates, supports and remaining payload are unchanged.
      // A later SKU may add support, so retry after any successful placement changes this revision.
      if (failedProductRevision.get(product.id) !== placements.length && !placeProduct(product)) failedProductRevision.set(product.id, placements.length);
      continue;
    }

    const placementCountBefore = placements.length;
    const pointsBefore = [...points];
    const totalWeightBefore = totalWeight;
    const totalVolumeBefore = totalVolume;
    const placementIndexBefore = placementIndex;
    const complete = batch.items.every((product) => placeProduct(product));
    if (complete) {
      placements.slice(placementCountBefore).forEach((box, itemIndex) => {
        box.setCode = batch.setCode;
        box.setNumber = batch.setNumber;
        box.setItemNumber = itemIndex + 1;
      });
      continue;
    }

    placements.splice(placementCountBefore);
    points = pointsBefore;
    totalWeight = totalWeightBefore;
    totalVolume = totalVolumeBefore;
    placementIndex = placementIndexBefore;
    rebuildIndexes();
    blockedSetCodes.add(batch.setCode);
  }
  return placements;
}

function weightedScore(placements: PlacedBox[], products: ProductInput[]) {
  const priority = new Map(products.map((product) => [product.id, product.priority]));
  const required = new Map(products.map((product) => [product.id, mustLoad(product)]));
  const loadedByProduct = new Map<string, number>();
  for (const box of placements) loadedByProduct.set(box.productId, (loadedByProduct.get(box.productId) ?? 0) + 1);
  const completeSetBonus = [...collectSetGroups(products).values()].reduce((sum, group) => {
    const loadedSets = Math.min(
      ...group.map((product) => Math.floor((loadedByProduct.get(product.id) ?? 0) / unitsPerSet(product))),
    );
    return sum + Math.max(0, loadedSets) * 5000;
  }, 0);
  return completeSetBonus + placements.reduce(
    (sum, box) => sum + 1 + (priority.get(box.productId) ?? 0) / 100 + (required.get(box.productId) ? 1000 : 0),
    0,
  );
}

function packMixed(request: PackingRequest, container: EffectiveContainer, anchors: PlacedBox[] = [], candidateCheck?: RigidCandidateCheck) {
  const requested = request.products.reduce((sum, item) => sum + Math.max(0, Math.floor(item.quantity)), 0);
  // Both solvers may learn from the same multi-start ordering ideas, but every
  // candidate is rebuilt under that solver's own orientation/support rules.
  // This lets theory guide field search without copying an unsafe theoretical
  // placement into the practical output.
  const volumeOrder: SortStrategy = (a, b) => compareRequired(a, b) || b.priority - a.priority || (request.loadingRules?.cargoOrder === "small-first" ? 1 : -1) * (a.length*a.width*a.height - b.length*b.width*b.height);
  const variants = request.loadingRules?.cargoOrder && request.loadingRules.cargoOrder !== "auto" ? [volumeOrder] : request.loadingRules?.search === "deep" ? [...strategies, (a: ProductInput,b: ProductInput) => compareRequired(a,b) || b.priority-a.priority || b.weight-a.weight, (a: ProductInput,b: ProductInput) => compareRequired(a,b) || b.priority-a.priority || a.height-b.height] : strategies;
  const activeStrategies = request.searchPass !== undefined ? [variants[Math.abs(request.searchPass) % variants.length]] : requested > 4000 && request.loadingRules?.search !== "deep" ? variants.slice(0, 2) : variants;
  let best: PlacedBox[] = [];
  let bestScore = -1;
  let bestEngineeringValid=false;
  const engineering=request.container.engineering?{
    container:request.container,clearance:request.clearance,
    pallets:request.floorPallets?arrangeFloorPallets(request.container,request.clearance,request.floorPallets):[],
    cargoDetails:Object.fromEntries(request.products.map(p=>[p.id,shapeDetails(p)])),
  }:undefined;
  const attemptedOrders=new Set<string>();
  for (const strategy of activeStrategies) {
    const order=[...request.products].sort(strategy).map(p=>p.id).join('\u0000');
    if(attemptedOrders.has(order))continue;
    attemptedOrders.add(order);
    const placements = packMixedWithStrategy(request, container, strategy, anchors, candidateCheck);
    const score = weightedScore(placements, request.products);
    const engineeringValid=!engineering||reviewVehicleEngineering({...engineering,placements:placements.filter(p=>!p.supportOnly)})!.state!=="fail";
    if (engineeringValid&&!bestEngineeringValid||engineeringValid===bestEngineeringValid&&score>bestScore) {
      best = placements;
      bestScore = score;
      bestEngineeringValid=engineeringValid;
    }
  }
  const activeProducts = request.products.filter((p) => Math.max(0, Math.floor(p.quantity)) > 0);
  if (
    packingStrategy(request) === "maximum" &&
    activeProducts.length === 1 &&
    anchors.length === 0 &&
    !candidateCheck &&
    !request.floorPallets
  ) {
    const onlyProduct = activeProducts[0];
    const weightCap = onlyProduct.weight > 0
      ? payloadCapacity(request.container.maxWeight, onlyProduct.weight)
      : Number.MAX_SAFE_INTEGER;
    // The layered alternative competes with the same stock-limited pallet search.
    const cap = Math.min(Math.max(0, Math.floor(onlyProduct.quantity)), weightCap, MAX_VISIBLE_PLACEMENTS, request.palletCartonLimit ?? Infinity);
    const opt2d = buildOptimal2DLayeredPlan(request, container, onlyProduct, cap, "maximum");
    if (opt2d && opt2d.length > 0) {
      const optScore = weightedScore(opt2d, request.products);
      const optEngValid = !engineering || reviewVehicleEngineering({ ...engineering, placements: opt2d.filter((p) => !p.supportOnly) })!.state !== "fail";
      if ((optEngValid && !bestEngineeringValid) || (optEngValid === bestEngineeringValid && optScore > bestScore)) {
        best = opt2d;
        bestScore = optScore;
        bestEngineeringValid = optEngValid;
      }
    }
  }
  const strategy = packingStrategy(request);
  const hasExplicitOrder = Boolean(request.loadingRules?.cargoOrder && request.loadingRules.cargoOrder !== "auto");
  const hasExclusions = siteExclusionBoxes(request.container, request.clearance).length > 0;
  const hasAccessories = accessorySupportGeometry(request.container, request.clearance).boxes.length > 0;
  // Explore tighter blocks for mixed loose-carton orders. Keep the
  // stated volume target and the practical solver's original hard constraints.
  if (strategy === "practical" && request.mode === "mixed" && requested >= 2 && requested <= 650
    && activeProducts.length >= 2 && !anchors.length && !candidateCheck && !request.floorPallets
    && !request.palletBuildStage && request.searchPass === undefined && !hasExplicitOrder
    && (!request.loadingRules?.layout || request.loadingRules.layout === "auto")
    && !hasExclusions && !hasAccessories && !engineering
    && activeProducts.every(p => cargoShapeOf(p) === "box" && !p.solidModel && !p.protectionGap
      && (!p.cargoType || p.cargoType === "carton"))) {
    let bestGaps = scanTransportGaps(best, request.container, request.clearance, { internalOnly: true });
    const assessCompactProposal = (boxes: PlacedBox[] | null) => {
      if (!boxes?.length || !retainsLoadedRows(boxes, best)) return;
      const candidateGaps = scanTransportGaps(boxes, request.container, request.clearance, { internalOnly: true });
      if (!bestGaps.complete || !candidateGaps.complete) return;
      const addedWithSmallGaps=boxes.length>best.length && candidateGaps.largestInternalMm<TRANSPORT_GAP_REVIEW_MM-EPS;
      if(!addedWithSmallGaps && candidateGaps.largestInternalMm>bestGaps.largestInternalMm+EPS)return;
      if (boxes.length === best.length && candidateGaps.internalExposedAreaMm2 >= bestGaps.internalExposedAreaMm2 - EPS) return;
      const ordered = orderForLoading(rebuildPlacementLayers(boxes, [], request.products, request.loadingRules), request.products);
      if (!validatePacking(ordered, request.container, request.clearance, request.products, strategy, request.mode).valid) return;
      return { ordered, candidateGaps };
    };
    const adoptCompactProposal = (proposal: ReturnType<typeof assessCompactProposal>) => {
      if (!proposal) return;
      best = proposal.ordered;
      bestGaps = proposal.candidateGaps;
    };
    const propose = (boxes: PlacedBox[] | null) => adoptCompactProposal(assessCompactProposal(boxes));
    const kits = collectSetGroups(request.products);
    if (kits.size && (best.length < requested || bestGaps.largestInternalMm > 0)
      && activeProducts.reduce((total,p)=>total+p.quantity*p.length*p.width*p.height,0)
        <= availablePackingVolume(request.container,request.clearance)*practicalTarget(request)+EPS
      && !payloadExceeds(activeProducts.map(p=>[p.weight,p.quantity] as const),request.container.maxWeight)) {
      for (const candidate of compactOrderCandidates({
        space: container, products: activeProducts, make: makePlacement,
        doorInset: request.container.loadingAccess==="open"?0:doorLeft(request.container),
        rightInset: request.container.loadingAccess==="open"?0:request.container.width-request.container.doorWidth-doorLeft(request.container),
        faces: p => orientationsForStrategy(p, container, strategy),
        layers: maxAllowedLayersForOrientation,
      })) {
        for (const group of kits.values()) assignSetTrace(candidate, group);
        propose(candidate);
        if (best.length === requested && bestGaps.largestInternalMm <= EPS) break;
      }
    }
    if (!kits.size && (best.length < requested || bestGaps.largestInternalMm > 0)) {
      const compactRequest: PackingRequest = {
        ...request,
        loadingRules: { search: "smart", cargoOrder: "auto", ...request.loadingRules, layout: "compact-stacks" },
      };
      propose(packMixedWithStrategy(compactRequest, container, activeStrategies[0]));
      // Rank only candidates this practical workflow is able to adopt. A
      // higher-volume block must not hide a valid alternative if it drops
      // an already loaded row or fails the existing compact-layout checks.
      const adoptable = new WeakMap<PlacedBox[], NonNullable<ReturnType<typeof assessCompactProposal>>>();
      const chosen = solveMultiSkuBlockPacking({
        request, container, strategy, maxVisible: MAX_VISIBLE_PLACEMENTS,
        orientationsOf: p => orientationsForStrategy(p, container, strategy),
        maxStackLayersOf: maxStackLayers,
        makePlacement,
        validate: boxes => {
          const proposal = assessCompactProposal(boxes);
          if (!proposal) return false;
          adoptable.set(boxes, proposal);
          return true;
        },
        scorePlan: boxes => weightedScore(boxes, request.products),
        volumeCapMm3: availablePackingVolume(request.container, request.clearance) * practicalTarget(request),
        timeBudgetMs: 95,
      });
      if (chosen) adoptCompactProposal(adoptable.get(chosen));
    }
    if(bestGaps.complete && (bestGaps.largestInternalMm>=TRANSPORT_GAP_REVIEW_MM ||
      (best.length===requested && request.container.length>3000 && bestGaps.largestInternalMm<=EPS)) &&
      request.container.loadingAccess!=="open" && !request.accessConfig?.maneuver &&
      (!request.workflow||request.workflow==="direct") && !request.delivery &&
      !activeProducts.some(p=>p.orderLine||p.longSupport||p.nestingDeltaHeightMm||p.palletBaseHeight||p.dimensionAllowance) &&
      !best.some(b=>b.locked||b.nestedDepth||b.supportOnly||b.palletIds?.length)){
      const shifted=improveFreshRows({placements:best,container:request.container,clearance:request.clearance});
      if(shifted){
        const ordered=orderForLoading(shifted,request.products);
        const blocked=ordered.some((b,i)=>b.z+b.dz>container.doorHeight+EPS||ordered.some((a,j)=>j<i&&
          a.x>=b.x+b.dx-EPS && a.y<b.y+b.dy-EPS && b.y<a.y+a.dy-EPS && a.z<b.z+b.dz-EPS && b.z<a.z+a.dz-EPS));
        if(!blocked&&validatePacking(ordered,request.container,request.clearance,request.products,strategy,request.mode).valid)
          best=ordered;
      }
    }
    // The existing solution is the fallback. New alternatives never drop a
    // carton or change its rotation, layer or support to improve occupancy.
    if(request.container.loadingAccess!=="open" && !request.accessConfig?.maneuver &&
      (!request.workflow||request.workflow==="direct") && !request.delivery &&
      !activeProducts.some(p=>p.orderLine||p.longSupport||p.nestingDeltaHeightMm||p.palletBaseHeight||p.dimensionAllowance)){
      const entryPathClear=(ordered:PlacedBox[])=>!ordered.some((b,i)=>b.z+b.dz>container.doorHeight+EPS||ordered.some((a,j)=>j<i&&
        a.x>=b.x+b.dx-EPS && a.y<b.y+b.dy-EPS && b.y<a.y+a.dy-EPS && a.z<b.z+b.dz-EPS && b.z<a.z+a.dz-EPS));
      const previousBalance=calculateCenterOfGravity(best,container,request.products);
      for(const candidate of closeLongitudinalCargoGaps({placements:best,container:request.container,clearance:request.clearance})){
        const ordered=orderForLoading(candidate,request.products);
        const nextBalance=calculateCenterOfGravity(ordered,container,request.products);
        if((previousBalance.balanced&&!nextBalance.balanced)||
          Math.abs(nextBalance.longitudinalRatio-.5)>Math.abs(previousBalance.longitudinalRatio-.5)+EPS||
          !entryPathClear(ordered)||!validatePacking(ordered,request.container,request.clearance,request.products,strategy,request.mode).valid)continue;
        best=ordered;break;
      }
    }

    // Keep count, source order lines and stop assignments intact. For a known rear-door,
    // single-stop, complete direct order, test dense rows only when the current plan is blocked.
    // The fresh rows are not a shipment clearance: the independent final review still applies.
    if(best.length===requested && !kits.size && activeProducts.length<=4 &&
      request.workflow==="direct" && request.container.loadingAccess==="rear" &&
      !request.accessConfig?.maneuver && !uldProfile(request.container) && !request.container.exclusions?.length &&
      !activeProducts.some(p=>p.longSupport||p.nestingDeltaHeightMm||p.palletBaseHeight||p.dimensionAllowance||
        p.autoQuantity||p.setCode||p.bottomOnly) &&
      !best.some(b=>b.locked||b.nestedDepth||b.supportOnly||b.palletIds?.length)) {
      const stops=activeProducts.map(p=>p.orderLine?.stop??request.delivery?.[p.id]?.stop??0);
      if(stops.every(n=>n===stops[0])){
        const old=addCartonRearHeightProfile(scanTransportGaps(best,request.container,request.clearance),best);
        if(old.complete && (hasBlockingWallVoid(old)||hasBlockingInternalCargoGap(old))){
          const rows=continuousCartonRows({space:container,products:activeProducts,clearance:request.clearance,
            doorLeft:doorLeft(request.container),faces:p=>orientationsForStrategy(p,container,strategy),
            layers:maxAllowedLayersForOrientation,make:makePlacement},raw=>{
            if(raw.length!==requested||!retainsLoadedRows(raw,best))return;
            const ordered=orderForLoading(rebuildPlacementLayers(raw,[],request.products,request.loadingRules),request.products);
            if(!calculateCenterOfGravity(ordered,container,request.products).balanced ||
              !validatePacking(ordered,request.container,request.clearance,request.products,strategy,request.mode).valid)return;
            const g=addCartonRearHeightProfile(scanTransportGaps(ordered,request.container,request.clearance),ordered);
            if(!g.complete || hasBlockingInternalCargoGap(g) || hasBlockingWallVoid(g))return;
            return ordered;
          });
          if(rows)best=rows;
        }
      }
    }

    // A bounded shape-family generator can improve an already full but wall-blocked
    // practical layout. Empty rear suffix is not a wall loophole. Never replace a
    // conforming layout, reduce stock, or reuse saved coordinates as a search seed.
    if(best.length===requested && activeProducts.length===7 &&
      (request.container.loadingAccess==="rear" ||
        (request.container.category==="container" && request.container.loadingAccess===undefined)) &&
      (!request.workflow||request.workflow==="direct") && !request.delivery && !request.accessConfig?.maneuver &&
      !activeProducts.some(p=>p.orderLine||p.longSupport||p.nestingDeltaHeightMm||p.palletBaseHeight||
        p.dimensionAllowance||p.autoQuantity||p.bottomOnly) &&
      !best.some(b=>b.locked||b.nestedDepth||b.supportOnly||b.palletIds?.length)) {
      const oldReport=addCartonRearHeightProfile(scanTransportGaps(best,request.container,request.clearance),best);
      if(oldReport.complete && (hasBlockingWallVoid(oldReport)||hasBlockingInternalCargoGap(oldReport))) {
        const exactFaces=activeProducts.map(p=>orientationsForStrategy(p,container,strategy));
        const currentBalance=calculateCenterOfGravity(best,container,request.products);
        const refined=searchDualShoulder({...request.container,clearance:request.clearance,products:activeProducts},raw=>{
          if(raw.length!==requested)return;
          const result:PlacedBox[]=[];
          for(const [i,b] of raw.entries()){
            const face=exactFaces[b.t]?.find(f=>f.dx===b.dx&&f.dy===b.dy&&f.dz===b.dz);
            if(!face||!canPassDoor(face,container))return;
            result.push(makePlacement(activeProducts[b.t],i,b,face));
          }
          if(!retainsLoadedRows(result,best))return;
          for(const group of kits.values())assignSetTrace(result,group);
          const ordered=orderForLoading(rebuildPlacementLayers(result,[],request.products,request.loadingRules),request.products);
          const candidateBalance=calculateCenterOfGravity(ordered,container,request.products);
          if(currentBalance.balanced&&!candidateBalance.balanced)return;
          if(ordered.some((b,i)=>b.z+b.dz>container.doorHeight+EPS||ordered.some((a,j)=>j<i&&
            a.x>=b.x+b.dx-EPS && a.y<b.y+b.dy-EPS && b.y<a.y+a.dy-EPS && a.z<b.z+b.dz-EPS && b.z<a.z+a.dz-EPS)))return;
          if(!validatePacking(ordered,request.container,request.clearance,request.products,strategy,request.mode).valid)return;
          const gaps=addCartonRearHeightProfile(scanTransportGaps(ordered,request.container,request.clearance),ordered);
          if(!gaps.complete||hasBlockingWallVoid(gaps)||hasBlockingInternalCargoGap(gaps))return;
          return ordered;
        }, request.comparisonTrial && request.loadingRules?.search !== "deep"
          // An optional refinement on an already full load must leave room
          // for the other vehicles. The full search remains available for
          // explicit deep searches and all standalone workbench solves.
          ? { limit: 36000, deadlineMs: 4000 } : undefined);
        if(refined)best=refined;
      }
    }
  }
  if (
    strategy === "maximum" &&
    activeProducts.length >= 2 &&
    anchors.length === 0 &&
    !candidateCheck &&
    !request.floorPallets &&
    !request.palletBuildStage &&
    !hasExplicitOrder &&
    !hasExclusions &&
    !hasAccessories
  ) {
    const blockPlan = solveMultiSkuBlockPacking({
      request,
      container,
      strategy,
      maxVisible: MAX_VISIBLE_PLACEMENTS,
      orientationsOf: (p) => orientationsForStrategy(p, container, strategy),
      maxStackLayersOf: maxStackLayers,
      makePlacement,
      validate: (boxes) =>
        validatePacking(boxes, request.container, request.clearance, request.products, strategy, request.mode).valid,
      scorePlan: (boxes) => weightedScore(boxes, request.products),
      timeBudgetMs: 120,
    });
    if (blockPlan && blockPlan.length > 0) {
      const blockScore = weightedScore(blockPlan, request.products);
      const blockVol = blockPlan.reduce((s, b) => s + b.dx * b.dy * b.dz, 0);
      const bestVol = best.reduce((s, b) => s + b.dx * b.dy * b.dz, 0);
      const blockEngValid =
        !engineering ||
        reviewVehicleEngineering({ ...engineering, placements: blockPlan.filter((p) => !p.supportOnly) })!.state !== "fail";
      if (
        (blockEngValid && !bestEngineeringValid) ||
        (blockEngValid === bestEngineeringValid && (blockScore > bestScore || (blockScore === bestScore && blockVol > bestVol)))
      ) {
        best = blockPlan;
        bestScore = blockScore;
        bestEngineeringValid = blockEngValid;
      }
    }

    // Exact multi-SKU 2D backtracking for small-to-medium mixed orders (<= 24 items)
    if (
      requested <= 24 &&
      best.length < requested &&
      activeProducts.every((p) => (!p.cargoShape || p.cargoShape === "box") && !p.protectionGap && !setCode(p))
    ) {
      const exactItems = activeProducts.map((p) => ({
        product: p,
        qty: Math.max(0, Math.floor(p.quantity)),
        orients: orientationsForStrategy(p, container, strategy).map((o) => ({
          dx: o.dx,
          dy: o.dy,
          dz: o.dz,
          label: o.label as OrientationCode,
        })),
      }));
      const exact2d = solveExactMultiSku2D(
        container.length,
        container.width,
        container.height,
        exactItems,
        request.container.maxWeight,
        (prod, i, pt, o, layer) => makePlacement(prod, i, pt, o, layer),
        (boxes) => weightedScore(boxes, request.products),
        (boxes) =>
          validatePacking(boxes, request.container, request.clearance, request.products, strategy, request.mode).valid,
        45,
        best.length,
      );
      if (exact2d && exact2d.length > 0) {
        const exactScore = weightedScore(exact2d, request.products);
        const exactVol = exact2d.reduce((s, b) => s + b.dx * b.dy * b.dz, 0);
        const bestVol = best.reduce((s, b) => s + b.dx * b.dy * b.dz, 0);
        const exactEngValid =
          !engineering ||
          reviewVehicleEngineering({ ...engineering, placements: exact2d.filter((p) => !p.supportOnly) })!.state !== "fail";
        if (
          (exactEngValid && !bestEngineeringValid) ||
          (exactEngValid === bestEngineeringValid && (exactScore > bestScore || (exactScore === bestScore && exactVol > bestVol)))
        ) {
          best = exact2d;
          bestScore = exactScore;
          bestEngineeringValid = exactEngValid;
        }
      }
    }
  }
  const warnings = requested > MAX_VISIBLE_PLACEMENTS
    ? [`订单共 ${requested.toLocaleString()} 件；为保证浏览器稳定，当前单次方案最多生成 ${MAX_VISIBLE_PLACEMENTS.toLocaleString()} 个真实箱体坐标。`]
    : [];
  return { placements: best, warnings };
}

// The packing origin is the usable floor's left edge, while a narrower rear
// door is inset from that edge. Translate a fresh direct load as one rigid body
// by the smallest feasible amount. Never clamp individual cartons: doing so
// can create overlaps or remove support. Fixed geometry has its own solver.
function alignFreshLoadToDoor(request: PackingRequest, boxes: PlacedBox[]): PlacedBox[] {
  const {container, clearance} = request;
  if (!boxes.length || request.mode !== "mixed" ||
      (request.workflow && request.workflow !== "direct") ||
      (container.loadingAccess !== "rear" && !(container.category === "container" && container.loadingAccess === undefined)) ||
      container.doorWidth >= container.width || container.engineering || container.exclusions?.length ||
      uldProfile(container) || request.accessConfig?.maneuver || request.floorPallets || request.palletBuildStage ||
      request.preparedPalletLayout || request.products.some(p => cargoShapeOf(p) !== "box" ||
        (p.cargoType && p.cargoType !== "carton" &&
          !(request.workflow === "direct" && (p.cargoType === "pallet" || p.cargoType === "crate"))) ||
        p.solidModel || p.longSupport ||
        p.protectionGap || p.nestingDeltaHeightMm)) return boxes;

  const left = doorLeft(container), right = left + container.doorWidth - 2 * clearance;
  let lo = -Infinity, hi = Infinity;
  for (const b of boxes) {
    if (b.locked || b.supportOnly || b.palletIds?.length || b.nestedDepth) return boxes;
    lo = Math.max(lo, left - b.y);
    hi = Math.min(hi, right - (b.y + b.dy));
  }
  if (lo > hi + EPS || (lo <= EPS && hi >= -EPS)) return boxes;
  const shift = lo > EPS ? lo : hi;
  return boxes.map(b => ({...b, y: b.y + shift}));
}

export function pack(request: PackingRequest, wallSearch?: (r:PackingRequest)=>PlacedBox[]|undefined): PackingResult {
  const started = performance.now();
  assertValidRequest(request);
  const normalizedProducts = applyTypeSupport(request.products, request.loadingRules).map((product) => ({
    ...product,
    length: positive(product.length),
    width: positive(product.width),
    height: positive(product.height),
    weight: positive(product.weight, 0),
    quantity: Math.max(0, Math.floor(product.quantity || 0)),
    priority: Math.min(100, Math.max(0, product.priority)),
    rotationPolicy: rotationPolicy(product),
    stackable: product.stackable !== false,
    maxStackLayers: maxStackLayers(product),
    mustLoad: mustLoad(product),
    bottomOnly: product.bottomOnly === true,
    setCode: setCode(product),
    unitsPerSet: unitsPerSet(product),
    declaredVolumeCbm: roundedCartonVolumeCbm(product),
  }));
  const normalized: PackingRequest = {
    ...request,
    strategy: packingStrategy(request),
    practicalTargetUtilization: practicalTarget(request),
    singleCartonLimit: request.mode === "single" && request.singleCartonLimit !== undefined
      ? Math.max(1, Math.floor(request.singleCartonLimit))
      : undefined,
    clearance: Math.max(0, request.clearance || 0),
    container: {
      ...request.container,
      length: positive(request.container.length),
      width: positive(request.container.width),
      height: positive(request.container.height),
      doorWidth: positive(request.container.doorWidth),
      doorHeight: positive(request.container.doorHeight),
      maxWeight: positive(request.container.maxWeight),
    },
    products: selectProductsForMode(normalizedProducts, request.mode),
  };
  const effective = effectiveContainer(normalized.container, normalized.clearance);
  const effectiveVolume = availablePackingVolume(normalized.container,normalized.clearance);
  const pallets = normalized.floorPallets ? arrangeFloorPallets(normalized.container, normalized.clearance, normalized.floorPallets) : [];
  const supports = palletAnchors(pallets);
  const palletWeight = payloadMass(supports.map(b=>b.weight));
  if (payloadExceeds(supports.map(p=>p.weight),normalized.container.maxWeight)) throw new Error("底层托盘自重已超过柜型最大载重。");
  const preliminaryQuoteEstimate = normalized.floorPallets||normalized.container.exclusions?.length||normalized.container.engineering ? undefined : estimateQuoteLoading(normalized, effectiveVolume, 0);
  const defaultPracticalTarget = recommendedPracticalTarget(normalized.container);
  const challengesHistoricalBaseline = normalized.practicalTargetUtilization! >= defaultPracticalTarget + 0.01 - EPS;
  const fieldPracticalSetLimit = normalized.strategy === "practical" &&
    !challengesHistoricalBaseline &&
    preliminaryQuoteEstimate?.source === "historical-exact" &&
    preliminaryQuoteEstimate.physicallyPossibleByBounds
    ? preliminaryQuoteEstimate.predictedSets
    : undefined;
  const bearingEnabled = !!normalized.container.engineering || normalized.products.some(p => p.solidModel || p.protectionGap || isRectilinearShape(p) || hasLongSupportLimits(p) || hasBearingRules(p) || p.minimumSupportRatio !== undefined) || (normalized.loadingRules?.layout !== undefined && normalized.loadingRules.layout !== "auto");
  const cartonsPerUnit = normalized.products.reduce((sum,p)=>sum+(setCode(p)?unitsPerSet(p):1),0);
  const unitVolume = normalized.products.reduce((sum,p)=>sum+p.length*p.width*(nestedDeltaHeight(p)||p.height)*bodyVolumeRatio(p)*(setCode(p)?unitsPerSet(p):1),0);
  const bearingUnitLimit = Math.min(Math.floor(4000/cartonsPerUnit), Math.floor(effectiveVolume/unitVolume), Math.floor((normalized.singleCartonLimit ?? 4000)/cartonsPerUnit));
  const bearingRequest: PackingRequest = normalized.mode === "single" && bearingEnabled ? { ...normalized, mode: "mixed", products: normalized.products.map(p => ({ ...p, quantity: bearingUnitLimit*(setCode(p)?unitsPerSet(p):1) })) } : normalized;
  const palletUnitVolume = normalized.products.reduce((n,p)=>n+p.length*p.width*(nestedDeltaHeight(p)||p.height)*bodyVolumeRatio(p)*(setCode(p)?unitsPerSet(p):1),0);
  const palletUnitWeight = normalized.products.reduce((n,p)=>n+p.weight*(setCode(p)?unitsPerSet(p):1),0);
  const palletUnitCount = normalized.products.reduce((n,p)=>n+(setCode(p)?unitsPerSet(p):1),0);
  const singleMixedCap = Math.min(4000, MAX_VISIBLE_PLACEMENTS - pallets.length);
  const palletUnitLimit = Math.max(0, Math.floor(Math.min((effectiveVolume-pallets.reduce((n,p)=>n+packagingReservedVolume(p),0))/palletUnitVolume, singleMixedCap/palletUnitCount, (normalized.singleCartonLimit??singleMixedCap)/palletUnitCount, palletUnitWeight>0?payloadCapacity([normalized.container.maxWeight, ...supports.map(p => -p.weight), ...accessoryMassTerms(normalized.container).map(([kg,qty])=>[-kg,qty] as const)], normalized.products.map(p => [p.weight, setCode(p) ? unitsPerSet(p) : 1] as const)):Infinity)));
  const palletRequest: PackingRequest = {...normalized, products: [...normalized.products.map(p=>normalized.mode==="single"?{...p,quantity:palletUnitLimit*(setCode(p)?unitsPerSet(p):1)}:p), ...palletSupportProducts(pallets).map(p=>({...p,quantity:0}))]};
  let certifiedGrid:{placements:PlacedBox[];warnings:string[]}|undefined;
  if(!normalized.container.exclusions?.length&&!normalized.container.engineering&&!pallets.length&&normalized.mode==='single'&&normalized.products.length===1&&normalized.products[0].solidModel&&!setCode(normalized.products[0])){
    const seed=solidGridSeed(normalized,effective,fieldPracticalSetLimit),product=normalized.products[0];
    if(seed){
      const reachedLimit=product.weight>0&&seed.placements.length>=payloadCapacity(normalized.container.maxWeight,product.weight)||normalized.singleCartonLimit!==undefined&&seed.placements.length>=normalized.singleCartonLimit;
      certifiedGrid=normalized.strategy==='practical'||reachedLimit?seed:packMixed(bearingRequest,effective,seed.placements);
    }
  }
  const wallBoxes=wallSearch?.(normalized);
  const output = wallBoxes ? {placements:wallBoxes,warnings:[]} : certifiedGrid ?? (pallets.length||normalized.container.exclusions?.length ? packMixed(palletRequest, effective, supports) : bearingEnabled ? packMixed(bearingRequest, effective) : normalized.mode === "single"
    ? packSingle(normalized, effective, fieldPracticalSetLimit)
    : packMixed(normalized, effective));
  // Solvers may discover the final geometry layer-by-layer. Playback, exports
  // and field instructions must instead follow a physically executable route:
  // finish the container nose first, load every direct support before the box
  // above it, and then advance toward the doors.
  const fresh = alignFreshLoadToDoor(normalized, output.placements.filter(b => !b.supportOnly));
  let orderedPlacements = assignPalletReferences(orderForLoading(fresh,normalized.products), pallets, normalized.products);
  let validation = validatePacking(
    orderedPlacements,
    normalized.container,
    normalized.clearance,
    normalized.products,
    normalized.strategy,
    normalized.mode,
    pallets, normalized.floorPallets,
  );
  // A later carton can add a higher-layer contact beneath an already placed
  // carton. Reconstruct generated layer metadata from the final support graph,
  // not the insertion-time graph. Never modify geometry or relax validation.
  // Limit this recovery to direct rectangular, non-nested cargo; specialized
  // unit/solid/support workflows retain their dedicated validation paths.
  if (!validation.valid && validation.errors.every(e => e.includes("标注为第") && e.includes("按支撑关系应为第")) &&
      !pallets.length && !normalized.container.exclusions?.length &&
      normalized.products.every(p => cargoShapeOf(p)==="box" && !p.solidModel && !nestedDeltaHeight(p))) {
    const relayered = orderForLoading(rebuildPlacementLayers(orderedPlacements, [], normalized.products, normalized.loadingRules), normalized.products);
    const checked = validatePacking(relayered, normalized.container, normalized.clearance, normalized.products, normalized.strategy, normalized.mode);
    if (checked.valid) { orderedPlacements = relayered; validation = checked; }
  }
  const theoreticalCount =
    "theoreticalCount" in output && typeof output.theoreticalCount === "number" ? output.theoreticalCount : undefined;
  const summaries = buildSummaries(normalized, orderedPlacements, theoreticalCount);
  const setSummaries = buildSetSummaries(normalized, summaries);
  const loadedVolume = summaries.reduce((sum, item) => sum + item.loadedVolume, 0) + pallets.reduce((n,p)=>n+packagingReservedVolume(p),0);
  const grossWeight = payloadMass([...summaries.map((s,i)=>[normalized.products[i].weight,s.loaded] as const),...supports.map(p=>p.weight),...accessoryMassTerms(normalized.container)]);
  const requestedCount = summaries.reduce((sum, item) => sum + item.requested, 0);
  const loadedCount = summaries.reduce((sum, item) => sum + item.loaded, 0);
  const centerOfGravity = calculateCenterOfGravity([...supports, ...orderedPlacements,...accessoryMassBoxes(normalized.container,normalized.clearance)], effective, normalized.products);
  const executionComplexity = calculateExecutionComplexity(orderedPlacements, normalized.products, pallets,fixedPlanSupportGeometry(normalized.container,normalized.clearance,pallets));
  const physicalLoadedSets = normalized.mode === "single"
    ? setSummaries[0]?.loadedSets ?? loadedCount
    : 0;
  const quoteEstimate = pallets.length||normalized.container.exclusions?.length||normalized.container.engineering ? undefined : estimateQuoteLoading(normalized, effectiveVolume, physicalLoadedSets);
  const warnings = [...output.warnings];
  if(hasAccessorySupports(normalized.container))warnings.unshift("已声明的落地实心支承件参与接触与输入静载上限校验；未知额定值、材料强度及动态载荷未核验 / Declared solid floor supports participate in contact and entered static load limits; missing ratings, material strength and dynamics remain unverified");
  if(normalized.container.exclusions?.length&&!hasAccessorySupports(normalized.container))warnings.unshift("柜内障碍与禁占区已用于当前包络求解和独立校验；区域不提供承托、不计作货物；附件计划重量单独计入 / Site regions constrain packing and validation; accessory planned mass is recorded separately, with no added cargo count or support");
  if (pallets.length) warnings.unshift(`底层托盘 ${pallets.length} 个，自重 ${palletWeight} kg；货物 Z 坐标已包含托盘高度 ${normalized.floorPallets!.height} mm，托盘单独记录，不计入货物箱数。`);
  const bearingCheck = bearingStatus(orderedPlacements, normalized.products);
  if (!bearingCheck.verified) warnings.push(`承重未核验：${bearingCheck.unknownIds.length} 个受压箱体尚未填写该朝向的承重参数；几何通过不代表承重已确认。`);
  if (normalized.products.some(p => (p.minimumSupportRatio ?? 1) < 0.995)) warnings.push("已按自定义承托比例计算；承重能力仍需按包装参数核验。");
  if (normalized.products.some(p => !p.solidModel&&["drum", "roll", "loose"].includes(p.cargoType ?? ""))) warnings.push("圆桶、卷材和散件按矩形外包络计算，不进行圆形交错嵌套。");
  if (normalized.products.some(p => !p.solidModel&&cargoShapeOf(p) !== "box")) warnings.push("规则型件按实际组成块校验碰撞、水平承托面和空隙；曲面与其他异型件仍按外包络占位。测量与重心仍按外包络估算。");
  if(normalized.products.some(p=>p.solidModel))warnings.push("实体模型使用相同的凸体分解校验碰撞、平面承托和空隙；曲面使用保守外逼近，弯管有明确误差范围。几何通过不代表材料强度已核验。");
  if (normalized.container.specificationNote) warnings.push(normalized.container.specificationNote);
  if (normalized.loadingRules || normalized.products.some(p => p.allowedOrientations)) warnings.push("已启用自定义布局、朝向或承托规则，独立校验使用相同约束。");
  if(normalized.products.some(p=>p.longSupport!==undefined))warnings.push("长条箱承托：来源、版本、上限与箱规齐全且接触面适用时，求解与箱位采用执行同一几何限制；缺资料仍未核验，材料强度未核验。 / Long-carton support: complete bound evidence uses the same geometric limits in solving and placement acceptance. Missing data and material strength remain unverified.");
  if (normalized.products.some(hasBearingRules)) warnings.push("已启用逐箱上方累计承重约束，按接触面积分配静态竖向载荷；结果可能比无承重约束的排列更保守。");
  if (normalized.mode === "single" && normalized.singleCartonLimit !== undefined) {
    const plannedQuantity = setSummaries.length
      ? Math.floor(normalized.singleCartonLimit / setSummaries[0].cartonsPerSet)
      : normalized.singleCartonLimit;
    const executableQuantity = setSummaries.length ? setSummaries[0].loadedSets : loadedCount;
    warnings.unshift(
      executableQuantity < plannedQuantity
        ? `体积/载重算术上限为 ${plannedQuantity.toLocaleString()} ${setSummaries.length ? "套" : "箱"}，当前坐标独立校验可执行 ${executableQuantity.toLocaleString()} ${setSummaries.length ? "套" : "箱"}；统一建议采用可执行值。`
        : `本次按利用率目标生成现场计划，并以 ${plannedQuantity.toLocaleString()} ${setSummaries.length ? "套" : "箱"}为上限；这不是当前柜型的物理最大值。`,
    );
  }
  if (fieldPracticalSetLimit !== undefined && physicalLoadedSets >= fieldPracticalSetLimit) {
    warnings.push(`现场模式已按相同包装的历史实装记录封顶为 ${fieldPracticalSetLimit.toLocaleString()} 套；如需挑战理论搜索发现的安全增量，可将现场经验装载率主动调高到 ${(defaultPracticalTarget * 100 + 1).toFixed(1)}% 或以上后重新计算。`);
  }

  const normalizedProductMap = new Map(normalized.products.map((product) => [product.id, product]));
  for (const product of normalized.products) {
    if (!getOrientations(product).some((orientation) => canPassDoor(orientation, effective))) {
      warnings.push(`${product.sku} 没有可通过门洞的允许方向。`);
    }
  }
  if (normalized.mode === "mixed" && loadedCount < requestedCount) {
    warnings.push(`订单仍有 ${(requestedCount - loadedCount).toLocaleString()} 件未装入，请查看 SKU 明细。`);
  }
  for (const summary of summaries) {
    const product = normalizedProductMap.get(summary.productId);
    if (product && mustLoad(product) && summary.unloaded > 0) {
      warnings.push(`必装货物 ${summary.sku} 仍有 ${summary.unloaded.toLocaleString()} 件未装入。`);
    }
  }
  for (const setSummary of setSummaries) {
    if (!setSummary.requestQuantitiesAligned) {
      warnings.push(`套装 ${setSummary.setCode} 的需求数量比例不一致，已按可组成的 ${setSummary.requestedSets.toLocaleString()} 套执行，零散箱不拆套装入。`);
    }
    if (setSummary.unloadedSets > 0) {
      warnings.push(`套装 ${setSummary.setCode} 已装 ${setSummary.loadedSets.toLocaleString()} / ${setSummary.requestedSets.toLocaleString()} 套，未装 ${setSummary.unloadedSets.toLocaleString()} 套。`);
    }
  }
  if (loadedCount > 0 && !centerOfGravity.balanced) {
    warnings.push(
      `当前重心位于柜长 ${(centerOfGravity.longitudinalRatio * 100).toFixed(1)}%、柜宽 ${(centerOfGravity.lateralRatio * 100).toFixed(1)}%，建议结合现场装载顺序复核配重。`,
    );
  }
  if (normalized.strategy === "practical" && !normalized.products.some(p => p.allowedOrientations || p.minimumSupportRatio !== undefined)) {
    warnings.unshift(
      `现场易执行策略：每个 SKU 最多使用两种同高度平面方向、不侧翻补缝，底面至少 ${(PRACTICAL_SUPPORT_RATIO * 100).toFixed(1)}% 受托，按柜头到柜门的分区顺序码放，并将经验装载率控制在 ${(normalized.practicalTargetUtilization! * 100).toFixed(1)}% 以内。`,
    );
  }
  warnings.unshift("执行顺序已按柜内到箱门重排：同一纵深区域先下后上，任何上层箱均晚于其直接承托箱装入。");
  if (quoteEstimate) {
    warnings.push(...quoteEstimate.dataQualityWarnings.map((warning) => `历史数据质量提示：${warning}`));
    if (quoteEstimate.source === "calibrated-volume") {
      warnings.push(
        `报价预测按 ${quoteEstimate.calibratedCargoVolumeCbm.toFixed(2)} CBM 柜型基线计算；历史回测平均误差 ${quoteEstimate.backtestMeanErrorPct.toFixed(1)}%、90% 误差不超过 ${quoteEstimate.backtestP90ErrorPct.toFixed(1)}%、最大 ${quoteEstimate.backtestMaxErrorPct.toFixed(1)}%。仍须以三维物理方案确认可执行数量。`,
      );
    }
    if (!quoteEstimate.physicallyPossibleByBounds) {
      warnings.push(
        `报价经验值 ${quoteEstimate.predictedSets.toLocaleString()} 套需要约 ${quoteEstimate.predictedCargoVolumeCbm.toFixed(2)} CBM / ${quoteEstimate.predictedGrossWeightKg.toLocaleString()} kg，已超过当前柜型物理边界；仅展示历史报价口径，不生成重叠箱体。`,
      );
    } else if (quoteEstimate.gapSets !== 0) {
      warnings.push(
        `报价预测 ${quoteEstimate.predictedSets.toLocaleString()} 套，当前三维可执行方案 ${quoteEstimate.physicalLoadedSets.toLocaleString()} 套，相差 ${Math.abs(quoteEstimate.gapSets).toLocaleString()} 套。`,
      );
    }
  }

  return {
    delivery:orderDelivery(normalized.products,request.delivery),accessConfig:parseAccessConfig(request.accessConfig),
    id: `plan-${Date.now()}-${normalized.strategy}`,
    mode: normalized.mode,
    strategy: normalized.strategy!,
    practicalTargetUtilization: normalized.practicalTargetUtilization!,
    singleCartonLimit: normalized.singleCartonLimit,
    floorPallets: normalized.floorPallets, pallets,
    loadingRules: normalized.loadingRules,
    cargoDetails: Object.fromEntries(normalized.products.map(p => [p.id, shapeDetails(p)])),
    engineVersion: ENGINE_VERSION,
    container: normalized.container,
    clearance: normalized.clearance,
    placements: orderedPlacements,
    summaries,
    setSummaries,
    quoteEstimate,
    metrics: {
      ...envelopeMetrics(orderedPlacements,normalized.products,effectiveVolume,pallets),
      loadedCount,
      requestedCount,
      grossWeight,
      loadedVolume,
      effectiveVolume,
      volumeUtilization: effectiveVolume > 0 ? loadedVolume / effectiveVolume : 0,
      weightUtilization: normalized.container.maxWeight > 0 ? grossWeight / normalized.container.maxWeight : 0,
      centerOfGravity,
      executionComplexity,
      solveTimeMs: performance.now() - started,
    },
    validation,
    warnings,
    createdAt: new Date().toISOString(),
  };
}

export function packWithComparison(request: PackingRequest): PackingResult {
  const practical = pack({ ...request, strategy: "practical" });
  const maximumCapacity = pack({
    ...request,
    strategy: "maximum",
    // A single-product planning target limits the field instruction only. The
    // theoretical branch remains uncapped so the comparison preserves the
    // actual capacity ceiling instead of repeating the same planning number.
    singleCartonLimit: request.mode === "single" ? undefined : request.singleCartonLimit,
  });
  return combineStrategyResults(practical, maximumCapacity, packingStrategy(request));
}

export function explainUnloaded(result: PackingResult, products: ProductInput[]) {
  products = applyTypeSupport(products, result.loadingRules);
  const pending = result.summaries.filter(s => s.unloaded > 0 || (result.mode === "single" && s.loaded === 0));
  if (!pending.length) return [];
  const volumeExceeds = hardCuboidVolumeBound(result,products);
  const weights = new Map(products.map(p => [p.id,p.weight]));
  const massCounts = new Map<number,number>();
  for (const box of result.placements) {
    const kg = weights.get(box.productId) ?? box.weight;
    massCounts.set(kg,(massCounts.get(kg)??0)+1);
  }
  const plannedMass = [...massCounts.entries(), ...(result.pallets??[]).map(p => p.weight), ...accessoryMassTerms(result.container)];
  return pending.map(s => {
    const p = products.find(p => p.id===s.productId);
    const reasons: string[] = [];
    if (!p) return { ...s, reasons: ["缺少箱规资料"] };
    reasons.push(...inspectCargoFit(p, result.container, result.clearance, result.strategy).reasons);
    if (payloadExceeds([...plannedMass,p.weight],result.container.maxWeight)) reasons.push("剩余载重不足以再加入一箱（确定限制）");
    if (volumeExceeds(p.id)) reasons.push("剩余总容积不足一箱（确定限制）");
    if (p.setCode) reasons.push("必须整套装入；任一组件不足或放不下会整套回退");
    if (!reasons.length) reasons.push("搜索未找到满足当前约束的摆放位置；不能据此证明绝对装不下");
    if(hasLongSupportLimits(p))reasons.push("已启用长条箱支承带、悬跨与悬挑限制；未找到合格位置不证明绝对装不下 / Long-carton bands, spans and overhangs constrain placement; search failure is not an infeasibility proof");
    if (p.maxStackLayers>0) reasons.push(`配置了 ${p.maxStackLayers} 层上限`);
    if (p.maxTopLoadKg!==undefined) reasons.push(`配置了上方承重 ${p.maxTopLoadKg} kg`);
    return { ...s, reasons };
  });
}

/** Bounded diagnostic probe on demand; absence of a witness is not an infeasibility proof. */
export function diagnoseUnloadedPosition(result:PackingResult,products:ProductInput[],productId:string){
  products = applyTypeSupport(products, result.loadingRules);
  const p=products.find(p=>p.id===productId);if(!p)return {detail:"缺少箱规",candidate:null};
  const effective=effectiveContainer(result.container,result.clearance),orientations=orientationsForStrategy(p,effective,result.strategy);
  const spatial=new SpatialIndex(effective,Math.max(0,...products.map(p=>p.protectionGap??0)), EPS),tops=new Map<number,PlacedBox[]>(),rules=new Map(products.map(p=>[p.id,p]));
  const fixed=fixedPlanSupportGeometry(result.container,result.clearance,result.pallets);
  fixed.products.forEach(p=>rules.set(p.id,p));fixed.boxes.forEach(b=>indexSupport(tops,b,rules));
  const obstacles=[...siteExclusionBoxes(result.container,result.clearance),...palletDeckSupportGeometry(result.pallets??[]).boxes];
  const allBoxes=[...palletAnchors(result.pallets??[]),...result.placements];
  allBoxes.forEach((b,i)=>{spatial.add(b,i);indexSupport(tops,b,rules);});
  const points:Point[]=[{x:0,y:0,z:0},...[...allBoxes,...obstacles].flatMap(b=>[{x:b.x+b.dx,y:b.y,z:b.z},{x:b.x,y:b.y+b.dy,z:b.z},{x:b.x,y:b.y,z:b.z+b.dz}])];
  const unique=[...new Map(points.map(p=>[[p.x,p.y,p.z].join('/'),p])).values()];
  const stride=Math.max(1,Math.ceil(unique.length/240));let geometry=0,supportFailures=0,layerFailures=0;let first:PlacedBox|null=null;
  for(let i=0;i<unique.length;i+=stride)for(const o of orientations){
    const b=makePlacement(p,0,unique[i],o);
    if(b.x+b.dx>effective.length+EPS||b.y+b.dy>effective.width+EPS||b.z+b.dz>effective.height+EPS)continue;
    if (spatial.firstMatch(b, j => bodiesOverlap(b, allBoxes[j], p, rules.get(allBoxes[j].productId))) >= 0) continue;
    if(obstacles.some(o=>overlaps(b,o)))continue;
    geometry++;first??=b;
    const support=supportDetails(b,tops,rules);
    const ids=supportingPalletIds(b,tops.get(supportLevelKey(b.z))??[]);
    if(result.floorPallets&&ids.length&&b.z+b.dz>palletCargoCeiling(result.container,result.clearance,result.floorPallets)+EPS){layerFailures++;continue;}
    if(result.floorPallets&&!result.floorPallets.allowFloorCargo&&b.z<=EPS||p.bottomOnly&&b.z>EPS&&!(result.floorPallets&&Math.abs(b.z-result.floorPallets.height)<EPS)||support.longSupportError||support.ratio+EPS<requiredSupport(p,result.strategy)){supportFailures++;continue;}
    if(p.maxStackLayers>0&&support.layer>p.maxStackLayers){layerFailures++;continue;}
    return {detail:"抽样找到满足几何及承托的候选区域；仍需校验整套配比、累计承重、载重与目标上限。可继续优化验证，不能直接加箱。",candidate:b};
  }
  return {detail:geometry?`抽样发现 ${geometry} 个无碰撞位置，其中 ${supportFailures} 个不满足承托／底置，${layerFailures} 个超过层数上限。`:(orientations.length?"抽样未找到可容纳当前方向箱体的连续空间，可能受空间碎片限制；有限抽样不证明绝对装不下。":"允许的箱体方向无法通过当前柜门。"),candidate:first};
}

/** Internal bounded pallet search. Every returned candidate still needs full-plan validation. */
export function searchPalletContents(request:PackingRequest,base:PlacedPallet,fixedCargo:PlacedBox[],pass:number):PlacedBox[]{
  assertValidRequest(request);
  if(!request.palletBuildStage||request.mode!=="mixed"||request.clearance!==0||!Number.isInteger(pass)||pass<0||pass>3)throw Error("Invalid local pallet search");
  const fixed=palletDeckSupportGeometry([base]);
  const products=[...applyTypeSupport(request.products,request.loadingRules),...palletSupportProducts([base]).map(p=>({...p,quantity:0})),...fixed.products];
  const preferred:SortStrategy=(a,b)=>compareRequired(a,b)||b.priority-a.priority||(request.loadingRules?.cargoOrder==="small-first"?1:-1)*(a.length*a.width*a.height-b.length*b.width*b.height);
  const variants:SortStrategy[]=[preferred,(a,b)=>compareRequired(a,b)||b.height-a.height,(a,b)=>compareRequired(a,b)||b.length*b.width-a.length*a.width,(a,b)=>compareRequired(a,b)||b.weight-a.weight];
  const sort=request.loadingRules?.cargoOrder&&request.loadingRules.cargoOrder!=="auto"?preferred:variants[pass];
  return packMixedWithStrategy({...request,products,practicalTargetUtilization:1},effectiveContainer(request.container,0),sort,[...palletAnchors([base]),...fixed.boxes,...fixedCargo]).filter(b=>!b.supportOnly);
}

/** Internal gap search. The caller validates its immutable source and the complete returned plan. */
export function searchFixedCargo(request:PackingRequest,fixed:PlacedBox[],pass:number,check:RigidCandidateCheck,alignDoor=false):PlacedBox[]{
  assertValidRequest(request);
  if(request.mode!=="mixed"||request.palletBuild||request.floorPallets||!Number.isInteger(pass)||pass<0||pass>3||fixed.length>MAX_VISIBLE_PLACEMENTS)throw Error("Invalid fixed-cargo search");
  const normalized={...request,products:applyTypeSupport(request.products,request.loadingRules)};
  const sorts:SortStrategy[]=[(a,b)=>compareRequired(a,b)||b.priority-a.priority||b.length*b.width*b.height-a.length*a.width*a.height,(a,b)=>compareRequired(a,b)||b.weight-a.weight,(a,b)=>compareRequired(a,b)||a.height-b.height,(a,b)=>compareRequired(a,b)||a.length*a.width-b.length*b.width];
  return packMixedWithStrategy(normalized,effectiveContainer(request.container,request.clearance),sorts[pass],fixed,check,alignDoor);
}

/** Retain locked boxes, their support closure and complete kits; only rebuild the free remainder. */
export function improvePacking(original: PackingResult, products: ProductInput[], pass = 0): PackingResult {
  if(original.palletization)throw new Error("Prebuilt pallet loads must be regenerated as complete units.");
  products = applyTypeSupport(products, original.loadingRules);
  const request: PackingRequest = {floorPallets:original.floorPallets,loadingRules:original.loadingRules,mode:original.mode,strategy:original.strategy,container:original.container,clearance:original.clearance,practicalTargetUtilization:original.practicalTargetUtilization,products};
  const baseline=restorePackingSnapshot(request,{strategy:original.strategy,placements:original.placements,pallets:original.pallets});
  const lockedBases = new Set(original.pallets?.filter(p => p.locked).map(p => p.id));
  const fixed=new Set(original.placements.filter(b=>b.locked || b.palletIds?.some(id=>lockedBases.has(id))).map(b=>b.id));
  let changed=true;
  while(changed){changed=false;for(const b of original.placements){if(!fixed.has(b.id))continue;for(const a of original.placements){if(fixed.has(a.id))continue;const sameSet=Boolean(b.setCode&&a.setCode===b.setCode&&a.setNumber===b.setNumber);const support=bodyContactArea(b,a,products.find(p=>p.id===b.productId),products.find(p=>p.id===a.productId))>EPS;if(sameSet||support){fixed.add(a.id);changed=true;}}}}
  const effective=effectiveContainer(request.container,request.clearance);
  if(request.mode==="single"){
    const n=products.reduce((s,p)=>s+(setCode(p)?unitsPerSet(p):1),0),v=products.reduce((s,p)=>s+p.length*p.width*p.height*bodyVolumeRatio(p)*(setCode(p)?unitsPerSet(p):1),0);
    const units=Math.floor(Math.min(effective.length*effective.width*effective.height/v,MAX_VISIBLE_PLACEMENTS/n,(original.singleCartonLimit??MAX_VISIBLE_PLACEMENTS)/n));
    request.products=products.map(p=>({...p,quantity:units*(setCode(p)?unitsPerSet(p):1)}));
  }
  const supportAnchors = palletAnchors(original.pallets??[]);
  request.products=[...request.products,...palletSupportProducts(original.pallets??[]).map(p=>({...p,quantity:0}))];
  const preferred:SortStrategy=(a,b)=>compareRequired(a,b)||b.priority-a.priority||(original.loadingRules?.cargoOrder==="small-first"?1:-1)*(a.length*a.width*a.height-b.length*b.width*b.height);
  const variants:SortStrategy[]=original.loadingRules?.cargoOrder && original.loadingRules.cargoOrder!=="auto" ? [preferred] : [...strategies,(a,b)=>compareRequired(a,b)||b.weight-a.weight,(a,b)=>compareRequired(a,b)||a.height-b.height,(a,b)=>compareRequired(a,b)||a.length*a.width-b.length*b.width];
  const placements=packMixedWithStrategy(request,effective,variants[Math.abs(pass)%variants.length],[...supportAnchors,...original.placements.filter(b=>fixed.has(b.id))]);
  let candidate:PackingResult;try{candidate=restorePackingSnapshot({...request,products:products},{strategy:original.strategy,placements:placements.filter(b=>!b.supportOnly),pallets:original.pallets,singleCartonLimit:original.singleCartonLimit});}catch{return original;}
  const score=(p:PackingResult)=>weightedScore(p.placements,products);
  if(score(candidate)<score(baseline)||candidate.metrics.loadedCount<baseline.metrics.loadedCount)return original;
  if(score(candidate)===score(baseline)&&executionAudit(candidate).score>=executionAudit(baseline).score)return original;
  candidate.id=`optimized-${Date.now()}-${pass}`;candidate.singleCartonLimit=original.singleCartonLimit;candidate.delivery=original.delivery;candidate.accessConfig=original.accessConfig;
  // This is a local revision. Retain the old registry as draft until explicit issue.
  candidate.deliveryIdentity=original.deliveryIdentity;
  candidate.warnings=[`已保留 ${fixed.size} 个固定／支撑／成套箱位，其余空间完成第 ${pass+1} 轮搜索。`,...candidate.warnings];
  return candidate;
}

/** Internal rigid-unit search: candidate gates run before acceptance, never after trimming. */
export function searchRigidUnits(request: PackingRequest, check: RigidCandidateCheck) {
  assertValidRequest(request);
  if(request.mode!=="mixed"||request.floorPallets||request.palletBuild)throw Error("Invalid rigid-unit search");
  const normalized={...request,products:applyTypeSupport(request.products,request.loadingRules)};
  const output=packMixed(normalized,effectiveContainer(request.container,request.clearance),[],check);
  const placements=orderForLoading(output.placements,normalized.products);
  return {placements,validation:validatePacking(placements,request.container,request.clearance,normalized.products,request.strategy,request.mode)};
}
