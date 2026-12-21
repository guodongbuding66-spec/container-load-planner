import {cargoShapeOf} from "./cargo-shape";
import {nestedDeltaHeight} from "./nesting";
import {scaledPayloadMasses as decimalTicks} from "./payload-capacity";
import type {PackingResult,ProductInput} from "./types";

/** A sufficient, not necessary, impossibility check. Only ordinary rigid
 * cuboid volumes are counted. We deliberately leave all special shapes,
 * nesting, pallet structure and exclusion geometry out of occupied volume.
 * This weakens the bound but prevents a proxy or overlapping envelope from
 * turning a search failure into a claim of impossibility. */
export function hardCuboidVolumeBound(result:PackingResult, products:ProductInput[]) {
  if(result.palletization?.only) return (_id:string)=>false;
  const c=result.container, margin=result.clearance;
  const ordinary=products.filter(p=>cargoShapeOf(p)==="box"&&!p.solidModel&&!nestedDeltaHeight(p));
  const inputs=[c.length,c.width,c.height,margin,c.loadingAccess==="open"?0:c.rearDoorClearanceMm??0,...ordinary.flatMap(p=>[p.length,p.width,p.height])];
  // A physical unit is irrelevant to the shared shortest-decimal scaler:
  // every operand here is mm, and every product below is integer volume ticks.
  const ticks=decimalTicks(inputs);
  if(!ticks) return (_id:string)=>false;
  const [length,width,height,gap,rear]=ticks, zero=BigInt(0), two=BigInt(2);
  const nonnegative=(n:bigint)=>n>zero?n:zero;
  const capacity=nonnegative(length-two*gap-rear)*nonnegative(width-two*gap)*nonnegative(height-gap);
  const units=new Map(ordinary.map((p,i)=>[p.id,ticks[5+i*3]*ticks[6+i*3]*ticks[7+i*3]]));
  let occupied=zero;
  for(const row of result.summaries){
    const vol=units.get(row.productId);
    if(vol!==undefined&&Number.isSafeInteger(row.loaded)&&row.loaded>0) occupied+=vol*BigInt(row.loaded);
  }
  return (id:string)=>{const unit=units.get(id);return unit!==undefined&&occupied+unit>capacity;};
}
