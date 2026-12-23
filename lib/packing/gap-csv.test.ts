import { expect, it } from "vitest";
import { gapCsv, gapCsvFilename, gapReportLabels } from "./gap-csv";
import { SUPPORTED_LANGUAGES } from "./ui-locales";

it("exports every positive section beyond the preview limit and escapes SKUs", () => {
  const placements = Array.from({ length: 20 }, (_, i) => ({
    id: String(i), sku: i ? "B" : '=A,"B"', x: 100 * i, y: 0, z: 0, dx: 90, dy: 100, dz: 100,
  }));
  const plan = { placements, container: { length: 1990, width: 100 }, clearance: 0 };
  const csv = gapCsv(plan)!;
  expect(csv.match(/货物之间/g)).toHaveLength(19);
  expect(csv).toContain(`1,"'=A,""B""",2,"B"`);
  expect(gapCsv({ ...plan, placements: Array(2000).fill(placements[0]) })).toBeNull();
});

it("localizes each report and all three kinds, keeping identifiers and coordinates identical", () => {
  const placements = [10, 120].map((x, i) => ({
    id: String(i), sku: "A-42", x, y: 5, z: 0, dx: 90, dy: 100, dz: 100,
  }));
  const plan = { placements, container: { length: 230, width: 120 }, clearance: 0 };
  const reports = SUPPORTED_LANGUAGES.map(({ code }) => {
    const csv = gapCsv(plan, code)!;
    expect(csv).not.toMatch(/between-cargo|side-wall|container-end|箱号\/Carton/);
    const [title, ...data] = csv.trim().split("\r\n");
    expect(title.split(",")).toHaveLength(16);
    const cells = data.map(row => row.split(","));
    expect(cells.every(row => row.length === 16 && row[1] === '"A-42"')).toBe(true);
    const kinds = new Set(cells.map(row => row[4]));
    expect(kinds.size).toBe(3);
    expect(kinds).toEqual(new Set(Object.values(gapReportLabels(code).kinds).map(label => '"'+label+'"')));
    expect(gapReportLabels(code).exportLabel).toContain("CSV");
    const filename = gapCsvFilename(code).replace(/-\d+\.csv$/, "");
    expect(filename).not.toMatch(/[\\/:*?"<>|]/);
    return { title, kinds, filename, values: cells.map(row => row.filter((_, index) => index !== 4)) };
  });
  expect(reports).toHaveLength(14);
  expect(new Set(reports.map(r => r.filename)).size).toBe(reports.length);
  expect(new Set(reports.map(r => r.title)).size).toBe(reports.length);
  expect(new Set(reports.flatMap(r => [...r.kinds])).size).toBe(3 * reports.length);
  for (const r of reports) expect(r.values).toEqual(reports[0].values);
});
