"use client";

import { useState } from "react";
import Link from "next/link";
import { PublicSiteFooter, PublicSiteHeader } from "../../components/public-site-chrome";
import { tr, useLanguage, type UiLanguage } from "../../components/language";
import { cloudText } from "../../lib/cloud/cloud-copy";
import { BUILD_METADATA } from "../../lib/packing/version-meta";

function localizedSnippets(language: UiLanguage) {
  const demo = {
    reference:"DEMO-01", containerId:"40hq", maxContainers:10, stackMode:"auto",
    clearanceMm:10, cargoGapMm:40, lightLimitKg:25,
    lines:[{sku:"A",lengthMm:1200,widthMm:800,heightMm:350,cartons:100,grossKg:900,stop:1}],
  };
  return {
  jobs: {
    label: cloudText(language, "jobs") + " · TypeScript",
    code: `import { CargoFitJobs, type BatchOrder } from "./lib/sdk/enterprise-jobs";
import { setTimeout as delay } from "node:timers/promises";

const client = new CargoFitJobs(process.env.CARGOFIT_BASE_URL!, process.env.CARGOFIT_API_KEY!);
const orders: BatchOrder[] = [${JSON.stringify(demo,null,2)}];
const { job } = await client.submit(orders, process.env.CARGOFIT_BATCH_UUID!);
for (let i = 0; i < 120; i++) {
  const { job: current } = await client.get(job.id);
  console.log(current.id, current.state, current.progress);
  if (current.state === "completed") {
    const { result } = await client.get(job.id, "result");
    console.log(result?.map(r => [r.complete, r.assignedCartons, r.loads.length]));
    break;
  }
  if (current.state !== "queued" && current.state !== "running") break;
  await delay(2000);
}`,
  },
  jobsPy: {
    label: cloudText(language, "jobs") + " · Python",
    code: `import os
from cargofit_client import CargoFitClient

client = CargoFitClient(os.environ["CARGOFIT_BASE_URL"], os.environ["CARGOFIT_API_KEY"])
orders = [${JSON.stringify(demo,null,2)}]
job = client.submit_batch(orders, os.environ["CARGOFIT_BATCH_UUID"])["job"]
response = client.wait_for_batch(job["id"])
for order in response["result"]:
    print(order["complete"], order["assignedCartons"], len(order["loads"]))`,
  },
  ts: {
    label: tr("本地引擎", "Local engine") + " · TypeScript",
    code: `import { CargoFitClient } from "./lib/sdk/cargofit-sdk";
import { CONTAINER_PRESETS, SAMPLE_PRODUCTS } from "./lib/packing/presets";

const client = new CargoFitClient(); // ${tr("本地引擎", "Local engine")}
const response = await client.calculatePlan({
  schema: "cargo-fit-api-v4.1",
  request: {
    container: CONTAINER_PRESETS[2], products: SAMPLE_PRODUCTS,
    mode: "mixed", strategy: "maximum", clearance: 10,
  },
});
if (!response.ok) throw new Error(response.error);
console.log(response.result!.metrics.loadedCount);`,
  },
  py: {
    label: cloudText(language, "single") + " · Python",
    code: `from cargofit_client import CargoFitClient, CargoItem
import os

# ${tr("需单独部署兼容的 /api/v1/plan API。", "Requires a separately deployed, compatible /api/v1/plan API.")}
client = CargoFitClient(
    base_url=os.environ["CARGOFIT_BASE_URL"],
    api_key=os.environ["CARGOFIT_API_KEY"],
)

response = client.calculate_plan(
    container_id="40hq",
    products=[CargoItem("SHED-101", 1850, 720, 140, 42.5, 120)],
    strategy="maximum",
)
print(response)`,
  },
  mcp: {
    label: tr("MCP 服务器", "MCP Server"),
    code: `{
  "mcpServers": {
    "cargofit": {
      "command": "node",
      "args": ["/absolute/path/to/server-build/cargofit-mcp.mjs"]
    }
  }
}`,
  },
  webhook: {
    label: tr("回调 HMAC", "Webhook HMAC"),
    code: `// ${tr("适用于发送 SHA-256 十六进制签名的自定义网关。", "Example for a custom gateway that sends SHA-256 hex signatures.")}
import crypto from "node:crypto";

export function verifyWebhook(rawBody: string, signature: string, secret: string) {
  if (!/^[0-9a-f]{64}$/i.test(signature)) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return crypto.timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expected, "hex"));
}`,
  },
  };
}

export default function IntegrationsPage() {
  const language=useLanguage();
  const SDK_SNIPPETS = localizedSnippets(language);
  const [tab, setTab] = useState<keyof typeof SDK_SNIPPETS>("jobs");

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#f8fafc", color: "#0f172a" }}>
      <PublicSiteHeader />
      <main style={{ flex: 1, maxWidth: 1200, width: "100%", margin: "0 auto", padding: "48px 20px 72px" }}>
        <div style={{ maxWidth: 760, marginBottom: 32 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#0f766e", letterSpacing: "0.08em", textTransform: "uppercase" }}>
            {tr("企业系统集成与开发者中心", "ENTERPRISE INTEGRATIONS & DEVELOPER HUB")}
          </span>
          <h1 style={{ fontSize: "clamp(28px, 4vw, 42px)", margin: "8px 0 12px", letterSpacing: "-0.02em" }}>
            {tr("四层集成架构：连接 ERP / WMS / TMS 与 AI 工作流", "4-Layer Integration Architecture for ERP, WMS, TMS & AI")}
          </h1>
          <p style={{ fontSize: 15, color: "#475569", lineHeight: 1.65, margin: 0 }}>
            {tr(
              "将 API、SDK 与 MCP 文档独立沉淀于企业集成中心，不占用日常业务装柜工作台。下方区分本地引擎契约与需独立部署鉴权的生产网络服务。",
              "API, SDK, and MCP specifications live here instead of inside the daily packing UI. Local engine contracts are clearly distinguished from hosted production endpoints.",
            )}
          </p>
        </div>

        {/* 4-Layer Architecture Overview */}
        <section style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 14, padding: 24, marginBottom: 24 }}>
          <h2 style={{ margin: "0 0 16px", fontSize: 18 }}>{tr("四层企业集成架构", "4-Layer System Architecture")}</h2>
          <div style={{ display: "grid", gap: 12 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8 }}>
              {["ERP", "WMS", "TMS", "CRM", tr("电商平台", "E-Commerce"), tr("CAD 系统", "CAD Systems")].map((sys) => (
                <div key={sys} style={{ padding: "10px 12px", borderRadius: 8, border: "1px solid #cbd5e1", textAlign: "center", fontWeight: 600, fontSize: 13 }}>
                  {sys}
                </div>
              ))}
            </div>
            <div style={{ padding: "12px 16px", borderRadius: 8, background: "#f1f5f9", textAlign: "center", fontSize: 13, color: "#334155" }}>
              <strong>{tr("接入协议层", "Protocol Layer")}</strong>
              <div>{cloudText(language,"jobs")} · <code dir="ltr">/api/v1/jobs · cargo-fit-jobs-v1</code></div>
              <div>{cloudText(language,"single")} · <code dir="ltr">/api/v1/plan · cargo-fit-api-v1.8</code></div>
              <div>{tr("本地引擎", "Local engine")} · <code dir="ltr">cargo-fit-api-v4.1</code></div>
            </div>
            <div style={{ padding: "14px 16px", borderRadius: 8, background: "#0f766e", color: "#ffffff", textAlign: "center", fontWeight: 700, fontSize: 14 }}>
              CargoFit {tr("核心引擎", "Core engine")} v{BUILD_METADATA.engineVersion} ({tr("统一装柜求解器 + 独立几何/承重/门洞校验器", "Unified Packing Solver + Independent Oracle")})
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 8 }}>
              {[
                tr("三维坐标与逐托清单 (JSON / CSV / Excel)", "3D Coordinates & Pallet Manifests"),
                tr("多柜成本与补货报告 (PDF / HTML)", "Multi-Container Cost & Gap Reports"),
                tr("现场扫码装柜指引 (/crew)", "Warehouse Crew Mobile Sync (/crew)"),
              ].map((out) => (
                <div key={out} style={{ padding: "10px 12px", borderRadius: 8, background: "#e6f4f0", color: "#115e59", textAlign: "center", fontWeight: 600, fontSize: 13 }}>
                  {out}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SDK & MCP Code Examples */}
        <section style={{ background: "#0f172a", color: "#e2e8f0", borderRadius: 14, padding: 24, marginBottom: 24, minWidth: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {(Object.keys(SDK_SNIPPETS) as Array<keyof typeof SDK_SNIPPETS>).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={tab === key}
                  onClick={() => setTab(key)}
                  style={{
                    padding: "7px 14px",
                    borderRadius: 8,
                    border: tab === key ? "1px solid #5eead4" : "1px solid #334155",
                    background: tab === key ? "rgba(20, 184, 166, 0.2)" : "transparent",
                    color: tab === key ? "#5eead4" : "#cbd5e1",
                    fontWeight: 600,
                    fontSize: 13,
                    cursor: "pointer",
                  }}
                >
                  {SDK_SNIPPETS[key].label}
                </button>
              ))}
            </div>
            <span role="status" style={{ fontSize: 13, color: "#cbd5e1", lineHeight: 1.6 }}>
              {tab==="jobs"||tab==="jobsPy" ? <>{cloudText(language,"jobsNote")} {cloudText(language,"jobsReview")}</> :
                tr("说明：生产网络 API / Webhook 需配置独立服务端与 API Key 鉴权。", "Note: Hosted API & webhooks require server deployment and API key auth.")}
            </span>
          </div>
          <pre dir="ltr" style={{ margin: 0, overflowX: "auto", fontSize: 13, lineHeight: 1.6, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
            {SDK_SNIPPETS[tab].code}
          </pre>
        </section>

        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <Link href="/benchmarks" style={{ background: "#0f766e", color: "#fff", padding: "10px 18px", borderRadius: 8, textDecoration: "none", fontWeight: 600, fontSize: 14 }}>
            {tr("查看公开基准与验证边界 →", "View Public Benchmarks →")}
          </Link>
          <Link href="/app" style={{ background: "#ffffff", color: "#0f172a", border: "1px solid #cbd5e1", padding: "10px 18px", borderRadius: 8, textDecoration: "none", fontWeight: 600, fontSize: 14 }}>
            {tr("进入 3D 装柜工作台", "Open 3D Workbench")}
          </Link>
        </div>
      </main>
      <PublicSiteFooter />
    </div>
  );
}
