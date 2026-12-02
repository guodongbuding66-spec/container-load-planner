import { orientationAxes } from "./cargo-body";
import { palletParts } from "./floor-pallets";
import type { BodyBox } from "./cargo-body";
import type { OrientationCode, PlacedBox } from "./types";

/** Display-only decomposition. Preserve the solved envelope and signed rotation.
 * A prebuilt pallet supplies only a base height, not an engineered deck recipe;
 * the legacy illustrative palletParts layout is therefore retained. */
export function embeddedPalletGeometry(box: Pick<PlacedBox, keyof BodyBox | "orientation" | "orientationSigns">, baseHeight?: number, includeParts=true) {
  const envelope: BodyBox = {x:box.x,y:box.y,z:box.z,dx:box.dx,dy:box.dy,dz:box.dz};
  const dimensions = [box.dx,box.dy,box.dz];
  const origin = [box.x,box.y,box.z];
  const code = box.orientation as OrientationCode;
  if (!['LWH','LHW','WLH','WHL','HLW','HWL'].includes(code) || dimensions.some(n=>!Number.isFinite(n)||n<=0) || origin.some(n=>!Number.isFinite(n))) return {body:envelope,parts:[]};
  const axes = orientationAxes(code,box.orientationSigns);
  const local = ['L','W','H'].map(c=>dimensions[code.indexOf(c)]);
  const h = baseHeight??0;
  if (!Number.isFinite(h)||h<=0||h>=local[2]) return {body:envelope,parts:[]};
  const orient = (p:BodyBox):BodyBox => {
    const start=[p.x,p.y,p.z], size=[p.dx,p.dy,p.dz];
    const pos=axes.map((a,i)=>origin[i]+(a.negative?local[a.original]-start[a.original]-size[a.original]:start[a.original]));
    const dim=axes.map(a=>size[a.original]);
    return {x:pos[0],y:pos[1],z:pos[2],dx:dim[0],dy:dim[1],dz:dim[2]};
  };
  return {
    body:orient({x:0,y:0,z:h,dx:local[0],dy:local[1],dz:local[2]-h}),
    parts:includeParts?palletParts(local[0],local[1],h).map(p=>({...orient(p),kind:p.kind})):[],
  };
}
