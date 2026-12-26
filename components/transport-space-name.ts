import {displayContainer} from "../lib/packing/display-examples";
import type {ContainerSpec} from "../lib/packing/types";
import {getAppLanguage,tr} from "./language";

/** Translate only a known, unedited preset. An imported or renamed space may
 * share its name with a UI label, or even its ID with a preset. */
export function transportSpaceName(space: Pick<ContainerSpec,"id"|"name">) {
  if(space.id==="custom-draft")return tr("自定义柜型（未保存）");
  return displayContainer(space,getAppLanguage());
}
