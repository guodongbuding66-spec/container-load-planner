import { cartonMarkPlacement, cartonPhysicalMarkFace } from "./carton-mark-placement";
import { resolveMarkBoard, type MarkArtwork } from "./shipping-mark-artwork";
import type { BoundsBox } from "./inspection";
import type { PlacedBox } from "./types";

type ScreenRect = { x:number; y:number; width:number; height:number };

/** The top fallback camera looks down +H with screen-right +L and screen-down +W,
 * the same basis as the +Y material of BoxGeometry. Keep the full-face placement
 * and clip later, rather than recentering on a side-clipped box. No art on a cut face. */
export function topViewCartonMark(
  artwork:MarkArtwork,
  pose:Pick<PlacedBox,"orientation"|"orientationSigns">,
  body:BoundsBox,
  clipped:BoundsBox,
  full:ScreenRect,
) {
  if (Math.abs(body.z+body.dz-clipped.z-clipped.dz)>1e-6) return;
  const mapping=cartonPhysicalMarkFace(pose.orientation,pose.orientationSigns,2);
  if (!mapping) return;
  const board=resolveMarkBoard(artwork,mapping.face);
  if (!board?.elements.length) return;
  const placement=cartonMarkPlacement(body.dx,body.dy,full.width,full.height,board.width,board.height,mapping.rotation);
  if (!placement) return;
  const [a,b,c,d,x,y]=placement.matrix;
  return { board,face:mapping.face,width:placement.width,height:placement.height,matrix:[a,b,c,d,x+full.x,y+full.y] };
}
