import { describe, expect, it } from "vitest";
import { SUPPORTED_LANGUAGES, translateUi } from "./translate-ui";
import { publicDetails } from "./ui-public-details";
import { translatePublicRouteEntry } from "./ui-public-route-locales";
import { aggregatePlannedSkus, applyCrewScan, buildCrewAuditCsv, DISCREPANCY_LABELS, estimatedCrewDispatch, type CrewDiscrepancy } from "./crew-scanner";
import type { CrewSlicePayload } from "./crew-payload";
import { crewReportLabels } from "./crew-report-locales";
import { parseCrewAuditCsv } from "./field-calibration";

const payload: CrewSlicePayload = {
  v: 1, c: "20GP", L: 5900, W: 2352, H: 2395, tot: 6, wt: 150, vol: 1,
  slices: [{ idx: 1, xFrom: 0, xTo: 1200, items: ["SKU-001", "001", 'A,"8"', "__proto__", "constructor", "SKU-002"]
    .map(sku => ({sku, qty: 1, dx: 500, dy: 500, dz: 500, col: "#112233"})) }],
};

describe("public route language coverage", () => {
  it("keeps every placeholder and all locale columns for case studies, tools, pricing and crew", () => {
    const slots = (s: string) => s.match(/\{\d+\}/g)?.sort() ?? [];
    for (const [en, row] of Object.entries(publicDetails)) {
      expect(row, en).toHaveLength(12);
      for (const {code} of SUPPORTED_LANGUAGES) {
        if (code === "zh" || code === "en") continue;
        const translation = translatePublicRouteEntry(en, code);
        expect(translation?.trim(), code + " " + en).toBeTruthy();
        expect(slots(translation!), code + " " + en).toEqual(slots(en));
        if (!["Volume (m³)"].includes(en)) expect(translateUi("中文", code, en), code + " " + en).not.toBe(en);
      }
    }
  });

  it("accepts literal SKU prefixes before scanner syntax and counts special property names", () => {
    const plan = aggregatePlannedSkus(payload);
    expect(applyCrewScan({}, plan, "SKU-001").matchedSku).toBe("SKU-001");
    expect(applyCrewScan({}, plan, "SKU: SKU-001").matchedSku).toBe("SKU-001");
    for (const sku of ["__proto__", "constructor", "001", "SKU-002"]) {
      const ok = applyCrewScan({}, plan, sku);
      expect(ok.nextCounts[sku]).toBe(1);
      expect(applyCrewScan(ok.nextCounts, plan, sku).status).toBe("over-scan");
    }
  });

  it("estimates dispatch from signed quantities within each SKU, not the number of issues", () => {
    const issue: CrewDiscrepancy = {id:"1",timestamp:"2026-12-22T00:00:00Z",sku:"A",kind:"relocated",qtyDelta:0,note:""};
    expect(estimatedCrewDispatch({A:4,B:2}, [issue])).toBe(6);
    expect(estimatedCrewDispatch({A:4,B:2}, [{...issue,kind:"damaged",qtyDelta:-3}])).toBe(3);
    expect(estimatedCrewDispatch({A:4,B:2}, [{...issue,kind:"shortage",qtyDelta:-9}])).toBe(2);
  });

  it.each(SUPPORTED_LANGUAGES.map(l => l.code))("round-trips %s scan reports with quoted and multiline cells", code => {
    const note = 'A, "B"\nSKU_SCAN,Fake,1,2,100,100,,,';
    const problems: CrewDiscrepancy[] = [
      {id:"1",timestamp:"2026-12-22T00:00:00Z",sku:"SKU-001",kind:"damaged",qtyDelta:-1,note},
    ];
    const csv = buildCrewAuditCsv(payload, "MSCU0000001", "A1", {"SKU-001":1}, problems, code);
    const t = crewReportLabels(code);
    expect(csv.startsWith("\uFEFF" + t.record)).toBe(true);
    expect(csv).toContain(t.audit);
    expect(csv).toContain(t.exception);
    expect(csv).toContain(translateUi(DISCREPANCY_LABELS.damaged[0], code, DISCREPANCY_LABELS.damaged[1]));
    expect(parseCrewAuditCsv(csv)).toEqual({containerNo:"MSCU0000001", plannedCartons:6, actualCartons:1, discrepancyCount:1});
  });
});
