"use client";

import {useEffect,useMemo,useState} from "react";
import {cargoAllocationGroups,looseReservationErrors,withCargoAllocation,type LooseQuantities} from "../lib/packing/loose-cargo";
import type {ProductInput} from "../lib/packing/types";
import {NumericInput} from "./numeric-input";
import {tr,trText,useLanguage} from "./language";

type Props={
  products:readonly ProductInput[];
  value?:LooseQuantities;
  onChange:(value:LooseQuantities|undefined)=>void;
  onValidityChange:(key:string,valid:boolean)=>void;
  resetToken?:number;
};

function LooseRemainder({group, apply}: {
  group: ReturnType<typeof cargoAllocationGroups>[number];
  apply: (units: number) => void;
}) {
  const [size, setSize] = useState<number | null>(null);
  const [valid, setValid] = useState(true);
  const label = group.kit ? tr("每托套数","Kits per pallet") : tr("每托箱数","Cartons per pallet");
  const remainder = valid && size ? group.maximum % size : null;
  return <details className="loose-remainder">
    <summary>{tr("按每托数量分配","Split by quantity per pallet")}</summary>
    <label>{label}
      <NumericInput ariaLabel={group.label + " " + label} integer min={1} max={1000000} showError
        value={size ?? 0} empty={size === null} onEmpty={() => setSize(null)} onValueChange={setSize} onValidityChange={setValid}/>
    </label>
    {remainder !== null && size && <small>
      {tr("计划整托","Planned pallets")} {Math.floor(group.maximum / size)} · {tr("散装","Loose")} {remainder} {group.kit ? tr("套","kits") : tr("箱","cartons")}
    </small>}
    <button type="button" className="button small" disabled={remainder === null} onClick={() => {
      if (remainder !== null) apply(remainder);
    }}>{tr("余数转散装","Use loose remainder")}</button>
    <small>{tr("仅分配数量，实际托数由尺寸和承重决定。","Allocation only. Dimensions and weight determine the actual pallet count.")}</small>
  </details>;
}

export function CargoLoadingAllocation({products,value,onChange,onValidityChange,resetToken}:Props) {
  useLanguage();
  const [custom,setCustom]=useState<string[]>([]);
  const groups=useMemo(()=>cargoAllocationGroups(products),[products]);
  const errors=looseReservationErrors(value,products);
  const valid=errors.length===0;
  const loose=Object.values(value??{}).reduce((sum,n)=>sum+n,0);
  const automatic=products.some(p=>p.autoQuantity);
  const total=products.reduce((sum,p)=>sum+(p.autoQuantity?0:p.quantity),0);
  useEffect(()=>{
    onValidityChange("cargo-allocation",valid);
    return ()=>onValidityChange("cargo-allocation",true);
  },[valid,onValidityChange]);
  useEffect(()=>()=>{for(const group of groups)onValidityChange(`cargo-allocation:${group.key}`,true);},[groups,onValidityChange]);

  const clear=()=>{
    for(const group of groups)onValidityChange(`cargo-allocation:${group.key}`,true);
    setCustom([]);
    onChange(undefined);
  };
  return <section className="panel cargo-loading-allocation" aria-label={tr("打托与散箱分配","Pallet and loose allocation")}>
    <div className="allocation-heading">
      <div><h3>{tr("哪些货物需要打托？","Which cargo needs pallets?")}</h3>
        <p>{tr("逐项选择打托或直接散装。同一产品也可以拆分数量；套装按整套联动分配。","Choose palletized or loose loading for each item, or split the quantity. Kit components are allocated together.")}</p></div>
      <span className="allocation-total">{tr("待打托","To palletize")} <b>{Math.max(0,total-loose)}{automatic&&tr(" + 自动补托"," + auto-fill")}</b> · {tr("直接散装","Loose")} <b>{loose}</b> {tr("箱","cartons")}</span>
    </div>
    <div className="allocation-table-wrap">
      <table>
        <thead><tr><th scope="col">{tr("产品 / 套装","Product / kit")}</th><th scope="col">{tr("订单箱数","Ordered cartons")}</th><th scope="col">{tr("装载方式","Loading method")}</th><th scope="col">{tr("散装数量","Loose quantity")}</th><th scope="col">{tr("待打托箱数","Cartons to palletize")}</th></tr></thead>
        <tbody>{groups.map(group=>{
          const first=group.members[0];
          const auto=group.members.every(p=>p.autoQuantity);
          const reserved=value?.[first.id]??0;
          const units=group.kit?first.unitsPerSet??1:1;
          const selected=custom.includes(group.key)?"split":reserved===0?"pallet":reserved===group.maximum*units?"loose":"split";
          const count=reserved/units;
          const reservedCartons=group.members.reduce((sum,p)=>sum+(value?.[p.id]??0),0);
          return <tr key={group.key}>
            <th scope="row"><strong>{group.label}</strong>{group.kit&&<small>{group.members.map(p=>`${p.sku} × ${p.unitsPerSet??1}`).join(" · ")}</small>}</th>
            <td data-label={tr("订单箱数","Ordered cartons")}>{auto?tr("自动","Auto"):group.orderCartons}</td>
            <td data-label={tr("装载方式","Loading method")}>
              {auto&&!reservedCartons?<span>{tr("按柜内余位补整托","Fill remaining space with whole pallets")}</span>:<select aria-label={`${group.label} ${tr("装载方式","loading method")}`} value={selected} onChange={e=>{
                const method=e.target.value;
                onValidityChange(`cargo-allocation:${group.key}`,true);
                setCustom(keys=>method==="split"?[...new Set([...keys,group.key])]:keys.filter(k=>k!==group.key));
                if(method!=="split")onChange(withCargoAllocation(value,group.members,method==="loose"?group.maximum:0));
              }}>
                <option value="pallet">{tr("全部打托","All palletized")}</option>
                <option value="loose">{group.kit?tr("完整套装散装","All whole kits loose"):tr("全部散装","All loose")}</option>
                <option value="split">{tr("分别指定数量","Split quantity")}</option>
              </select>}
              {!auto&&group.maximum > 0 && <LooseRemainder key={group.key + "-" + resetToken} group={group} apply={units => {
                onValidityChange(`cargo-allocation:${group.key}`, true);
                setCustom(keys => keys.filter(k => k !== group.key));
                onChange(withCargoAllocation(value,group.members,units));
              }}/>}
            </td>
            <td data-label={tr("散装数量","Loose quantity")}>
              {selected==="split"&&(!auto||reservedCartons>0)?<div className="allocation-number"><NumericInput key={`${group.key}-${resetToken}`} showError integer
                ariaLabel={`${group.label} ${group.kit?tr("散装套数","loose kits"):tr("散装箱数","loose cartons")}`}
                value={Number.isFinite(count)?count:0} min={0} max={group.maximum} onValueChange={n=>onChange(withCargoAllocation(value,group.members,n))}
                onValidityChange={v=>onValidityChange(`cargo-allocation:${group.key}`,v)}/><span>{group.kit?tr("套","kits"):tr("箱","cartons")}</span></div>:
                <span>{group.kit?`${count} ${tr("套","kits")} · `:""}{reservedCartons} {tr("箱","cartons")}</span>}
              {group.kit&&group.orderCartons!==group.maximum*group.cartonsPerUnit&&<small>{tr("余下组成箱保留在待打托数量中。","Remaining components stay in the pallet allocation.")}</small>}
            </td>
            <td data-label={tr("待打托箱数","Cartons to palletize")}>{auto?tr("试算后确定","After calculation"):Math.max(0,group.orderCartons-reservedCartons)}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>
    {(loose>0||!valid)&&<div className="allocation-footer"><p>{tr("打托货物先生成整托，散箱使用柜内剩余空间。两种货物共用柜内容积与净载重。","Palletized cargo forms complete units. Loose cartons use the remaining container space. Both share the vehicle volume and payload.")}</p><button type="button" className="button small" onClick={clear}>{tr("恢复全部打托","Palletize everything")}</button></div>}
    {errors.map((error,i)=><p key={i} role="alert">{trText(error)}</p>)}
  </section>;
}
