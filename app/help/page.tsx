"use client";

import Link from "next/link";
import { PublicSiteFooter, PublicSiteHeader } from "../../components/public-site-chrome";
import { tr, useLanguage } from "../../components/language";

const FAQS = [
  {
    qZh: "新手第一次使用，最快怎么算出装柜量？",
    qEn: "How can a first-time user calculate a container load fastest?",
    aZh: "进入工作台默认开启「极简三步」：第 1 步选柜型（20GP/40GP/40HQ），第 2 步录入或粘贴 Excel 货物长宽高、毛重与数量，第 3 步点击计算即可查看 3D 方案、未装余量与导出清单。",
    aEn: "The workbench defaults to the 3-step mode: pick a container, enter or paste Excel cargo rows, and click Calculate to view the 3D layout, shortage, and exports.",
  },
  {
    qZh: "为什么有时「高密度参考」和「现场易执行」箱数一致或存在差异？",
    aZh: "两套求解器共享同一冻结请求与门洞/承重/堆叠硬约束。同货物组合下，高密度求解器会以经重验的现场解作为搜索下界；若因优先级或整套组合不同导致不可直接按总箱数替换，界面会明确标示对比依据。",
    qEn: "Why do Practical and High-Density strategies sometimes match or differ?",
    aEn: "Both solvers share the exact frozen request and physical constraints. When cargo mixes match, High-Density uses the revalidated Practical plan as its lower bound; when priority mixes differ, the UI explains the trade-off explicitly.",
  },
  {
    qZh: "怎么像 3ds Max / Blender 一样手动拖动箱子或整托？",
    qEn: "How do I manually drag cartons or full pallets like in 3ds Max / Blender?",
    aZh: "在 3D 视图右侧切换至「编辑」标签并勾选启用编辑。可选择单箱、整托/木箱刚体、完整套装或堆叠列，直接拖动三轴手柄（实时实体跟随预览、绿合法/红冲突提示），或在右侧输入绝对坐标/相对偏移按 Enter 立即生效，并支持保存 A/B/C 多方案分支对比。",
    aEn: "Open the Edit tab in the 3D inspector and enable editing. Drag the 3-axis gizmo for live entity preview, or enter Absolute / Offset coordinates and press Enter to commit immediately. Save A/B/C branches to compare layouts.",
  },
  {
    qZh: "为什么工程复核里的 BCT 或 CTU 固缚有时显示「未核验」而不是绿色通过？",
    qEn: "Why do BCT or CTU securing checks sometimes show Unverified instead of green Pass?",
    aZh: "CargoFit 严格区分「估算值」与「实测合规」。当您尚未录入纸箱实测 ECT/BCT 或绑带实测 MSL/摩擦系数时，系统以灰色「未核验」提醒，绝不用绿色假装通过。",
    aEn: "CargoFit separates estimates from certified compliance. Without measured ECT/BCT or lashing MSL/friction data, checks display gray Unverified rather than a misleading green pass.",
  },
];

export default function HelpPage() {
  useLanguage();
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#f8fafc", color: "#0f172a" }}>
      <PublicSiteHeader />
      <main style={{ flex: 1, maxWidth: 1000, width: "100%", margin: "0 auto", padding: "48px 20px 72px" }}>
        <div style={{ marginBottom: 32 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#0f766e", letterSpacing: "0.08em", textTransform: "uppercase" }}>
            {tr("新手指南与常见问题", "GUIDES & FAQ")}
          </span>
          <h1 style={{ fontSize: "clamp(28px, 4vw, 42px)", margin: "8px 0 12px", letterSpacing: "-0.02em" }}>
            {tr("3 分钟上手 CargoFit 装柜智算", "Get Started with CargoFit in 3 Minutes")}
          </h1>
        </div>

        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: 16, marginBottom: 36 }}>
          {[
            { step: "01", zh: "选择运输空间", en: "Pick Container", descZh: "选择 20GP/40HQ/冷藏/开顶或自定义内尺寸，并可在 3D 视图中直观标出门口/角柱等禁占区。", descEn: "Choose 20GP/40HQ/Reefer or custom interior dimensions, and visually drag any obstacle/keep-clear zones." },
            { step: "02", zh: "录入货物与包装", en: "Enter Cargo & Packaging", descZh: "支持手动录入或粘贴 Excel 订单；按需配置纸箱朝向、多箱套装、先打托/木箱与六面独立唛头。", descEn: "Type or paste Excel rows; optionally configure orientation, multi-box kits, pallets/crates, and 6-face shipping marks." },
            { step: "03", zh: "求解、CAD 调优与交付", en: "Solve, CAD Tune & Handover", descZh: "对比现场/高密度方案，按需 3D 自由拖移与多分支实验，导出装箱清单与现场扫码指引。", descEn: "Compare strategies, fine-tune with 3D CAD editing & branches, and export manifests plus mobile crew checklists." },
          ].map((s) => (
            <div key={s.step} style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 12, padding: 20 }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: "#0f766e" }}>{tr("步骤", "STEP")} {s.step}</div>
              <h2 style={{ margin: "6px 0 8px", fontSize: 17 }}>{tr(s.zh, s.en)}</h2>
              <p style={{ margin: 0, fontSize: 14, color: "#475569", lineHeight: 1.6 }}>{tr(s.descZh, s.descEn)}</p>
            </div>
          ))}
        </section>

        <section style={{ display: "grid", gap: 14 }}>
          <h2 style={{ margin: "0 0 4px", fontSize: 20 }}>{tr("常见问题 (FAQ)", "Frequently Asked Questions")}</h2>
          {FAQS.map((f) => (
            <details key={f.qEn} open style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 12, padding: "16px 20px" }}>
              <summary style={{ fontWeight: 700, fontSize: 15, cursor: "pointer" }}>{tr(f.qZh, f.qEn)}</summary>
              <p style={{ margin: "10px 0 0", fontSize: 14, color: "#475569", lineHeight: 1.65 }}>{tr(f.aZh, f.aEn)}</p>
            </details>
          ))}
        </section>

        <div style={{ marginTop: 32, display: "flex", gap: 12, flexWrap: "wrap" }}>
          <Link href="/app" style={{ background: "#0f766e", color: "#fff", padding: "10px 18px", borderRadius: 8, textDecoration: "none", fontWeight: 600, fontSize: 14 }}>
            {tr("立即进入工作台 →", "Open Workbench →")}
          </Link>
          <Link href="/tools" style={{ background: "#fff", color: "#0f172a", border: "1px solid #cbd5e1", padding: "10px 18px", borderRadius: 8, textDecoration: "none", fontWeight: 600, fontSize: 14 }}>
            {tr("浏览 12 个免费工具", "Browse 12 Free Tools")}
          </Link>
        </div>
      </main>
      <PublicSiteFooter />
    </div>
  );
}
