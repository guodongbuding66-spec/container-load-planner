import {palletBaseModel} from "./pallet-base-library";
import {CONTAINER_PRESETS,SAMPLE_PRODUCTS} from "./presets";
import {translateUi,type UiLanguage} from "./translate-ui";
import type {ContainerSpec} from "./types";

// Only render known built-ins in the requested language. Preserve reference
// numbers, customer-entered titles and the canonical values used by backups.
export function displayPallet(p: {name:string; presetId:string}, locale:UiLanguage){
  const model=palletBaseModel(p.presetId);
  if(!model || !model.label.includes(p.name)) return p.name;
  return translateUi(model.label[0],locale,model.label[1]);
}
export function displayContainer(c:ContainerSpec,locale:UiLanguage){
  return CONTAINER_PRESETS.some(p=>p.id===c.id&&p.name===c.name)?translateUi(c.name,locale):c.name;
}
export function displayExample(id:string,sku:string,name:string,locale:UiLanguage){
  if (id==="case-GRID-01"&&sku==="GRID-01"&&name==="Synthetic standard carton") return translateUi("示例标准箱",locale,name);
  if (id==="case-PALLET-SAMPLE"&&sku==="PALLET-SAMPLE"&&name==="Synthetic wood-block pallet cartons") return translateUi("木托盘示例纸箱",locale,name);
  return SAMPLE_PRODUCTS.some(p=>p.id===id&&p.sku===sku&&p.name===name)?translateUi(name,locale):name;
}
export function displayDemoField(id:string,value:string,locale:UiLanguage){
  return value==="Demo"&&SAMPLE_PRODUCTS.some(p=>p.id===id)?translateUi("示例",locale,"Demo"):value;
}
