import { describe, expect, it } from "vitest";
import { offlineCopy } from "./offline-copy";
import { SUPPORTED_LANGUAGES, translateUi } from "./translate-ui";
import { prepareUiLanguage } from "./ui-supplement";

const offlineKeys = [
  "title", "save", "update", "remove", "working", "ready", "available",
  "failed", "unsupported", "help", "using", "cancel", "online", "retry",
];

describe.each(SUPPORTED_LANGUAGES)("workbench controls ($code)", ({ code }) => {
  it("distinguishes offline status, data scope and actions", () => {
    const copy = offlineCopy[code];
    const text = Object.values(copy);
    expect(Object.keys(copy).sort()).toEqual([...offlineKeys].sort());
    expect(new Set(text).size).toBe(offlineKeys.length);
    for (const label of text) {
      expect(label.trim()).toBeTruthy();
      expect(label).not.toMatch(/\uFFFD|undefined|\{[0-9]+\}/u);
      if (code !== "en") expect(Object.values(offlineCopy.en)).not.toContain(label);
      if (!["zh", "zh-TW", "ja"].includes(code)) expect(label).not.toMatch(/\p{Script=Han}/u);
    }
  });

  it("keeps pallet mass per unit, Z coordinates and cargo controls meaningful", async () => {
    await prepareUiLanguage(code);
    const mass = [
      translateUi("货重 kg／托", code, "Cargo kg / unit"),
      translateUi("额定载荷 kg／托", code, "Payload kg / unit"),
      translateUi("载荷余量 kg／托", code, "Margin kg / unit"),
    ];
    expect(new Set(mass).size).toBe(3);
    for (const label of mass) {
      expect(label).toContain("kg");
      expect(label).not.toMatch(/kW|\/\s*m\b|초당|Fonction|Functie|Должность|الوظيفة/u);
    }
    const z = ["货物起始 Z", "已装货物最高 Z", "允许最高 Z"].map(s => translateUi(s, code));
    expect(new Set(z).size).toBe(3);
    z.forEach(label => expect(label).toContain("Z"));
    expect(translateUi("未装货", code)).not.toMatch(
      /Ohne Gebühr|無料|충전 없음|غير متفرغ|Не занимает должности|Senza alcun costo|Bez opłat|Geen kosten/u,
    );
    if (code !== "en") {
      const crateLabels = [
        ["木箱路径额定值", "Crate path rating"],
        ["木箱额定层数", "Crate rated layers"],
        ["木箱额定资料状态", "Crate rating evidence"],
        ["木箱叠放资料状态", "Crate stacking evidence"],
        ["木箱支承条件", "Crate support conditions"],
        ["加入预检的木箱", "Crate to add to preflight"],
        ["试排木箱外尺寸", "Trial crate exterior"],
        ["出口木箱 BOM", "Wooden Crate BOM"],
      ].map(([zh, en]) => translateUi(zh, code, en));
      expect(new Set(crateLabels).size).toBe(crateLabels.length);
      for (const label of crateLabels) {
        expect(label).not.toMatch(/\b(crate|preflight|trial|rated|rating)\b/iu);
      }
      expect(translateUi("可拖动箱位俯视图", code)).not.toMatch(/draggable/i);
      expect(translateUi("选择工作区备份文件", code, "Select workspace backup")).not.toMatch(/\bworkspace\b/i);
    }
  });

  it("localizes action labels, quantity substitutions and preflight controls", async () => {
    await prepareUiLanguage(code);
    const labels = [
      ["登记确认", "Record confirmation"],
      ["登记异常", "Record exception"],
      ["修改底层托盘", "Edit floor pallets"],
      ["加入上层", "Add upper tier"],
      ["重置预检", "Reset preflight"],
      ["移出预检", "Remove from preflight"],
      ["导出预检依据 JSON", "Export preflight evidence JSON"],
      ["预览整单尾数分配", "Preview fleet tail allocation"],
      ["采用整单尾数并更新工作区", "Apply fleet tails and update workspace"],
      ["整单多柜尾数试算", "Whole-fleet tail trial"],
      ["退出仓库全屏", "Exit warehouse fullscreen"],
      ["退出全屏", "Exit fullscreen"],
      ["复制免登录链接", "Copy Crew Link"],
      ["当前柜内剩余空隙还能补装哪些 SKU？", "Which SKUs can fit into the remaining 3D voids?"],
      ["追加导入 {0} 行", "Append {0} rows"],
    ].map(([zh, en]) => translateUi(zh, code, en));
    expect(new Set(labels).size).toBe(labels.length);
    expect(labels.at(-1)).toContain("{0}");
    expect(labels[6]).toContain("JSON");
    if (code !== "en") for (const label of labels) {
      expect(label).not.toMatch(/\b(append|record|floor|preflight|upper|tier|fullscreen|voids|tails?|crew)\b/iu);
      expect(label).not.toMatch(/艦隊|Flotten|queue de flotte|coda di flotta|cauda de frota|ogonowej/u);
    }
  });
});
