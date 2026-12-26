"use client";
import {useMemo} from "react";
import {editPalletContents,palletLayoutTargets} from "../lib/packing/pallet-edit";
import {arrangePallet} from "../lib/packing/studio-pallet";
import type {PackingResult,PlacedPallet,ProductInput} from "../lib/packing/types";
import PalletDesk from "./pallet-desk";

export default function EditResultPallet({plan,products,deck,onClose,onAdopt}:{
  plan:PackingResult;products:ProductInput[];deck:PlacedPallet;onClose:()=>void;onAdopt:(next:PackingResult)=>void;
}){
  const targets=useMemo(()=>palletLayoutTargets(plan,deck.id).filter(t=>!t.issue).map(t=>t.id),[plan,deck.id]);
  return <PalletDesk deck={deck} plan={plan} products={products} boxes={plan.placements.filter(b=>b.palletIds?.includes(deck.id))}
    headroom={plan.container.height-plan.clearance-deck.z-deck.dz} onClose={onClose} copyCount={targets.length}
    onApply={(rows,inset,copy)=>{
      const next=arrangePallet(plan,products,deck.id,rows,inset);
      onAdopt(copy?editPalletContents(next,products,deck.id,{type:"copy-layout",targetIds:targets}):next);
    }}/>;
}
