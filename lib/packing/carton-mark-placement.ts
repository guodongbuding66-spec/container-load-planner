/** Three BoxGeometry material order: +X,-X,+Y,-Y,+Z,-Z. Canvas V points down. */
type SignedAxes = readonly [1|-1,1|-1,1|-1];
import type { MarkFace } from "./shipping-mark-artwork";
type LegacyMarkFace = "front"|"side";
export const CARTON_FACE_BASES = [
  {normal:0,horizontal:2,vertical:1,u:-1,v:-1},
  {normal:0,horizontal:2,vertical:1,u:1,v:-1},
  {normal:1,horizontal:0,vertical:2,u:1,v:1},
  {normal:1,horizontal:0,vertical:2,u:1,v:-1},
  {normal:2,horizontal:0,vertical:1,u:1,v:-1},
  {normal:2,horizontal:0,vertical:1,u:-1,v:-1},
] as const;
export type MarkQuarterTurn = 0|90|180|270;
/** Artwork is upright along original +H on each opposed front/side face.
 * Each face is viewed from outside, never mirrored. Opposite faces can require
 * different turns when the original height axis is horizontal. */
export function cartonMarkFace(orientation:string, signs:SignedAxes|undefined, index:number):{face:LegacyMarkFace|undefined;rotation:MarkQuarterTurn}|undefined {
  const basis=CARTON_FACE_BASES[index];
  if(!basis||!['LWH','LHW','WLH','WHL','HLW','HWL'].includes(orientation))return;
  const packingAxis=[0,2,1], normal=orientation[packingAxis[basis.normal]],height=orientation.indexOf('H');
  const face=normal==='W'?'front':normal==='L'?'side':undefined;
  if(!face)return {face,rotation:0};
  // The canonical odd permutation flips original L, never H.
  const up=signs?.[height]??1;
  if(packingAxis[basis.vertical]===height)return {face,rotation:up*basis.v<0?0:180};
  return {face,rotation:up*basis.u>0?90:270};
}
/** Original carton identity: +W front, -W back, +L side, -L oppositeSide,
 * +H top, -H bottom. Side artboards point up along +H; horizontal ones +W.
 * Three axes are packing L,H,W. Opposite materials use their own UV bases. */
export function cartonPhysicalMarkFace(orientation:string,signs:SignedAxes|undefined,index:number):{face:MarkFace;rotation:MarkQuarterTurn}|undefined {
  const basis=CARTON_FACE_BASES[index];
  if(!basis||!['LWH','LHW','WLH','WHL','HLW','HWL'].includes(orientation))return;
  const order=[...orientation].map(c=>"LWH".indexOf(c));
  const odd=((Number(order[0]>order[1])+Number(order[0]>order[2])+Number(order[1]>order[2]))%2)===1;
  const axisSign=(axis:number)=>signs?.[axis]??(odd&&orientation[axis]==="L"?-1:1);
  const packingAxis=[0,2,1];
  const normalAxis=packingAxis[basis.normal],normal=orientation[normalAxis];
  const positive=(index%2===0?1:-1)*axisSign(normalAxis)>0;
  const face:MarkFace=normal==="W"?(positive?"front":"back"):normal==="L"?(positive?"side":"oppositeSide"):(positive?"top":"bottom");
  const upAxis=orientation.indexOf(normal==="H"?"W":"H"),up=axisSign(upAxis);
  const rotation:MarkQuarterTurn=packingAxis[basis.vertical]===upAxis?(up*basis.v<0?0:180):(up*basis.u>0?90:270);
  return {face,rotation};
}
/** Calculate a centered physical-size rectangle, then a canvas affine matrix.
 * No gratuitous 2% shrink: exact-size boards fit; oversize boards fit uniformly.
 * Independent pixel densities preserve mm proportions on rounded/skinny textures. */
export function cartonMarkPlacement(faceWidth:number,faceHeight:number,pixelWidth:number,pixelHeight:number,markWidth:number,markHeight:number,rotation:MarkQuarterTurn){
  if([faceWidth,faceHeight,pixelWidth,pixelHeight,markWidth,markHeight].some(n=>!Number.isFinite(n)||n<=0)||![0,90,180,270].includes(rotation))return;
  const turned=rotation===90||rotation===270;
  const fit=Math.min(1,faceWidth/(turned?markHeight:markWidth),faceHeight/(turned?markWidth:markHeight));
  const x=pixelWidth/faceWidth,y=pixelHeight/faceHeight;
  const [c,s]=rotation===0?[1,0]:rotation===90?[0,1]:rotation===180?[-1,0]:[0,-1];
  return {width:markWidth*fit,height:markHeight*fit,fit,matrix:[c*x,s*y,-s*x,c*y,pixelWidth/2,pixelHeight/2] as [number,number,number,number,number,number]};
}
