import type {ManifestSheet} from "./business-manifest";
import {DIMENSION_AXES} from "./dimension-allowance";
import {expandedByAxis,expansionFor,isCartonExpansionPercent} from "./carton-expansion";
import type {PackingResult} from "./types";

export const BASES = ["nominal","measured","conservative"] as const;
export type Basis = typeof BASES[number];

/** Derive each envelope directly from supplier dimensions. A measured
 * outside already includes swelling. Never multiply it by another rate. */
export function manifestEnvelope(sheet:ManifestSheet,percent:number,basis:Basis="conservative"):ManifestSheet {
  if(!isCartonExpansionPercent(percent))throw new RangeError("cartonExpansionPercent");
  if(sheet.error||basis==="nominal")return sheet;
  let changed=false;
  const rows=sheet.rows.map(row=>{
    const source=row.product,actual=source.dimensionAllowance?.measured;
    const projected=row.pallets?source:expandedByAxis(source,expansionFor(source,percent));
    const size={length:source.length,width:source.width,height:source.height};
    for(const axis of DIMENSION_AXES){
      const observed=actual?.[axis]??source[axis];
      size[axis]=basis==="measured"?observed:Math.max(observed,projected[axis]);
      if(!Number.isFinite(size[axis])||size[axis]<=0)throw new RangeError("measurement");
    }
    if(DIMENSION_AXES.every(axis=>size[axis]===source[axis]))return row;
    changed=true;
    const product={...source,...size};
    const volume=product.length*product.width*product.height*product.quantity/1e9;
    return {...row,product,volume};
  });
  return changed?{...sheet,rows,totals:{...sheet.totals,volume:rows.reduce((sum,row)=>sum+row.volume,0)}}:sheet;
}

export function manifestSizeKey(sheet:ManifestSheet){
  return JSON.stringify(sheet.rows.map(({product:p})=>[p.length,p.width,p.height]));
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
