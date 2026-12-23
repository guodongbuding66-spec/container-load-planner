import { MEASUREMENT_COPY } from "./measurement-copy";
import type {MeasurementReport,MeasurementReportEntry} from "./measurement-report";
export const MEASUREMENT_PAGE={width:1800,height:2546,left:100,right:1700,bottom:2350} as const;
export type ReportTextBlock={kind:"text";text:string;x:number;y:number;size:number;bold:boolean;color:string};
export type ReportPlotBlock={kind:"plot";entry:number;x:number;y:number;width:number;height:number};
export type MeasurementReportPage={entry:number|null;blocks:Array<ReportTextBlock|ReportPlotBlock>};
export type TextWidth=(text:string,size:number,bold:boolean)=>number;
/** Unicode codepoints are kept intact. Explicit line breaks and every character are retained. */
export function wrapMeasurementText(value:string,maxWidth:number,size:number,bold:boolean,width:TextWidth){
  const lines:string[]=[];
  for(const paragraph of value.split("\n")){
    let line="";
    for(const char of paragraph){
      if(line&&width(line+char,size,bold)>maxWidth){
        const space=line.lastIndexOf(" ");
        // Keep words together in space-separated scripts. Wrap long identifiers by code point.
        if(space>0&&/^[^\s\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+$/u.test(line.slice(space+1)+char)){
          lines.push(line.slice(0,space+1));line=line.slice(space+1);
          if(line&&width(line+char,size,bold)>maxWidth){lines.push(line);line="";}
        }else{lines.push(line);line="";}
      }
      line+=char;
    }
    lines.push(line);
  }
  return lines;
}
export function layoutMeasurementReport(report:MeasurementReport,width:TextWidth):MeasurementReportPage[]{
  const pages:MeasurementReportPage[]=[],copy=MEASUREMENT_COPY[report.language];
  let page!:MeasurementReportPage,y=0,entry:MeasurementReportEntry|undefined;
  const text=(value:string,size:number,bold=false,color="#234653")=>{for(const line of wrapMeasurementText(value,1600,size,bold,width)){page.blocks.push({kind:"text",text:line,x:100,y,size,bold,color});y+=Math.ceil(size*1.45);}};
  const start=(continued=false)=>{
    page={entry:entry?entry.number-1:null,blocks:[]};pages.push(page);y=90;text("CargoFit / "+copy.measurement,24,true,"#137d83");y+=20;
    text(entry?`${copy.measurement} ${entry.number} / ${report.entries.length}${continued?copy.continued:""}`:copy.title,42,true);y+=14;
    if(entry){text(entry.status,27,true,entry.current?"#137d83":"#925500");text(entry.title,34,true);text(`${copy.exportScope}: ${report.scope}`,23);y+=10;text(entry.distance,44,true,entry.current?"#137d83":"#925500");y+=16;}
    else y+=10;
  };
  const field=(value:string,size=27,bold=false,color="#234653")=>{for(const line of wrapMeasurementText(value,1600,size,bold,width)){if(y+Math.ceil(size*1.45)>MEASUREMENT_PAGE.bottom)start(true);page.blocks.push({kind:"text",text:line,x:100,y,size,bold,color});y+=Math.ceil(size*1.45);}y+=10;};
  start();for(const line of report.context)field(line,27,true);y+=24;for(const note of report.notes)field(note,26);y+=24;
  field(copy.indexNote,28,true);
  for(const e of report.entries)field(`${e.number}. ${e.title} | ${e.distance} | ${e.current?copy.currentTag:copy.staleTag}`,26,false,e.current?"#234653":"#925500");
  for(const e of report.entries){
    entry=e;start();
    field(e.current?copy.projection:copy.staleProjection,24,true,e.current?"#234653":"#925500");
    page.blocks.push({kind:"plot",entry:e.number-1,x:100,y:y+10,width:1600,height:340});y+=390;
    for(const f of e.fields)field(f.text,26,!!f.emphasis);
  }
  return pages;
}
