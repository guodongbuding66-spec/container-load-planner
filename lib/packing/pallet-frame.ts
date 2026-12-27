import { inDeckFrame, physicalSize } from "./pose-frame";
import { palletQuarterTurns, rotateDeckRect } from "./deck-support";
import { quarterTurnOrientation } from "./cargo-body";
import type { PlacedBox, PlacedPallet } from "./types";

export function turn(box:PlacedBox,times:number){let b={...box};for(let i=0;i<times;i++)b={...b,dx:b.dy,dy:b.dx,...quarterTurnOrientation(b)};return b;}
/** Local X/Y follow the original pallet length/width; local Z=0 is the cargo deck surface. */
export function palletLocalBox(b:PlacedBox,p:PlacedPallet):PlacedBox {
  const times=palletQuarterTurns(p),local=inDeckFrame(b,p,true),[dx,dy]=physicalSize(p),r=rotateDeckRect(local,dx,dy,(4-times)%4),oriented=turn(local,(4-times)%4);
  return {...oriented,x:r.x,y:r.y};
}
export function palletWorldBox(b:PlacedBox,p:PlacedPallet):PlacedBox {
  const times=palletQuarterTurns(p),cross=p.orientation==="WLH",[dx,dy]=physicalSize(p),r=rotateDeckRect(b,cross?dy:dx,cross?dx:dy,times),oriented=turn(b,times);
  return inDeckFrame({...oriented,x:r.x,y:r.y,palletIds:[p.id]},p,false);
}
