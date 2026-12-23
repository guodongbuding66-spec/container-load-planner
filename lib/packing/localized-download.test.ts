import { describe, expect, it } from "vitest";
import { issueDeliveryIdentity } from "./delivery-identity";
import { localizedDownloadReplacer, localizedOrderRow, localizedReleaseReason } from "./download-labels";
import { pack, packWithComparison } from "./engine";
import { EMPTY_ORDER_LINE } from "./order-lines";
import { CONTAINER_PRESETS, SAMPLE_PRODUCTS } from "./presets";
import { SUPPORTED_LANGUAGES, translateDiagnostic } from "./translate-ui";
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
const comparison = packWithComparison({...canonical, strategy:"practical"}).strategyComparison!;
const variants = [
  ...comparison.guidance,
  {level:"review",title:"高密度方案多装 14 套",detail:"潜在增益 12.5%；请结合下面的复杂度来源决定哪些分区值得现场试装。"},
  {level:"blocked",title:"侧翻增益未自动下放",detail:"极限结果有 7 箱改变原包装高度，需先确认包装受力、标签朝向和叉装条件。"},
  {level:"blocked",title:"局部承托增益未自动下放",detail:"极限结果有 11 箱未达到现场 99.5% 完整承托标准，必须增加垫板或重新试装。"},
  {level:"adopted",title:"算术计划已收敛到可执行坐标",detail:"体积/载重倒推为 1,200 箱，现场算法独立校验可执行 1,100 箱；页面统一采用后者，极限算法仍独立计算。"},
  {level:"review",title:"方向切换需要主管复核",detail:"单个 SKU 最多出现 3 种方向；现场方案仍限制为最多两种同高度水平方向。"},
];

describe("language-specific user downloads", () => {
  for (const {code} of SUPPORTED_LANGUAGES) {
    it(code + " exports solver guidance with the same labels and substitutions as the workbench",async () => {
      await prepareUiLanguage(code);
      const strategyComparison = {...comparison,guidance:variants};
      const customer = {title:variants[0].title,detail:variants[0].detail,warnings:[warning],strategyComparison};
      const plan = {strategyComparison,customer,warnings:[warning]};
      const original = JSON.stringify(plan);
      const file = JSON.parse(JSON.stringify(plan,localizedDownloadReplacer(code)));
      const expected = variants.map(item => ({...item,
        title:translateDiagnostic(item.title,code),detail:translateDiagnostic(item.detail,code)}));
      expect(file.strategyComparison).toEqual({...comparison,guidance:expected});
      expect(file.customer).toEqual(customer);
      expect(file.warnings).toEqual([translateDiagnostic(warning,code)]);
      expect(JSON.stringify(plan)).toBe(original);
      expect(JSON.stringify(plan,localizedDownloadReplacer(code,true))).toBe(original);
      const text = expected.map(item=>item.title+" "+item.detail).join(" ");
      if (!["zh","zh-TW","ja"].includes(code)) expect(text).not.toMatch(/[\u3400-\u9fff]/u);
      if (code!=="en") expect(text).not.toMatch(/Multi-start search|Practical plan matched|Potential gain|High-density plan adds/);
      expect(text).toContain("12.5");
      expect(text).toContain("1,200");
      expect(text).toContain("1,100");
      expect(text).not.toMatch(/\{\d+\}/);
    });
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
