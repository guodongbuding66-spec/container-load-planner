import type {ProductInput} from "./types";
import {expandedCartonSize,isCartonBox,isCartonExpansionPercent} from "./carton-expansion";
import {roundedCartonVolumeCbm} from "./volume";

export type MixScenario={reservePct:number;verticalFactor:number;growthPct:number};
export const normalScenario:MixScenario={reservePct:0,verticalFactor:1,growthPct:0};
export function validScenario(input:unknown):input is MixScenario{
  if(!input||typeof input!=="object"||Array.isArray(input))return false;
  const {reservePct,verticalFactor,growthPct}=input as MixScenario;
  return Object.keys(input).length===3&&isCartonExpansionPercent(reservePct)&&
    Number.isFinite(verticalFactor)&&verticalFactor>=1&&verticalFactor<=100&&isCartonExpansionPercent(growthPct);
}
export function scenarioActive(s:MixScenario){
  return s.reservePct!==0||s.verticalFactor!==1||s.growthPct!==0;
}

// An equivalent static limit keeps the solver's masses, centre and payload
// physical. No rating is inferred from a neighbouring box or a scenario.
export function scenarioProduct(p:ProductInput,s:MixScenario):ProductInput{
  if(!validScenario(s))throw Error("invalid");
  if(!scenarioActive(s))return p;
  const out={...p};
  const adjusted=(kg:number)=>kg*((100-s.reservePct)/100)/s.verticalFactor;
  if(p.maxTopLoadKg!==undefined)out.maxTopLoadKg=adjusted(p.maxTopLoadKg);
  if(p.topLoadByVerticalAxis){
    const limits={...p.topLoadByVerticalAxis};
    for(const key of ["length","width","height"] as const){
      const value=limits[key];
      if(value!==undefined)limits[key]=adjusted(value);
    }
    out.topLoadByVerticalAxis=limits;
  }
  if(s.growthPct&&isCartonBox(p)){
    const size=expandedCartonSize(p,s.growthPct);
    Object.assign(out,size,{declaredVolumeCbm:roundedCartonVolumeCbm(size)});
  }
  return out;
}
