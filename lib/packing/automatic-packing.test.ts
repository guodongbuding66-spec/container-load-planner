import { describe, expect, it } from "vitest";
import { buildOrderRowsCsv, parseProductsCsv } from "./csv";
import { combineStrategyResults, recommendedPracticalTarget, restorePackingSnapshot } from "./engine";
import { DEFAULT_PALLET_BUILD } from "./loading-workflow";
import { packLoadingWorkflow } from "./pack-loading";
import { updateOrderQuantities } from "./order-lines";
import { CONTAINER_PRESETS } from "./presets";
import { auditPackingResult } from "./result-audit";
import { parseSmartCargoText, smartRowsToProducts } from "./smart-import";
import { createOrderSpreadsheet, parseSpreadsheet } from "./spreadsheet";
import { parseProductInput } from "./workspace-file";
import type { PackingRequest, ProductInput } from "./types";

const standard = CONTAINER_PRESETS.find(container => container.id === "40hq")!;
const colors = ["#98a245"];
function carton(id: string, options: Partial<ProductInput> = {}): ProductInput {
  return {
    id, sku: id, name: id, length: 100, width: 100, height: 100, weight: 10,
    quantity: 0, priority: 50, rotationPolicy: "upright", stackable: true,
    maxStackLayers: 0, color: colors[0], ...options,
  };
}
function request(products: ProductInput[]): PackingRequest {
  return {
    mode: "mixed", workflow: "direct", strategy: "maximum", clearance: 0,
    container: { ...standard, length: 1000, width: 1000, height: 1000, maxWeight: 100, doorWidth: 1000, doorHeight: 1000 },
    products,
  };
}

describe("blank order quantities", () => {
  it("reserves fixed cartons, fills complete kits at their entered ratios, and keeps zero explicit", () => {
    const input = request([
      carton("fixed", { quantity: 4 }),
      carton("kit-A", { setCode: "kit", unitsPerSet: 1, autoQuantity: true }),
      carton("kit-B", { setCode: "kit", unitsPerSet: 2, autoQuantity: true }),
      carton("skip", { quantity: 0 }),
    ]);
    const plan = packLoadingWorkflow(input);
    expect(plan.validation.valid).toBe(true);
    expect(plan.metrics.loadedCount).toBe(10);
    expect(plan.summaries.map(s => [s.requested, s.loaded])).toEqual([[4, 4], [2, 2], [4, 4], [0, 0]]);
    expect(plan.setSummaries[0]).toMatchObject({ requestedSets: 2, loadedSets: 2, unloadedSets: 0 });
    expect(auditPackingResult(plan, input.products).hasErrors).toBe(false);
    expect(restorePackingSnapshot(input, plan).setSummaries).toEqual(plan.setSummaries);
  });

  it("infers a partially entered kit and fills a loose blank row independently", () => {
    const input = request([
      carton("known", { setCode: "kit", unitsPerSet: 1, quantity: 2 }),
      carton("inferred", { setCode: "kit", unitsPerSet: 2, autoQuantity: true }),
      carton("loose", { autoQuantity: true, unitsPerSet: 7 }),
    ]);
    const plan = packLoadingWorkflow(input);
    expect(plan.validation.valid).toBe(true);
    expect(plan.summaries.map(s => [s.requested, s.loaded])).toEqual([[2, 2], [4, 4], [4, 4]]);
    expect(input.products[2]).toMatchObject({ quantity: 0, autoQuantity: true });
  });

  it("reports an actual fixed shortfall and stops filling", () => {
    const input = request([carton("fixed", { quantity: 11 }), carton("automatic", { autoQuantity: true })]);
    const plan = packLoadingWorkflow(input);
    expect(plan.validation.valid).toBe(true);
    expect(plan.summaries.map(s => [s.requested, s.loaded])).toEqual([[11, 10], [0, 0]]);
    expect(plan.warnings[0]).toContain("自动补装已暂停");
    expect(() => packLoadingWorkflow({ ...input, workflow: "pallet-only" })).toThrow("直接装柜或先打托再装柜");
    expect(() => packLoadingWorkflow({ ...input, workflow: "palletized" })).toThrow("打托配置无效");
  });

  it("loads a wholly blank order and preserves blanks in CSV, Excel and a saved draft", async () => {
    const products = [carton("auto", { autoQuantity: true }), carton("skip")];
    const plan = packLoadingWorkflow(request(products));
    expect(plan.summaries.map(s => s.loaded)).toEqual([10, 0]);
    const csv = parseProductsCsv(buildOrderRowsCsv(products), colors);
    const xlsx = await parseSpreadsheet(await createOrderSpreadsheet(products), colors);
    for (const imported of [csv, xlsx, products.map(parseProductInput)]) {
      expect(imported.map(p => [p.quantity, p.autoQuantity])).toEqual([[0, true], [0, undefined]]);
    }
    const pasted = parseSmartCargoText("sku,length,width,height,weight,quantity\nauto,100,100,100,10,\nskip,100,100,100,10,0");
    expect(smartRowsToProducts(pasted.rows).map(p => [p.quantity, p.autoQuantity])).toEqual([[0, true], [0, undefined]]);
    expect(updateOrderQuantities(products, [{ id: "auto", quantity: 0 }])[0].autoQuantity).toBeUndefined();
  });

  it("fills the 40HQ order without dropping either fixed carton type or splitting the second kit", { timeout: 60_000 }, () => {
    const rows = [
      ["A1", 1810, 410, 170, 28], ["A2", 1310, 540, 360, 44],
      ["B1", 1760, 530, 110, 19], ["B2", 2170, 550, 300, 63], ["B3", 2160, 270, 170, 27.5],
    ] as const;
    const products = rows.map(([id, length, width, height, weight], i) => carton(id, {
      length, width, height, weight, mustLoad: true,
      quantity: i < 2 ? 100 : 0, autoQuantity: i >= 2, setCode: id[0], unitsPerSet: 1,
    }));
    const input: PackingRequest = {
      ...request(products), container: standard, clearance: 10,
      loadingRules: { layout: "auto", search: "smart", cargoOrder: "auto" },
      practicalTargetUtilization: recommendedPracticalTarget(standard),
    };
    const plans = (["practical", "maximum"] as const).map(strategy => packLoadingWorkflow({ ...input, strategy }));
    for (const plan of plans) {
      expect(plan.validation.valid).toBe(true);
      expect(auditPackingResult(plan, products).hasErrors).toBe(false);
      expect(plan.summaries.slice(0, 2).map(row => row.loaded)).toEqual([100, 100]);
      const kits = plan.setSummaries.find(row => row.setCode === "B")!.loadedSets;
      expect(kits).toBeGreaterThanOrEqual(39);
      expect(plan.summaries.slice(2).map(row => [row.requested, row.loaded])).toEqual([[kits, kits], [kits, kits], [kits, kits]]);
    }
    const bundle = combineStrategyResults(plans[0], plans[1], "maximum");
    const best = plans[0].metrics.loadedCount > plans[1].metrics.loadedCount ? plans[0] : plans[1];
    expect(bundle.setSummaries).toEqual(best.setSummaries);
    expect(auditPackingResult(bundle, products).hasErrors).toBe(false);
  });

  it("auto-fills blank quantities in palletized workflow by calculating pallets to fill the container", () => {
    const products = [
      carton("PAL-A", { length: 400, width: 300, height: 300, weight: 8, autoQuantity: true }),
    ];
    const palletizedReq: PackingRequest = {
      mode: "mixed",
      workflow: "palletized",
      strategy: "maximum",
      clearance: 10,
      container: standard,
      products,
      palletBuild: {
        ...DEFAULT_PALLET_BUILD,
        maxPallets: 40,
      },
    };
    const plan = packLoadingWorkflow(palletizedReq);
    expect(plan.validation.valid).toBe(true);
    expect(plan.workflow).toBe("palletized");
    expect((plan.pallets?.length ?? 0)).toBeGreaterThanOrEqual(20);
    expect(plan.metrics.loadedCount).toBeGreaterThan(200);
    expect(plan.summaries[0].loaded).toBe(plan.metrics.loadedCount);
    expect(plan.summaries[0].unloaded).toBe(0);
    expect(auditPackingResult(plan, products).hasErrors).toBe(false);
  });
});
