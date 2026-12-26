import * as bwip from "@bwip-js/generic";
type Raw={bbs:number[];bhs:number[];sbs:number[]}|{pixs:number[];pixx:number;pixy:number;height:number;width:number};
// The generic package's named `raw` is a rendering wrapper; its ESM default
// exposes the raw encoder used by BoxStudio. Upstream typings omit that default.
export const encoder=(bwip as unknown as {default:{raw:(options:Record<string,unknown>)=>Raw[]}}).default;
