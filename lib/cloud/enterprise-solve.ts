import type {Batch} from "./enterprise-batch.ts";
import type {JobMove,JobOrderResult} from "../sdk/enterprise-jobs";
import {manifestClearances} from "../packing/manifest-clearances";
import {planManifest} from "../packing/manifest-fleet";

// Return stable, language-neutral fields. The input row number disambiguates
// repeated SKUs. A pallet counts as one move, with its full carton count.
export function solveBatch(batch:Batch,onProgress:(n:number)=>void):JobOrderResult[] {
  return batch.map(({sheet,settings},i):JobOrderResult=>{
    const progress=(n:number)=>onProgress((100*i+n)/batch.length);
    const plan=planManifest(sheet,settings,progress);
    const byProduct=new Map(sheet.rows.map(row=>[row.product.id,row]));
    const left=new Map(sheet.rows.map(row=>[row.product.id,row.product.quantity]));
    const loads=plan.result.loads.map(({plan:load},k)=>{
      const unload=new Map(plan.unload[k].map((id,index)=>[id,index+1]));
      if(!load.validation.valid||unload.size!==load.placements.length)throw Error("invalid-plan");
      const clearance=manifestClearances(load);
      if(clearance.headroom+1e-6<Math.max(settings.minHeadroom??0,settings.clearance))throw Error("invalid-headroom");
      const moves=load.placements.map((box,index):JobMove=>{
        const row=byProduct.get(box.productId);
        const out=unload.get(box.id);
        if(!out||!row)throw Error("invalid-unit");
        left.set(box.productId,left.get(box.productId)!-1);
        const topKg=load.placements.reduce((n,b)=>n+(b.x===box.x&&b.y===box.y&&b.z>box.z?b.weight:0),0);
        const rating=settings.stacking?.[row.row]?.topKg;
        if(row.pallets&&(settings.stackMode==="auto"||settings.allowPalletStack===false)&&(box.z||topKg))throw Error("invalid-pallet-stack");
        if(rating!==undefined&&topKg>rating+1e-7)throw Error("invalid-bearing");
        return {line:row.row,load:index+1,unload:out,pallet:row.pallets>0,cartons:row.cartons/row.product.quantity,
          stop:row.product.orderLine?.stop||null,positionMm:[box.x,box.y,box.z],sizeMm:[box.dx,box.dy,box.dz],
          grossKg:box.weight,topKg,maxTopLoadKg:rating??null};
      });
      return {number:k+1,containerId:load.container.id,clearanceMm:settings.clearance,
        minGapMm:clearance.spacing,headroomMm:clearance.headroom,peakTopKg:clearance.topKg,
        balanced:load.metrics.centerOfGravity.balanced,
        kits:plan.counts[k].map(({name,sets})=>({kit:name,sets})),
        cartons:moves.reduce((n,m)=>n+m.cartons,0),grossKg:moves.reduce((n,m)=>n+m.grossKg,0),moves};
    });
    const unplaced=sheet.rows.flatMap(row=>{
      const units=left.get(row.product.id)!;
      if(units<0)throw Error("duplicate-units");
      return units?[{line:row.row,units,cartons:units*(row.cartons/row.product.quantity)}]:[];
    });
    const assigned=loads.reduce((n,l)=>n+l.cartons,0);
    if(plan.result.complete!==!unplaced.length||assigned+unplaced.reduce((n,r)=>n+r.cartons,0)!==sheet.totals.cartons)
      throw Error("quantity-mismatch");
    progress(100);
    return {reference:sheet.name,complete:plan.result.complete,reviewRequired:true,
      automatic:plan.automatic??null,stopsProvided:sheet.rows.every(row=>!!row.product.orderLine?.stop),
      cartons:sheet.totals.cartons,assignedCartons:assigned,grossKg:sheet.totals.gross,upperUnits:plan.stacked,
      unverifiedSupports:loads.reduce((n,l)=>n+l.moves.filter(m=>m.topKg>0&&m.maxTopLoadKg===null).length,0),
      balanceWarnings:plan.review.balanceWarnings,tailFill:plan.tailFill,unplaced,loads};
  });
}
