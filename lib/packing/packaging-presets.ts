import type {PalletBaseModel} from "./pallet-base-library";
import { DEFAULT_PACKAGING, type PackagingSpec } from "./packaging";
import type { FloorPalletConfig, PalletBuildOptions } from "./types";

type BasePreset = {
  id: string;
  label: [string, string];
  base: PackagingSpec["base"];
  bottomDeck?: PackagingSpec["bottomDeck"];
  topDeck?: PackagingSpec["topDeck"];
  deckMaterial?: PackagingSpec["deckMaterial"];
  transverseDeck?:true;
  deckBoards: number;
  runners: number;
};

export const BASE_PRESETS: BasePreset[] = [
  {id:"nine-block",label:["九墩式 · 有底板","Nine-block · bottom boards"],base:"block",deckBoards:5,runners:3},
  {id:"block-open",label:["九墩式 · 无底板","Nine-block · open bottom"],base:"block",bottomDeck:"none",deckBoards:5,runners:3},
  {id:"stringer",label:["川字底板 · 三纵梁","Three-runner stringer base"],base:"stringer",deckBoards:7,runners:3},
  {id:"stringer-open",label:["三纵梁 · 无底板","Three stringers · open bottom"],base:"stringer",bottomDeck:"none",deckBoards:7,runners:3},
  {id:"skid-solid-2",label:["双纵梁 · 整面胶合板滑托","Two-runner plywood deck skid"],base:"stringer",bottomDeck:"none",topDeck:"solid",deckMaterial:"plywood",deckBoards:7,runners:2},
  {id:"skid-solid-3",label:["三纵梁 · 整面胶合板滑托","Three-runner plywood deck skid"],base:"stringer",bottomDeck:"none",topDeck:"solid",deckMaterial:"plywood",deckBoards:7,runners:3},
  {id:"skid-plank-2",label:["双纵梁 · 多木板滑托","Two-runner plank skid"],base:"stringer",bottomDeck:"none",deckMaterial:"wood",transverseDeck:true,deckBoards:7,runners:2},
  {id:"block-grid",label:["田字底板 · 九墩","Grid bottom · nine blocks"],base:"block",bottomDeck:"grid",deckBoards:5,runners:3},
  {id:"nine-foot-deck",label:["九脚式 · 整面顶板","Nine feet · full deck"],base:"block",bottomDeck:"none",topDeck:"solid",deckBoards:5,runners:3},
  {id:"solid",label:["实心底板","Solid platform"],base:"solid",deckBoards:5,runners:3},
  {id:"corner-feet",label:["四角脚 · 整面底板","Four corner feet · full deck"],base:"corner-feet",deckBoards:5,runners:3},
];

type EnclosurePreset = {
  id: string;
  label: [string, string];
  description: [string, string];
  enclosure: PackagingSpec["enclosure"];
  lid: boolean;
  railCount?: number;
  panelSegments?: number;
  frameBracing?: PackagingSpec["frameBracing"];
};

export const ENCLOSURE_PRESETS: EnclosurePreset[] = [
  {id:"open",label:["开放托盘","Open pallet"],description:["保留底座，四周开放","Base with open sides"],enclosure:"none",lid:false},
  {id:"panel",label:["封板木箱","Closed crate"],description:["四面板材，可独立设置盖板厚度","Solid walls with adjustable lid thickness"],enclosure:"panel",lid:true},
  {id:"collar",label:["双层围板箱","Two-tier collar crate"],description:["两层围板，可设置单层高度","Two collars with adjustable tier height"],enclosure:"panel",lid:false,panelSegments:2},
  {id:"slatted",label:["五道条板木箱","Five-rail slatted crate"],description:["四角立柱与均布条板","Corner posts with evenly spaced rails"],enclosure:"slatted",lid:true,railCount:5},
  {id:"frame",label:["双横档框架","Two-rail frame"],description:["四角立柱与上下围框，顶部开放","Corner posts and top and bottom rails"],enclosure:"frame",lid:false,railCount:2},
  {id:"frame-diagonal",label:["斜撑开放木框","Diagonal-braced open frame"],description:["上下围梁与四面单斜撑，保留开放顶部","Top/bottom rails and single diagonal braces; open top"],enclosure:"frame",lid:false,railCount:2,frameBracing:"diagonal"},
  {id:"slatted-cross",label:["交叉撑条板木箱","X-braced slatted crate"],description:["四面双层错位斜撑、条板和独立箱盖","Offset crossed braces, slats and a separate lid"],enclosure:"slatted",lid:true,railCount:5,frameBracing:"cross"},
  {id:"frame-cross-open",label:["交叉撑开放木框","Open X-braced frame"],description:["四面交叉木撑，顶部无盖","Cross bracing on four faces, without a lid"],enclosure:"frame",lid:false,railCount:2,frameBracing:"cross"},
  {id:"frame-three-diagonal",label:["三横档斜撑木框","Three-rail diagonal frame"],description:["中间一道横档，外层为斜撑","Middle rail and outer diagonal braces"],enclosure:"frame",lid:false,railCount:3,frameBracing:"diagonal"},
  {id:"collar-single",label:["单层开放围板","Single-tier open collar"],description:["单层四面围板，保留开口顶部","One tier of side boards, with an open top"],enclosure:"panel",lid:false,panelSegments:1},
  {id:"slatted-open",label:["开放式条板木框","Open slatted frame"],description:["四面条板，不加盖","Slatted sides with no separate lid"],enclosure:"slatted",lid:false,railCount:5},
  {id:"frame-three",label:["三横档框架","Three-rail frame"],description:["增加一道中部横档","Adds a middle rail"],enclosure:"frame",lid:false,railCount:3},
];

export function withBasePreset(config: FloorPalletConfig, preset: BasePreset): FloorPalletConfig {
  const {base,bottomDeck,topDeck,deckBoards,runners,deckMaterial,transverseDeck}=preset;
  return {...config,forkInterface:undefined,unitStacking:undefined,crateBearing:undefined,packaging:{...(config.packaging??DEFAULT_PACKAGING),base,bottomDeck,topDeck,deckBoards,runners,deckMaterial,transverseDeck,
    baseProfile:undefined,assembledBase:base==="block"||base==="stringer"?true:undefined,measurements:undefined}};
}

export function withEnclosurePreset(config: FloorPalletConfig, preset: EnclosurePreset): FloorPalletConfig {
  const {enclosure,lid,railCount,panelSegments,frameBracing}=preset;
  const spec=config.packaging??DEFAULT_PACKAGING;
  return {...config,maxCargoHeight:enclosure==="none"?config.maxCargoHeight:config.maxCargoHeight||1000,
    packaging:{...spec,enclosure,lid,railCount,panelSegments,frameBracing,railHeight:undefined}};
}

export const PALLET_ONLY_DEFAULT_HEIGHT = 1500;

/** Populate the independent pallet-only draft without imposing its limit on vehicle loading. */
export function palletOnlyDefaults(build: PalletBuildOptions): PalletBuildOptions {
  const withHeight=(config: FloorPalletConfig): FloorPalletConfig => config.maxCargoHeight?config:{...config,maxCargoHeight:PALLET_ONLY_DEFAULT_HEIGHT};
  return {...build,config:withHeight(build.config),...(build.additionalSpecs&&{additionalSpecs:build.additionalSpecs.map(spec=>({...spec,config:withHeight(spec.config)}))})};
}

/** Catalog geometry never carries an old fork, stacking or crate sign-off into another base. */
export function withCatalogPallet(config:FloorPalletConfig, model:PalletBaseModel):FloorPalletConfig {
 const [length,width,height]=model.size, previous=config.packaging??DEFAULT_PACKAGING;
 return {...config,presetId:model.id,name:model.label[1],length,width,height,
   weight:previous.enclosure==="none"&&model.tare!==undefined?model.tare:config.weight,
   forkInterface:undefined,unitStacking:undefined,crateBearing:undefined,
   packaging:{...previous,base:"block",baseProfile:model.id,assembledBase:true,
      material:model.material,color:model.id==="craemer-tc3"?"#a4afb1":model.material==="plastic"?"#375467":"#d4af7b",
      bottomDeck:undefined,topDeck:undefined,deckMaterial:undefined,transverseDeck:undefined,measurements:undefined,deckSupports:undefined}
 };
}
