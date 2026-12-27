import { readCartonExpansion, type CartonExpansionBackup } from "./carton-expansion";
import { decodeLocalizedWorkspace } from "./workspace-labels";
import {MAX_WORKSPACE_LINE_CARTONS} from "./order-quantity-limit";
import { parseNestingDeltaHeight } from "./nesting";
import { parseShippingMark } from "./shipping-mark";
import {deliveryIdentityState,issueDeliveryIdentity} from "./delivery-identity";
import {FieldEventError} from "./field-notice";
import {parseOrderLine,assertOrderLineIds} from "./order-lines";
import {parsePalletLayerTemplates,type PalletLayerTemplate} from "./pallet-layer";
import {parseLongSupport} from "./long-support";
import {parseSiteExclusions} from "./site-exclusions";
import {parseVehicleEngineering} from "./vehicle-engineering";
import { parseDimensionAllowance } from "./dimension-allowance";
import { parseLoadingWorkflow, parsePalletBuild } from "./loading-workflow";
import { parseShapeFields, withShapeSupport } from "./cargo-shape";
import { parseFloorPalletConfig } from "./floor-pallets";
import { DEFAULT_LOADING_RULES, parseLoadingRules, parseOrientations, CARGO_TYPES } from "./loading-rules";
import type { ContainerSpec, PackingMode, PackingResult, PackingStrategy, ProductInput, LoadingRules, FloorPalletConfig } from "./types";
import { isLengthUnit, isWeightUnit, type LengthUnit, type WeightUnit } from "./units";
import { restorePackingSnapshot } from "./engine-core";
import { ArchivedMeasuredDeckContactError } from "./measured-deck-contact";
import { MAX_CSV_ROWS } from "./spreadsheet-zip";
import {parsePreparedPalletLayout,type PreparedPalletLayout} from "./prepared-pallet-layout";

// Two 20,000-carton plans exceed the former 5 MB import cap.
// The independent per-plan limit is enforced by restorePackingSnapshot.
export const MAX_WORKSPACE_BYTES = 50 * 1024 * 1024;
export type WorkspaceInputs = {
  cartonExpansion?: CartonExpansionBackup;
  palletLayerTemplates?: PalletLayerTemplate[];
  workflow?: import("./types").LoadingWorkflow;
  palletBuild?: import("./types").PalletBuildOptions;
  preparedPalletLayout?: PreparedPalletLayout;
  floorPallets?: FloorPalletConfig;
  loadingRules?: LoadingRules;
  mode: PackingMode;
  strategy: PackingStrategy;
  practicalTargetPercent: number;
  container: ContainerSpec;
  clearance: number;
  products: ProductInput[];
  customContainers: ContainerSpec[];
  targetVolumePercent: number;
  targetWeightPercent: number;
  lengthUnit: LengthUnit;
  weightUnit: WeightUnit;
};

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("备份内容不完整。");
  return value as Record<string, unknown>;
}
function text(value: unknown, max: number): string {
  if (typeof value !== "string" || value.length > max) throw new Error("备份中的名称或标识格式不正确。");
  return value;
}
function number(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) throw new Error("备份中的数字超出有效范围。");
  return value;
}
function integer(value: unknown, min: number, max: number): number {
  const result = number(value, min, max);
  if (!Number.isInteger(result)) throw new Error("箱数、层数和比例必须为整数。");
  return result;
}
function bool(value: unknown): boolean {
  if (typeof value !== "boolean") throw new Error("备份中的装载规则格式不正确。");
  return value;
}
function container(value: unknown): ContainerSpec {
  const v = record(value);
  if (v.category !== undefined && !["container", "truck", "pallet", "other"].includes(v.category as string)) throw new Error("装载空间类别无效。");
  if (v.loadingAccess !== undefined && !["rear", "open"].includes(v.loadingAccess as string)) throw new Error("装载入口无效。");
  return { ...(v.engineering===undefined?{}:{engineering:parseVehicleEngineering(v.engineering,{length:number(v.length),width:number(v.width)})}), ...(v.exclusions===undefined?{}:{exclusions:parseSiteExclusions(v.exclusions,{length:number(v.length),width:number(v.width),height:number(v.height)})}), ...(v.category === undefined ? {} : { category: v.category as ContainerSpec["category"] }), ...(v.loadingAccess === undefined ? {} : { loadingAccess: v.loadingAccess as ContainerSpec["loadingAccess"] }), ...(v.baseHeight === undefined ? {} : { baseHeight: number(v.baseHeight) }), ...(v.specificationNote === undefined ? {} : { specificationNote: text(v.specificationNote, 1000) }), id: text(v.id, 120), name: text(v.name, 120), length: number(v.length),
    width: number(v.width), height: number(v.height), doorWidth: number(v.doorWidth),
    doorHeight: number(v.doorHeight), maxWeight: number(v.maxWeight), ...(v.rearDoorClearanceMm===undefined?{}:{rearDoorClearanceMm:number(v.rearDoorClearanceMm,0,number(v.length))}) };
}
export function parseProductInput(value: unknown): ProductInput {
  const v = record(value);
  if (v.rotationPolicy !== "fixed" && v.rotationPolicy !== "upright" && v.rotationPolicy !== "any") throw new Error("箱型方向规则无效。");
  const color = text(v.color, 7);
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error("箱型颜色无效。");
  if (v.cargoType !== undefined && !CARGO_TYPES.includes(v.cargoType as never)) throw new Error("货物类型无效。");
  const shippingMark = parseShippingMark(v.shippingMark);
  return withShapeSupport({ ...(shippingMark?{shippingMark}:{}), ...(v.nestingDeltaHeightMm===undefined?{}:{nestingDeltaHeightMm:parseNestingDeltaHeight(v.nestingDeltaHeightMm,number(v.height))}), ...(v.orderLine===undefined?{}:{orderLine:parseOrderLine(v.orderLine)}), ...(v.dimensionAllowance===undefined?{}:{dimensionAllowance:parseDimensionAllowance(v.dimensionAllowance)}), ...parseShapeFields(v), ...(v.cargoType === undefined ? {} : { cargoType: v.cargoType as ProductInput["cargoType"] }), ...(v.allowedOrientations === undefined ? {} : { allowedOrientations: parseOrientations(v.allowedOrientations) }), ...(v.minimumSupportRatio === undefined ? {} : { minimumSupportRatio: number(v.minimumSupportRatio, Number.MIN_VALUE, 1) }), ...(v.palletBaseHeight === undefined ? {} : { palletBaseHeight: (() => { const base = number(v.palletBaseHeight); if (base >= number(v.height)) throw new Error("底座必须小于总高。"); return base; })() }), id: text(v.id, 120), sku: text(v.sku, 80), name: text(v.name, 200),
    length: number(v.length), width: number(v.width), height: number(v.height),
    weight: number(v.weight), quantity: integer(v.quantity, 0, MAX_WORKSPACE_LINE_CARTONS),
    ...(v.autoQuantity === undefined ? {} : { autoQuantity: bool(v.autoQuantity) }),
    priority: integer(v.priority, 0, 100), rotationPolicy: v.rotationPolicy,
    stackable: bool(v.stackable), maxStackLayers: integer(v.maxStackLayers, 0, 99),
    mustLoad: v.mustLoad === undefined ? true : bool(v.mustLoad),
    bottomOnly: v.bottomOnly === undefined ? false : bool(v.bottomOnly),
    setCode: v.setCode === undefined ? "" : text(v.setCode, 80),
    unitsPerSet: v.unitsPerSet === undefined ? 1 : integer(v.unitsPerSet, 1, 99),
    ...(v.allowedAboveSkus === undefined ? {} : {allowedAboveSkus: (()=>{if(!Array.isArray(v.allowedAboveSkus)||v.allowedAboveSkus.length>1000)throw new Error("叠放规则无效");return v.allowedAboveSkus.map(s=>text(s,80));})()}),
    ...(v.topLoadByVerticalAxis === undefined ? {} : {topLoadByVerticalAxis: Object.fromEntries(Object.entries(record(v.topLoadByVerticalAxis)).map(([k,n])=>{if(!["length","width","height"].includes(k))throw new Error("承重方向无效");return [k,number(n)];}))}),
    ...(v.source === undefined ? {} : {source:(()=>{const source=record(v.source);if(source.system!=="aftos")throw new Error("来源无效");return {system:"aftos" as const,skuId:text(source.skuId,120),packageId:text(source.packageId,120),orderId:text(source.orderId,120)};})()}),
    ...(v.packaging === undefined ? {} : {packaging: (()=>{const p=record(v.packaging);return {revision:text(p.revision,100),effectiveDate:text(p.effectiveDate,10),notes:text(p.notes,2000)};})()}),
    ...(v.longSupport === undefined ? {} : { longSupport: parseLongSupport(v.longSupport) }),
    ...(v.maxTopLoadKg === undefined ? {} : { maxTopLoadKg: number(v.maxTopLoadKg) }), color });
}
export function parseWorkspaceBackup(contents: string): WorkspaceInputs {
  const file = record(decodeLocalizedWorkspace(contents));
  if (file.format !== "cargo-fit-workspace" || file.version !== 1) {
    throw new Error("请选择“备份工作区”生成的文件；方案结果 JSON 和 CSV 不能用于恢复工作区。");
  }
  const v = record(file.inputs);
  if (v.mode !== "single" && v.mode !== "mixed") throw new Error("计算模式无效。");
  if (v.strategy !== "practical" && v.strategy !== "maximum") throw new Error("算法模式无效。");
  if (!isLengthUnit(v.lengthUnit) || !isWeightUnit(v.weightUnit)) throw new Error("录入单位无效。");
  if (!Array.isArray(v.products) || !v.products.length || v.products.length > MAX_CSV_ROWS) throw new Error("备份的箱型数量无效。");
  if (!Array.isArray(v.customContainers) || v.customContainers.length > 100) throw new Error("自定义柜型数量无效。");
  const products=v.products.map(parseProductInput);assertOrderLineIds(products);
  const preparedPalletLayout=parsePreparedPalletLayout(v.preparedPalletLayout);
  return { ...(preparedPalletLayout?{preparedPalletLayout}:{}), ...(v.palletLayerTemplates===undefined?{}:{palletLayerTemplates:parsePalletLayerTemplates(v.palletLayerTemplates)}), ...(v.workflow===undefined?{}:{workflow:parseLoadingWorkflow(v.workflow,v.mode)}), ...(v.palletBuild===undefined?{}:{palletBuild:parsePalletBuild(v.palletBuild)}), ...(v.floorPallets === undefined ? {} : {floorPallets:parseFloorPalletConfig(v.floorPallets)}), ...(v.loadingRules === undefined ? {} : { loadingRules: parseLoadingRules(v.loadingRules) }), mode: v.mode, strategy: v.strategy, practicalTargetPercent: number(v.practicalTargetPercent, 50, 95),
    container: container(v.container), clearance: number(v.clearance, 0, 50),
    ...(v.cartonExpansion === undefined ? {} : { cartonExpansion: readCartonExpansion(v.cartonExpansion, products) }),
    products, customContainers: v.customContainers.map(container),
    targetVolumePercent: integer(v.targetVolumePercent, 1, 100), targetWeightPercent: integer(v.targetWeightPercent, 1, 100),
    lengthUnit: v.lengthUnit, weightUnit: v.weightUnit };
}
function workspaceCoordinateSnapshot(plan:PackingResult){
  return {deliveryIdentity:plan.deliveryIdentity,workflow:plan.workflow,palletBuild:plan.palletBuild,
    // null preserves "no rules specified" in an older issued plan, even when today's form fills in defaults.
    loadingRules:plan.loadingRules??null,strategy:plan.strategy,singleCartonLimit:plan.singleCartonLimit,
    placements:plan.placements,pallets:plan.pallets,palletization:plan.palletization,delivery:plan.delivery,
    accessConfig:plan.accessConfig,handlingTasks:plan.handlingTasks};
}

type DownloadReplacer = (key:string, value:unknown) => unknown;
export function serializeWorkspaceBackup(inputs: WorkspaceInputs, engineVersion: string, plan?: PackingResult | null, plans?: PackingResult["strategyPlans"], labels?: DownloadReplacer): string {
  return JSON.stringify({ format: "cargo-fit-workspace", version: 1, engineVersion,
    createdAt: new Date().toISOString(), inputs,
    coordinatePlans: Object.fromEntries(Object.entries(plan?.validation.valid?(plans??plan.strategyPlans??{}):{}).filter(([,p])=>p?.validation.valid).map(([key,p])=>[key,workspaceCoordinateSnapshot(p!)])),
    ...(plan?.validation.valid ? { coordinatePlan: workspaceCoordinateSnapshot(plan) } : {}) }, labels, 2);
}

function sameLoadingRules(a:LoadingRules|undefined,b:LoadingRules|undefined){
  const left=a??DEFAULT_LOADING_RULES,right=b??DEFAULT_LOADING_RULES;
  return left.layout===right.layout&&left.search===right.search&&left.cargoOrder===right.cargoOrder
    &&(left.supportByType===undefined)===(right.supportByType===undefined)
    &&CARGO_TYPES.every(kind=>left.supportByType?.[kind]===right.supportByType?.[kind]);
}

function exactLegacyDefaults(value:unknown){
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  const raw=value as Record<string,unknown>;
  return Object.keys(raw).length===3&&raw.layout===DEFAULT_LOADING_RULES.layout
    &&raw.search===DEFAULT_LOADING_RULES.search&&raw.cargoOrder===DEFAULT_LOADING_RULES.cargoOrder;
}

function checkedArchivedRules(value:unknown){
  const raw=record(value);
  if(Object.keys(raw).some(key=>!["layout","search","cargoOrder","supportByType"].includes(key)))throw loadingRulesMismatch();
  try{return parseLoadingRules(raw);}catch{throw loadingRulesMismatch();}
}

function loadingRulesMismatch(){
  return new FieldEventError("归档箱位的装载规则与工作区不一致，未恢复箱位。","Archived position loading rules do not match the workspace; positions were not restored.");
}

export function restoreWorkspacePlans(contents: string, inputs: WorkspaceInputs) {
  const raw=record(decodeLocalizedWorkspace(contents));
  const request={workflow:inputs.workflow,palletBuild:inputs.palletBuild,floorPallets:inputs.workflow==="pallet-only"||inputs.workflow==="palletized"?undefined:inputs.floorPallets,loadingRules:inputs.loadingRules,mode:inputs.mode,strategy:inputs.strategy,practicalTargetUtilization:inputs.practicalTargetPercent/100,container:inputs.container,clearance:inputs.clearance,products:inputs.products};
  const restoreCoordinates=(value:unknown)=>{
    const snapshot=record(value);
    if(Object.hasOwn(snapshot,"loadingRules")){
      const stored=snapshot.loadingRules===null?undefined:checkedArchivedRules(snapshot.loadingRules);
      const workspace=record(raw.inputs).loadingRules;
      if((workspace!==undefined&&!sameLoadingRules(stored,checkedArchivedRules(workspace)))||!sameLoadingRules(stored,request.loadingRules))throw loadingRulesMismatch();
      return restorePackingSnapshot({...request,loadingRules:stored},snapshot);
    }
    const restored=restorePackingSnapshot(request,snapshot);
    // Older UI exports sometimes wrote the defaults in inputs after restoring an older
    // plan with no rules. Only try the other *identical settings* representation under
    // full geometry validation, followed by the original checksum and every ID binding.
    if(deliveryIdentityState(restored)==="draft"&&exactLegacyDefaults(request.loadingRules)
      &&exactLegacyDefaults(record(raw.inputs).loadingRules)){
      const withoutDefaults=restorePackingSnapshot({...request,loadingRules:undefined},snapshot);
      if(deliveryIdentityState(withoutDefaults)==="current")return withoutDefaults;
    }
    return restored;
  };
  const plans:NonNullable<PackingResult["strategyPlans"]>={};
  if(raw.coordinatePlans!==undefined)for(const [key,snapshot] of Object.entries(record(raw.coordinatePlans))){if(key!=="practical"&&key!=="maximum")throw new Error("归档算法无效");const p=restoreCoordinates(snapshot);if(p.strategy!==key)throw new Error("算法与坐标不一致");plans[key]=p;}
  const selected=raw.coordinatePlan===undefined?plans[inputs.strategy]??plans.practical??plans.maximum:restoreCoordinates(raw.coordinatePlan);
  return selected?{...selected,strategyPlans:Object.keys(plans).length?{...plans,[selected.strategy]:selected}:undefined}:null;
}

/** Do not announce or download a registered revision until its actual bytes can be restored with the same full registry. */
export function serializeIssuedWorkspaceBackup(inputs:WorkspaceInputs,engineVersion:string,plan:PackingResult,labels?:DownloadReplacer){
  const failure=(cause?:unknown)=>{
    const error=new FieldEventError("版本备份未能还原相同箱位和编号，未登记或下载。请核对方案和输入后重试。","The version backup could not restore the same positions and IDs. Nothing was issued or downloaded. Review the plan and inputs, then try again.");
    if(cause!==undefined)Object.defineProperty(error,"cause",{value:cause,configurable:true});
    return error;
  };
  if(deliveryIdentityState(plan)!=="current")throw failure();
  const backup=serializeWorkspaceBackup(inputs,engineVersion,plan,{[plan.strategy]:plan},labels);
  let restored:PackingResult|null;
  try{restored=restoreWorkspacePlans(backup,parseWorkspaceBackup(backup));}
  catch(error){throw failure(error);}
  // "current" checks the recomputed result and all carton/pallet fingerprints.
  // Check the exact saved metadata as well: no reissue, substitution, or regenerated IDs.
  if(!restored||deliveryIdentityState(restored)!=="current"
    ||JSON.stringify(restored.deliveryIdentity)!==JSON.stringify(plan.deliveryIdentity))throw failure();
  return backup;
}

/** Editing can recover original inputs, but no archived coordinates that now
 * fail measured deck contact may become a saved/reviewed result. */
export function restoreWorkspaceForEditing(contents:string){
 const inputs=parseWorkspaceBackup(contents);
 try{return {inputs,plan:restoreWorkspacePlans(contents,inputs),discardedMeasuredDeckCoordinates:false};}
 catch(error){
  if(!(error instanceof ArchivedMeasuredDeckContactError))throw error;
  return {inputs,plan:null,discardedMeasuredDeckCoordinates:true};
 }
}

/** Restoring a version preserves its identity; explicitly copying creates a new plan lineage. */
export function forkWorkspaceBackup(contents:string):string {
 const inputs=parseWorkspaceBackup(contents),plan=restoreWorkspacePlans(contents,inputs);
 if(!plan)return contents;
 const plans=Object.fromEntries(Object.entries(plan.strategyPlans??{[plan.strategy]:plan}).map(([key,p])=>[key,p!.deliveryIdentity?issueDeliveryIdentity(p!,true):p!]));
 const selected=plans[plan.strategy]??(plan.deliveryIdentity?issueDeliveryIdentity(plan,true):plan);
 return serializeWorkspaceBackup(inputs,plan.engineVersion,selected,plans);
}
