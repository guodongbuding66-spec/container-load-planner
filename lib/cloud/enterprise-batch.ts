import type {ManifestRow, ManifestSheet} from "../packing/business-manifest";
import type {ManifestSettings, StackRule} from "../packing/manifest-fleet";
import {buildKitGroups} from "../packing/manifest-kits";
import {badInput, object, text} from "./validation.ts";

export const JOB_SCHEMA = "cargo-fit-jobs-v1";
export const JOB_BODY_BYTES = 256 * 1024;

function fields(raw:unknown, allowed:string[]) {
  const input=object(raw);
  if(Object.keys(input).some(k=>!allowed.includes(k)))throw badInput();
  return input;
}
function number(v:unknown,min:number,max:number,integer=true) {
  if(typeof v!=="number"||!Number.isFinite(v)||v<min||v>max||(integer&&!Number.isSafeInteger(v)))throw badInput();
  return v;
}

// Only wire fields are accepted. Identities, effective quantities, weights,
// aggregate checks and product flags are always derived here on the server.
export function parseBatch(raw:unknown) {
  const {schema,orders}=fields(raw,["schema","orders"]);
  if(schema!==JOB_SCHEMA||!Array.isArray(orders)||!orders.length||orders.length>20)throw badInput();
  const refs=new Set<string>();
  let lines=0,units=0,cartons=0;
  return orders.map(item=>{
    const o=fields(item,["reference","containerId","maxContainers","clearanceMm","allowSmallTail","stackMode","lightLimitKg","cargoGapMm","minHeadroomMm","allowPalletStack","lines"]);
    const reference=text(o.reference,80).normalize("NFC");
    const {containerId,stackMode="single",allowSmallTail=false}=o;
    if(refs.has(reference)||!Array.isArray(o.lines)||!o.lines.length||(lines+=o.lines.length)>200||
        (containerId!=="20gp"&&containerId!=="40gp"&&containerId!=="40hq")||
        (stackMode!=="single"&&stackMode!=="auto"&&stackMode!=="double"&&stackMode!=="loose"&&stackMode!=="height")||
        (stackMode!=="auto"&&(o.cargoGapMm!==undefined||o.lightLimitKg!==undefined))||typeof allowSmallTail!=="boolean")throw badInput();
    refs.add(reference);
    if(o.allowPalletStack!==undefined&&typeof o.allowPalletStack!=="boolean")throw badInput();
    const stacking:Record<number,StackRule>={};
    const settings:ManifestSettings={
      containerId,limit:number(o.maxContainers,1,50),clearance:number(o.clearanceMm===undefined?10:o.clearanceMm,0,500),
      allowSmallTail,keepKits:true,stops:{},stacking,
      ...(stackMode==="single"?{}:{stackMode}),
      ...(o.lightLimitKg===undefined?{}:{lightLimitKg:number(o.lightLimitKg,0,1000000,false)}),
      ...(o.cargoGapMm===undefined?{}:{cargoGap:number(o.cargoGapMm,0,500,false)}),
      ...(o.minHeadroomMm===undefined?{}:{minHeadroom:number(o.minHeadroomMm,0,1e6,false)}),
      ...(o.allowPalletStack===undefined?{}:{allowPalletStack:o.allowPalletStack}),
    };
    const totals={cartons:0,pallets:0,loose:0,units:0,gross:0,net:0,volume:0,tare:0};
    const kitStops=new Map<string,number>();
    let assigned=0;
    const rows=o.lines.map((rowData,index):ManifestRow=>{
      const row=index+1;
      const l=fields(rowData,["sku","kit","part","cartons","pallets","lengthMm","widthMm","heightMm","grossKg","stop","maxStackLayers","maxTopLoadKg"]);
      const sku=text(l.sku,80),count=number(l.cartons,1,100000),pallets=number(l.pallets===undefined?0:l.pallets,0,count);
      const quantity=pallets||count;
      if(count%quantity||(units+=quantity)>4000||(cartons+=count)>100000)throw badInput();
      const length=number(l.lengthMm,1,50000),width=number(l.widthMm,1,50000),height=number(l.heightMm,1,50000);
      const gross=number(l.grossKg,.001*quantity,1e7,false);
      const volume=length*width*height*quantity/1e9;
      const stop=l.stop===undefined?0:number(l.stop,1,999);
      if(stop)assigned++;
      const kit=l.kit===undefined?"":text(l.kit,80).normalize("NFC");
      const part=l.part===undefined?"":text(l.part,7);
      const match=/^([1-9]\d{0,2})\/([1-9]\d{0,2})$/.exec(part);
      if(kit) {
        if(!match||+match[1]>+match[2]||+match[2]<2||kit===sku.normalize("NFC")||
          (kitStops.has(kit)&&kitStops.get(kit)!==stop))throw badInput();
        kitStops.set(kit,stop);
      } else if(part)throw badInput();
      if(l.maxStackLayers!==undefined||l.maxTopLoadKg!==undefined){
        const layers=number(l.maxStackLayers,1,99);
        const topKg=number(l.maxTopLoadKg,0,100000,false);
        // Restrictions cannot silently enable stacking under a stricter order policy.
        const cap=stackMode==="single"||((stackMode==="auto"||stackMode==="loose"||o.allowPalletStack===false)&&!!pallets)?1:stackMode==="height"?99:2;
        if(layers>cap)throw badInput();
        stacking[row]={layers,topKg};
      }
      totals.cartons+=count;
      totals.pallets+=pallets;
      totals.loose+=pallets?0:count;
      totals.units+=quantity;
      totals.gross+=gross;
      totals.volume+=volume;
      return {row,cartons:count,pallets,part,volume,gross,net:0,tare:0,uncertainPart:false,stackingUnspecified:true,
        product:{id:"order-line-"+row,sku,name:kit||sku,length,width,height,weight:gross/quantity,quantity,
          color:"#087d73",priority:50,stackable:false,bottomOnly:true,rotationPolicy:"upright",maxStackLayers:1,
          minimumSupportRatio:1,mustLoad:true,cargoType:pallets?"pallet":"carton",
          orderLine:{orderReference:reference,lineReference:String(row),batch:kit?"kit":"single",customer:"",destination:"",stop}}
      };
    });
    if(assigned&&assigned!==rows.length)throw badInput();
    const sheet:ManifestSheet={name:reference,rows,totals};
    if(buildKitGroups(sheet).conflicts.length)throw badInput();
    return {sheet,settings};
  });
}

export type Batch=ReturnType<typeof parseBatch>;
