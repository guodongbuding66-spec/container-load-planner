/** Exact physical size batches, independent of playback order or owner ID. */
export function packagingRenderBatches<T extends {dx:number;dy:number;dz:number}>(parts:readonly T[],reduced=false) {
  const groups=new Map<string,T[]>();
  for(const p of parts){
    const size=[p.dx,p.dz,p.dy];
    if(size.some(n=>!Number.isFinite(n)||n<=0))continue;
    const key=reduced?"unit":size.join(":");
    const group=groups.get(key);
    if(group)group.push(p);else groups.set(key,[p]);
  }
  return groups;
}
