import {verifyFilledOrder} from "./verify-v14.mjs";
import assert from "node:assert/strict";

const products = ["FIXED", "KIT-A", "KIT-B", "KIT-C", "SKIP"].map((sku, i) => ({
  id: sku, sku, name: sku, length: 100, width: 100, height: 100, weight: 10,
  quantity: i === 0 ? 4 : i === 4 ? 0 : 1, priority: 50, color: "#2f7f89",
  rotationPolicy: "upright", stackable: true, maxStackLayers: 0,
  ...(i > 0 && i < 4 ? { setCode: "AUTO-KIT", unitsPerSet: 1 } : {}),
}));
const container = {
  id: "auto-qa", name: "Auto-fill fixture", category: "container",
  length: 1000, width: 1000, height: 1000, doorWidth: 1000, doorHeight: 1000, maxWeight: 100,
};
const workspace = { workflow: "direct", mode: "mixed", strategy: "practical", clearance: 0, container, products };
const storageKey = "cargo-fit-workspace-v1";

export async function verifyAutomaticQuantities(page, capture) {
  await page.addInitScript(({ storageKey, workspace }) => {
    const seeded = "cargofit-qa-auto-quantity-seeded";
    if (sessionStorage.getItem(seeded)) return;
    localStorage.setItem(storageKey, JSON.stringify(workspace));
    sessionStorage.setItem(seeded, "1");
  }, { storageKey, workspace });
  const openCargo = async () => {
    await page.locator('main[data-workflow-step="1"][data-loading-workflow="direct"][aria-busy="false"]').waitFor();
    await page.getByRole("button", { name: /^(下一步 · 底托选项|Next · Floor options)$/ }).click();
    await page.getByRole("button", { name: /^(下一步 · 录入货物|Next · Cargo)$/ }).click();
  };
  const quantity = sku => page.getByRole("textbox", { name: new RegExp(`^${sku} (需求箱数|Cartons)$`) })
    .filter({ visible: true });
  const openCarton = async sku => {
    const card = page.locator(".mobile-cargo-card > summary").filter({ hasText: sku });
    // A new stage can be selected before its deferred cargo rows mount.
    // Wait for the actual responsive control before deciding whether to
    // expand the mobile summary. Still require the real input and its value.
    const field = quantity(sku);
    await card.filter({ visible: true }).or(field).first().waitFor();
    if (!await field.isVisible()) await card.click();
    await field.waitFor();
  };

  await page.reload({ waitUntil: "domcontentloaded" });
  await openCargo();
  await openCarton("FIXED");
  assert.equal(await quantity("FIXED").inputValue(), "4");
  for (const sku of ["KIT-A", "KIT-B", "KIT-C"]) {
    await openCarton(sku);
    const input = quantity(sku);
    assert.equal(await input.inputValue(), "1");
    await input.fill("");
    await input.press("Tab");
    assert.equal(await input.getAttribute("aria-invalid"), "false");
    assert.match(await input.getAttribute("placeholder"), /^(自动|Auto)$/);
  }
  await openCarton("SKIP");
  assert.equal(await quantity("SKIP").inputValue(), "0");
  await page.waitForFunction(key => {
    const items = JSON.parse(localStorage.getItem(key) || "{}").products ?? [];
    return items.slice(1, 4).every(p => p.quantity === 0 && p.autoQuantity) && items.length === 5;
  }, storageKey);

  await page.reload({ waitUntil: "domcontentloaded" });
  await openCargo();
  await openCarton("KIT-A");
  assert.equal(await quantity("KIT-A").inputValue(), "");
  await capture("auto-quantity-input");
  await page.getByRole("button", { name: /^(快捷直算|Quick calculate)$/ }).click();
  const result = page.getByRole("region", { name: /^(自动补装结果|Auto-fill result)$/ });
  await result.getByText(/AUTO-KIT · 2 (完整套|complete kits)/).waitFor({ timeout: 60_000 });
  await page.waitForFunction(() => {
    const strategies = [...document.querySelectorAll(".result-strategy-switch button small")];
    return strategies.length === 2 && strategies.every(label => /10\s/.test(label.textContent));
  });
  await page.locator(".result-strategy-switch button").last().click();
  await result.getByText(/AUTO-KIT · 2 (完整套|complete kits)/).waitFor();
  await capture("auto-quantity-result");
  await verifyFilledOrder(page, result);
}
