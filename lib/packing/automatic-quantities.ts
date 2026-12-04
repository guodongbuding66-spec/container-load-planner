import { collectSetGroups, normalizedSetCode, normalizedUnitsPerSet } from "./set-utils";
import type { PlacedBox, ProductInput } from "./types";

/** A partially specified kit takes its demand from the explicit components. */
export function resolveKitQuantities(products: readonly ProductInput[]): ProductInput[] {
  const inferred = new Map<string, number>();
  for (const group of collectSetGroups([...products]).values()) {
    const fixed = group.filter(product => !product.autoQuantity);
    if (fixed.length === group.length || fixed.length === 0) continue;
    const sets = Math.min(...fixed.map(product => Math.floor(product.quantity / normalizedUnitsPerSet(product))));
    for (const product of group) {
      if (product.autoQuantity) inferred.set(product.id, sets * normalizedUnitsPerSet(product));
    }
  }
  return products.map(product => inferred.has(product.id)
    ? { ...product, autoQuantity: undefined, quantity: inferred.get(product.id)! }
    : product);
}

/** Each wholly automatic kit competes as a complete unit; loose rows remain independent. */
export function automaticGroups(products: readonly ProductInput[]): ProductInput[][] {
  const auto = products.filter(product => product.autoQuantity);
  return [
    ...collectSetGroups(auto).values(),
    ...auto.filter(product => !normalizedSetCode(product)).map(product => [product]),
  ];
}

export function placedQuantities(placements: readonly Pick<PlacedBox, "productId">[]): Map<string, number> {
  const loaded = new Map<string, number>();
  for (const { productId } of placements) loaded.set(productId, (loaded.get(productId) ?? 0) + 1);
  return loaded;
}

/** Report only the automatic stock placed in the validated coordinates, never the trial ceiling. */
export function resolvePlacedQuantities(
  products: readonly ProductInput[],
  loaded: ReadonlyMap<string, number>,
): ProductInput[] {
  return resolveKitQuantities(products).map(product => product.autoQuantity
    ? { ...product, autoQuantity: undefined, quantity: loaded.get(product.id) ?? 0 }
    : product);
}
