import { palletBaseModel } from "./pallet-base-library";
import { CONTAINER_PRESETS, SAMPLE_PRODUCTS } from "./presets";

export const demoProducts = [
  ...SAMPLE_PRODUCTS,
  {id:"case-GRID-01", sku:"GRID-01", name:"Synthetic standard carton"},
  {id:"case-PALLET-SAMPLE", sku:"PALLET-SAMPLE", name:"Synthetic wood-block pallet cartons"},
];

// Internal storage keeps canonical values. A downloaded workspace can be
// restored even when the original locale catalogue isn't loaded or has changed.
// Only known preset identities are eligible. Never replace a field edited by
// the customer after export, nor use file data to select arbitrary properties.
export function decodeLocalizedWorkspace(contents: string): unknown {
  if (!contents.includes('"_cargoFitBuiltIn"')) return JSON.parse(contents);
  return JSON.parse(contents, (_key, obj) => {
    if (!obj || typeof obj !== "object" || !Object.hasOwn(obj,"_cargoFitBuiltIn")) return obj;
    const labels = obj._cargoFitBuiltIn;
    delete obj._cargoFitBuiltIn;
    if (!labels || typeof labels !== "object") return obj;
    const product = demoProducts.find(p => p.id === obj.id && p.sku === obj.sku);
    if (typeof labels.name === "string" && obj.name === labels.name) {
      const source = labels.pallet === 0 || labels.pallet === 1
        ? palletBaseModel(obj.presetId)?.label[labels.pallet as 0|1]
        : product?.name ?? CONTAINER_PRESETS.find(c => c.id === obj.id && obj.sku === undefined)?.name;
      if (source !== undefined) obj.name = source;
    }
    if (product && obj.orderLine && typeof obj.orderLine === "object") {
      for (const field of ["customer", "destination"] as const) {
        if (typeof labels[field] === "string" && obj.orderLine[field] === labels[field]) obj.orderLine[field] = "Demo";
      }
    }
    return obj;
  });
}