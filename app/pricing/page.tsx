"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PublicSiteFooter, PublicSiteHeader } from "../../components/public-site-chrome";
import { tr, useLanguage } from "../../components/language";
import {
  BUILD_METADATA,
  isLocalPrivacyModeEnabled,
  setLocalPrivacyModeEnabled,
} from "../../lib/packing/version-meta";

const TIERS = [
  {
    id: "free",
    nameZh: "FREE 免费版",
    nameEn: "Free",
    priceZh: "$0",
    priceEn: "$0",
    descZh: "适合个人外贸业务与单次测算，纯浏览器本地运行，无需注册即可开箱使用。",
    descEn: "For individual export reps and quick calculations. Runs locally in your browser.",
    featuresZh: ["基础单品与混装 3D 算柜", "12 个免费外贸计算器", "纯本地项目保存与 JSON 备份", "六面独立唛头与基础导出"],
    featuresEn: ["Direct & mixed 3D container planning", "All 12 free logistics calculators", "Local project save & JSON backup", "6-face shipping marks & basic exports"],
    ctaHref: "/app",
    ctaZh: "免费开始使用",
    ctaEn: "Start Free",
  },
  {
    id: "pro",
    nameZh: "PRO 专业版（规划中）",
    nameEn: "Pro (Planned)",
    priceZh: "$19 / 月（参考）",
    priceEn: "$19 / mo (Target)",
    descZh: "面向高频跟单与包装工程师，含多路求解竞赛、CAD 自由编辑、打托与全套单证。",
    descEn: "For daily merchandisers and packaging engineers: multi-solver, CAD editing & export kits.",
    featuresZh: ["多路求解与 A/B/C 多方案分支对比", "多箱整套与木箱/托盘联合规划", "CAD 3D 实时拖移与精确坐标定位", "11 类出货单证与现场扫码清单"],
    featuresEn: ["Multi-solver & A/B/C scenario branching", "Multi-carton kits & pallet/crate planning", "CAD 3D drag & absolute Type-In editing", "11 export documents & crew checklists"],
    ctaHref: "/app",
    ctaZh: "在工作台体验全部本地能力",
    ctaEn: "Try Local Capabilities",
    highlight: true,
  },
  {
    id: "business",
    nameZh: "BUSINESS 团队版（规划中）",
    nameEn: "Business (Planned)",
    priceZh: "$79 / 月起（参考）",
    priceEn: "From $79 / mo (Target)",
    descZh: "适合多部门外贸与工厂协同，需配置正式 PostgreSQL 云端部署与组织权限。",
    descEn: "For multi-department teams with dedicated PostgreSQL cloud & role-based workspace.",
    featuresZh: ["团队共享项目与版本修订对比", "服务端权限隔离与不可变审计日志", "多柜 FCL/LCL 联合成本优化", "实装样本归档与误差校准"],
    featuresEn: ["Shared team workspace & revision diffs", "Server-side RBAC & immutable audit log", "Multi-container FCL/LCL cost planner", "Field loading sample calibration"],
    ctaHref: "/integrations",
    ctaZh: "查看企业部署架构",
    ctaEn: "View Deployment Specs",
  },
  {
    id: "enterprise",
    nameZh: "ENTERPRISE 企业定制",
    nameEn: "Enterprise",
    priceZh: "定制报价",
    priceEn: "Custom",
    descZh: "面向中大型制造与货代企业，提供私有化部署、ERP/WMS/TMS 深度对接与专属 SLA。",
    descEn: "Private deployment, ERP/WMS/TMS integration, and dedicated engineering support.",
    featuresZh: ["REST API / TypeScript & Python SDK / MCP", "私有化部署与纯内网零外传合规", "定制异形件/行业包装规则适配", "一对一实施培训与技术支持"],
    featuresEn: ["REST API / TS & Python SDK / MCP", "On-premise & air-gapped privacy compliance", "Custom irregular & industry rule adapters", "Dedicated onboarding & technical support"],
    ctaHref: "/integrations",
    ctaZh: "查看企业集成方案",
    ctaEn: "Explore Enterprise Integration",
  },
];

export default function PricingPage() {
  useLanguage();
  const [localOnly, setLocalOnly] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setLocalOnly(isLocalPrivacyModeEnabled()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const togglePrivacy = (checked: boolean) => {
    setLocalOnly(checked);
    setLocalPrivacyModeEnabled(checked);
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#f8fafc", color: "#0f172a" }}>
      <PublicSiteHeader />
      <main style={{ flex: 1, maxWidth: 1200, width: "100%", margin: "0 auto", padding: "48px 20px 72px" }}>
        <div style={{ maxWidth: 720, marginBottom: 32 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#0f766e", letterSpacing: "0.08em", textTransform: "uppercase" }}>
            {tr("服务方案与数据隐私", "PLANS & DATA PRIVACY")}
          </span>
          <h1 style={{ fontSize: "clamp(28px, 4vw, 42px)", margin: "8px 0 12px", letterSpacing: "-0.02em" }}>
            {tr("清晰透明的服务方案，默认纯本地隐私保护", "Transparent Plans with Local-First Privacy")}
          </h1>
          <p style={{ fontSize: 15, color: "#475569", lineHeight: 1.65, margin: 0 }}>
            {tr(
              "商业方案独立呈现，不打扰您的日常装柜工作台。当前版本所有核心计算与 3D 编辑均在浏览器本地完成；Pro/Business 付费自动续费尚未开启正式扣款，以下价格为公开规划参考。",
              "Pricing lives here instead of cluttering your loading workbench. All core packing and 3D editing run locally; paid auto-renewal billing is not active yet and prices below are roadmap targets.",
            )}
          </p>
        </div>

        {/* Local Privacy Control */}
        <section
          style={{
            background: "#ffffff",
            border: "1px solid #cbd5e1",
            borderRadius: 12,
            padding: "16px 20px",
            marginBottom: 28,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div>
            <strong style={{ fontSize: 15 }}>{tr("纯本地隐私模式（禁止自动上传订单数据）", "Local-Only Privacy Mode (Zero Auto-Upload)")}</strong>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: "#475569" }}>
              {tr(
                "开启后，所有订单 SKU、单价、箱规与装柜方案仅保存在当前设备浏览器中，任何云端同步需显式确认。",
                "When enabled, all order SKUs, dimensions, and plans remain strictly on your device unless explicitly exported.",
              )}
            </p>
          </div>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 600, fontSize: 14, cursor: "pointer" }}>
            <input type="checkbox" checked={localOnly} onChange={(e) => togglePrivacy(e.target.checked)} />
            {localOnly ? tr("已开启纯本地保护", "Local-Only Active") : tr("允许手动云端同步", "Manual Cloud Sync Allowed")}
          </label>
        </section>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 250px), 1fr))", gap: 18 }}>
          {TIERS.map((tier) => (
            <article
              key={tier.id}
              style={{
                background: "#ffffff",
                border: tier.highlight ? "2px solid #0f766e" : "1px solid #e2e8f0",
                borderRadius: 14,
                padding: 24,
                display: "flex",
                flexDirection: "column",
                gap: 12,
                boxShadow: tier.highlight ? "0 12px 30px rgba(15, 118, 110, 0.1)" : "none",
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 700, color: "#0f766e" }}>{tr(tier.nameZh, tier.nameEn)}</div>
              <div style={{ fontSize: 28, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{tr(tier.priceZh, tier.priceEn)}</div>
              <p style={{ margin: 0, fontSize: 13, color: "#475569", lineHeight: 1.55 }}>{tr(tier.descZh, tier.descEn)}</p>
              <ul style={{ margin: "6px 0", paddingLeft: 18, fontSize: 13, color: "#334155", display: "grid", gap: 8, flex: 1 }}>
                {(tr("zh", "en") === "zh" ? tier.featuresZh : tier.featuresEn).map((feat) => (
                  <li key={feat}>{feat}</li>
                ))}
              </ul>
              <Link
                href={tier.ctaHref}
                style={{
                  display: "block",
                  textAlign: "center",
                  padding: "10px 14px",
                  borderRadius: 8,
                  textDecoration: "none",
                  fontWeight: 600,
                  fontSize: 14,
                  background: tier.highlight ? "#0f766e" : "#f1f5f9",
                  color: tier.highlight ? "#ffffff" : "#0f172a",
                }}
              >
                {tr(tier.ctaZh, tier.ctaEn)}
              </Link>
            </article>
          ))}
        </div>

        <p style={{ marginTop: 28, fontSize: 12, color: "#64748b" }}>
          {tr(
            `版本基线：CargoFit v${BUILD_METADATA.appVersion}（Engine ${BUILD_METADATA.engineVersion}）。公开测试证据与外部边界详见`,
            `Build baseline: CargoFit v${BUILD_METADATA.appVersion} (Engine ${BUILD_METADATA.engineVersion}). See honest verification boundaries at`,
          )}{" "}
          <Link href="/benchmarks" style={{ color: "#0f766e", fontWeight: 600 }}>
            /benchmarks
          </Link>
          .
        </p>
      </main>
      <PublicSiteFooter />
    </div>
  );
}
