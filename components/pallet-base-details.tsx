"use client";
import {summarizeUnitCargo} from "../lib/packing/crate-identification";
import {bottomDeckText} from "../lib/packing/packaging";
import {palletLoadEnvelope} from "../lib/packing/unit-envelope";
import { palletEnvelopeTop } from "../lib/packing/deck-support";
import { formatMeasure } from "../lib/packing/inspection";
import type { PackingResult, PlacedPallet } from "../lib/packing/types";
import { tr, useLanguage } from "./language";

export function PalletBaseDetails({ result, pallet, unit = "mm", precision = 1 }: {
  result: PackingResult; pallet: PlacedPallet; unit?: "mm" | "cm" | "m"; precision?: number;
}) {
  useLanguage();
  const cargo = result.placements.filter(b => b.palletIds?.includes(pallet.id));
  const envelope=pallet.measuredEnvelope?palletLoadEnvelope(pallet,cargo):null;
  const contents=summarizeUnitCargo(cargo);
  const fmt = (n: number) => formatMeasure(n, unit, precision);
  return <section className="pallet-base-details" aria-label={tr("本托底座与完整外形", "Unit base and complete exterior")}>
    <dl className="scene-properties">
      <dt>{tr("底部结构","Bottom construction")}</dt><dd>{tr(...bottomDeckText(pallet.packaging,pallet.dz))}</dd>
      <dt>{tr("底座尺寸", "Base dimensions")}</dt><dd>{[pallet.dx, pallet.dy, pallet.dz].map(fmt).join(" × ")}</dd>
      <dt>{tr("整托外形", "Complete unit exterior")}</dt><dd>{[pallet.dx, pallet.dy, palletEnvelopeTop(pallet, cargo) - pallet.z].map(fmt).join(" × ")}</dd>
      <dt>{tr("底座 XYZ", "Base XYZ")}</dt><dd>{[pallet.x, pallet.y, pallet.z].map(fmt).join(" / ")}</dd>
      <dt>{tr("托面 Z", "Deck surface Z")}</dt><dd>{fmt(pallet.z + pallet.dz)}</dd>
      <dt>{tr("包装自重", "Packaging tare")}</dt><dd>{pallet.weight} kg</dd>
      <dt>{tr("整托总重", "Unit gross weight")}</dt><dd>{Number((pallet.weight + cargo.reduce((n, b) => n + b.weight, 0)).toFixed(4))} kg</dd>
      <dt>{tr("本托箱数", "Cartons on this unit")}</dt><dd>{cargo.length}</dd>
      {envelope&&<><dt>{tr("实测装载包络","Measured loading envelope")}</dt><dd>{[envelope.dx,envelope.dy,envelope.dz].map(fmt).join(" × ")}</dd><dt>{tr("包络 XYZ","Envelope XYZ")}</dt><dd>{[envelope.x,envelope.y,envelope.z].map(fmt).join(" / ")}</dd><dt>{tr("实测来源","Measured source")}</dt><dd>{pallet.measuredEnvelope!.source} · {pallet.measuredEnvelope!.date}</dd></>}
    </dl>
    {!!contents.length&&<section aria-label={tr("本托货物明细","Cargo in this unit")} data-testid="pallet-cargo-contents">
      <strong>{contents.length>1?tr("混托货物明细","Mixed load contents"):tr("本托货物明细","Cargo in this unit")}</strong>
      <dl className="scene-properties">{contents.map(row=><div key={row.sku} style={{display:"contents"}}><dt style={{overflowWrap:"anywhere"}}>{row.sku}</dt><dd>{row.count} {tr("箱","ctns")}</dd></div>)}</dl>
    </section>}
    <p className="helper-text">{tr("本托独立包含一个底座。上层整托也保留自己的底座；货物坐标已计入底座高度。", "This unit includes its own base. Elevated units also retain their bases; cargo coordinates already include base height.")}</p>
  </section>;
}
