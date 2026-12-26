import type {Dispatch,SetStateAction} from "react";

export function ShippingOriginField({label,value,onChange}:{
  label:string; value:string; onChange:Dispatch<SetStateAction<string>>;
}) {
  return <label>{label}<input data-testid="shipping-mark-origin" value={value}
    onChange={event=>onChange(event.target.value)}/></label>;
}
