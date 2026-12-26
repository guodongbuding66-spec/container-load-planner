import { displayDemoField, displayExample, displayPallet, displayContainer, displayZone } from "./display-examples";
import { palletBaseModel } from "./pallet-base-library";
import { TRANSPORT_PRESETS } from "./transport-library";
import { translateDiagnostic, translateUi, type UiLanguage } from "./translate-ui";
import type { ProductInput, StrategyGuidance } from "./types";
import { demoProducts } from "./workspace-labels";

type NamedRow = Pick<ProductInput, "id"|"sku"|"name"|"orderLine">;
type SavedLabels = {name?:string; pallet?:number; customer?:string; destination?:string; exclusion?:true; specificationNote?:string};

export function localizedOrderRow<T extends NamedRow>(row:T, language:UiLanguage):T {
  if (!demoProducts.some(p => p.id === row.id && p.sku === row.sku)) return row;
  const name = displayExample(row.id, row.sku, row.name, language);
  const line = row.orderLine;
  if (!line) return name === row.name ? row : {...row, name};
  const customer = displayDemoField(row.id,line.customer,language);
  const destination = displayDemoField(row.id,line.destination,language);
  return {...row, name, orderLine:{...line,customer,destination}};
}

// Translate human-facing labels, never SKU, identifiers, user-defined text,
// coordinates, machine enums or release state. Repeated carton coordinates
// recover their names from the source product during snapshot validation.
export function localizedDownloadReplacer(language:UiLanguage, workspace = false) {
  // JSON.stringify passes the root before any of its fields. Match only
  // diagnostics owned by that plan, never same-named entries in customer data.
  let root: unknown;
  return function(this:unknown, key:string, value:unknown) {
    if (key === "") root = value;
    if (!workspace && this === root && key === "warnings" && Array.isArray(value))
      return value.map(w => typeof w === "string" ? translateDiagnostic(w, language) : w);
    if (!workspace && this === root && key === "strategyComparison" && value && typeof value === "object"
        && "guidance" in value && Array.isArray(value.guidance)) {
      const guidance = value.guidance.map((item:StrategyGuidance) => {
        if (!item || !["adopted","review","blocked","matched"].includes(item.level)
            || typeof item.title !== "string" || typeof item.detail !== "string") return item;
        return {...item, title:translateDiagnostic(item.title,language), detail:translateDiagnostic(item.detail,language)};
      });
      return {...value, guidance};
    }
    if (!value || typeof value !== "object" || !("name" in value) || typeof value.name !== "string") return value;
    const row = value as NamedRow & {presetId?:string; productId?:string; kind?:string; specificationNote?:string};
    const labels:SavedLabels = {};
    let translated: typeof row;
    if (typeof row.presetId === "string") {
      const pallet = palletBaseModel(row.presetId);
      if (!pallet || !pallet.label.includes(row.name)) return value;
      translated = {...row,name:displayPallet({name:row.name,presetId:row.presetId},language)};
      labels.pallet = pallet.label.indexOf(row.name);
    } else if (typeof row.sku === "string") {
      translated = row.productId
        ? {...row,name:displayExample(row.productId,row.sku,row.name,language)}
        : localizedOrderRow(row,language);
      for (const field of ["customer","destination"] as const) {
        if (row.orderLine?.[field] !== translated.orderLine?.[field]) labels[field] = translated.orderLine?.[field];
      }
    } else if (typeof row.id==="string" && (row.kind==="obstacle" || row.kind==="reserved")) {
      const name=displayZone(row,language);
      if (name===row.name) return value;
      translated={...row,name};
      labels.exclusion=true;
    } else {
      const preset=TRANSPORT_PRESETS.find(c=>c.id===row.id);
      if (!preset) return value;
      translated={...row,name:displayContainer(row,language)};
      if (preset.specificationNote && row.specificationNote===preset.specificationNote) {
        const note=translateUi(preset.specificationNote,language);
        if (note!==row.specificationNote) {
          translated.specificationNote=note;
          labels.specificationNote=note;
        }
      }
    }
    if (row.name !== translated.name) labels.name = translated.name;
    if (!labels.name && !labels.customer && !labels.destination && !labels.specificationNote) return value;
    return workspace && !row.productId ? {...translated, _cargoFitBuiltIn:labels} : translated;
  };
}

export function localizedReleaseReason(language:UiLanguage, zh?:string, en?:string) {
  const reason = zh ? translateUi(zh,language,en) : en ? translateUi(en,language) : null;
  return { locale:language, reason, reasonZh:language === "zh" ? reason : null, reasonEn:language === "en" ? reason : null };
}
