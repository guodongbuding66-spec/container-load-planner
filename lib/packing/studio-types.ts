import type {ShapeFields} from "./cargo-shape";
import type { SnapSettings,SnapKind } from "./studio-geometry";
import type { PlacedBox, PlacedPallet } from "./types";

export type StudioItem = ((PlacedBox & {kind:"box"}) | (PlacedPallet & {kind:"pallet"})) & {staged:boolean;group?:string;yawDeg?:number;unrotated?:[number,number,number]};
export type StudioPoint = { x:number; y:number; z:number };
export type StudioView = "iso" | "xy" | "xz" | "yz";
export type StudioPreview = { ids:string[]; delta:StudioPoint; valid:boolean; target?:StudioPoint; anchor?:StudioPoint };
export type StudioViewportProps = {
  lock?:"x"|"y"|"z"|"all";
  stackOnFace?:boolean;
  shapes?:ReadonlyMap<string,ShapeFields>;
  capture?:{angle?:boolean;settings:SnapSettings;from?:StudioPoint;onPoint:(p:StudioPoint,kind:SnapKind)=>void};
  obstacles?:readonly PlacedBox[];
  items:StudioItem[];
  size:StudioPoint;
  selected:string[];
  view:StudioView;
  grid:number;
  resetKey:number;
  focusKey:number;
  onSelect:(id:string|null,additive:boolean)=>void;
  onDrag:(id:string,delta:StudioPoint,phase:"move"|"end"|"cancel",hit:StudioPoint)=>void;
  preview:StudioPreview|null;
  onPick?:(point:StudioPoint)=>void;
};
