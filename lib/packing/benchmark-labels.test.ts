import {describe, expect, it} from "vitest";
import {BENCHMARK_LABELS, benchmarkTitle, localizedBenchmarkSummary, localizedPublicScenario} from "./benchmark-labels";
import {SUPPORTED_LANGUAGES} from "./ui-registry";
import {buildPublicBenchmarkSuite, runPublicBenchmarkSuite} from "./public-benchmarks";
import {INDUSTRY_CASES} from "./industry-cases";

const cases = buildPublicBenchmarkSuite(2);
const rawReport = runPublicBenchmarkSuite(cases.slice(-1), "practical");
const industry = INDUSTRY_CASES[0];
const scenario = {
  scenarioId: "cargofit-public-std-01", title: industry.titleEn,
  container: industry.container, products: industry.products, timeBudgetMs: 5000, clearanceMm: 0,
};

describe.each(SUPPORTED_LANGUAGES)("Benchmark displays and exports in $code", ({code}) => {
  it("keeps all numeric identifiers while localizing the BR, mixed and edge cases", () => {
    const titles=cases.map(row=>benchmarkTitle(row, code));
    expect(new Set(titles).size).toBe(cases.length);
    expect(titles[0]).toContain("BR1");
    expect(titles[11]).toContain("2180 mm > 2100 mm");
    expect(titles.at(-1)).toMatch(/#2 · \d+ SKU$/);
    expect(BENCHMARK_LABELS[code].passed).not.toMatch(/passport|passaporte|paszport|جواز السفر/i);
    const summary=localizedBenchmarkSummary(rawReport,code);
    expect(summary.rows[0]).toEqual({...rawReport.rows[0], title:titles.at(-1)});
    expect(localizedBenchmarkSummary(summary,code)).toEqual(summary);
    if (!["zh","zh-TW","ja"].includes(code)) expect(JSON.stringify(summary)).not.toMatch(/\p{Script=Han}/u);
  });

  it("does not modify competitor test inputs or translate customer names", () => {
    const result=localizedPublicScenario(scenario,code,"4.3.0");
    expect(result.container.name).toBe("40HQ");
    expect(result.container.specificationNote).toBe(BENCHMARK_LABELS[code].openingNote);
    expect(result.products).toHaveLength(15);
    expect(result.products.map(product=>({...product,name:undefined}))).toEqual(scenario.products.map(product=>({...product,name:undefined})));
    expect(result.products[0].name).toBe(BENCHMARK_LABELS[code].display + " 1");
    expect(scenario.products[0].name).toBe("Display carton 1");
    const custom={...scenario,scenarioId:"customer-export"};
    expect(localizedPublicScenario(custom,code,"4.3.0")).toBe(custom);
  });
});
