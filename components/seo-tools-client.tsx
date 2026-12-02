"use client";

import Link from "next/link";
import {
  GLOBAL_SEO_TOOLS,
} from "../lib/packing/seo-tools-engine";
export { SeoToolInteractiveClient } from "./seo-tool-calculator";

export function SeoToolsDirectoryClient() {
  return (
    <main style={{ maxWidth: 1120, margin: "0 auto", padding: "32px 20px 64px", fontFamily: "system-ui, sans-serif" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 24 }}>
        <div>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#2563eb", letterSpacing: "0.06em" }}>
            CARGOFIT GLOBAL TOOLS MATRIX · 12 FREE CALCULATORS
          </span>
          <h1 style={{ margin: "6px 0 8px", fontSize: 28 }}>全球外贸装柜免费工具矩阵</h1>
          <p style={{ margin: 0, color: "#475569", fontSize: 14 }}>
            12 个高频独立装柜、码垛、CBM、VGM、轴荷与包装优化工具，即开即算，支持一键进入 CargoFit 3D 专业工作台。
          </p>
        </div>
        <Link
          href="/app"
          style={{
            background: "#2563eb",
            color: "#fff",
            padding: "10px 18px",
            borderRadius: 8,
            textDecoration: "none",
            fontWeight: 600,
            fontSize: 14,
          }}
        >
          进入 CargoFit 3D 工作台 →
        </Link>
      </div>

      {/* 3x4 Grid matching Diagram 14 */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 250px), 1fr))", gap: 14 }}>
        {GLOBAL_SEO_TOOLS.map((tool, index) => (
          <Link
            key={tool.slug}
            href={`/tools/${tool.slug}`}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 8,
              padding: 18,
              borderRadius: 12,
              border: "1px solid #e2e8f0",
              background: "#fff",
              color: "#0f172a",
              textDecoration: "none",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: "#eff6ff",
                  color: "#2563eb",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 700,
                  fontSize: 13,
                }}
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              <span style={{ fontSize: 11, color: "#64748b", textTransform: "uppercase" }}>{tool.category}</span>
            </div>
            <strong style={{ fontSize: 16 }}>{tool.titleZh}</strong>
            <span style={{ fontSize: 12, color: "#2563eb", fontWeight: 500 }}>{tool.titleEn}</span>
            <p style={{ margin: 0, fontSize: 13, color: "#475569", lineHeight: 1.5 }}>{tool.shortDescZh}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
