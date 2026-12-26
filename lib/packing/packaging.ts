import {studioLocalPointToWorld} from "./studio-rotation";
import {activePalletBase,drawPalletBase,palletBaseModel} from "./pallet-base-library";
import {parseDeckSupports,deckSupportMass,palletQuarterTurns,rotateDeckRect} from "./deck-support";
import type { FloorPalletConfig, PlacedPallet } from "./types";

export type BaseMeasurements = {
  deckThickness:number; bottomThickness:number; bearerThickness:number; deckBoardWidth:number;
  supportLength:number; supportWidth:number; source:string; revision:string;
  supportHeight?:number; deckGap?:number; runnerGap?:number; blockGap?:number; blockColumns?:number; deckBoardWidths?:number[];
};

export type PackagingSpec = {
  base: "block" | "stringer" | "solid" | "corner-feet";
  /** Explicitly specified built-up base, including low-profile constructions. */
  assembledBase?: true;
  baseProfile?: string;
  /** Omitted means the legacy runner boards. No-bottom bases keep the full reserved envelope. */
  bottomDeck?: "runners" | "grid" | "none";
  topDeck?: "solid";
  deckMaterial?: "wood" | "plywood";
  /** Crosswise top planks span the longitudinal stringers; legacy projects omit it. */
  transverseDeck?: true;
  frameBracing?: "diagonal" | "cross";
  enclosure: "none" | "slatted" | "panel" | "frame";
  material: "wood" | "plywood" | "plastic" | "steel";
  color: string;
  opacity: number;
  deckBoards: number;
  runners: number;
  wallThickness: number;
  lid: boolean;
  lidThickness?: number;
  railCount?: number;
  railHeight?: number;
  panelSegments?: number;
  measurements?: BaseMeasurements;
  deckSupports?: import("./deck-support").DeckSupport[];
};
export function baseMeasurements(length:number,width:number,height:number,spec:PackagingSpec):BaseMeasurements {
  const t=height*22/144,foot=Math.min(spec.wallThickness,length/2,width/2);
  return {deckThickness:spec.base==="corner-feet"?Math.min(t,height/3):t,bottomThickness:spec.bottomDeck==="none"?0:t,bearerThickness:t,deckBoardWidth:(spec.transverseDeck?length:width)*.84/spec.deckBoards,supportLength:spec.base==="corner-feet"?foot:length*.12,supportWidth:spec.base==="corner-feet"?foot:width*.42/spec.runners,source:"",revision:""};
}
export function parseBaseMeasurements(value:unknown):BaseMeasurements {
  if(!value||typeof value!=="object"||Array.isArray(value))throw Error("底座实测尺寸格式无效");
  const v=value as BaseMeasurements;
  for(const key of ["deckThickness","bottomThickness","bearerThickness","deckBoardWidth","supportLength","supportWidth"] as const)if(typeof v[key]!=="number"||!Number.isFinite(v[key])||v[key]<(key==="bottomThickness"?0:1)||v[key]>100000)throw Error("底座实测尺寸须为 1–100000 mm；无底板厚度为 0 / Base measurements must be 1–100000 mm; absent bottom boards have zero thickness");
  if(typeof v.source!=="string"||v.source.length>500||typeof v.revision!=="string"||v.revision.length>120)throw Error("底座实测来源或版本无效");
  const extra:Partial<BaseMeasurements>={};
  for(const key of ["supportHeight","deckGap","runnerGap","blockGap","blockColumns"] as const){
    const n=v[key];if(n===undefined)continue;
    if(typeof n!=="number"||!Number.isFinite(n)||n<(key==="supportHeight"?1:key==="blockColumns"?2:0)||n>(key==="blockColumns"?6:100000)||key==="blockColumns"&&!Number.isInteger(n))throw Error("Invalid measured component size or spacing / 实测部件或间距不合法");
    extra[key]=n;
  }
  if(v.deckBoardWidths!==undefined){
    if(!Array.isArray(v.deckBoardWidths)||v.deckBoardWidths.length<2||v.deckBoardWidths.length>12||v.deckBoardWidths.some(n=>typeof n!=="number"||!Number.isFinite(n)||n<1||n>100000))throw Error("Enter 2 to 12 valid deck board widths / 请输入 2–12 根有效面板宽度");
    extra.deckBoardWidths=[...v.deckBoardWidths];
  }
  return {deckThickness:v.deckThickness,bottomThickness:v.bottomThickness,bearerThickness:v.bearerThickness,deckBoardWidth:v.deckBoardWidth,supportLength:v.supportLength,supportWidth:v.supportWidth,source:v.source.trim(),revision:v.revision.trim(),...extra};
}
export function measuredBaseHeight(spec:PackagingSpec,m:BaseMeasurements=spec.measurements!):number|undefined{
  if(m?.supportHeight===undefined||spec.base==="solid")return undefined;
  const bottom=spec.base==="corner-feet"||spec.bottomDeck==="none"?0:m.bottomThickness;
  return Math.round((m.deckThickness+m.supportHeight+bottom+(spec.base==="block"?m.bearerThickness:0))*1000000)/1000000;
}
export function applyBaseMeasurements(c:FloorPalletConfig,measurements:BaseMeasurements|undefined):FloorPalletConfig{
  const spec={...(c.packaging??DEFAULT_PACKAGING),baseProfile:measurements?undefined:c.packaging?.baseProfile,measurements};
  return {...c,height:measuredBaseHeight(spec)??c.height,packaging:spec};
}
/** Positions have symmetric edge set-back; unspecified gap fills the span as before. */
function measuredLayout(span:number,widths:readonly number[],gap?:number){
  const used=widths.reduce((sum,w)=>sum+w,0),space=gap??(span-used)/Math.max(1,widths.length-1);
  let at=gap===undefined?0:(span-used-space*(widths.length-1))/2;
  return widths.map(length=>{const p=at;at+=length+space;return p;});
}
export function validateBaseMeasurements(length:number,width:number,height:number,spec?:PackagingSpec) {
  if(spec?.bottomDeck==="none"&&!["block","stringer"].includes(spec.base))throw Error("无底板仅适用于墩式或纵梁托盘 / No-bottom construction requires a block or stringer base");
  const m=spec?.measurements;if(!m)return;
  const t=parseBaseMeasurements(m),z=measuredBaseHeight(spec,t);
  if(z!==undefined&&Math.abs(z-height)>.000001)throw Error("Base height must match the summed component heights / 底座总高必须等于部件厚度之和");
  const deck=t.deckBoardWidths??Array(spec.deckBoards).fill(t.deckBoardWidth);
  if(spec.base!=="corner-feet"&&spec.topDeck!=="solid"&&(deck.length!==spec.deckBoards||deck.reduce((a,b)=>a+b,0)+(t.deckGap??0)*(deck.length-1)>(spec.transverseDeck?length:width)+.000001))throw Error("Deck boards or gaps exceed pallet deck span / 面板和板缝超出可排布尺寸");
  if(spec.base==="block"||spec.base==="stringer"){
    if(spec.runners*t.supportWidth+(t.runnerGap??0)*(spec.runners-1)>width+.000001)throw Error("Runner rows and gaps exceed pallet width / 支承排布及间距超过底座总宽");
  }
  const cols=t.blockColumns??3;
  if(spec.base==="block"&&(cols*t.supportLength+(t.blockGap??0)*(cols-1)>length+.000001))throw Error("Block rows and gaps exceed pallet length / 木墩排布及间距超过底座总长");
  if(["block","stringer"].includes(spec.base)&&(spec.bottomDeck==="none"?t.bottomThickness!==0:t.bottomThickness<1))throw Error("底板结构与实测底板厚度不一致 / Bottom construction and measured thickness disagree");
  if(spec.base==="solid"||t.deckThickness>=height||t.supportLength>length||t.supportWidth>width)throw Error("实测底座部件超出底座外包络");
  if(spec.base==="corner-feet"){
    if(2*t.supportLength>length||2*t.supportWidth>width)throw Error("实测角脚互相重叠");
  }else if(t.deckThickness+t.bottomThickness+(spec.base==="block"?t.bearerThickness:0)>=height)throw Error("实测面板、底梁或支承块重叠，或没有有效叉孔高度");
}
export const DEFAULT_PACKAGING: PackagingSpec = { base:"block", enclosure:"none", material:"wood", color:"#d4af7b", opacity:1, deckBoards:5, runners:3, wallThickness:30, lid:true };
export function parsePackaging(value: unknown, draft=false): PackagingSpec {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid packaging structure");
  const p=value as PackagingSpec;
  if(p.frameBracing!==undefined&&(!["diagonal","cross"].includes(p.frameBracing)||!["frame","slatted"].includes(p.enclosure)))throw Error("Invalid frame bracing / 木框斜撑设置无效");
  if(p.baseProfile!==undefined&&(typeof p.baseProfile!=="string"||!palletBaseModel(p.baseProfile)))throw Error("Unknown pallet reference profile / 未知托盘参考预设");
  if(p.bottomDeck!==undefined&&!["runners","grid","none"].includes(p.bottomDeck)||p.bottomDeck&&p.bottomDeck!=="runners"&&!["block","stringer"].includes(p.base))throw Error("底板结构无效 / Invalid bottom construction");
  if (!["block","stringer","solid","corner-feet"].includes(p.base)||!["none","slatted","panel","frame"].includes(p.enclosure)||!["wood","plywood","plastic","steel"].includes(p.material)||!/^#[0-9a-f]{6}$/i.test(p.color)||typeof p.lid!=="boolean") throw new Error("Invalid packaging appearance");
  if (!Number.isFinite(p.opacity)||p.opacity<.05||p.opacity>1||!Number.isInteger(p.deckBoards)||p.deckBoards<2||p.deckBoards>12||!Number.isInteger(p.runners)||p.runners<2||p.runners>5||!Number.isFinite(p.wallThickness)||p.wallThickness<1||p.wallThickness>200) throw new Error("Invalid packaging dimensions");
  if(p.transverseDeck!==undefined&&(p.transverseDeck!==true||p.base!=="stringer"||p.topDeck==="solid"))throw Error("Crosswise deck requires a plank stringer base / 横向面板须用于条板纵梁底座");
  if(p.deckMaterial!==undefined&&!["wood","plywood"].includes(p.deckMaterial))throw Error("Invalid deck material / 托面材质无效");
  if (p.topDeck!==undefined&&p.topDeck!=="solid") throw Error("顶板结构无效 / Invalid top deck construction");
  if (p.panelSegments!==undefined&&(!Number.isInteger(p.panelSegments)||p.panelSegments<1||p.panelSegments>6)) throw Error("围板层数须为 1–6 / Collar count must be 1–6");
  if (p.assembledBase !== undefined && p.assembledBase !== true) throw Error("底座结构不正确 / Invalid base construction");
  if (p.railCount !== undefined && (!Number.isInteger(p.railCount) || p.railCount < 2 || p.railCount > 12)) throw Error("围护横档数量须为 2–12 / Enclosure rail count must be 2–12");
  for (const field of ["lidThickness", "railHeight"] as const) {
    const size=p[field];
    if (size !== undefined && (!Number.isFinite(size) || size < 1 || size > 200)) throw Error("盖板厚度与横档高度须为 1–200 mm / Lid thickness and rail height must be 1–200 mm");
  }
  return {base:p.base,...(p.baseProfile?{baseProfile:p.baseProfile}:{}),...(p.assembledBase?{assembledBase:true as const}:{}),...(p.bottomDeck&&p.bottomDeck!=="runners"?{bottomDeck:p.bottomDeck}:{}),...(p.topDeck?{topDeck:p.topDeck}:{}),...(p.deckMaterial?{deckMaterial:p.deckMaterial}:{}),...(p.transverseDeck?{transverseDeck:true as const}:{}),enclosure:p.enclosure,...(p.frameBracing?{frameBracing:p.frameBracing}:{}),material:p.material,color:p.color.toLowerCase(),opacity:p.opacity,deckBoards:p.deckBoards,runners:p.runners,wallThickness:p.wallThickness,lid:p.lid,...(p.lidThickness===undefined?{}:{lidThickness:p.lidThickness}),...(p.railCount===undefined?{}:{railCount:p.railCount}),...(p.railHeight===undefined?{}:{railHeight:p.railHeight}),...(p.panelSegments===undefined?{}:{panelSegments:p.panelSegments}),...(p.measurements===undefined?{}:{measurements:parseBaseMeasurements(p.measurements)}),...(p.deckSupports===undefined?{}:{deckSupports:parseDeckSupports(p.deckSupports,draft)})};
}
function solidBase(spec:PackagingSpec,height:number) {
  return spec.base==="solid"||height<50&&!spec.measurements&&!spec.assembledBase&&spec.base!=="corner-feet"&&(spec.bottomDeck??"runners")==="runners";
}
export type BottomDeckKind = "solid" | "feet" | "grid" | "none" | "runners";
export function bottomDeckKind(spec:PackagingSpec=DEFAULT_PACKAGING,height=144):BottomDeckKind {
  if(solidBase(spec,height))return "solid";
  if(spec.base==="corner-feet")return "feet";
  return spec.bottomDeck??"runners";
}
export function bottomDeckText(spec:PackagingSpec=DEFAULT_PACKAGING,height=144):[string,string]{
  const text:Record<BottomDeckKind,[string,string]>={
    solid:["实心底座","Solid base"],feet:["四角承压脚","Four corner feet"],grid:["网格底板","Grid bottom boards"],
    none:["无底板（单面型）","No bottom boards (single-deck)"],runners:["底部纵板","Bottom runner boards"],
  };
  return text[bottomDeckKind(spec,height)];
}
/** No inferred tare or strength. Switching measured construction requires fresh provenance. */
export function withBottomDeck(config:FloorPalletConfig,choice:NonNullable<PackagingSpec["bottomDeck"]>):FloorPalletConfig{
  const spec=config.packaging??{...DEFAULT_PACKAGING,opacity:1};
  if(!["block","stringer"].includes(spec.base))throw Error("底座不适用底板选项 / This base does not support a bottom-board option");
  if((spec.bottomDeck??"runners")===choice)return config;
  const next= parsePackaging({...spec,baseProfile:undefined,bottomDeck:choice,...(spec.measurements?{measurements:{...spec.measurements,bottomThickness:choice==="none"?0:spec.measurements.bottomThickness||spec.measurements.deckThickness,source:"",revision:""}}:{})});
  return {...config,height:measuredBaseHeight(next)??config.height,packaging:next};
}
export const packagingLidThickness = (spec?:PackagingSpec) => spec?.lid&&spec.enclosure!=="none" ? spec.lidThickness??spec.wallThickness : 0;
export const packagingRailCount = (spec:PackagingSpec) => spec.railCount??(spec.enclosure==="frame"?2:5);
export const packagingGeometryOptions = (spec?:PackagingSpec) => ({
  ...(spec?.baseProfile?{baseProfile:spec.baseProfile}:{}),
  ...(spec?.topDeck?{topDeck:spec.topDeck}:{}),
  ...(spec?.transverseDeck?{transverseDeck:true}:{}),
  ...(spec?.deckMaterial?{deckMaterial:spec.deckMaterial}:{}),
  ...(spec?.panelSegments!==undefined?{panelSegments:spec.panelSegments}:{}),
  ...(spec?.assembledBase?{assembledBase:true}:{}),
  ...(spec?.lidThickness!==undefined?{lidThickness:spec.lidThickness}:{}),
  ...(spec?.railCount!==undefined?{railCount:spec.railCount}:{}),
  ...(spec?.railHeight!==undefined?{railHeight:spec.railHeight}:{}),
});
export function packagingInterior(c: FloorPalletConfig) {
  const crate=!!c.packaging && c.packaging.enclosure!=="none", inset=crate?c.packaging!.wallThickness:0, lid=packagingLidThickness(c.packaging);
  return {crate,inset,lid,length:c.length-2*inset,width:c.width-2*inset};
}
export function packagingHeight(c: FloorPalletConfig) { return c.height+(c.maxCargoHeight??0)+packagingInterior(c).lid; }
export function packagingReservedVolume(p: PlacedPallet) {
  const t=p.packaging?.enclosure!=="none"&&p.enclosureHeight?p.packaging?.wallThickness??0:0;
  const innerHeight=p.enclosureHeight ? p.enclosureHeight-p.dz-packagingLidThickness(p.packaging) : 0;
  const added=p.packaging?.deckSupports?.reduce((n,s)=>n+s.dx*s.dy*s.dz,0)??0;
  const [dx,dy]=p.unrotated??[p.dx,p.dy];
  return added+dx*dy*p.dz+(t? dx*dy*(p.enclosureHeight!-p.dz)-(dx-2*t)*(dy-2*t)*innerHeight:0);
}
export type PackagingPart={x:number;y:number;z:number;dx:number;dy:number;dz:number;kind:"board"|"block"|"wall"|"lid"|"support";finish?:PackagingSpec["material"];visualShape?:"cylinder";bearingRole?:"foot"|"deck"|"post"|"cap";corner?:"L0W0"|"L0W1"|"L1W0"|"L1W1"};
/** Both renderers use this bounded recipe; fork openings and wall margins remain reserved. */
export function packagingParts(length:number,width:number,height:number,spec:PackagingSpec=DEFAULT_PACKAGING,cargoHeight=0):PackagingPart[] {
  const parts:PackagingPart[]=[], add=(x:number,y:number,z:number,dx:number,dy:number,dz:number,kind:PackagingPart["kind"]="board",tag:Pick<PackagingPart,"bearingRole"|"corner"|"finish">={})=>parts.push({x,y,z,dx,dy,dz,kind,...tag});
  const t=height*22/144, n=spec.runners, rw=width*.42/n;
  const addBottomCrosspieces=(thickness:number,runnerWidth:number)=>{
    if(spec.bottomDeck!=="grid"||thickness<=0)return;
    const starts=measuredLayout(width,Array(n).fill(runnerWidth),spec.measurements?.runnerGap);
    const crossWidth=Math.min(length/(spec.measurements?.blockColumns??3),spec.measurements?.supportLength??length*.12);
    const xStarts=measuredLayout(length,Array(spec.measurements?.blockColumns??3).fill(crossWidth),spec.measurements?.blockGap);
    for(const x of xStarts){
      for(let j=1;j<n;j++){const a=starts[j-1]+runnerWidth,gap=starts[j]-a;if(gap>1e-8)add(x,a,0,crossWidth,gap,thickness);}
    }
  };
  const addTopDeck=(thickness:number,boardWidth:number)=>{
    const tag=spec.deckMaterial?{finish:spec.deckMaterial}:{};
    if(spec.topDeck==="solid"){add(0,0,height-thickness,length,width,thickness,"board",tag);return;}
    const widths=spec.measurements?.deckBoardWidths??Array(spec.deckBoards).fill(boardWidth);
    if(spec.transverseDeck)measuredLayout(length,widths,spec.measurements?.deckGap).forEach((x,i)=>add(x,0,height-thickness,widths[i],width,thickness,"board",tag));
    else measuredLayout(width,widths,spec.measurements?.deckGap).forEach((y,i)=>add(0,y,height-thickness,length,widths[i],thickness,"board",tag));
  };
  const prof=spec.base==="block"&&!spec.measurements?activePalletBase(spec.baseProfile,length,width,height):undefined;
  if(prof)parts.push(...drawPalletBase(prof));
  else if(spec.measurements){
    const m=spec.measurements;
    if(spec.base==="corner-feet"){
      for(const [i,x] of [0,length-m.supportLength].entries())for(const [j,y] of [0,width-m.supportWidth].entries())add(x,y,0,m.supportLength,m.supportWidth,height-m.deckThickness,"block",{bearingRole:"foot",corner:`L${i}W${j}` as PackagingPart["corner"]});
      add(0,0,height-m.deckThickness,length,width,m.deckThickness,"board",{bearingRole:"deck"});
    }else{
      const xStarts=measuredLayout(length,Array(m.blockColumns??3).fill(m.supportLength),m.blockGap);
      for(const y of measuredLayout(width,Array(n).fill(m.supportWidth),m.runnerGap)){if(m.bottomThickness>0)add(0,y,0,length,m.supportWidth,m.bottomThickness);
        if(spec.base==="stringer")add(0,y,m.bottomThickness,length,m.supportWidth,height-m.deckThickness-m.bottomThickness,"block");
        else for(const x of xStarts)add(x,y,m.bottomThickness,m.supportLength,m.supportWidth,height-m.deckThickness-m.bearerThickness-m.bottomThickness,"block");
      }
      if(spec.base==="block")for(const x of xStarts)add(x,0,height-m.deckThickness-m.bearerThickness,m.supportLength,width,m.bearerThickness);
      addBottomCrosspieces(m.bottomThickness,m.supportWidth);
      addTopDeck(m.deckThickness,m.deckBoardWidth);
    }
  }else if(spec.base==="corner-feet"){
    const foot=Math.min(spec.wallThickness,length/2,width/2),deck=Math.min(t,height/3);
    for(const [i,x] of [0,length-foot].entries())for(const [j,y] of [0,width-foot].entries())add(x,y,0,foot,foot,height-deck,"block",{bearingRole:"foot",corner:`L${i}W${j}` as PackagingPart["corner"]});
    add(0,0,height-deck,length,width,deck,"board",{bearingRole:"deck"});
  }else if(solidBase(spec,height))add(0,0,0,length,width,height);
  else {
    const bottom=spec.bottomDeck==="none"?0:t;
    for(let j=0;j<n;j++){const y=j*(width-rw)/(n-1);if(bottom>0)add(0,y,0,length,rw,bottom);
      if(spec.base==="stringer")add(0,y,bottom,length,rw,height-t-bottom,"block");
      else for(let i=0;i<3;i++)add(i*(length-length*.12)/2,y,bottom,length*.12,rw,height-2*t-bottom,"block");
    }
    if(spec.base==="block")for(let i=0;i<3;i++)add(i*(length-length*.12)/2,0,height-2*t,length*.12,width,t);
    addBottomCrosspieces(bottom,rw);
    addTopDeck(t,(spec.transverseDeck?length:width)*.84/spec.deckBoards);
  }
  for(const s of spec.deckSupports??[])add(s.x,s.y,height,s.dx,s.dy,s.dz,"support");
  if(spec.enclosure!=="none"&&cargoHeight>0){
    const w=spec.wallThickness,h=cargoHeight;
    // Opposing side walls and inset end walls never enter the usable interior.
    if(spec.enclosure==="panel"){
      const count=spec.panelSegments??1, panelHeight=h/count;
      for(let level=0;level<count;level++){
        const z=height+level*panelHeight;
        for(const y of [0,width-w])add(0,y,z,length,w,panelHeight,"wall");
        for(const x of [0,length-w])add(x,w,z,w,width-2*w,panelHeight,"wall");
      }
    }else{
      for(const [i,x] of [0,length-w].entries())for(const [j,y] of [0,width-w].entries())add(x,y,height,w,w,h,"wall",{bearingRole:"post",corner:`L${i}W${j}` as PackagingPart["corner"]});
      const count=packagingRailCount(spec), bh=spec.railHeight??Math.min(w,h/count*.65);
      for(let i=0;i<count;i++){const z=height+i*(h-bh)/(count-1);
        for(const y of [0,width-w])add(w,y,z,length-2*w,w,bh,"wall");
        for(const x of [0,length-w])add(x,w,z,w,width-2*w,bh,"wall");
      }
    }
    if(spec.lid)add(0,0,height+h,length,width,packagingLidThickness(spec),"lid",{bearingRole:"cap"});
  }
  return parts;
}
export function placedPackagingParts(p:PlacedPallet) {
  const cross=p.orientation==="WLH", l=cross?p.dy:p.dx,w=cross?p.dx:p.dy;
  const spec=p.packaging??DEFAULT_PACKAGING, h=Math.max(0,(p.enclosureHeight??p.dz)-p.dz-packagingLidThickness(spec));
  return packagingParts(l,w,p.dz,spec,h).map(b=>{const r=rotateDeckRect(b,l,w,palletQuarterTurns(p));return {...r,x:p.x+r.x,y:p.y+r.y,z:p.z+b.z};});
}
/** Conservative reserved walls, including gaps in slatted and frame constructions. */
export function packagingReservations(p:PlacedPallet) {
  const cross=p.orientation==="WLH", l=cross?p.dy:p.dx,w=cross?p.dx:p.dy,spec=p.packaging??DEFAULT_PACKAGING;
  const h=Math.max(0,(p.enclosureHeight??p.dz)-p.dz-packagingLidThickness(spec));
  return packagingParts(l,w,p.dz,{...spec,base:"solid",baseProfile:undefined,measurements:undefined,enclosure:spec.enclosure==="none"?"none":"panel",panelSegments:undefined},h).map(b=>{const r=rotateDeckRect(b,l,w,palletQuarterTurns(p));return {...r,x:p.x+r.x,y:p.y+r.y,z:p.z+b.z};});
}
/** A uniform-material estimate from the physical recipe; total tare is never duplicated. */
export function packagingMassCenter(p:PlacedPallet):[number,number,number] {
  if(p.yawDeg&&p.unrotated){
    const [dx,dy,dz]=p.unrotated;
    return studioLocalPointToWorld(p,packagingMassCenter({...p,x:0,y:0,z:0,dx,dy,dz,yawDeg:undefined,unrotated:undefined}));
  }
  if(!p.packaging)return [p.x+p.dx/2,p.y+p.dy/2,p.z+p.dz/2];
  let volume=0,x=0,y=0,z=0;
  for(const b of placedPackagingParts(p).filter(b=>b.kind!=="support")){const v=b.dx*b.dy*b.dz;volume+=v;x+=(b.x+b.dx/2)*v;y+=(b.y+b.dy/2)*v;z+=(b.z+b.dz/2)*v;}
  const mass=deckSupportMass(p),baseMass=p.weight-mass,cross=p.orientation==="WLH",l=cross?p.dy:p.dx;
  const moment=[x/volume*baseMass,y/volume*baseMass,z/volume*baseMass];
  for(const s of p.packaging.deckSupports??[]){const b=rotateDeckRect(s,l,cross?p.dx:p.dy,palletQuarterTurns(p)),center=[p.x+b.x+b.dx/2,p.y+b.y+b.dy/2,p.z+p.dz+s.dz/2];center.forEach((v,i)=>moment[i]+=v*(s.weightKg??0));}
  return p.weight>0?moment.map(v=>v/p.weight) as [number,number,number]:[p.x+p.dx/2,p.y+p.dy/2,p.z+p.dz/2];
}

/** First stage: each solid piece rests directly on known flat deck geometry, never bridges a gap. */
export function validateDeckSupports(c:FloorPalletConfig){
 const rows=c.packaging?.deckSupports;if(!rows?.length)return;
 const inside=packagingInterior(c),parts=packagingParts(c.length,c.width,c.height,{...c.packaging!,deckSupports:undefined}).filter(p=>Math.abs(p.z+p.dz-c.height)<.0001);
 if(c.weight+deckSupportMass(c)>10000||deckSupportMass(c)>=c.maxLoad)throw Error("Deck support mass exceeds packaging or payload limit / 支承件使整托自重超限或占满额定载荷");
 for(const s of rows){
  if(s.x<inside.inset||s.y<inside.inset||s.x+s.dx>c.length-inside.inset+.0001||s.y+s.dy>c.width-inside.inset+.0001||c.maxCargoHeight&&s.dz>c.maxCargoHeight)throw Error("Deck support exceeds usable packaging interior / 托内支承件超出可用内尺寸或货物限高");
  if(rows.some(b=>b.id!==s.id&&Math.min(s.x+s.dx,b.x+b.dx)-Math.max(s.x,b.x)>.0001&&Math.min(s.y+s.dy,b.y+b.dy)-Math.max(s.y,b.y)>.0001))throw Error("Deck supports overlap / 托内支承件不能相交或叠放");
  const area=parts.reduce((n,b)=>n+Math.max(0,Math.min(s.x+s.dx,b.x+b.dx)-Math.max(s.x,b.x))*Math.max(0,Math.min(s.y+s.dy,b.y+b.dy)-Math.max(s.y,b.y)),0);
  if(area+.0001<s.dx*s.dy)throw Error("Deck support must have full bottom contact / 托内支承件底部须完全贴合实际面板，不支持跨板缝架空");
 }
}
