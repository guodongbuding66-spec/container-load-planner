/** Estimate the worst-case RGBA8 bytes for three (or six signed) square carton face textures per
 * batch, with a complete mip chain. This excludes driver overhead, packaging,
 * decals and other scene resources; it is not a measurement of GPU memory. */
export function cartonTextureEstimateBytes(batches:number,edge:number,faces:3|6=3):number {
  if(!Number.isSafeInteger(batches)||batches<0||!Number.isFinite(edge)||edge<=0)return 0;
  return Math.ceil(batches*faces*edge*edge*4*4/3);
}
/** Keep a power-of-two face resolution, prioritize physical dimensions and all
 * label content over pixel density. 32px floor is explicitly soft-budget only. */
export function cartonTextureEdge(batches:number,reduced:boolean,faces:3|6=3):number {
  if(!Number.isSafeInteger(batches)||batches<1)return reduced?256:1024;
  const budget=(reduced?16:64)*1024*1024;
  let edge=reduced?256:1024;
  while(edge>32&&cartonTextureEstimateBytes(batches,edge,faces)>budget)edge/=2;
  return edge;
}
