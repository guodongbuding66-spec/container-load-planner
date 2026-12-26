/** Exact physical size batches, independent of playback order or owner ID. */
export function packagingRenderBatches<T extends {dx:number;dy:number;dz:number;visualSize?:readonly [number,number,number];unrotated?:readonly [number,number,number]}>(parts:readonly T[],reduced=false) {
  const groups=new Map<string,T[]>();
  for(const p of parts){
    const size=p.visualSize??[p.unrotated?.[0]??p.dx,p.dz,p.unrotated?.[1]??p.dy];
    if(size.some(n=>!Number.isFinite(n)||n<=0))continue;
    const key=reduced?"unit":size.join(":");
    const group=groups.get(key);
    if(group)group.push(p);else groups.set(key,[p]);
  }
  return groups;
}
