import { normalizeNumericDraft } from "./numeric-draft";
import type { ContainerSpec, ProductInput } from "./types";
import { CONTAINER_PRESETS } from "./presets";

export const FREIGHT_CURRENCIES = ["USD", "EUR", "CNY", "GBP", "CAD", "AUD"] as const;
export type FreightCurrency = typeof FREIGHT_CURRENCIES[number];
export type ShipmentCountUnit = "cartons" | "sets";
export const MAX_COMPARISON_COUNT = 1_000_000_000;

export function isFreightCurrency(value: string): value is FreightCurrency {
  return FREIGHT_CURRENCIES.some(currency => currency === value);
}

// The supported currencies all have two decimal places. Normalize the same
// ungrouped keyboard input as other workbench fields, but parse the raw cents
// directly rather than rounding the user's input through a binary float.
export function parseFreightRate(value: string, locale?: string): bigint | null {
  const normalized = normalizeNumericDraft(value, locale);
  if (!/^(?:[0-9]{1,12}(?:\.[0-9]{0,2})?|\.[0-9]{1,2})$/.test(normalized)) return null;
  const [integer = "", fraction = ""] = normalized.split(".");
  return BigInt((integer || "0") + fraction.padEnd(2, "0"));
}

/** Classic container presets predate the optional category field (e.g. 40HQ). */
export function canCopyCurrentContainerCartons(
  valid: boolean,
  space: Pick<ContainerSpec, "id" | "category">,
  products: readonly Pick<ProductInput, "cargoType" | "cargoShape">[],
): boolean {
  const isContainer = space.category === "container"
    || (space.category === undefined && CONTAINER_PRESETS.some(preset => preset.id === space.id));
  return valid && isContainer && products.length > 0
    && products.every(product =>
      (!product.cargoType || product.cargoType === "carton") && (!product.cargoShape || product.cargoShape === "box"));
}

type AnnualFreightInput = {
  unit: ShipmentCountUnit | null;
  currency: FreightCurrency | null;
  annualQuantity: number | null;
  originalQuantityPerContainer: number | null;
  revisedQuantityPerContainer: number | null;
  originalRateCents: bigint | null;
  revisedRateCents: bigint | null;
};

function isValidCount(value: number | null): value is number {
  return value !== null && Number.isSafeInteger(value) && value >= 1 && value <= MAX_COMPARISON_COUNT;
}

export function comparisonCartonsFromPlan(valid: boolean, loadedCartons: number) {
  return valid && isValidCount(loadedCartons) ? loadedCartons : null;
}

export function compareAnnualContainerFreight(input: AnnualFreightInput) {
  const { unit, currency, annualQuantity, originalQuantityPerContainer, revisedQuantityPerContainer,
    originalRateCents, revisedRateCents } = input;
  if ((unit !== "cartons" && unit !== "sets") || !currency || !isFreightCurrency(currency)
    || !isValidCount(annualQuantity) || !isValidCount(originalQuantityPerContainer)
    || !isValidCount(revisedQuantityPerContainer) || originalRateCents === null || originalRateCents < BigInt(0)
    || revisedRateCents === null || revisedRateCents < BigInt(0)) return null;

  const annual = BigInt(annualQuantity);
  const roundUp = (perContainer: number) => {
    const per = BigInt(perContainer);
    return (annual + per - BigInt(1)) / per;
  };
  const originalContainers = roundUp(originalQuantityPerContainer);
  const revisedContainers = roundUp(revisedQuantityPerContainer);
  const originalCostCents = originalContainers * originalRateCents;
  const revisedCostCents = revisedContainers * revisedRateCents;
  return {
    originalContainers,
    revisedContainers,
    originalCostCents,
    revisedCostCents,
    differenceCents: originalCostCents - revisedCostCents,
  };
}

export function formatFreightCents(cents: bigint, currency: FreightCurrency, locale: string) {
  const base = BigInt(100);
  const zero = BigInt(0);
  const remainder = cents % base;
  const whole = cents / base;
  const fraction = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2, useGrouping: false })
    .format(remainder < zero ? -remainder : remainder);
  const signedWhole = cents < zero && whole === zero ? -0 : whole;
  return new Intl.NumberFormat(locale, { style: "currency", currency, currencyDisplay: "code" })
    .formatToParts(signedWhole).map(part => part.type === "fraction" ? fraction : part.value).join("");
}
