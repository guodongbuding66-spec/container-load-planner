import ExcelJS from "exceljs";
import {emptyDimensionAllowance} from "./dimension-allowance";
import { validateSpreadsheetZip } from "./spreadsheet-zip";
import type {ProductInput} from "./types";

export type ManifestRow = {
  row:number; product: ProductInput; cartons:number; pallets:number; part:string;
  gross:number; net:number; volume:number; tare:number; uncertainPart:boolean;
  /** The conservative single-layer product was synthesized, not a supplier prohibition. */
  stackingUnspecified?:boolean;
};
export type ManifestSheet = {
  name:string; rows:ManifestRow[]; error?:string;
  totals:{cartons:number;pallets:number;loose:number;units:number;gross:number;net:number;volume:number;tare:number};
};

function fail(address:string):never {throw new Error(address);}
function close(a:number,b:number){return Math.abs(a-b)<1e-7*Math.max(1,Math.abs(a),Math.abs(b));}

function plain(cell:ExcelJS.Cell) {
  const value=cell.master.value;
  if(value==null)return "";
  if(typeof value==="string"||typeof value==="number")return String(value).trim();
  if(typeof value==="object"&&"richText" in value)return value.richText.map(x=>x.text).join("").trim();
  return fail(cell.address);
}

/** Read only cached numeric cells. Cross-check a small arithmetic grammar
 * against the actual same-sheet dependencies. Never pass input to a formula engine. */
function numbers(sheet:ExcelJS.Worksheet,palletColumn:number) {
  const seen=new Map<string,number>(), pending=new Set<string>();
  function read(cell:ExcelJS.Cell):number {
    const key=cell.address;
    if(seen.has(key))return seen.get(key)!;
    if(pending.has(key)||pending.size>=32||cell.master.address!==key)return fail(key);
    pending.add(key);
    const formula=cell.formula;
    const raw=formula?cell.result:cell.value;
    const cached=!formula&&typeof raw==="string"&&/^\d+(?:\.\d+)?$/.test(raw.trim())?Number(raw):raw;
    if(typeof cached!=="number"||!Number.isFinite(cached))return fail(key);
    if(formula){
      const expr=formula.toUpperCase().replace(/\$/g,"").trim();
      if(expr.length>160)return fail(key);
      const sum=/^SUM\(([A-Z]{1,2})(\d{1,4}):\1(\d{1,4})\)$/.exec(expr);
      let expected=0;
      if(sum){
        const [,col,from,to]=sum;
        if(+from<1||+from>+to||+to>=Number(cell.row))return fail(key);
        for(let r=+from;r<=+to;r++)expected+=read(sheet.getCell(col+r));
      } else {
        const atom=(s:string)=>{
          if(/^\d+(?:\.\d+)?$/.test(s))return Number(s);
          if(!/^[A-Z]{1,2}[1-9]\d{0,3}$/.test(s))return fail(key);
          const ref=sheet.getCell(s);
          if(Number(ref.col)===palletColumn&&ref.row===cell.row&&ref.value==null)return 0;
          return read(ref);
        };
        for(const term of expr.split("+")){
          const factors=term.split(/([*/])/);
          let value=atom(factors[0]);
          for(let i=1;i<factors.length;i+=2){
            const n=atom(factors[i+1]);
            value=factors[i]==="*"?value*n:value/n;
          }
          expected+=value;
        }
      }
      if(!Number.isFinite(expected)||!close(expected,cached))return fail(key);
    }
    pending.delete(key);seen.set(key,cached);return cached;
  }
  return read;
}

function inspect(sheet:ExcelJS.Worksheet):ManifestSheet {
  const totals={cartons:0,pallets:0,loose:0,units:0,gross:0,net:0,volume:0,tare:0};
  const rows:ManifestRow[]=[];
  const name=sheet.name;
  try{
    if(sheet.rowCount>2000||sheet.columnCount>100||sheet.state!=="visible")fail("—");
    let head=0, d=0;
    for(let i=1;i<=Math.min(16,sheet.rowCount)&&!head;i++){
      const row=sheet.getRow(i);
      for(let j=3;j<=sheet.columnCount-13;j++){
        // ExcelJS throws when a merged title forwards .text to a null value.
        const text=(n:number)=>row.getCell(j+n).master.text.replace(/\s+/g,"").toLowerCase();
        if(["varianten-id","itemno."].includes(text(-2))&&text(-1).startsWith("itemno.")&&
          text(0)==="qty"&&text(1)==="pallet"&&text(2)==="单箱体积"&&text(4)==="cartonsize(cm)"&&
          text(8)==="g.w(kg)"&&text(9)==="n.w(kg)"&&text(10)==="箱数"&&
          text(11)==="总毛重"&&text(12)==="总净重"&&text(13)==="cbm"){
          head=i;d=j;break;
        }
      }
    }
    if(!head)fail("—");
    const columns=new Map<string,number>();
    const names:Record<string,string>={
      stop:"stop","站次":"stop","卸货站次":"stop",destination:"destination","目的地":"destination",
      "measuredlmm":"ml","实测长mm":"ml","measuredwmm":"mw","实测宽mm":"mw","measuredhmm":"mh","实测高mm":"mh",
      "expansionl%":"el","长膨胀%":"el","expansionw%":"ew","宽膨胀%":"ew","expansionh%":"eh","高膨胀%":"eh",
    };
    for(let c=d+14;c<=sheet.columnCount;c++){
      const h=sheet.getCell(head,c);
      if(h.master!==h)continue;
      const name=plain(h).normalize("NFKC").replace(/[\s()]/g,"").toLowerCase();
      if(!Object.hasOwn(names,name))continue;
      const key=names[name];
      if(columns.has(key))fail(h.address);
      columns.set(key,c);
    }
    const read=numbers(sheet,d+1);
    let footer=false;
    const last=sheet.rowCount;
    for(let i=head+1;i<=last;i++){
      const row=sheet.getRow(i);
      const cell=(n:number)=>row.getCell(d+n);
      if(!Array.from({length:16},(_,j)=>cell(j-2)).some(c=>c.value!=null&&c.value!==""))continue;
      if(footer||row.hidden)fail(cell(-2).address);
      // The quantity can be vertically merged for the parts of one product.
      const num=(n:number)=>read(n===0&&cell(n).master.col===cell(n).col ? cell(n).master : cell(n));
      const check=(n:number,v:number)=>{if(!close(num(n),v))fail(cell(n).address);};
      const sku=plain(cell(-2));
      if(/^(in\s*total|total|合计|总计)$/i.test(sku)){
        check(10,totals.cartons);check(11,totals.gross);check(12,totals.net);check(13,totals.volume);
        footer=true;continue;
      }
      if(!sku||sku.length>100||rows.length>=200)fail(cell(-2).address);
      const title=plain(cell(-1))||sku;
      const cartons=num(10),pallets=cell(1).value==null?0:num(1);
      if(!Number.isSafeInteger(cartons)||cartons<=0||cartons>1000000)fail(cell(10).address);
      check(0,cartons);
      if(!Number.isSafeInteger(pallets)||pallets<0||(pallets>0&&cartons%pallets!==0))fail(cell(1).address);
      const note=[...columns.values()].includes(d+14)?'':plain(cell(14));
      const count=/^(\d+)\s*(?:套\s*\/\s*托|sets?\s*\/\s*pallet)/i.exec(note);
      if((count&&Number(count[1])*pallets!==cartons)||(/^散装/.test(note)&&pallets>0))fail(cell(14).address);
      const quantity=pallets||cartons;
      const [length,width,height]=[4,5,6].map(n=>{
        const mm=num(n)*10;
        if(mm<=0||mm>100000||!close(mm,Math.round(mm)))fail(cell(n).address);
        return Math.round(mm);
      });
      const cbm=length*width*height/1e9, volume=quantity*cbm;
      check(2,cbm);check(13,volume);
      const gross=num(11),net=num(12),gw=num(8),nw=num(9),tare=gross-gw*cartons;
      check(12,nw*cartons);
      if(gw<nw||gw<=0||nw<0||tare < -1e-6||(!pallets&&!close(tare,0))||gross/quantity>1000000)fail(cell(11).address);
      const part=plain(cell(7));
      const parts=/^([1-9]\d*)\/([1-9]\d*)$/.exec(part);
      const uncertainPart=!!part&&(!parts||+parts[1]>+parts[2]);
      const extra=(key:string)=>{
        const col=columns.get(key);
        if(!col)return;
        const value=row.getCell(col);
        if(value.value!=null&&value.value!=="")return value;
      };
      const station=extra("stop"),stop=station?read(station):0;
      if(station&&(!Number.isSafeInteger(stop)||stop<1||stop>999))fail(station.address);
      const dest=extra("destination"),destination=dest?plain(dest):"";
      if(dest&&destination.length>120)fail(dest.address);
      function triple(kind:"m"|"e"){
        const keys=["l","w","h"].map(axis=>kind+axis);
        if(!keys.some(extra))return;
        const [length,width,height]=keys.map(key=>{
          const c=extra(key);
          if(!c)fail(row.getCell(columns.get(key)??d-2).address);
          const ratio=c.numFmt?.includes("%");
          const raw=read(c);
          // Shift the decimal exactly. 7% stored as 0.07 must not become
          // 7.000000000000001% and cost an extra micron at the fit boundary.
          const [digits,power="0"]=String(raw).split("e");
          const value=ratio?Number(digits+"e"+(Number(power)+2)):raw;
          if(!Number.isFinite(value)||(kind==="e"?value<0||value>100||!!pallets:ratio||value<=0||value>100000))fail(c.address);
          return value;
        });
        return {length,width,height};
      }
      const measured=triple("m"),axisPercent=triple("e");
      const product:ProductInput={
        ...(measured||axisPercent?{dimensionAllowance:{...emptyDimensionAllowance(),measured,axisPercent}}:{}),
        id:"manifest-"+sheet.id+"-"+i,sku,name:title,length,width,height,weight:gross/quantity,quantity,
        priority:50,rotationPolicy:"upright",bottomOnly:true,stackable:false,maxStackLayers:1,
        minimumSupportRatio:1,mustLoad:true,cargoType:pallets?"pallet":"carton",
        color:["#0f766e","#2563eb","#b45309","#7c3aed","#be185d","#0369a1"][rows.length%6],
        orderLine:{orderReference:name,lineReference:String(i),batch:"",customer:"",destination,stop}
      };
      rows.push({row:i,product,cartons,pallets,part,gross,net,volume,tare,uncertainPart,stackingUnspecified:true});
      totals.cartons+=cartons;totals.pallets+=pallets;totals.loose+=pallets?0:cartons;
      totals.units+=quantity;totals.gross+=gross;totals.net+=net;totals.volume+=volume;totals.tare+=tare;
      if(totals.units>10000)fail(cell(10).address);
    }
    if(!rows.length||!footer)fail("—");
    return {name,rows,totals};
  }catch(e){
    const error=e instanceof Error&&/^[A-Z]{1,3}\d+$/.test(e.message)?e.message:"—";
    return {name,rows:[],totals:{cartons:0,pallets:0,loose:0,units:0,gross:0,net:0,volume:0,tare:0},error};
  }
}

export async function readBusinessWorkbook(buffer:ArrayBuffer):Promise<ManifestSheet[]>{
  validateSpreadsheetZip(buffer);
  const book=new ExcelJS.Workbook();
  await book.xlsx.load(buffer);
  if(!book.worksheets.length||book.worksheets.length>24)fail("—");
  return book.worksheets.map(inspect);
}
