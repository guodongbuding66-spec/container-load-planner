import { scanTransportGaps } from "./transport-gaps";

function cell(value: string | number | undefined) {
  if (typeof value !== "string") return value ?? "";
  const safe = /^[\s\uFEFF]*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function gapCsv(plan: {
  placements: Parameters<typeof scanTransportGaps>[0];
  container: Parameters<typeof scanTransportGaps>[1];
  clearance: number;
}) {
  const numbers = new Map(plan.placements.map((box, i) => [box.id, i + 1]));
  const rows = ["箱号/Carton,SKU,邻箱号/Neighbor,邻箱SKU/Neighbor SKU,类型/Kind,轴/Axis,距离/Gap mm,整面/Whole face,无遮挡比例/Face fraction,净行程/Clear travel mm,X mm,Y mm,Z mm,DX mm,DY mm,DZ mm"];
  const report = scanTransportGaps(plan.placements, plan.container, plan.clearance, {
    onGap(g) {
      rows.push([g.cartonNumber, g.sku, g.neighborId ? numbers.get(g.neighborId) : undefined,
        g.neighborSku, g.kind, g.axis, g.distanceMm, g.kind === "between-cargo" ? "" : Number(!!g.wholeFace),
        g.faceFraction, g.clearTravelMm, g.x, g.y, g.z, g.dx, g.dy, g.dz].map(cell).join(","));
    },
  });
  return report.complete ? "\uFEFF" + rows.join("\r\n") + "\r\n" : null;
}
