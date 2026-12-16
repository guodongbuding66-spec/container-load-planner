"use client";

import type { PackingResult, ProductInput } from "../lib/packing/types";
import {tr,useLanguage} from "./language";

/** Count physical units by their cargo references, never by dividing a mixed manifest. */
export function AutomaticPalletSummary({result,group}:{result:PackingResult;group:ProductInput[]}) {
  useLanguage();
  const ids=new Set(group.map(p=>p.id));
  const cargo=result.placements.filter(b=>ids.has(b.productId));
  const added=new Set(cargo.flatMap(box=>box.palletIds??[]));
  const pallets=result.pallets??[];
  const remaining=result.container.maxWeight-result.metrics.grossWeight;
  const sample=pallets.find(p=>added.has(p.id));
  const kg=sample ? sample.weight+result.placements.reduce((mass,b)=>mass+(b.palletIds?.includes(sample.id)?b.weight:0),0) : 0;
  const stock=result.palletBuild?.maxPallets;
  const spec=result.palletization?.specifications?.find(s=>s.id===sample?.specificationId);
  const reachedLimit=(stock!==undefined && pallets.length>=stock) ||
    (spec && pallets.filter(p=>p.specificationId===spec.id).length>=spec.maxPallets);
  const fmt=(n:number)=>Number(n.toFixed(3));
  return <>
    <strong>{tr("本轮新增整托","Additional full pallets")} {added.size} · {tr("新增箱数","Added cartons")} {cargo.length} · {tr("合计托数","Total pallets")} {pallets.length} · {tr("剩余载重","Remaining payload")} {fmt(remaining)} kg</strong>
    {!!sample && kg>remaining+.0001 && <small>{tr("再加同样一托还差","Payload shortfall for another identical pallet")} {fmt(kg-remaining)} kg</small>}
    {reachedLimit && <small>{tr("已到备托数量上限，柜内可能仍有空间。","Preparation limit reached. There may still be space.")}</small>}
  </>;
}
