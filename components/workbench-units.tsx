"use client";
import {createContext,useContext,type ComponentProps} from "react";
import {useLanguage} from "./language";
import {getLanguageMeta} from "../lib/packing/translate-ui";
import {UnitInput} from "./ui/unit-input";
import {fromKilograms,fromMillimeters,toKilograms,toMillimeters,lengthUnitPrecision,weightUnitPrecision,type LengthUnit,type WeightUnit} from "../lib/packing/units";
export const WorkbenchUnits=createContext<{lengthUnit:LengthUnit;weightUnit:WeightUnit}|null>(null);
export const useWorkbenchUnits=()=>useContext(WorkbenchUnits);
function fmt(n:number,p:number,locale:string) {return n.toLocaleString(locale,{useGrouping:false,maximumFractionDigits:p});}
export function useDisplayMeasures() {
  const {lengthUnit="mm",weightUnit="kg"}=useWorkbenchUnits()??{};
  const locale=getLanguageMeta(useLanguage()).htmlLang;
  const length=(n:number)=>fmt(fromMillimeters(n,lengthUnit),lengthUnitPrecision(lengthUnit),locale);
  const weight=(n:number)=>fmt(fromKilograms(n,weightUnit),weightUnitPrecision(weightUnit),locale);
  return {lengthUnit,weightUnit,length,weight,dimensions:(...ns:number[])=>ns.map(length).join(" × ")+" "+lengthUnit};
}
export function WorkbenchMeasureInput({unit,value,min,max,onValueChange,ariaLabel,precision,canonicalPrecision,...props}:Omit<ComponentProps<typeof UnitInput>,"unit"|"precision"|"integer">&{unit:"mm"|"kg";precision?:number;canonicalPrecision?:number}) {
  const {lengthUnit="mm",weightUnit="kg"}=useWorkbenchUnits()??{};
  const locale=getLanguageMeta(useLanguage()).htmlLang;
  const displayedUnit=unit==="mm"?lengthUnit:weightUnit;
  const display=unit==="mm"?(n:number)=>fromMillimeters(n,lengthUnit):(n:number)=>fromKilograms(n,weightUnit);
  const canonical=unit==="mm"?(n:number)=>toMillimeters(n,lengthUnit):(n:number)=>toKilograms(n,weightUnit);
  const defaultPrecision=unit==="mm"?lengthUnitPrecision(lengthUnit):weightUnitPrecision(weightUnit);
  const physicalPrecision=canonicalPrecision===undefined?defaultPrecision:Math.max(defaultPrecision,Math.ceil(canonicalPrecision+Math.log10(canonical(1))));
  return <UnitInput {...props} key={displayedUnit} unit={displayedUnit} ariaLabel={ariaLabel} numberLocale={locale}
    value={display(value)} min={min===undefined?undefined:display(min)} max={max===undefined?undefined:display(max)}
    precision={precision??physicalPrecision}
    onValueChange={n=>onValueChange(Math.min(max??Infinity,Math.max(min??-Infinity,canonical(n))))}/>;
}
