import {assertAccessorySupportWorkflow} from "./accessory-support";
import {accessoryProductErrors} from "./container-accessories";
import { pack } from "./engine";
import { palletizeThenPack } from "./palletize";
import { parseLoadingWorkflow, parsePalletBuild } from "./loading-workflow";
import { packAutomaticOrder } from "./automatic-packing";
import type { PackingRequest, PackingResult } from "./types";

export function packLoadingWorkflow(request: PackingRequest): PackingResult {
  assertAccessorySupportWorkflow(request);
  if(request.workflow==="pallet-only"&&request.container.exclusions?.length)throw Error("只打托模式没有柜内区域；请先清除区域或切换装柜 / Pallet-only mode has no vehicle site regions");
  if(accessoryProductErrors(request.container,new Set(request.products.map(p=>p.id))).length)throw Error("Unknown accessory cargo reference / 附件关联了不存在的货物");
  const workflow = parseLoadingWorkflow(request.workflow, request.mode);
  if (request.mode === "mixed" && request.products.some(product => product.autoQuantity)) {
    if (workflow !== "direct") throw new Error("留空自动测算适用于直接装柜。请填写打托货物的实际箱数。 / Blank quantities use direct loading. Enter actual quantities to prepare pallet loads.");
    return { ...packAutomaticOrder(request), workflow };
  }
  if (workflow === "pallet-only" || workflow === "palletized") {
    const build = parsePalletBuild(request.palletBuild);
    if (request.mode !== "mixed") throw new Error("打托需要录入订单数量");
    return palletizeThenPack({ ...request, floorPallets: undefined, workflow }, build.config, build.mix, build.maxPallets, build).plan;
  }
  if (workflow === "single-capacity" && request.mode !== "single" || workflow === "direct" && request.mode !== "mixed") throw new Error("装载方式与计算模式不一致");
  return { ...pack(request), workflow };
}
