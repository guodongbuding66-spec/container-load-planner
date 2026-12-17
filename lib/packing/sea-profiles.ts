import type { ContainerSpec } from "./types";

// Hapag-Lloyd equipment tables. OT height with roof bows in place.
// OOG uses the same physical body, with a separate planning limit.
const tops = [
  ["20ot", "20OT 开顶柜", 5895, 2350, 2340, 2338, 2280, 30050, 5338, 2230],
  ["40ot", "40OT 开顶柜", 12029, 2350, 2344, 2340, 2276, 28450, 11552, 2230],
  ["40oth", "40OTH 开顶高柜", 12029, 2352, 2649, 2352, 2570, 28250, 11552, 2192],
  ["20ht", "20HT 可拆硬顶柜", 5886, 2342, 2313, 2336, 2276, 27780, 5590, 2208],
  ["40ht", "40HT 可拆硬顶柜", 12020, 2342, 2313, 2336, 2276, 25780, 11724, 2208],
  ["40hth", "40HTH 可拆硬顶高柜", 12032, 2352, 2620, 2340, 2581, 27300, 11724, 2212],
] as const;
const racks = [
  ["20fr", "20FR 框架柜（双端墙）", 5638, 2194, 2233, 42100, 2438, 370],
  ["40fr", "40FR 高框架柜（双端墙）", 11652, 2245, 2265, 49100, 2347, 648],
] as const;
export const topProfiles = tops.map(([id,name,length,width,height,doorWidth,doorHeight,maxWeight,hatchLength,hatchWidth]) =>
  ({id,name,length,width,height,doorWidth,doorHeight,maxWeight,hatchLength,hatchWidth, hard:id.includes("ht")}));
export const rackProfiles = racks.map(([id,name,length,width,height,maxWeight,deckWidth,deckHeight]) =>
  ({id,name,length,width,height,maxWeight,deckWidth,deckHeight}));
export const SPECIAL_SEA_PRESETS: ContainerSpec[] = [
  ...topProfiles.map(({id,name,length,width,height,doorWidth,doorHeight,maxWeight}): ContainerSpec =>
    ({id,name,length,width,height,doorWidth,doorHeight,maxWeight,category:"container",loadingAccess:"rear",
      specificationNote:"Hapag-Lloyd · 按尾门进货，吊装需另核顶部开口。"})),
  ...rackProfiles.map(({id,name,length,width,height,maxWeight}): ContainerSpec =>
    ({id,name,length,width,height,maxWeight,doorWidth:width,doorHeight:height,category:"container",loadingAccess:"open",
      specificationNote:"Hapag-Lloyd · 按端柱间最小净宽规划，须另核系固与集中载荷。"})),
  ...topProfiles.filter(p=>p.id==="20ot" || p.id==="40ot").map(({id,hatchLength,hatchWidth,doorHeight,maxWeight}): ContainerSpec =>
    ({id:id+"-oog",name:id.toUpperCase()+" 超高吊装试算（OOG）",length:hatchLength,width:hatchWidth,height:4000,doorWidth:hatchWidth,doorHeight,maxWeight,
      category:"container",loadingAccess:"open",specificationNote:"4 m 仅为试算上限，另核顶口、超限许可和系固。"})),
];
export function topProfile(c:ContainerSpec) {
  return topProfiles.find(p=>p.id===c.id && c.length===p.length && c.width===p.width && c.height===p.height
    || p.id+"-oog"===c.id && c.length===p.hatchLength && c.width===p.hatchWidth);
}
export function rackProfile(c:ContainerSpec) {
  return rackProfiles.find(p=>p.id===c.id && c.length===p.length && c.width===p.width);
}
