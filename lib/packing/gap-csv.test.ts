import { expect, it } from "vitest";
import { gapCsv } from "./gap-csv";

it("exports every positive section beyond the preview limit and escapes SKUs", () => {
  const placements = Array.from({ length: 20 }, (_, i) => ({
    id: String(i), sku: i ? "B" : '=A,"B"', x: 100 * i, y: 0, z: 0, dx: 90, dy: 100, dz: 100,
  }));
  const plan = { placements, container: { length: 1990, width: 100 }, clearance: 0 };
  const csv = gapCsv(plan)!;
  expect(csv.match(/between-cargo/g)).toHaveLength(19);
  expect(csv).toContain(`1,"'=A,""B""",2,"B"`);
  expect(gapCsv({ ...plan, placements: Array(2000).fill(placements[0]) })).toBeNull();
});
