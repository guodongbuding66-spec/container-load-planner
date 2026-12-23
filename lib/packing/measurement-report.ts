import type { UiLanguage } from "./ui-locales";
import {deliveryPlanSignature} from "./delivery-identity";
import { MEASUREMENT_COPY } from "./measurement-copy";
import { LENGTH_UNIT_OPTIONS } from "./units";
import { TRANSPORT_PRESETS } from "./transport-library";
import {formatMeasure,type Point3} from "./inspection";
import {parseMeasurements,serializeMeasurements,savedMeasureCurrent,savedMeasureValue,sectionedMeasurement,type SavedMeasurement} from "./saved-measurements";
import type {DimensionUnit} from "./scene-dimensions";
import type {PackingResult} from "./types";

export type MeasurementReportOptions={language:UiLanguage;unit:DimensionUnit;precision:number;generatedAt?:string};
export type ReportField={text:string;emphasis?:boolean};
export type MeasurementReportEntry={record:SavedMeasurement;number:number;current:boolean;title:string;status:string;distance:string;value:ReturnType<typeof savedMeasureValue>;fields:ReportField[]};
export type MeasurementReport={language:UiLanguage;unit:DimensionUnit;precision:number;generatedAt:string;scope:string;context:string[];notes:string[];entries:MeasurementReportEntry[];currentCount:number;staleCount:number};
/** Synchronous click-time snapshot. Subsequent edits, filters and language changes cannot alter it. */
export function createMeasurementReport(plan:PackingResult,items:SavedMeasurement[],options:MeasurementReportOptions):MeasurementReport {
  if(!Object.hasOwn(MEASUREMENT_COPY,options.language)||!LENGTH_UNIT_OPTIONS.some(o=>o.value===options.unit)||!Number.isInteger(options.precision)||options.precision<0||options.precision>3)throw Error("Invalid measurement report options");
  const generatedAt=options.generatedAt??new Date().toISOString();if(!Number.isFinite(Date.parse(generatedAt))||new Date(generatedAt).toISOString()!==generatedAt)throw Error("Invalid report time");
  const records=parseMeasurements(serializeMeasurements(items));if(!records.length)throw Error("No saved measurements");
  const copy=MEASUREMENT_COPY[options.language];
  const preset = TRANSPORT_PRESETS.find(p => p.id === plan.container.id && p.name === plan.container.name);
  // Preserve user names and use the stable equipment identifier for built-in presets.
  const equipment = preset ? preset.id.toUpperCase() : `${plan.container.name} (${plan.container.id})`;
  const scope=deliveryPlanSignature(plan),fmt=(n:number)=>formatMeasure(n,options.unit,options.precision),point=(p:Point3)=>p.map(fmt).join(" / ");
  const entries=records.map((m,i):MeasurementReportEntry=>{
    const value=savedMeasureValue(m),current=savedMeasureCurrent(m,plan,scope),basis=m.surface?m.mode==="gap"?copy.minimum:copy.solidDistance:sectionedMeasurement(m)?copy.cutEnvelope:copy.envelope,mode=m.mode==="points"?copy.pointDistance:m.mode==="gap"?copy.cartonGap:copy.wallClearance;
    const fields:ReportField[]=[
      {text:`${mode} | ${basis}`,emphasis:true},
      {text:`A (X / Y / Z): ${point(value.a)}`},{text:`B (X / Y / Z): ${point(value.b)}`},
      {text:`${copy.components} X / Y / Z: ${point(value.deltas)}`},
      {text:`${copy.rawMm}: A ${JSON.stringify(value.a)}; B ${JSON.stringify(value.b)}; d ${value.distance}`},
      {text:`${copy.recorded}: ${m.createdAt}`},
      {text:`${copy.recordId}: ${m.id}`},
      {text:`${copy.recordScope}: ${m.scope}`},
      {text:`${copy.recordSpace}: ${[m.space.length,m.space.width,m.space.height,m.space.clearance].map(fmt).join(" / ")}`},
      {text:`${copy.visibility}: ${m.visible?copy.shown:copy.hidden}`},
    ];
    if(m.snaps)fields.push({text:`${copy.snaps}: ${m.snaps.map(s=>s==="vertex"?copy.vertex:s==="edge"?copy.edge:copy.face).join(" / ")}`});
    if(m.wall){const wall={"x-":copy.head,"x+":copy.door,"y-":copy.left,"y+":copy.right,"z-":copy.floor,"z+":copy.ceiling};fields.push({text:`${copy.wall}: ${wall[m.wall]} (${m.wall})`});}
    m.targets.forEach((target,j)=>{
      fields.push({text:`${copy.target} ${j+1} | ${target.kind==="pallet"?copy.pallet:copy.cargo}: ${target.id}`,emphasis:true});
      const b=target.source,c=target.bounds;
      fields.push({text:`${copy.sourceBounds}: ${point([b.x,b.y,b.z])}; ${point([b.dx,b.dy,b.dz])}`});
      if(sectionedMeasurement(m))fields.push({text:`${copy.captureBounds}: ${point([c.x,c.y,c.z])}; ${point([c.dx,c.dy,c.dz])}`});
      if(m.surface){const spec=m.surface[j];fields.push({text:`${copy.snapshot}: ${copy.shapes[spec.profile.cargoShape!]} | ${spec.orientation} | ${copy.axisSigns}: ${spec.orientationSigns?.join(" / ")??copy.rotation}`},{text:`${copy.parameters}: ${JSON.stringify(spec.profile)}`});}
    });
    return {record:m,number:i+1,current,title:m.name||`${copy.measurement} ${i+1}`,status:current?copy.currentNotice:copy.staleNotice,distance:fmt(value.distance),value,fields};
  });
  const currentCount=entries.filter(e=>e.current).length;
  return {language:options.language,unit:options.unit,precision:options.precision,generatedAt,scope,currentCount,staleCount:entries.length-currentCount,entries,
    context:[`${copy.generated}: ${generatedAt}`,`${copy.plan}: ${equipment} | ${plan.strategy==="practical"?copy.practical:copy.density} | ${copy.engine} ${plan.engineVersion}`,`${copy.scope}: ${scope} | ${copy.validation}: ${plan.validation.valid?copy.passed:copy.failed}`,`${copy.records}: ${entries.length} | ${copy.current}: ${currentCount} | ${copy.remeasure}: ${entries.length-currentCount} | ${options.unit}, ${options.precision} ${copy.decimals}`],
    notes:[copy.allNote,copy.distanceNote,copy.projectionNote,copy.displayNote],
  };
}

/** A standalone, text-selectable and printable report from the same immutable measurement snapshot. */
export function measurementReportHtml(report: MeasurementReport) {
  const esc = (value: string) => value.replace(/[&<>"']/g, character =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!
  );
  const title = MEASUREMENT_COPY[report.language].htmlTitle;
  const lang = report.language === "zh" ? "zh-CN" : report.language;
  const dir = report.language === "ar" ? "rtl" : "ltr";
  const entries = report.entries.map(entry => `<article><h2>${entry.number}. ${esc(entry.title)}</h2><p><strong>${esc(entry.distance)}</strong> · ${esc(entry.status)}</p><ul>${
    entry.fields.map(field => `<li>${field.emphasis ? `<strong>${esc(field.text)}</strong>` : esc(field.text)}</li>`).join("")
  }</ul></article>`).join("");
  return `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>
<style>body{font:15px/1.55 system-ui,sans-serif;color:#182b30;max-width:62rem;margin:2rem auto;padding:0 1.25rem;overflow-wrap:anywhere}article{border-top:1px solid #8ca0a3;padding:.5rem 0}h1,h2{line-height:1.25}li{margin:.18rem 0}@media print{body{margin:0;max-width:none;padding:0}h2{break-after:avoid}li{break-inside:avoid}}</style></head>
<body><header><h1>${title}</h1>${report.context.map(line => `<p>${esc(line)}</p>`).join("")}</header><main>${entries}</main><footer><ul>${report.notes.map(note => `<li>${esc(note)}</li>`).join("")}</ul></footer></body></html>`;
}
