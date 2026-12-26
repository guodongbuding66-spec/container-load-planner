"use client";
import {createContext,useContext,type ComponentProps} from "react";
import {useLanguage} from "./language";
import {getLanguageMeta} from "../lib/packing/translate-ui";
import {UnitInput} from "./ui/unit-input";
import {formatEditableNumber} from "../lib/packing/numeric-draft";
import {fromKilograms,fromMillimeters,toKilograms,toMillimeters,lengthUnitPrecision,weightUnitPrecision,type LengthUnit,type WeightUnit} from "../lib/packing/units";
export const WorkbenchUnits=createContext<{lengthUnit:LengthUnit;weightUnit:WeightUnit}|null>(null);
export const useWorkbenchUnits=()=>useContext(WorkbenchUnits);
function fmt(n:number,p:number,locale:string) {
  // A world-to-deck round trip can leave a tiny negative residue at the origin.
  // Suppress the sign only when this display precision would round to zero.
  const shown=Math.abs(n)<0.5/10**p?0:n;
  return shown.toLocaleString(locale,{useGrouping:false,maximumFractionDigits:p});
}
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
  const shown=display(value), shownMin=min===undefined?undefined:display(min), shownMax=max===undefined?undefined:display(max);
  const requestedPrecision=precision??physicalPrecision;
  const rounded=Number(formatEditableNumber(shown,requestedPrecision));
  // The displayed string must remain valid when pasted back. At a physical
  // limit use the exact converted value so re-entry cannot change the limit.
  const preserveBoundary=(shown===shownMin||shown===shownMax)&&shown!==rounded;
  const roundedOutOfRange=rounded<(shownMin??-Infinity)||rounded>(shownMax??Infinity);
  return <UnitInput {...props} key={displayedUnit} unit={displayedUnit} ariaLabel={ariaLabel} numberLocale={locale}
    value={shown} min={shownMin} max={shownMax}
    precision={preserveBoundary||roundedOutOfRange?"full":requestedPrecision}
    onValueChange={n=>{
      const exact=n===shownMin&&min!==undefined?min:n===shownMax&&max!==undefined?max:canonical(n);
      onValueChange(Math.min(max??Infinity,Math.max(min??-Infinity,exact)));
    }}/>;
}
