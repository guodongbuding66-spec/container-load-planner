import type { PlacedBox } from "./types";

type Box=Pick<PlacedBox,"x"|"y"|"z"|"dx"|"dy"|"dz">;

export type RearDoorHeightProfile = {
  complete:boolean;
  /** A legacy diagnostic (without this revision) does not grant an allowance. */
  screenRevision?: typeof REAR_HEIGHT_SCREEN_REVISION;
  broadRelativeMm?:number;
  floorRelativeMm?:number;
  bands?:{z0:number;z1:number;cargoRearX:number;clearRearMm:number}[];
  /** Local end-facing distance from a box face to the rightmost real box at the same height. */
  largestRelativeRecessMm?:number;
  /** Maximum relative depth for one unbroken rectangle at least minSizeMm wide and tall. */
  largestContinuousRelativeRecessMm?:number;
  witness?:{y0:number;y1:number;z0:number;z1:number};
};

export const REAR_HEIGHT_SCREEN_REVISION="rear-height-screen-v2";
const EPS=0.0001;
const MAX_PROFILE_CELLS=150_000;
const MAX_PROFILE_OPERATIONS=1_200_000;

export function profileRearDoor(boxes:readonly Box[], doorPlaneX:number, minSizeMm:number, broadRatio=0.9):RearDoorHeightProfile {
  const incomplete={complete:false} satisfies RearDoorHeightProfile;
  if(!Number.isFinite(doorPlaneX)||!Number.isFinite(minSizeMm)||minSizeMm<=0||!Number.isFinite(broadRatio)||broadRatio<=0||broadRatio>1||
    boxes.some(box=>![box.x,box.y,box.z,box.dx,box.dy,box.dz].every(Number.isFinite)||box.dx<=0||box.dy<=0||box.dz<=0))return incomplete;
  if(!boxes.length)return {complete:true,screenRevision:REAR_HEIGHT_SCREEN_REVISION,bands:[],largestRelativeRecessMm:0,largestContinuousRelativeRecessMm:0,broadRelativeMm:0,floorRelativeMm:0};
  const levels=[...new Set(boxes.flatMap(b=>[b.z,b.z+b.dz]))].sort((a,b)=>a-b);
  const width=[...new Set(boxes.flatMap(b=>[b.y,b.y+b.dy]))].sort((a,b)=>a-b);
  const nz=levels.length-1,ny=width.length-1;
  if(nz*ny>MAX_PROFILE_CELLS)return incomplete;
  const yIndices=new Map(width.map((y,i)=>[y,i])),zIndices=new Map(levels.map((z,i)=>[z,i]));
  const rear=new Float64Array(ny*nz).fill(-Infinity);
  const owner=new Int32Array(ny*nz).fill(-1);
  const faceStats=boxes.map(()=>({area:0,depthAreas:new Map<number,number>(),floorDepth:0}));
  let operations=0;
  for(const [boxIndex,b] of boxes.entries()){
    const y0=yIndices.get(b.y)!,y1=yIndices.get(b.y+b.dy)!;
    const z0=zIndices.get(b.z)!,z1=zIndices.get(b.z+b.dz)!;
    operations+=(y1-y0)*(z1-z0);
    if(operations>MAX_PROFILE_OPERATIONS)return incomplete;
    for(let z=z0;z<z1;z++)for(let y=y0;y<y1;y++){
      const i=z*ny+y;
      if(b.x+b.dx>rear[i]){rear[i]=b.x+b.dx;owner[i]=boxIndex;}
    }
  }
  const bands:NonNullable<RearDoorHeightProfile["bands"]>=[];
  let largestRelativeRecessMm=0;
  for(let z=0;z<nz;z++){
    const offset=z*ny;
    let far=-Infinity;
    for(let y=0;y<ny;y++)far=Math.max(far,rear[offset+y]);
    if(Number.isFinite(far)){
      const z0=levels[z],z1=levels[z+1],last=bands.at(-1);
      if(last?.cargoRearX===far&&last.z1===z0)last.z1=z1;
      else bands.push({z0,z1,cargoRearX:far,clearRearMm:Math.max(0,doorPlaneX-far)});
    }
    for(let y=0;y<ny;y++){
      const i=offset+y;
      // An entirely empty cross-ray is not a rear-facing exposed carton.
      rear[i]=Number.isFinite(rear[i])?far-rear[i]:0;
      largestRelativeRecessMm=Math.max(largestRelativeRecessMm,rear[i]);
      if(owner[i]>=0){
        const o=faceStats[owner[i]];
        const area=(width[y+1]-width[y])*(levels[z+1]-levels[z]);
        o.area+=area;
        o.depthAreas.set(rear[i],(o.depthAreas.get(rear[i])??0)+area);
        if(levels[z]<=EPS&&boxes[owner[i]].z<=EPS)o.floorDepth=rear[i];
      }
    }
  }
  let broadRelativeMm=0,floorRelativeMm=0;
  for(const [i,b] of boxes.entries()){
    const area=b.dy*b.dz, f=faceStats[i];
    // A broad recess requires the stated depth over at least 90% of THIS
    // original face area; combining depths at different heights is a weighted
    // lower percentile, never the deepest strip. Full-face floor clearance
    // uses the first measured floor slab and requires the whole face visible.
    if(b.z<=EPS&&f.area>=area-EPS)floorRelativeMm=Math.max(floorRelativeMm,f.floorDepth);
    if(f.area<area*broadRatio-EPS)continue;
    let areaAtLeastThisDeep=0;
    for(const [depth,visibleArea] of [...f.depthAreas].sort((a,b)=>b[0]-a[0])){
      areaAtLeastThisDeep+=visibleArea;
      if(areaAtLeastThisDeep>=area*broadRatio-EPS){broadRelativeMm=Math.max(broadRelativeMm,depth);break;}
    }
  }
  let largestContinuousRelativeRecessMm=0;
  let witness:RearDoorHeightProfile["witness"];
  const column=new Float64Array(ny);
  // Nearest surfaces are constant on each exact face-coordinate cell. For any
  // witness a left/bottom edge can start at the first intersected cell's edge.
  // Larger rectangles cannot have a larger minimum depth, so scan the smallest
  // consecutive set of cells reaching minSizeMm in each dimension.
  for(let z0=0;z0<nz;z0++){
    if(levels[nz]-levels[z0]<minSizeMm-EPS)break;
    column.fill(Infinity);
    let z1=z0;
    while(z1<nz&&levels[z1]-levels[z0]<minSizeMm-EPS){
      operations+=ny;
      if(operations>MAX_PROFILE_OPERATIONS)return incomplete;
      const offset=z1*ny;
      for(let y=0;y<ny;y++)column[y]=Math.min(column[y],rear[offset+y]);
      z1++;
    }
    for(let y0=0;y0<ny;y0++){
      if(width[ny]-width[y0]<minSizeMm-EPS)break;
      if(column[y0]<=largestContinuousRelativeRecessMm)continue;
      let y1=y0,depth=Infinity;
      while(y1<ny&&width[y1]-width[y0]<minSizeMm-EPS&&depth>largestContinuousRelativeRecessMm){
        if(++operations>MAX_PROFILE_OPERATIONS)return incomplete;
        depth=Math.min(depth,column[y1++]);
      }
      if(depth<=largestContinuousRelativeRecessMm||width[y1]-width[y0]<minSizeMm-EPS)continue;
      largestContinuousRelativeRecessMm=depth;
      witness={y0:width[y0],y1:width[y1],z0:levels[z0],z1:levels[z1]};
    }
  }
  return {complete:true,screenRevision:REAR_HEIGHT_SCREEN_REVISION,bands,largestRelativeRecessMm,
    largestContinuousRelativeRecessMm,broadRelativeMm,floorRelativeMm,...(witness?{witness}:{})};
}
