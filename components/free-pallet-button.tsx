"use client";
import { deferredPanel } from "./deferred-panel";
import {useState} from "react";
import {Move3d} from "lucide-react";
import {palletDeskCopy} from "../lib/packing/studio-pallet-copy";
import type {PackingResult,ProductInput} from "../lib/packing/types";
import {catalogName,useLanguage} from "./language";

const EditDeck=deferredPanel(()=>import("./edit-result-pallet").then(m => m.default));

export function FreePalletButton({plan,products,id,disabled,onAdopt,only=false}:{
  plan:PackingResult;products:ProductInput[];id?:string;disabled?:boolean;only?:boolean;onAdopt:(next:PackingResult)=>void;
}){
  const l=palletDeskCopy(useLanguage());
  const [chosen,setChosen]=useState(""),[active,setActive]=useState("");
  const list=plan.pallets??[];
  const deck=list.find(p=>p.id===(id??chosen))??list[0];
  if(!plan.palletization||!deck)return null;
  const blocked=disabled||!plan.validation.valid||!!plan.deliveryIdentity||!!plan.handlingTasks?.length||deck.locked||!!deck.measuredEnvelope;
  return <>
    {!id&&<select aria-label={l.choose} data-testid="result-deck-picker" value={deck.id} onChange={e=>setChosen(e.target.value)}>
      {list.map((p,i)=><option key={p.id} value={p.id}>{i+1} · {catalogName(p)}</option>)}
    </select>}
    <button type="button" data-testid={only?"free-placement":"result-deck-edit"} className="button studio-entry" disabled={!!blocked||!!active}
      onClick={()=>setActive(deck.id)}><Move3d size={16}/>{l.edit}</button>
    {active&&active===deck.id&&!blocked&&<EditDeck plan={plan} products={products} deck={deck}
      onClose={()=>setActive("")} onAdopt={next=>{onAdopt(next);setActive("");}}/>}
  </>;
}
