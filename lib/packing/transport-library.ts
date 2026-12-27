import { availablePackingVolume } from "./site-exclusions";
import { ULD_PRESETS } from "./uld-profile";
import { SPECIAL_SEA_PRESETS } from "./sea-profiles";
import type { ContainerSpec } from "./types";
import { CONTAINER_PRESETS } from "./presets";

export const REFERENCE_SPEC_NOTE = "参考规格；请按设备铭牌、实测净空和现场门洞核对后使用。";
const spec = (
  id: string,
  name: string,
  category: ContainerSpec["category"],
  length: number,
  width: number,
  height: number,
  maxWeight: number,
  loadingAccess: ContainerSpec["loadingAccess"] = "rear",
  baseHeight?: number,
  exclusions?: ContainerSpec["exclusions"],
  note?: string,
): ContainerSpec => ({
  id,
  name,
  category,
  length,
  width,
  height,
  doorWidth: width,
  doorHeight: height,
  maxWeight,
  loadingAccess,
  baseHeight,
  exclusions,
  specificationNote: note ?? REFERENCE_SPEC_NOTE,
});

export const TRANSPORT_PRESETS: ContainerSpec[] = [
  ...CONTAINER_PRESETS.map((v) => ({ ...v, category: "container" as const })),
  { ...spec("45hq", "45HQ 高柜", "container", 13556, 2352, 2700, 27700), doorWidth: 2340, doorHeight: 2597 },
  // Refrigerated containers with genuine front evaporator bulkhead & top red-load-line airflow exclusions
  spec(
    "20rf",
    "20RF 冷藏柜（含冷机与回风红线）",
    "container",
    5460,
    2290,
    2270,
    27000,
    "rear",
    undefined,
    [
      { id: "rf20-evap", name: "前壁冷机回风通道", kind: "reserved", x: 0, y: 0, z: 0, dx: 120, dy: 2290, dz: 2270 },
      { id: "rf20-redline", name: "顶部冷气循环红线（130mm）", kind: "reserved", x: 120, y: 0, z: 2140, dx: 5340, dy: 2290, dz: 130 },
    ],
    "已内置前壁 120mm 冷机回风通道与顶部 130mm 通风红线障碍区；请按实测铭牌复核。",
  ),
  spec(
    "40rh",
    "40RH 冷藏高柜（含冷机与回风红线）",
    "container",
    11580,
    2290,
    2560,
    29000,
    "rear",
    undefined,
    [
      { id: "rh40-evap", name: "前壁冷机回风通道", kind: "reserved", x: 0, y: 0, z: 0, dx: 150, dy: 2290, dz: 2560 },
      { id: "rh40-redline", name: "顶部冷气循环红线（130mm）", kind: "reserved", x: 150, y: 0, z: 2430, dx: 11430, dy: 2290, dz: 130 },
    ],
    "已内置前壁 150mm 冷机回风通道与顶部 130mm 通风红线障碍区；请按实测铭牌复核。",
  ),
  spec(
    "45rh",
    "45RH 冷藏高柜（含冷机与回风红线）",
    "container",
    13280,
    2440,
    2580,
    28000,
    "rear",
    undefined,
    [
      { id: "rh45-evap", name: "前壁冷机回风通道", kind: "reserved", x: 0, y: 0, z: 0, dx: 150, dy: 2440, dz: 2580 },
      { id: "rh45-redline", name: "顶部冷气循环红线（130mm）", kind: "reserved", x: 150, y: 0, z: 2450, dx: 13130, dy: 2440, dz: 130 },
    ],
    "已内置前壁 150mm 冷机回风通道与顶部 130mm 通风红线障碍区；请按实测铭牌复核。",
  ),
  ...SPECIAL_SEA_PRESETS,
  spec("truck-van", "小型厢式货车", "truck", 2500, 1300, 1200, 1000),
  spec("truck-3", "3 米货车", "truck", 3000, 1500, 1500, 1500),
  spec("truck-4.2", "4.2 米货车", "truck", 4200, 2300, 2300, 5000),
  spec("truck-5.2", "5.2 米货车", "truck", 5200, 2300, 2300, 8000),
  spec("truck-6.8", "6.8 米货车", "truck", 6800, 2400, 2400, 10000),
  spec("truck-7.6", "7.6 米货车", "truck", 7600, 2400, 2500, 12000),
  spec("truck-9.6", "9.6 米货车", "truck", 9600, 2450, 2500, 18000),
  spec("truck-13", "13 米半挂车", "truck", 13000, 2500, 2500, 30000),
  spec("truck-17.5", "17.5 米平板车", "truck", 17500, 2500, 2500, 30000, "open"),
  // Step-Deck / Gooseneck trailer with genuine front upper-deck step exclusion zone
  spec(
    "truck-step-deck-13.6",
    "13.6 米阶梯式高低板挂车 (Step-Deck)",
    "truck",
    13600,
    2500,
    3000,
    26000,
    "open",
    undefined,
    [{ id: "step-gooseneck", name: "前端鹅颈阶梯不可占高台（3800×450mm）", kind: "obstacle", x: 0, y: 0, z: 0, dx: 3800, dy: 2500, dz: 450 }],
    "已内置前端 3800mm × 450mm 鹅颈阶梯障碍区，前段净高 2550mm，后段低板净高 3000mm。",
  ),
  spec("us-53-dryvan", "北美 53 尺厢式挂车 (US 53' Dry Van)", "truck", 16002, 2489, 2743, 20400),
  spec("eu-13.6-mega", "欧洲 13.6 米高容挂车 (EU Mega Trailer)", "truck", 13600, 2480, 3000, 24000),
  // Warehouse Roll Cage
  spec("roll-cage-std", "标准仓储物流笼车 (Roll Cage 800×700)", "pallet", 800, 700, 1650, 500, "open", 150, undefined, "仓库内周转及商超配送笼车；请核对网框承重与脚轮限载。"),
  ...ULD_PRESETS,
  // Rail Freight Boxcar (Specialized Rail Module)
  spec(
    "rail-boxcar-60",
    "铁路货运棚车 (P70 / 60ft Boxcar 专业模块)",
    "container",
    15490,
    2800,
    2820,
    60000,
    "rear",
    undefined,
    [
      { id: "rail-door-pillar-l", name: "中门防撞立柱预留（左侧）", kind: "reserved", x: 7450, y: 0, z: 0, dx: 590, dy: 80, dz: 2820 },
      { id: "rail-door-pillar-r", name: "中门防撞立柱预留（右侧）", kind: "reserved", x: 7450, y: 2720, z: 0, dx: 590, dy: 80, dz: 2820 },
    ],
    "后期专业铁路模块参考：内置中门侧壁防撞立柱禁区与 60 吨重载限值，须按国铁/欧铁限界及偏载规范复核。",
  ),
  // Bulk / Breakbulk Vessel Hold (Specialized Breakbulk Module)
  spec(
    "bulk-cargo-hold",
    "散杂货船舱 (Breakbulk Hold 专业模块)",
    "container",
    18000,
    12000,
    8500,
    180000,
    "open",
    undefined,
    [
      { id: "hold-hopper-l", name: "左舷边舱斜坡禁区", kind: "obstacle", x: 0, y: 0, z: 0, dx: 18000, dy: 1200, dz: 1400 },
      { id: "hold-hopper-r", name: "右舷边舱斜坡禁区", kind: "obstacle", x: 0, y: 10800, z: 0, dx: 18000, dy: 1200, dz: 1400 },
    ],
    "后期专业散杂货模块参考：内置左右舷边舱斜坡障碍区与顶部吊装口，仅作件杂货配载初算。",
  ),
  ...([
    ["eur1", "EUR 1", 1200, 800],
    ["eur2", "EUR 2", 1200, 1000],
    ["gma", "GMA", 1219, 1016],
    ["asia", "亚洲托盘", 1100, 1100],
    ["iso", "ISO 托盘", 1067, 1067],
    ["au", "澳洲托盘", 1165, 1165],
    ["square", "方形托盘", 1200, 1200],
    ["half", "半托盘", 800, 600],
  ] as const).map(([id, name, l, w]) => spec(`pallet-${id}`, name, "pallet", l, w, id === "half" ? 1200 : 1800, 1500, "open", 144)),
  ...([
    ["pag", "PAG 88 × 125", 3175, 2235],
    ["pmc", "PMC 96 × 125", 3175, 2438],
    ["pla", "PLA 60.4 × 125", 3175, 1534],
    ["88-108", "ULD 88 × 108", 2743, 2235],
    ["60-96", "ULD 60.4 × 96", 2438, 1534],
    ["47-60", "ULD 47 × 60.4", 1534, 1194],
  ] as const).map(([id, name, l, w]) => spec(`pallet-${id}`, name, "pallet", l, w, 1600, 3000, "open", 25)),
];

/** Return only canonical preset labels. A custom zone may have the same
 * caption as a preset and must not be translated based on text alone. */
export function presetZoneName(id: string): string | undefined {
  const contour = /^uld-contour-([lr])([0-5])$/.exec(id);
  if (contour) return (contour[1] === "l" ? "左" : "右") + "切角预留 " + (Number(contour[2]) + 1);
  for (const preset of TRANSPORT_PRESETS) {
    const zone = preset.exclusions?.find(z => z.id === id);
    if (zone) return zone.name;
  }
  return undefined;
}

// Draft dimensions may temporarily put an existing zone outside the space.
// Leave the estimate unavailable while the editor reports the validation error.
export function previewCapacity(space:ContainerSpec) {
  try { return availablePackingVolume(space,0)/1e9; } catch { return null; }
}
