import {codeLayout,isCodeType,type CodeType} from "./code-generator";
import type {SHIPPING_MARK_SYMBOLS} from "./shipping-mark-symbols";

// Workspace import needs the valid ids, not 24 complete vector drawings.
// Keep the index exhaustive against the art assets at type-check time.
const symbolIds: Record<typeof SHIPPING_MARK_SYMBOLS[number]["id"],true> = {
  "2-person-lift": true,
  "british-standards-kite-mark": true,
  "ce": true,
  "caution": true,
  "contents-weight": true,
  "corrugated-recycles": true,
  "do-not-drop": true,
  "do-not-open-with-knife": true,
  "do-not-place-near-magnet": true,
  "do-not-stack": true,
  "do-not-use-forklift": true,
  "do-not-use-sack-truck": true,
  "esd-safe": true,
  "food-safe": true,
  "fragile": true,
  "handle-with-care": true,
  "keep-dry": true,
  "lift-hazard-heavy": true,
  "mobius-loop": true,
  "stacking-height-strength": true,
  "stacking-height": true,
  "this-way-up": true,
  "tidyman": true,
  "use-sack-truck": true,
};

export type MarkFace = "front" | "side" | "back" | "oppositeSide" | "top" | "bottom";
export type MarkKind = "text" | "image" | "qr" | "barcode" | "code" | "symbol" | "frame";
export type MarkElement = {
  id: string;
  kind: MarkKind;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  value: string;
  color: string;
  fontSize: number;
  bold: boolean;
  codeType?: CodeType;
  codeShowText?: boolean;
};
export type MarkBoard = { width: number; height: number; elements: MarkElement[] };
export type MarkArtwork = Record<"front" | "side", MarkBoard> & Partial<Record<Exclude<MarkFace,"front"|"side">,MarkBoard>>;

export const MARK_FACES = ["front", "side", "back", "oppositeSide", "top", "bottom"] as const;
export const MARK_PROJECT_LIMIT = 650_000;
/** Absence preserves old opposed-face inheritance. An explicit empty board overrides it. */
export function resolveMarkBoard(art:MarkArtwork|undefined,face:MarkFace):MarkBoard|undefined {
  if(!art)return;
  return art[face] ?? (face==="back"?art.front:face==="oppositeSide"?art.side:undefined);
}
export function markFaceDimensions(face:MarkFace,product:{length:number;width:number;height:number}) {
  return face==="top"||face==="bottom" ? {width:product.length,height:product.width} : {width:face==="front"||face==="back"?product.length:product.width,height:product.height};
}
export function hasMarkArtwork(art:MarkArtwork) {return MARK_FACES.some(f=>!!art[f]?.elements.length);}
export function markProjectText(art:MarkArtwork) {
  const text=JSON.stringify({format:MARK_FACES.slice(2).some(f=>art[f]!==undefined)?"cargofit-shipping-mark-v2":"cargofit-shipping-mark-v1",artwork:art});
  if(new TextEncoder().encode(text).length>MARK_PROJECT_LIMIT)throw Error("Shipping mark project exceeds the byte limit");
  return text;
}
export function parseMarkProject(text:string) {
  if(new TextEncoder().encode(text).length>MARK_PROJECT_LIMIT)throw Error("Shipping mark project exceeds the byte limit");
  const data=JSON.parse(text);
  if(!data||!["cargofit-shipping-mark-v1","cargofit-shipping-mark-v2"].includes(data.format))throw Error("Invalid shipping mark project");
  if(data.format==="cargofit-shipping-mark-v1"&&MARK_FACES.slice(2).some(f=>Object.hasOwn(data.artwork??{},f)))throw Error("Six-face artwork requires v2 format");
  return parseMarkArtwork(data.artwork);
}
export const MARK_KINDS = ["text", "image", "qr", "barcode", "code", "symbol", "frame"] as const;
export const MARK_MAX_ELEMENTS = 24;
export const MARK_SAFE_AREA = 4;
export const MARK_IMAGE_LIMIT = 120_000;

export function isMarkImage(image: unknown): image is string {
  return typeof image === "string" && image.length <= MARK_IMAGE_LIMIT &&
    /^data:image\/(?:png;base64,iVBORw0KGgo|jpeg;base64,\/9j\/|webp;base64,UklGR)[A-Za-z0-9+/]+={0,2}$/.test(image);
}

export function parseMarkArtwork(value: unknown): MarkArtwork {
  const fail = () => { throw new Error("唛头画板或图层无效 / Invalid shipping mark artboard or layer"); };
  if (!value || typeof value !== "object" || Array.isArray(value)) return fail();
  const art = value as MarkArtwork;
  const parseBoard = (board: MarkBoard): MarkBoard => {
    const within = (n: unknown, min: number, max: number) => typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
    if (!board || !within(board.width, 20, 2000) || !within(board.height, 20, 2000) ||
      !Array.isArray(board.elements) || board.elements.length > MARK_MAX_ELEMENTS) return fail();
    const ids = new Set<string>();
    const elements = board.elements.map(e => {
      if (!e || typeof e.id !== "string" || !/^[\w-]{1,60}$/.test(e.id) || ids.has(e.id) || !MARK_KINDS.includes(e.kind) ||
        !within(e.x, 0, 2000) || !within(e.y, 0, 2000) || !within(e.width, 1, 2000) || !within(e.height, 1, 2000) ||
        !within(e.angle, -180, 180) || typeof e.color !== "string" || !/^#[0-9a-f]{6}$/i.test(e.color) ||
        !within(e.fontSize, 1, 250) || typeof e.bold !== "boolean" || typeof e.value !== "string" ||
        (e.kind === "image" ? !isMarkImage(e.value) : e.value.length > (e.kind==="code"?2048:480)) ||
        (e.kind === "qr" && e.value.length > 160) || (e.kind==="barcode"&&!isCode39(e.value)) || (e.kind==="symbol"&&!Object.hasOwn(symbolIds,e.value))) return fail();
      ids.add(e.id);
      const {id, kind, x, y, width, height, angle, value, color, fontSize, bold} = e;
      if(kind==="code"){
        if(!isCodeType(e.codeType)||typeof e.codeShowText!=="boolean"||angle!==0)return fail();
        codeLayout({codeType:e.codeType,value,width,height,showText:e.codeShowText});
        return {id,kind,x,y,width,height,angle,value,color,fontSize,bold,codeType:e.codeType,codeShowText:e.codeShowText};
      }
      return {id, kind, x, y, width, height, angle, value, color, fontSize, bold};
    });
    if (elements.reduce((sum, e) => sum + (e.kind === "image" ? e.value.length : 0), 0) > MARK_IMAGE_LIMIT * 2) return fail();
    return {width: board.width, height: board.height, elements};
  };
  const parsed:MarkArtwork={front:parseBoard(art.front),side:parseBoard(art.side)};
  for(const face of MARK_FACES.slice(2))if(Object.hasOwn(art,face))parsed[face]=parseBoard(art[face]!);
  // Keep the original total image budget (two boards × two images at the limit).
  const imageBytes=MARK_FACES.reduce((sum,f)=>sum+(parsed[f]?.elements.reduce((n,e)=>n+(e.kind==="image"?e.value.length:0),0)??0),0);
  if(imageBytes>MARK_IMAGE_LIMIT*4)return fail();
  if(MARK_FACES.slice(2).some(f=>parsed[f]!==undefined))markProjectText(parsed);
  return parsed;
}

export function isCode39(value:string) {
  return /^[0-9A-Z. $/+%-]{0,32}$/.test(value);
}
