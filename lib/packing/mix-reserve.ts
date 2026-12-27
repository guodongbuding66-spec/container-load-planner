import {usableCargoLength} from "./site-exclusions";
import type {ContainerSpec} from "./types";
import {uldProfile} from "./uld-profile";

export function validRearReserve(value:unknown):value is number {
  return typeof value==="number"&&Number.isFinite(value)&&value>=0&&value<=1e6;
}

/** The entered distance includes the ordinary rear wall clearance. The
 * engine's equipment allowance, in contrast, is additional to that gap.
 * Return no equipment if a requested rear-door measurement is unavailable. */
export function mixVehicleForReserve(container:ContainerSpec,clearance:number,rearReserveMm:number,maneuver:boolean):ContainerSpec|undefined {
  if(!validRearReserve(rearReserveMm))return;
  if(!rearReserveMm)return container;
  if(container.loadingAccess==="open"||maneuver||uldProfile(container))return;
  const extra=rearReserveMm-clearance;
  const adjusted=extra>(container.rearDoorClearanceMm??0)
    ?{...container,rearDoorClearanceMm:extra}:container;
  return usableCargoLength(adjusted,clearance)>0?adjusted:undefined;
}
