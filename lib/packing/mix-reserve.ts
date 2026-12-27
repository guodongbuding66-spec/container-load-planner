import {usableCargoLength} from "./site-exclusions";
import type {ContainerSpec} from "./types";
import {uldProfile} from "./uld-profile";

export function validRearReserve(value:unknown):value is number {
  return typeof value==="number"&&Number.isFinite(value)&&value>=0&&value<=1e6;
}

/** The entered distance includes the ordinary rear wall clearance. The
 * engine's equipment allowance, in contrast, is additional to that gap.
 * Return no equipment if a requested rear-door measurement is unavailable. */
export function mixVehicleForReserve(container:ContainerSpec,clearance:number,rearReserveMm:number,maneuver:boolean,topReserveMm=0):ContainerSpec|undefined {
  if(!validRearReserve(rearReserveMm)||!validRearReserve(topReserveMm))return;
  if(topReserveMm>0&&(container.loadingAccess==="open"||maneuver||uldProfile(container)||
      !Number.isFinite(container.doorHeight)||container.doorHeight<=Math.max(topReserveMm,clearance)))return;
  if(!rearReserveMm)return container;
  if(container.loadingAccess==="open"||maneuver||uldProfile(container))return;
  const extra=rearReserveMm-clearance;
  const adjusted=extra>(container.rearDoorClearanceMm??0)
    ?{...container,rearDoorClearanceMm:extra}:container;
  return usableCargoLength(adjusted,clearance)>0?adjusted:undefined;
}

/** The physical gap already contains the wall allowance. A stricter
 * equipment minimum still applies when the editable value is smaller. */
export function mixEndMargins(
  door:{head:number;rear:number},
  plan:{clearance:number;container:Pick<ContainerSpec,"rearDoorClearanceMm">},
  requestedMm:number,
  headMinimumMm=0,
){
  const minimum=Math.max(requestedMm,plan.clearance+(plan.container.rearDoorClearanceMm??0));
  const head=door.head-Math.max(plan.clearance,headMinimumMm);
  const rear=door.rear-minimum;
  return {minimum,head:Math.abs(head)<1e-7?0:head,rear:Math.abs(rear)<1e-7?0:rear};
}
