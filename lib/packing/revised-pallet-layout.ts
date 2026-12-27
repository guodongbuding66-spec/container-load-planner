import {palletLocalBox} from "./pallet-frame";
import {capturePreparedPalletLayout,parsePreparedPalletLayout} from "./prepared-pallet-layout";
import type {PackingResult,PlacedBox,ProductInput} from "./types";

// Reuse complete manual pallet layouts at step 4, even after turning the whole unit in the vehicle.
// A partial vehicle snapshot cannot describe the other prepared pallets.
export function captureRevisedDecks(plan:PackingResult,products:ProductInput[]){
  const info=plan.palletization;
  if(!info||!plan.validation.valid||products.some(p=>p.autoQuantity)||!plan.pallets?.length)return undefined;
  if(info.only)return capturePreparedPalletLayout(plan);
  if(!info.editRevision&&!info.manualPreparation||info.preparedCount!==plan.pallets.length||
     plan.pallets.some(p=>p.measuredEnvelope||p.locked)||plan.placements.some(b=>b.locked))return undefined;
  const cargo=new Map<string,PlacedBox[]>();
  for(const b of plan.placements){
    const id=b.palletIds?.[0];
    if(!id)continue;
    if(!cargo.has(id))cargo.set(id,[]);
    cargo.get(id)!.push(b);
  }
  if(plan.pallets.some(d=>!cargo.has(d.id)))return undefined;
  return parsePreparedPalletLayout({version:1,units:plan.pallets.map(d=>({
    specificationId:d.specificationId??"primary",
    cartons:cargo.get(d.id)!.map(b=>palletLocalBox(b,d))
  }))});
}
