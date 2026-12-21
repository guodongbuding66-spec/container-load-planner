import { describe, expect, it } from "vitest";
import { SUPPORTED_LANGUAGES, translateUi } from "./translate-ui";
import { translatePublicRouteEntry } from "./ui-public-route-locales";

const publicHeadings = [
  ["从痛点到真实装柜方案，每个案例均可进入工作台复算", "From Real Bottlenecks to Reproducible Loading Plans"],
  ["3 分钟上手 CargoFit 装柜智算", "Get Started with CargoFit in 3 Minutes"],
  ["清晰透明的服务方案，默认纯本地隐私保护", "Transparent Plans with Local-First Privacy"],
  ["四层集成架构：连接 ERP / WMS / TMS 与 AI 工作流", "4-Layer Integration Architecture for ERP, WMS, TMS & AI"],
] as const;

const actions = [
  "Reproduce in Workbench →", "Open Workbench →", "Browse 12 Free Tools",
  "Start Free", "Try Local Capabilities", "View Deployment Specs", "Explore Enterprise Integration",
  "View Public Benchmarks →", "Open 3D Workbench", "Local-Only Active", "Manual Cloud Sync Allowed",
] as const;

const helpFaq = [
  ["新手第一次使用，最快怎么算出装柜量？", "How can a first-time user calculate a container load fastest?"],
  ["进入工作台默认开启「极简三步」：第 1 步选柜型（20GP/40GP/40HQ），第 2 步录入或粘贴 Excel 货物长宽高、毛重与数量，第 3 步点击计算即可查看 3D 方案、未装余量与导出清单。", "The workbench defaults to the 3-step mode: pick a container, enter or paste Excel cargo rows, and click Calculate to view the 3D layout, shortage, and exports."],
  ["为什么有时「高密度参考」和「现场易执行」箱数一致或存在差异？", "Why do Practical and High-Density strategies sometimes match or differ?"],
  ["两套求解器共享同一冻结请求与门洞/承重/堆叠硬约束。同货物组合下，高密度求解器会以经重验的现场解作为搜索下界；若因优先级或整套组合不同导致不可直接按总箱数替换，界面会明确标示对比依据。", "Both solvers share the exact frozen request and physical constraints. When cargo mixes match, High-Density uses the revalidated Practical plan as its lower bound; when priority mixes differ, the UI explains the trade-off explicitly."],
  ["怎么像 3ds Max / Blender 一样手动拖动箱子或整托？", "How do I manually drag cartons or full pallets like in 3ds Max / Blender?"],
  ["在 3D 视图右侧切换至「编辑」标签并勾选启用编辑。可选择单箱、整托/木箱刚体、完整套装或堆叠列，直接拖动三轴手柄（实时实体跟随预览、绿合法/红冲突提示），或在右侧输入绝对坐标/相对偏移按 Enter 立即生效，并支持保存 A/B/C 多方案分支对比。", "Open the Edit tab in the 3D inspector and enable editing. Drag the 3-axis gizmo for live entity preview, or enter Absolute / Offset coordinates and press Enter to commit immediately. Save A/B/C branches to compare layouts."],
  ["为什么工程复核里的 BCT 或 CTU 固缚有时显示「未核验」而不是绿色通过？", "Why do BCT or CTU securing checks sometimes show Unverified instead of green Pass?"],
  ["CargoFit 严格区分「估算值」与「实测合规」。当您尚未录入纸箱实测 ECT/BCT 或绑带实测 MSL/摩擦系数时，系统以灰色「未核验」提醒，绝不用绿色假装通过。", "CargoFit separates estimates from certified compliance. Without measured ECT/BCT or lashing MSL/friction data, checks display gray Unverified rather than a misleading green pass."],
] as const;

describe("public entry localization preserves the original bilingual copy and resolves the selected locale", () => {
  it.each(SUPPORTED_LANGUAGES.map(({code})=>code))("covers the four public headings and primary actions for %s", language => {
    for (const [zh,en] of publicHeadings) {
      const actual = translateUi(zh,language,en);
      if (language==="zh" || language==="en") expect(actual).toBe(language==="zh" ? zh : en);
      else {
        expect(actual).toBe(translatePublicRouteEntry(en,language));
        expect(actual).not.toBe(en);
        expect(actual).not.toBe(zh);
      }
    }
    if (language!=="zh" && language!=="en") for (const action of actions) {
      expect(translatePublicRouteEntry(action,language)).toBeTruthy();
      expect(translateUi("unused",language,action)).not.toBe(action);
    }
  });
  it.each(SUPPORTED_LANGUAGES.map(({code})=>code))("covers all four FAQ questions and answers for %s", language => {
    for (const [zh,en] of helpFaq) {
      const actual = translateUi(zh,language,en);
      if (language==="zh" || language==="en") expect(actual).toBe(language==="zh" ? zh : en);
      else {
        expect(actual).toBe(translatePublicRouteEntry(en,language));
        expect(actual).not.toBe(en);
        expect(actual).not.toBe(zh);
      }
    }
  });
  it("does not intercept unrelated text or technical identifiers", () => {
    expect(translatePublicRouteEntry("REST API", "ar")).toBeUndefined();
    expect(translatePublicRouteEntry("cargo-fit-api-v4.1", "de")).toBeUndefined();
  });
});
