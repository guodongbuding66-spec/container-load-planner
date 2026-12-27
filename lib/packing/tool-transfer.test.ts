import { afterEach, describe, expect, it, vi } from "vitest";
import { parseToolTransfer, parseToolTransferDetailed, TOOL_TRANSFER_KEY, writeToolTransfer } from "./tool-transfer";
import {transferWarning} from "./transfer-notice";
import {SUPPORTED_LANGUAGES} from "./ui-registry";

const offer={sourceTool:"pallet-stacking-calculator",containerId:"40hq",
  length:535.125,width:300,height:320,weight:15.625,quantity:7,
  onePallet:{length:1200,width:1000,height:144,taresKg:25,netLimitKg:850,totalHeight:1500}};
describe("tool-to-workbench handoff",()=>{
  afterEach(()=>vi.unstubAllGlobals());
  it("keeps the precise dimensions and the pallet with the matching click",()=>{
    const items=new Map<string,string>();
    vi.stubGlobal("window",{sessionStorage:{setItem:(k:string,v:string)=>items.set(k,v)}});
    const first=writeToolTransfer(offer);
    const last=writeToolTransfer({...offer,quantity:8});
    const raw=items.get(TOOL_TRANSFER_KEY)!;
    expect(last.stored).toBe(true);
    expect(new URL(last.url,"https://planner.example").searchParams.get("token")).toBe(last.transfer.token);
    for(const token of [null,first.transfer.token]){
      expect(parseToolTransferDetailed(raw,offer.sourceTool,token)).toMatchObject({ok:false,reason:"duplicate"});
    }
    expect(parseToolTransferDetailed(raw,offer.sourceTool,last.transfer.token)).toMatchObject({
      ok:true,transfer:{...offer,quantity:8},
    });
    expect(parseToolTransfer(raw,offer.sourceTool)).toMatchObject({length:535.125,onePallet:offer.onePallet});
  });
  it("reports blocked storage and accepts a legacy handoff only without a new key",()=>{
    vi.stubGlobal("window",{sessionStorage:{setItem:()=>{throw new Error("Unavailable")}}});
    const {stored,transfer}=writeToolTransfer(offer);
    expect(stored).toBe(false);
    const legacy=JSON.stringify({...offer,version:1});
    expect(parseToolTransferDetailed(legacy,offer.sourceTool,null).ok).toBe(true);
    expect(parseToolTransferDetailed(legacy,offer.sourceTool,transfer.token).ok).toBe(false);
    for(const reason of ["storage","invalid","duplicate","quantity_limit"] as const)
      for(const {code} of SUPPORTED_LANGUAGES){
        const text=transferWarning(reason,code);
        expect(text).toBeTruthy();
        if(!["zh","zh-TW","ja"].includes(code))expect(text).not.toMatch(/\p{Script=Han}/u);
      }
  });
});
