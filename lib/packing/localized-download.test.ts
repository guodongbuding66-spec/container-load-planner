import { describe, expect, it } from "vitest";
import { issueDeliveryIdentity } from "./delivery-identity";
import { localizedDownloadReplacer, localizedOrderRow, localizedReleaseReason } from "./download-labels";
import { pack } from "./engine";
import { EMPTY_ORDER_LINE } from "./order-lines";
import { CONTAINER_PRESETS, SAMPLE_PRODUCTS } from "./presets";
import { SUPPORTED_LANGUAGES } from "./translate-ui";
import { prepareUiLanguage } from "./ui-supplement";
import { decodeLocalizedWorkspace } from "./workspace-labels";
import { parseWorkspaceBackup, restoreWorkspaceForEditing, serializeIssuedWorkspaceBackup, serializeWorkspaceBackup, type WorkspaceInputs } from "./workspace-file";

const product = {...SAMPLE_PRODUCTS[0],quantity:1,orderLine:{...EMPTY_ORDER_LINE, customer:"Demo",destination:"Demo",orderReference:"DEMO"}};
const inputs:WorkspaceInputs = {
  mode:"mixed", strategy:"maximum", practicalTargetPercent:84.5, container:CONTAINER_PRESETS[2],
  products:[product], clearance:10, customContainers:[],targetVolumePercent:90,targetWeightPercent:90,lengthUnit:"mm",weightUnit:"kg",
};
const canonical = parseWorkspaceBackup(serializeWorkspaceBackup(inputs,"test"));
const issued = issueDeliveryIdentity(pack({...canonical,practicalTargetUtilization:canonical.practicalTargetPercent/100}));
const warning = "历史箱位已按当前箱规与引擎重新校验。自动重算已暂停，可继续手动调整或生成新方案。";
const zh = "独立结果审计存在未核验项或无有效通过项，仅允许带草稿标记导出。";
const en = "Result audit has unverified checks or zero passed checks; draft export only.";
const sample = {productId:"case-GRID-01",sku:"GRID-01",name:"Synthetic standard carton"};
const pallet = {name:"EPAL 1 Euro wooden pallet",presetId:"epal-1"};

describe("language-specific user downloads", () => {
  for (const {code} of SUPPORTED_LANGUAGES) {
    it(code + " keeps business IDs, issued coordinates and canonical restore data",async () => {
      await prepareUiLanguage(code);
      const contents = serializeIssuedWorkspaceBackup(canonical,issued.engineVersion,issued,localizedDownloadReplacer(code,true));
      const restored = restoreWorkspaceForEditing(contents);
      expect(restored.inputs).toEqual(canonical);
      expect(restored.plan?.deliveryIdentity).toEqual(issued.deliveryIdentity);
      expect(restored.plan?.placements).toEqual(issued.placements);
      const row = localizedOrderRow(product,code);
      expect(JSON.parse(contents).inputs.products[0].name).toBe(row.name);
      expect(row.orderLine.orderReference).toBe("DEMO");
      const localized = JSON.stringify({container:inputs.container, placements:[sample], pallet,
        warnings:[warning], releaseStatus:localizedReleaseReason(code,zh,en)},localizedDownloadReplacer(code));
      expect(localized).not.toContain("_cargoFitBuiltIn");
      if (!["ja","zh","zh-TW"].includes(code)) expect(localized+contents).not.toMatch(/[\u3400-\u9fff]/u);
      if (code !== "en") {
        expect(localized).not.toContain(sample.name);
        expect(localized).not.toContain(pallet.name);
        expect(localized).not.toContain(en);
        expect(localized).not.toContain("Historical positions revalidated");
      }
      expect(decodeLocalizedWorkspace(JSON.stringify(pallet,localizedDownloadReplacer(code,true)))).toEqual(pallet);
    });
  }
  it("preserves customer names and post-download edits", async () => {
    await prepareUiLanguage("de");
    const user = {...product, id:"user", name:"金属工具房主箱"};
    expect(localizedOrderRow(user,"de")).toEqual(user);
    const record = JSON.parse(serializeWorkspaceBackup(inputs,"test",null,undefined,localizedDownloadReplacer("de",true)));
    record.inputs.container.name = "My custom 40HQ";
    record.inputs.products[0].name = "my product";
    record.inputs.products[0].orderLine.customer = "customer";
    const restored = parseWorkspaceBackup(JSON.stringify(record));
    expect(restored.container.name).toEqual("My custom 40HQ");
    expect(restored.products[0].name).toEqual("my product");
    expect(restored.products[0].orderLine?.customer).toEqual("customer");
  });
});
