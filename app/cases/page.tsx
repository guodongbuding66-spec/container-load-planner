"use client";

import Link from "next/link";
import { PublicSiteFooter, PublicSiteHeader } from "../../components/public-site-chrome";
import { tr, useLanguage } from "../../components/language";

const INDUSTRY_CASES = [
  {
    id: "shed-kit",
    tagZh: "户外工具房 · 多箱成套",
    tagEn: "Outdoor Shed · Multi-Carton Kit",
    roleZh: "外贸业务员 / 包装工程",
    roleEn: "Export Sales / Packaging Eng",
    painZh: "一套工具房拆成 2–4 个超长扁箱，手工 Excel 算柜极易漏算成套比例或装完 A 箱装不下 B 箱。",
    painEn: "Each shed kit splits into 2–4 long flat cartons; manual spreadsheets frequently miscalculate complete-set ratios.",
    solutionZh: "录入套装编码与每套箱数比例，锁定完整成套输出并联动木箱/托盘方案，一键对比 20GP 与 40HQ 装量。",
    solutionEn: "Define kit codes and per-set ratios, enforce complete-set packing, and compare 20GP vs 40HQ loads side by side.",
    sampleZh: "示例输入：40HQ · 1850×720×140 mm (42.5 kg) + 1780×680×120 mm (36 kg)，1:1 成套（合成可复算示例）",
    sampleEn: "Sample input: 40HQ · 1850×720×140 mm (42.5 kg) + 1780×680×120 mm (36 kg), 1:1 kit (reproducible synthetic sample)",
    href: "/app?demo=shed-kit",
  },
  {
    id: "pallet-crate",
    tagZh: "木箱与标准托盘 · 先打托再装柜",
    tagEn: "Crates & Pallets · Palletize Then Pack",
    roleZh: "仓库主管 / 包装工程师",
    roleEn: "Warehouse Lead / Packaging Eng",
    painZh: "封闭木箱在 3D 结果里不透明看不清里面是什么 SKU；整托无法整体拖动调整重心。",
    painEn: "Opaque wooden crates hide internal SKUs in 3D results, and full pallets couldn't be dragged as rigid bodies.",
    solutionZh: "一套一托配置 + 最终视图外壳透明度独立滑条（0–100%）+ 外壳 SKU 贴标 + CAD 整托刚体自由拖移。",
    solutionEn: "One-kit-per-pallet rules + independent 0–100% shell opacity slider + exterior SKU badges + rigid-body pallet CAD drag.",
    sampleZh: "示例输入为 20GP 柜和 12 件预制木箱，每件 2260×680×534 mm、225 kg。",
    sampleEn: "Sample input: 12 prepacked crates in a 20GP. Each crate is 2260×680×534 mm and weighs 225 kg.",
    href: "/app?demo=pallet-crate",
  },
  {
    id: "mixed-tail",
    tagZh: "多 SKU 混装与拼柜尾单",
    tagEn: "Mixed-SKU & Tail Container",
    roleZh: "外贸跟单 / 物流计划",
    roleEn: "Merchandiser / Logistics Planner",
    painZh: "多 SKU 尾柜剩 15% 空隙不知道补哪种畅销货最划算，且门洞限制常被忽视导致现场装不进去。",
    painEn: "Hard to know which SKU fills the last 15% gap efficiently, and door-clearance limits are often missed until loading day.",
    solutionZh: "门洞前置校验 + 未装货物池自由试摆 + 多方案 A/B/C 分支对比，现场工人直接手机扫码逐排核对。",
    solutionEn: "Upfront door checks + unloaded cargo pool sandbox + A/B/C scenario branches + mobile /crew step-by-step checklists.",
    sampleZh: "示例输入：40HQ · 5 SKU 混装，含不可倒置纸箱与门口 300mm 预留禁占区（合成可复算示例）",
    sampleEn: "Sample input: 40HQ · 5-SKU mixed order with upright-only cartons & 300mm door keep-clear zone (reproducible sample)",
    href: "/app?demo=mixed-tail",
  },
];

export default function CasesPage() {
  useLanguage();
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#f8fafc", color: "#0f172a" }}>
      <PublicSiteHeader />
      <main style={{ flex: 1, maxWidth: 1200, width: "100%", margin: "0 auto", padding: "48px 20px 72px" }}>
        <div style={{ maxWidth: 740, marginBottom: 32 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#0f766e", letterSpacing: "0.08em", textTransform: "uppercase" }}>
            {tr("行业可复算案例", "REPRODUCIBLE INDUSTRY CASES")}
          </span>
          <h1 style={{ fontSize: "clamp(28px, 4vw, 42px)", margin: "8px 0 12px", letterSpacing: "-0.02em" }}>
            {tr("从痛点到真实装柜方案，每个案例均可进入工作台复算", "From Real Bottlenecks to Reproducible Loading Plans")}
          </h1>
          <p style={{ fontSize: 15, color: "#475569", lineHeight: 1.65, margin: 0 }}>
            {tr(
              "以下均为脱敏合成的可复算工程示例，不虚构客户证言或未经核实的历史省钱金额；点击即可在工作台亲自校验坐标、门洞与承重。",
              "All cases below are reproducible synthetic engineering scenarios without fabricated testimonials or unverified savings claims.",
            )}
          </p>
        </div>

        <div style={{ display: "grid", gap: 20 }}>
          {INDUSTRY_CASES.map((c) => (
            <article
              key={c.id}
              style={{
                background: "#ffffff",
                border: "1px solid #e2e8f0",
                borderRadius: 14,
                padding: 24,
                display: "grid",
                gap: 12,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: "#0f766e", background: "#e6f4f0", padding: "4px 10px", borderRadius: 99 }}>
                  {tr(c.tagZh, c.tagEn)}
                </span>
                <span style={{ fontSize: 12, color: "#64748b" }}>{tr("适用角色", "Role")}: {tr(c.roleZh, c.roleEn)}</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: 16 }}>
                <div>
                  <strong style={{ fontSize: 13, color: "#b91c1c" }}>{tr("业务痛点", "Pain Point")}</strong>
                  <p style={{ margin: "6px 0 0", fontSize: 14, color: "#334155", lineHeight: 1.6 }}>{tr(c.painZh, c.painEn)}</p>
                </div>
                <div>
                  <strong style={{ fontSize: 13, color: "#0f766e" }}>{tr("CargoFit 解决路径", "CargoFit Workflow")}</strong>
                  <p style={{ margin: "6px 0 0", fontSize: 14, color: "#334155", lineHeight: 1.6 }}>{tr(c.solutionZh, c.solutionEn)}</p>
                </div>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, paddingTop: 12, borderTop: "1px solid #f1f5f9" }}>
                <span style={{ fontSize: 12, color: "#64748b" }}>{tr(c.sampleZh, c.sampleEn)}</span>
                <Link
                  href={c.href}
                  style={{
                    background: "#0f766e",
                    color: "#ffffff",
                    padding: "8px 16px",
                    borderRadius: 8,
                    textDecoration: "none",
                    fontWeight: 600,
                    fontSize: 13,
                  }}
                >
                  {tr("在工作台打开复算 →", "Reproduce in Workbench →")}
                </Link>
              </div>
            </article>
          ))}
        </div>
      </main>
      <PublicSiteFooter />
    </div>
  );
}
