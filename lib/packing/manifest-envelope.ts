import type {ManifestSheet} from "./business-manifest";
import {cartonsForCalculation,isCartonExpansionPercent} from "./carton-expansion";
import type {PackingResult} from "./types";

/** Always start from the checked supplier sheet. An imported pallet is
 * already measured on the outside and must never receive carton allowances. */
export function manifestEnvelope(sheet:ManifestSheet,percent:number):ManifestSheet {
  if(!isCartonExpansionPercent(percent))throw new RangeError("cartonExpansionPercent");
  if(!percent||sheet.error||!sheet.totals.loose)return sheet;
  const products=cartonsForCalculation(sheet.rows.map(row=>row.product),percent);
  const rows=sheet.rows.map((row,i)=>{
    const product=products[i];
    if(row.pallets||row.product===product)return row;
    const volume=product.length*product.width*product.height*product.quantity/1e9;
    return {...row,product,volume};
  });
  return {...sheet,rows,totals:{...sheet.totals,volume:rows.reduce((sum,row)=>sum+row.volume,0)}};
}

/** Physical internal volume and usable floor are different denominators. */
export function footprintMetrics(plan:PackingResult){
  const c=plan.container;
  let volume=0,area=0,end=0;
  for(const b of plan.placements){
    volume+=b.dx*b.dy*b.dz;
    if(b.z===0)area+=b.dx*b.dy;
    end=Math.max(end,b.x+b.dx);
  }
  const length=c.length-2*plan.clearance,width=c.width-2*plan.clearance;
  return {floor:area/(length*width),volume:volume/(c.length*c.width*c.height),end:Math.max(0,length-end)};
}

/** Strip binary noise when writing decimal millimetres (for example, a
 * subtraction of two 12 m positions). Keep non-grid values at full precision. */
export function manifestMm(mm:number){
  const rounded = Math.round(mm*1e6)/1e6;
  return Math.abs(rounded-mm)<1e-10 ? rounded : mm;
}
