import {cargoShapeOf} from "./cargo-shape";
import {placedPackagingParts} from "./packaging";
import type {PlacedBox,PlacedPallet,ProductInput} from "./types";

const EPS=1e-6;
const NO_CONTACT="实测木板与该箱底没有接触，请换托盘、调整板缝或核对支承 / No contact with the measured deck; review board spacing, supports or pallet selection";
export const isMeasuredDeckContactIssue=(issue:string)=>issue.endsWith(`: ${NO_CONTACT}`);
export class ArchivedMeasuredDeckContactError extends Error {}
const issue=(b:PlacedBox)=>`${b.sku}: ${NO_CONTACT}`;
const deckTop=(p:PlacedPallet)=>p.z+p.dz;
const actualBoards=(p:PlacedPallet)=>placedPackagingParts(p).filter(a=>a.kind==="board"&&Math.abs(a.z+a.dz-deckTop(p))<=EPS);
const checksBox=(b:PlacedBox,products:ReadonlyMap<string,ProductInput>)=>{
 const item=products.get(b.productId);
 return !!item&&!item.solidModel&&cargoShapeOf(item)==="box"&&(!item.cargoType||item.cargoType==="carton")&&!b.supportOnly;
};
const contacts=(a:Pick<PlacedBox,"x"|"y"|"dx"|"dy">,b:PlacedBox)=>Math.min(a.x+a.dx,b.x+b.dx)-Math.max(a.x,b.x)>EPS&&Math.min(a.y+a.dy,b.y+b.dy)-Math.max(a.y,b.y)>EPS;

/** All actual measured decks are checked, including the original measurement fields.
 * Positive area is geometry, not a compression or forklift rating. */
export function measuredDeckViolations(p:PlacedPallet,boxes:readonly PlacedBox[],products:ReadonlyMap<string,ProductInput>){
 if(!p.packaging?.measurements)return [];
 const top=deckTop(p),parts=actualBoards(p);
 return boxes.filter(b=>checksBox(b,products)&&Math.abs(b.z-top)<=EPS&&!parts.some(a=>contacts(a,b))).map(issue);
}

/** A box may bridge base units in this legacy workflow. Reject only when
 * every candidate bearing surface is known and none has any area contact. */
export function measuredFloorDeckViolations(pallets:readonly PlacedPallet[],boxes:readonly PlacedBox[],products:ReadonlyMap<string,ProductInput>){
 if(!pallets.some(p=>p.packaging?.measurements))return [];
 const available=new Map(pallets.map(p=>[p.id,{top:deckTop(p),boards:p.packaging?.measurements?actualBoards(p):null}]));
 return boxes.filter(b=>{
  if(!checksBox(b,products)||!b.palletIds?.length)return false;
  const bases=b.palletIds.flatMap(id=>{const p=available.get(id);return p&&Math.abs(b.z-p.top)<=EPS?[p]:[];});
  return !!bases.length&&bases.every(p=>p.boards&&!p.boards.some(a=>contacts(a,b)));
 }).map(issue);
}
