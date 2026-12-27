import {display} from "./readable-placement-labels";
export {readablePlacementLabels} from "./readable-placement-labels";
import {poseColumns} from "./pose-export";
import {operationsCopy} from "./operations-copy";
import {detailHeaders} from "./placement-detail-headers";
import {displayPallet,displayDemoField,displayExample,displayZone} from "./display-examples";
import {readablePlacementScope} from "./readable-placement-scope";
import {buildPlacementCsv,parseCsvRecords,toCsvCell} from "./csv";
import {draftStampLabel} from "./export-locales";
import type {DraftStamp} from "./release-policy";
import type {PackingResult} from "./types";
import type {UiLanguage} from "./ui-locales";

const fields=["序号","SKU","品名","记录类型","套装编码","套号","套内序号","X(mm)","Y(mm)","Z(mm)","长(mm)","宽(mm)","高(mm)","方向","层级","重量(kg)","托盘关联","客户","目的地","卸货站次","装载方式","坐标用途","签发状态","订单行ID","批次"] as const;
function coordinateLabels(locale:UiLanguage) {
 const [, ,no, name, type, kit, kitNo, kitItem, l,w,h,rotation,layer,mass,pallet,customer,dest,stop,workflow,frame,release]=display[locale];
 const scope=readablePlacementScope[locale];
 return [no,"SKU",name,type,kit,kitNo,kitItem,"X (mm)","Y (mm)","Z (mm)",l,w,h,rotation,layer,mass,pallet,customer,dest,stop,workflow,frame,release,scope.line,scope.batch];
}

export function placementHeaders(locale:UiLanguage) {
 const labels=coordinateLabels(locale);
 const names=new Map<string,string>(fields.map((key,i)=>[key,locale==="zh"?key:labels[i]]));
 for(const [key,translations] of Object.entries(detailHeaders)) names.set(key,translations[locale]);
 return names;
}

// The engine and readers retain their canonical schema. Only the downloaded copy
// receives translated headings and built-in display names. Do not re-sanitize
// canonical values here: they may be signed decimals or already escaped text.
export function localizePlacementCsv(csv:string,plan:PackingResult,locale:UiLanguage,demo=false){
 const [header,...rows]=parseCsvRecords(csv);
 const names=placementHeaders(locale);
 const pallets=new Map(plan.pallets?.map(p=>[p.id,p]));
 const spec=header.indexOf("包装规格名称");
 const zones=new Map(plan.container?.exclusions?.map(z=>[`site-exclusion/${z.id}`,z]));
 const zoneData=header.indexOf("柜内区域JSON");
 const product=header.indexOf("订单行ID");
 const basis=header.indexOf("尺寸口径");
 const kind=plan.dimensionScenario?.kind;
 const label=kind?operationsCopy(locale)[kind]:undefined;
 const encode=(cell:string)=>/[",\r\n]/.test(cell)?'"'+cell.replaceAll('"','""')+'"':cell;
 const records=rows.map(row=>{
  const pallet=pallets.get(row[15]==="pallet"?row[1]:row[16]);
  if(pallet){
   const name=displayPallet(pallet,locale);
   if(row[15]==="pallet"&&row[2]===pallet.name)row[2]=name;
   if(spec>=0&&row[spec]===pallet.name)row[spec]=name;
  }
  if(row[15]==="site-exclusion"){
   const zone=zones.get(row[1]);
   if(zone&&row[2]===zone.name){
    const name=displayZone(zone,locale);
    if(name!==zone.name){
     row[2]=name;
     // Preserve every machine field and any customer-edited JSON verbatim.
     if(zoneData>=0&&row[zoneData]===JSON.stringify(zone))row[zoneData]=JSON.stringify({...zone,name});
    }
   }
  }
  if(row[15]==="cargo"){
   const id=row[product]||plan.placements[Number(row[0])-1]?.productId;
   if(id){
    row[2]=displayExample(id,row[1],row[2],locale);
    if(demo)for(const i of [17,18])row[i]=displayDemoField(id,row[i],locale);
   }
  }
  if(basis>=0&&label&&row[basis]===kind)row[basis]=label;
  return row.map(encode).join(",");
 });
 return [header.map(key=>toCsvCell(names.get(key)??key)).join(","),...records].join("\r\n");
}

/** A human coordinate summary, including readable workflow and release labels. */
export function buildReadablePlacementCsv(plan:PackingResult, locale:UiLanguage, stamp?:DraftStamp, demo=false) {
 const labels=display[locale];
 const [cargo,palletRecord,region]=[labels[21],labels[22],labels[23]];
 const [header,...rows]=parseCsvRecords(buildPlacementCsv(plan,stamp));
 const angle=header.indexOf(poseColumns[0]);
 const extra=angle<0?[]:poseColumns;
 const indices=fields.map(field=>header.indexOf(field));
 const scope=readablePlacementScope[locale];
 const localized=coordinateLabels(locale);
 const shapes:Readonly<Record<string,string>>={cargo,pallet:palletRecord,"site-exclusion":region};

 const palletNames=new Map(plan.pallets?.map(p=>[p.id,displayPallet(p,locale)]));
 const zoneNames=new Map(plan.container?.exclusions?.map(z=>[`site-exclusion/${z.id}`,displayZone(z,locale)]));
 const select=(row:string[],index:number)=>{
  const v=row[indices[index]]??"";
  if(index===2&&row[indices[3]]==="site-exclusion")return zoneNames.get(row[indices[1]])??v;
  if(index===2&&row[indices[3]]==="pallet")return palletNames.get(row[indices[1]])??v;
  if(index===2)return displayExample(row[indices[23]],row[indices[1]],v,locale);
  if(demo&&(index===17||index===18))return displayDemoField(row[indices[23]],v,locale);
  if(fields[index]==="记录类型"&&Object.hasOwn(shapes,v))return shapes[v];
  if(fields[index]==="装载方式"&&Object.hasOwn(scope.workflow,v))return scope.workflow[v as keyof typeof scope.workflow];
  if(fields[index]==="坐标用途"&&Object.hasOwn(scope.frame,v))return scope.frame[v as keyof typeof scope.frame];
  if(fields[index]==="签发状态"&&["FORMAL_VALIDATED","DRAFT_REVIEW_FAILED","DRAFT_UNVERIFIED"].includes(v))return draftStampLabel(v as DraftStamp,locale);
  return v;
 };
 const numeric = new Set<number>([0,5,6,7,8,9,10,11,12,14,15,19]);
 const decimal = /^-?(?:\d+|\d*\.\d+)(?:e[+-]?\d+)?$/i;
 // Preserve canonical numeric spelling (including small exponents and signed values),
 // but continue guarding all user text and machine tokens against spreadsheet formulas.
 const records = rows.map(row=>fields.map((_,i)=>{
  const value=select(row,i);
  const number=value.startsWith("'-")?value.slice(1):value;
  return numeric.has(i)&&decimal.test(number)?number:toCsvCell(value);
 }).concat(extra.map((_,i)=>toCsvCell(row[angle+i]))).join(","));
 return [[...localized,...extra].map(toCsvCell).join(","),...records].join("\r\n");
}
