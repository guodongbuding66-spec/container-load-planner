"use client";
import {useId,type ComponentProps} from "react";
import {NumericInput} from "../numeric-input";
export function UnitInput({unit,describedBy,...props}:ComponentProps<typeof NumericInput>&{unit:string}){
 const id=useId();
 return <span className="unit-input"><NumericInput {...props} describedBy={[describedBy,id].filter(Boolean).join(" ")}/><span id={id} className="unit-input-suffix" aria-hidden="true">{unit}</span></span>;
}
