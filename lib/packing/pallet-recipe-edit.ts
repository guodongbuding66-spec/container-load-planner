import { MAX_PACKAGING_SPECIFICATIONS, palletSpecifications } from "./pallet-specifications";
import type { FloorPalletConfig, PalletBuildOptions, PalletBuildSpecification, ProductInput } from "./types";

export function canSuggestPalletSize(config: FloorPalletConfig) {
  return !config.packaging?.baseProfile && !config.packaging?.measurements &&
    !config.packaging?.deckSupports?.length && !config.forkInterface && !config.crateBearing;
}

export type PalletRecipePatch = Partial<Pick<PalletBuildSpecification,"config"|"cartonLimit"|"productIds">> & {redesigned?:boolean;automaticQuantity?:boolean};

/** Apply the displayed recipe to the selected specification in one transaction. */
export function withPalletRecipe(build: PalletBuildOptions, id: string, patch: PalletRecipePatch, products?: readonly ProductInput[]): PalletBuildOptions {
  const specs = palletSpecifications(build);
  let spec = specs.find(s => s.id === id);
  const sameCargo = (ids:readonly string[]|undefined) => !!ids && !!patch.productIds && ids.length===patch.productIds.length && ids.every(id=>patch.productIds!.includes(id));
  // A shared design must remain available to the other order rows. Split its
  // eligibility before replacing it, rather than narrowing away their packaging.
  if (patch.productIds?.length && products && spec) {
    const exact = specs.find(s=>sameCargo(s.productIds));
    const shared = specs.find(s=>s.maxPallets>0 && s.productIds && patch.productIds!.every(productId=>s.productIds!.includes(productId)));
    if (exact || spec.productIds && !patch.productIds.every(productId=>spec!.productIds!.includes(productId)) && shared) {
      spec = exact ?? shared!;
      id = spec.id;
    }
    const eligible = spec.productIds ?? products.map(p=>p.id);
    if (patch.productIds.every(productId=>eligible.includes(productId))) {
      const remaining = eligible.filter(productId=>!patch.productIds!.includes(productId));
      if (remaining.length) {
        if (specs.length + 1 + (patch.redesigned ? 1 : 0) > MAX_PACKAGING_SPECIFICATIONS) throw new Error("包装规格已达上限，请先腾出位置保留其他货物包装 / Free a specification slot to retain the other cargo packaging");
        let retainedId = `remaining-${id}`;
        while (specs.some(s=>s.id===retainedId)) retainedId += "-old";
        const retained = {...structuredClone(spec),id:retainedId,productIds:remaining};
        const narrowed = id === "primary"
          ? {...build,primaryRule:{...build.primaryRule,maxPallets:spec.maxPallets,cartonLimit:spec.cartonLimit,productIds:patch.productIds}}
          : {...build,additionalSpecs:build.additionalSpecs?.map(s=>s.id===id?{...s,productIds:patch.productIds}:s)};
        return withPalletRecipe({...narrowed,additionalSpecs:[...narrowed.additionalSpecs??[],retained]},id,patch);
      }
    }
  }
  if(patch.productIds && spec?.productIds && !sameCargo(spec.productIds)) {
    const existing=specs.find(s=>sameCargo(s.productIds));
    if(existing){spec=existing;id=existing.id;}
    else {
      if(specs.length>=MAX_PACKAGING_SPECIFICATIONS)throw new Error("包装规格已达上限 / Packaging specification limit reached");
      let nextId=`recipe-${id}`;while(specs.some(s=>s.id===nextId))nextId+="-new";
      const {redesigned,automaticQuantity,...changes}=patch;
      const next={...spec,...changes,id:nextId,maxPallets:automaticQuantity?200:spec.maxPallets,...(redesigned?{stackLayers:1,maxTopLoadKg:0}:{})};
      return {...build,maxPallets:patch.automaticQuantity?200:build.maxPallets,additionalSpecs:[...build.additionalSpecs??[],next]};
    }
  }
  if (!spec) throw new Error("包装规格已变化，请重新预览 / Packaging specification changed. Preview again");
  const {redesigned, automaticQuantity, ...changes} = patch;
  const next = {...spec, ...changes, ...(automaticQuantity?{maxPallets:200}:{})};
  if(automaticQuantity)build={...build,maxPallets:200};
  let additionalSpecs = build.additionalSpecs;
  if (redesigned) {
    const specs = palletSpecifications(build);
    if (specs.length >= MAX_PACKAGING_SPECIFICATIONS) throw new Error("请先腾出一个包装规格位置以保留旧包装 / Free one specification slot to retain the old packaging");
    if (!changes.config || !canSuggestPalletSize(changes.config)) throw new Error("请先生成新包装预览 / Generate a new packaging preview first");
    let archiveId = `previous-${id}`;
    while (specs.some(s=>s.id===archiveId)) archiveId += "-old";
    additionalSpecs = [...build.additionalSpecs??[], {...structuredClone(spec),id:archiveId,maxPallets:0}];
    next.stackLayers = 1;
    next.maxTopLoadKg = 0;
  }
  if (id === "primary") return {...build, config:next.config,
    ...(redesigned?{additionalSpecs,stackLayers:1,maxTopLoadKg:0}:{}),
    primaryRule:{...build.primaryRule, maxPallets:next.maxPallets, productIds:next.productIds, cartonLimit:next.cartonLimit}};
  return {...build, additionalSpecs:additionalSpecs?.map(s => s.id === id ? next : s)};
}
