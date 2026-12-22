"use client";

import { useState } from "react";
import { Layers3, Box } from "lucide-react";
import Link from "next/link";
import { useLanguage } from "./language";
import { landingHeroText, type LandingHeroKey } from "../lib/packing/landing-hero-locales";
import styles from "./landing-pallet-specimen.module.css";

/** Display-only, derived from the actual 1200×800×144 mm block-pallet preset.
 * This empty sample is not placed in, or included in, the open loose-load order. */
export function LandingPalletSpecimen(){
  const language = useLanguage();
  const hero = (zh: string, en: LandingHeroKey) => landingHeroText(language, zh, en);
  const [view,setView]=useState<"deck"|"underside">("deck");
  return <div className={styles.card} data-testid="landing-shed-pallet-note">
    <p>{hero("上图是散装套装方案，纸箱直接落在柜底；未使用托盘。","The kit cartons above are floor-loaded. No pallets are used in that order.")}</p>
    <details open className={styles.details}>
      <summary><Layers3 size={15} aria-hidden="true"/>{hero("查看真实托盘结构 · 独立样件","Inspect the wooden pallet · separate sample")}</summary>
      <div className={styles.body}>
        <figure>
          <picture><img width={920} height={540} src={`/pallet-specimen/${view}.webp`} decoding="async" loading="lazy"
            data-testid="landing-pallet-specimen-image" alt={view==="deck"?hero("木托面板、横梁及两侧叉孔","Timber deck boards, bearers and fork openings on two faces"):hero("木托底板、支承木墩及叉车进叉通道","Timber bottom boards, support blocks and forklift-entry channels")}/></picture>
          <figcaption>{hero("1200 × 800 × 144 mm 木墩式托盘，按工作台部件尺寸渲染；不计入上方订单。","1200 × 800 × 144 mm wood block pallet, rendered from workbench part dimensions. Not part of the order above.")}</figcaption>
        </figure>
        <div className={styles.controls} role="group" aria-label={hero("托盘样件视角","Pallet specimen viewpoints")}>
          <button type="button" className="cargofit-hero-control" aria-pressed={view==="deck"} onClick={()=>setView("deck")}>{hero("面板与叉孔","Deck and fork openings")}</button>
          <button type="button" className="cargofit-hero-control" aria-pressed={view==="underside"} onClick={()=>setView("underside")}>{hero("底板与木墩","Bottom boards and blocks")}</button>
          <Link prefetch={false} href="/app?preset=wood-block-demo" className="cargofit-hero-control"><Box size={15} aria-hidden="true"/>{hero("去工作台选择打托","Palletize in the workbench")}</Link>
        </div>
      </div>
    </details>
  </div>;
}
