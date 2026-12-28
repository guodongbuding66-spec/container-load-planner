import {assertAccessorySupportWorkflow} from "./accessory-support";
import {accessoryProductErrors} from "./container-accessories";
import { pack } from "./engine";
import { palletizeThenPack } from "./palletize";
import { parseLoadingWorkflow, parsePalletBuild } from "./loading-workflow";
import { automaticGroups, resolveKitQuantities } from "./automatic-quantities";
import { packAutomaticOrder } from "./automatic-packing";
import type { PackingRequest, PackingResult } from "./types";

export function packLoadingWorkflow(request: PackingRequest, wallSearch?: Parameters<typeof pack>[1]): PackingResult {
  assertAccessorySupportWorkflow(request);
  if(request.workflow==="pallet-only"&&request.container.exclusions?.length)throw Error("只打托模式没有柜内区域；请先清除区域或切换装柜 / Pallet-only mode has no vehicle site regions");
  if(accessoryProductErrors(request.container,new Set(request.products.map(p=>p.id))).length)throw Error("Unknown accessory cargo reference / 附件关联了不存在的货物");
  const workflow = parseLoadingWorkflow(request.workflow, request.mode);
  if (request.mode === "mixed" && request.products.some(product => product.autoQuantity)) {
    if (workflow === "palletized" && request.palletBuild) {
      const build = parsePalletBuild(request.palletBuild);
      const products = resolveKitQuantities(request.products);
      if (automaticGroups(products).length > 1) throw Error("一次只留空一个产品或整套，其余请填写数量 / Leave one product or complete kit blank at a time");
      if (request.preparedPalletLayout) throw Error("请保留人工方案，另用自动打托试算余量 / Keep the manual layout and use automatic preparation in a copy");
      return palletizeThenPack({...request, workflow, products, floorPallets:undefined},build.config,build.mix,build.maxPallets,build).plan;
    }
    if (workflow !== "direct") throw new Error("请设置托盘方案或填写实际箱数。仅打托没有目标柜。 / Set up pallet loading or enter actual carton quantities. Pallet-only mode has no vehicle.");
    return { ...packAutomaticOrder(request), workflow };
  }
  if (workflow === "pallet-only" || workflow === "palletized") {
    const build = parsePalletBuild(request.palletBuild);
    if (request.mode !== "mixed") throw new Error("打托需要录入订单数量");
    return palletizeThenPack({ ...request, floorPallets: undefined, workflow }, build.config, build.mix, build.maxPallets, build).plan;
  }
  if (workflow === "single-capacity" && request.mode !== "single" || workflow === "direct" && request.mode !== "mixed") throw new Error("装载方式与计算模式不一致");
  return { ...pack(request,wallSearch), workflow };
}
