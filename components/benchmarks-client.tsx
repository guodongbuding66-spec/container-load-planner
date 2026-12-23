"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { buildBenchmarkBaseline } from "../app/benchmarks/baseline";
import { setAppLanguage, SUPPORTED_LANGUAGES, tr, useLanguage, useInitialLocaleReady, type UiLanguage } from "./language";
import type { BenchmarkRunRow, BenchmarkSuiteSummary } from "../lib/packing/public-benchmarks";
import {
  exportCompetitorBenchmarkPacket,
} from "../lib/packing/competitor-benchmark-harness";
import { BUILD_METADATA } from "../lib/packing/version-meta";
import { FieldHoldoutPanel } from "./field-holdout-panel";
import { BENCHMARK_TOP_COPY } from "./benchmark-top-copy";
import { PUBLIC_SITE_COPY } from "./public-site-copy";

function suiteLabel(suite: BenchmarkRunRow["suite"]) {
  switch (suite) {
    case "BR-weak": return tr("低异质性", "Low diversity");
    case "BR-strong": return tr("高异质性", "High diversity");
    case "extreme": return tr("极端案例", "Extreme cases");
    case "random": return tr("随机混装", "Random mix");
  }
}

function benchmarkTitle(row: BenchmarkRunRow) {
  const br = /^br(\d+)-(\d+)types$/.exec(row.id);
  if (br) return `BR${br[1]} · ${tr("箱型数", "Carton types")} ${br[2]}`;
  const random = /#(\d+)（(\d+) SKU）/.exec(row.title);
  if (random) return `${suiteLabel(row.suite)} #${random[1]} · ${random[2]} SKU`;
  switch (row.id) {
    case "ext-long-rods": return tr("长杆与填充箱", "Rods and filler cartons") + " · 4800 mm";
    case "ext-flat-sheets": return tr("扁平大板堆叠", "Stacked flat panels") + " · 2000 × 1100 × 45 mm";
    case "ext-heavy-payload": return tr("重货限载测试", "Payload stress test") + " · 950 kg × 40 > 28 t";
    case "ext-kit-atomic": return tr("套件完整性", "Kit integrity") + " · 1:2:3";
    case "ext-door-clearance": return tr("箱高超过门高", "Carton taller than doorway") + " · 2180 mm > 2100 mm";
    default: return tr(row.title);
  }
}

function industryLabel(industry: string) {
  switch (industry) {
    case "家电电子": return tr(industry, "Electronics and appliances");
    case "重型机械": return tr(industry, "Heavy machinery");
    case "储能设备": return tr(industry, "Energy storage");
    case "风电设备": return tr(industry, "Wind power");
    case "办公家具": return tr(industry, "Office furniture");
    default: return tr(industry);
  }
}

function checkStatus(passed: boolean) {
  return passed ? tr("通过", "Passed") : tr("失败", "Failed");
}

function downloadJson(filename: string, obj: unknown) {
  if (typeof window === "undefined") return;
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function BenchmarksClient({ brAndExtremeSummary, industryRows, competitorScenario, cargoFitScorecard }: ReturnType<typeof buildBenchmarkBaseline>) {
  const language = useLanguage();
  const interactive = useInitialLocaleReady();
  const top = BENCHMARK_TOP_COPY[language];
  const site = PUBLIC_SITE_COPY[language];
  const [stressCount, setStressCount] = useState(500);
  const [stressSummary, setStressSummary] = useState<BenchmarkSuiteSummary | null>(null);
  const [isRunningStress, setIsRunningStress] = useState(false);
  const [stressError, setStressError] = useState(false);
  const stressWorker = useRef<Worker | null>(null);
  useEffect(() => () => { stressWorker.current?.terminate(); stressWorker.current = null; }, []);

  const runStress = () => {
    if (stressWorker.current) return;
    setStressError(false);
    setStressSummary(null);
    const count = Math.min(1000, Math.max(50, Math.trunc(stressCount || 50)));
    setStressCount(count);

    try {
      const worker = new Worker(new URL("../lib/packing/public-benchmark.worker.ts", import.meta.url), { type: "module" });
      stressWorker.current = worker;
      setIsRunningStress(true);
      const finish = (summary: BenchmarkSuiteSummary | null) => {
        if (stressWorker.current !== worker) return;
        worker.terminate();
        stressWorker.current = null;
        setStressSummary(summary);
        setStressError(!summary);
        setIsRunningStress(false);
      };
      worker.onmessage = (event: MessageEvent<BenchmarkSuiteSummary | null>) => finish(event.data);
      worker.onerror = () => finish(null);
      worker.onmessageerror = () => finish(null);
      try { worker.postMessage(count); } catch { finish(null); }
    } catch {
      setStressError(true);
    }
  };

  return (
    <main style={{ minHeight: "100dvh", background: "#f8fafc", color: "#0f172a", fontFamily: "system-ui, sans-serif" }}>
      <header style={{ background: "#fff", borderBottom: "1px solid #e2e8f0", padding: "14px 20px" }}>
        <div style={{ maxWidth: 1180, margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <strong style={{ fontSize: 18, color: "#0f766e" }}>CargoFit v{BUILD_METADATA.appVersion}</strong>
            <span style={{ fontSize: 13, color: "#475569" }}>{top.header}</span>
          </div>
          <nav style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <select
              aria-label={site.language}
              disabled={!interactive}
              value={language}
              onChange={(e) => setAppLanguage(e.target.value as UiLanguage)}
              style={{ padding: "5px 8px", border: "1px solid #cbd5e1", borderRadius: 6, fontSize: 12 }}
            >
              {SUPPORTED_LANGUAGES.map((opt) => (
                <option key={opt.code} value={opt.code}>{opt.label}</option>
              ))}
            </select>
            <Link href="/app" style={{ fontSize: 13, color: "#0f766e", fontWeight: 600, textDecoration: "none" }}>
              {site.workbench}
            </Link>
            <Link href="/tools" style={{ fontSize: 13, color: "#334155", textDecoration: "none" }}>
              {site.calculators}
            </Link>
            <Link href="/landing" style={{ fontSize: 13, color: "#334155", textDecoration: "none" }}>
              {site.overview}
            </Link>
          </nav>
        </div>
      </header>

      <div style={{ maxWidth: 1180, margin: "0 auto", padding: "24px 16px 56px", display: "flex", flexDirection: "column", gap: 20 }}>
        {/* KPI Banner */}
        <section style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, padding: 18 }}>
          <h1 style={{ margin: "0 0 6px", fontSize: 22 }}>
            {top.title}
          </h1>
          <p style={{ margin: "0 0 14px", fontSize: 13, color: "#475569" }}>
            {top.intro}
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
            <div style={{ padding: 12, borderRadius: 8, background: "#f0fdf4", border: "1px solid #bbf7d0" }}>
              <div style={{ fontSize: 11, color: "#166534" }}>{top.passed}</div>
              <strong style={{ fontSize: 22, color: "#15803d" }}>
                <bdi dir="ltr">{brAndExtremeSummary.passedRuns} / {brAndExtremeSummary.totalRuns}</bdi>
              </strong>
            </div>
            <div style={{ padding: 12, borderRadius: 8, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
              <div style={{ fontSize: 11, color: "#475569" }}>{top.volume}</div>
              <strong style={{ fontSize: 22 }}>{brAndExtremeSummary.meanVolumeUtilPct.toFixed(1)}%</strong>
            </div>
            <div style={{ padding: 12, borderRadius: 8, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
              <div style={{ fontSize: 11, color: "#475569" }}>{top.defects}</div>
              <strong style={{ fontSize: 22, color: brAndExtremeSummary.totalCollisions + brAndExtremeSummary.totalOob + brAndExtremeSummary.totalFloating === 0 ? "#16a34a" : "#dc2626" }}>
                <bdi dir="ltr">{brAndExtremeSummary.totalCollisions} / {brAndExtremeSummary.totalOob} / {brAndExtremeSummary.totalFloating}</bdi>
              </strong>
            </div>
            <div style={{ padding: 12, borderRadius: 8, background: "#f8fafc", border: "1px solid #e2e8f0" }}>
              <div style={{ fontSize: 11, color: "#475569" }}>{top.timing}</div>
              <strong style={{ fontSize: 22 }}><bdi dir="ltr">{brAndExtremeSummary.p50Ms} / {brAndExtremeSummary.p95Ms} ms</bdi></strong>
            </div>
          </div>
        </section>

        {/* Section 1: 500+ Random Stress Test Runner */}
        <section style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, padding: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 10 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 16 }}>{top.stressTitle}</h2>
              <p style={{ margin: "2px 0 0", fontSize: 12, color: "#64748b" }}>
                {top.stressDescription}
              </p>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <label style={{ fontSize: 12 }}>
                {top.caseCount}:{" "}
                <input
                  type="number"
                  min={50}
                  max={1000}
                  step={50}
                  value={stressCount}
                  onChange={(e) => setStressCount(Number(e.target.value))}
                  style={{ width: 76, padding: "4px 6px", border: "1px solid #cbd5e1", borderRadius: 6 }}
                />
              </label>
              <button
                type="button"
                disabled={isRunningStress}
                onClick={runStress}
                style={{ padding: "7px 14px", borderRadius: 8, border: "none", background: "#0f766e", color: "#fff", fontWeight: 600, fontSize: 12, cursor: "pointer" }}
              >
                {isRunningStress ? top.running : top.run}
              </button>
              {stressSummary && (
                <button
                  type="button"
                  onClick={() => downloadJson("cargofit-500-stress-report.json", stressSummary)}
                  style={{ padding: "7px 12px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#fff", fontSize: 12, cursor: "pointer" }}
                >
                  {top.export}
                </button>
              )}
            </div>
          </div>

          {stressError && <p role="alert">{top.failure}</p>}
          {stressSummary && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, padding: 12, borderRadius: 8, background: "#f0fdf4", border: "1px solid #86efac", fontSize: 12 }}>
              <div>{top.runs}: <strong>{stressSummary.totalRuns}</strong></div>
              <div>{top.passed}: <strong style={{ color: "#15803d" }}><bdi dir="ltr">{stressSummary.passedRuns} / {stressSummary.totalRuns}</bdi></strong></div>
              <div>{top.defects}: <strong><bdi dir="ltr">{stressSummary.totalCollisions}/{stressSummary.totalOob}/{stressSummary.totalFloating}</bdi></strong></div>
              <div>{top.volume}: <strong>{stressSummary.meanVolumeUtilPct.toFixed(1)}%</strong></div>
              <div>{tr("P50 / P95 / P99", "P50 / P95 / P99")}: <strong><bdi dir="ltr">{stressSummary.p50Ms}/{stressSummary.p95Ms}/{stressSummary.p99Ms} ms</bdi></strong></div>
            </div>
          )}
        </section>

        {/* Section 2: Bischoff–Ratcliff & Extreme Boundary Table */}
        <section style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, padding: 18 }}>
          <h2 style={{ margin: "0 0 10px", fontSize: 16 }}>
            {top.edgeTitle}
          </h2>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
              <thead>
                <tr style={{ background: "#f1f5f9", textAlign: "left" }}>
                  <th style={{ padding: 8, borderBottom: "1px solid #cbd5e1" }}>ID</th>
                  <th style={{ padding: 8, borderBottom: "1px solid #cbd5e1" }}>{tr("套件", "Suite")}</th>
                  <th style={{ padding: 8, borderBottom: "1px solid #cbd5e1" }}>{tr("用例名称", "Case")}</th>
                  <th style={{ padding: 8, borderBottom: "1px solid #cbd5e1" }}>{tr("装载 / 需求", "Loaded / Req")}</th>
                  <th style={{ padding: 8, borderBottom: "1px solid #cbd5e1" }}>{tr("容积率", "Vol %")}</th>
                  <th style={{ padding: 8, borderBottom: "1px solid #cbd5e1" }}>{tr("耗时", "Time")}</th>
                  <th style={{ padding: 8, borderBottom: "1px solid #cbd5e1" }}>{tr("独立校验", "Independent check")}</th>
                </tr>
              </thead>
              <tbody>
                {brAndExtremeSummary.rows.slice(0, 18).map((r) => (
                  <tr key={r.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                    <td style={{ padding: 7, fontFamily: "ui-monospace, monospace" }}>{r.id}</td>
                    <td style={{ padding: 7 }}>{suiteLabel(r.suite)}</td>
                    <td style={{ padding: 7 }}>{benchmarkTitle(r)}</td>
                    <td style={{ padding: 7 }}>{r.loadedCount} / {r.requestedCount}</td>
                    <td style={{ padding: 7, fontWeight: 700 }}>{r.volumeUtilPct.toFixed(1)}%</td>
                    <td style={{ padding: 7 }}>{r.elapsedMs} ms</td>
                    <td style={{ padding: 7, color: r.oracle.passed && r.engineValid && r.auditErrors === 0 ? "#16a34a" : "#dc2626", fontWeight: 700 }}>
                      {checkStatus(r.oracle.passed && r.engineValid && r.auditErrors === 0)} · {r.oracle.collisions}/{r.oracle.oobCount}/{r.oracle.floatingCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Section 3: Real Industry Business Cases */}
        <section style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, padding: 18 }}>
          <h2 style={{ margin: "0 0 10px", fontSize: 16 }}>
            {tr("外贸与制造业案例（公开清单及合成示例）", "Export & manufacturing cases (public manifests and synthetic examples)")}
          </h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 10 }}>
            {industryRows.map((c) => (
              <div key={c.id} style={{ padding: 12, borderRadius: 8, border: "1px solid #e2e8f0", background: "#f8fafc", fontSize: 12 }}>
                <div style={{ fontSize: 11, color: "#0f766e", fontWeight: 700 }}>{industryLabel(c.industry)} · {c.containerName.replace(/^案例 (\w+) \/ Case \1$/, "$1")}</div>
                <strong style={{ display: "block", margin: "4px 0" }}>{tr(c.title, c.titleEn)}</strong>
                <div>{tr("装载", "Loaded")}: <strong>{c.loadedCount}</strong> · {tr("利用率", "Util")}: <strong>{c.volumeUtilPct}%</strong> · {c.grossWeightKg} kg</div>
                <div style={{ fontSize: 11, marginTop: 4, color: c.oraclePassed ? "#16a34a" : "#dc2626", fontWeight: 600 }}>
                  {c.oraclePassed ? tr("基础校验通过", "Basic checks passed") : tr("存在告警", "Warning")}
                  <div style={{color:"#475569",fontWeight:400}}>{c.provenance === "public-manifest" ? tr("公开清单 · 非实装验证", "Public manifest · not field verified") : tr("合成示例", "Synthetic example")} · <a href={c.source} target="_blank" rel="noreferrer">{tr("来源", "Source")}</a></div>
                  <p style={{color:"#475569",fontWeight:400,margin:"4px 0 0"}}>{tr(c.notes,c.notesEn)}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <FieldHoldoutPanel />

        {/* Section 4: Competitor Comparison & Honest External Boundary */}
        <section style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, padding: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
            <h2 style={{ margin: 0, fontSize: 16 }}>
              {tr("竞品 12 维透明对照与标准测试包导出", "Competitor 12-Metric Transparent Scorecard & Test Packet Export")}
            </h2>
            <button
              type="button"
              onClick={() => downloadJson("cargofit-competitor-packet.json", JSON.parse(exportCompetitorBenchmarkPacket(competitorScenario).json))}
              style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#fff", fontSize: 12, cursor: "pointer" }}
            >
              {tr("导出标准竞品对比包 (JSON)", "Export Benchmark Packet (JSON)")}
            </button>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
              <thead>
                <tr style={{ background: "#f1f5f9", textAlign: "left" }}>
                  <th style={{ padding: 8, borderBottom: "1px solid #cbd5e1" }}>{tr("软件 / 引擎", "Software / Engine")}</th>
                  <th style={{ padding: 8, borderBottom: "1px solid #cbd5e1" }}>{tr("实测装载数", "Loaded")}</th>
                  <th style={{ padding: 8, borderBottom: "1px solid #cbd5e1" }}>{tr("容积利用率", "Vol Util")}</th>
                  <th style={{ padding: 8, borderBottom: "1px solid #cbd5e1" }}>{tr("耗时", "Time")}</th>
                  <th style={{ padding: 8, borderBottom: "1px solid #cbd5e1" }}>{tr("物理校验状态", "Oracle Status")}</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ background: cargoFitScorecard.hardConstraintsPassed ? "#f0fdf4" : "#fef2f2", fontWeight: 600 }}>
                  <td style={{ padding: 8 }}>CargoFit v{BUILD_METADATA.appVersion} ({tr("本机实测", "Local Live Run")})</td>
                  <td style={{ padding: 8 }}>{cargoFitScorecard.loadedCount} / {cargoFitScorecard.requestedCount}</td>
                  <td style={{ padding: 8 }}>{cargoFitScorecard.volumeUtilizationPct}%</td>
                  <td style={{ padding: 8 }}>{cargoFitScorecard.latencyP50Ms} ms</td>
                  <td style={{ padding: 8, color: cargoFitScorecard.hardConstraintsPassed ? "#15803d" : "#dc2626" }}>{cargoFitScorecard.hardConstraintsPassed ? tr("基础校验通过", "Basic checks passed") : tr("校验失败", "Checks failed")} · {tr("时间预算", "Timing budget")}: {checkStatus(cargoFitScorecard.timingBudgetPassed)}</td>
                </tr>
                {["EasyCargo", "CargoWiz", "Cube-IQ"].map((comp) => (
                  <tr key={comp} style={{ borderBottom: "1px solid #f1f5f9", color: "#64748b" }}>
                    <td style={{ padding: 8 }}>{comp}</td>
                    <td style={{ padding: 8 }} colSpan={4}>
                      {tr("需外部付费商业授权账号导入上方 JSON 测试包实测（严禁伪造第三方竞品跑分）", "Requires external commercial license to import the JSON test packet above (synthetic competitor scores strictly prohibited).")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
