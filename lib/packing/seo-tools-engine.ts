import { TRANSPORT_PRESETS } from "./transport-library";
import { payloadCapacity, payloadMass } from "./payload-capacity";
import { quickFloorRatio } from "./quick-pallet-layer";

export interface SeoToolDefinition {
  slug: string;
  titleZh: string;
  titleEn: string;
  shortDescZh: string;
  shortDescEn: string;
  seoTitleEn: string;
  seoDescriptionEn: string;
  category: "container" | "pallet" | "packaging" | "cost" | "compliance";
  iconName:
    | "box"
    | "layers"
    | "cube"
    | "scale"
    | "truck"
    | "sliders"
    | "percent"
    | "dollar"
    | "packages"
    | "tag"
    | "scissors"
    | "repeat";
}

export const GLOBAL_SEO_TOOLS: readonly SeoToolDefinition[] = [
  {
    slug: "container-load-calculator",
    titleZh: "集装箱装柜计算器",
    titleEn: "Container Load Calculator",
    shortDescZh: "快速测算 20GP / 40GP / 40HQ / 45HQ 最大装箱数与载重利用率",
    shortDescEn: "Estimate max cartons & payload utilization for 20GP, 40GP, 40HQ & 45HQ",
    seoTitleEn: "Free Container Load Calculator (20ft, 40ft, 40HQ) | CargoFit",
    seoDescriptionEn: "Calculate how many cartons fit in a 20GP, 40GP, 40HQ, or 45HQ shipping container with instant volume and payload checks.",
    category: "container",
    iconName: "box",
  },
  {
    slug: "pallet-stacking-calculator",
    titleZh: "托盘码垛计算器",
    titleEn: "Pallet Stacking Calculator",
    shortDescZh: "计算 EUR 1200×800 / US 1200×1000 标准托盘单层箱数与堆高",
    shortDescEn: "Compute cartons per layer, stack height & weight on EUR/US standard pallets",
    seoTitleEn: "Free Pallet Stacking & Ti-Hi Calculator | CargoFit",
    seoDescriptionEn: "Calculate optimal Ti-Hi pallet configurations for Euro (1200x800mm) and ISO/US (1200x1000mm) pallets.",
    category: "pallet",
    iconName: "layers",
  },
  {
    slug: "cbm-calculator",
    titleZh: "CBM 计算器",
    titleEn: "CBM Calculator",
    shortDescZh: "毫米/厘米/英寸一键换算海运 CBM、空运体积重与计费重",
    shortDescEn: "Convert mm/cm/in to sea CBM, air volumetric weight & chargeable weight",
    seoTitleEn: "Free CBM & Volumetric Weight Calculator | CargoFit",
    seoDescriptionEn: "Calculate Cubic Meters (CBM), cubic feet, and sea/air freight volumetric weight instantly.",
    category: "cost",
    iconName: "cube",
  },
  {
    slug: "vgm-weight-calculator",
    titleZh: "VGM 重量计算器",
    titleEn: "VGM Weight Calculator",
    shortDescZh: "按 SOLAS Method 2 估算货重、托盘、垫料和柜皮重之和，不替代正式 VGM 核定",
    shortDescEn: "Estimate container gross mass using SOLAS Method 2; not a certified VGM filing",
    seoTitleEn: "Free SOLAS VGM Weight Calculator | CargoFit",
    seoDescriptionEn: "Estimate container gross mass and compare it with the plate maximum gross mass. This is not a certified VGM filing.",
    category: "compliance",
    iconName: "scale",
  },
  {
    slug: "truck-axle-load-calculator",
    titleZh: "车辆载重计算器",
    titleEn: "Truck Axle Load Calculator",
    shortDescZh: "按两个承重点和货物重心估算前后轴组的静载",
    shortDescEn: "Estimate static front and rear axle group loads from wheelbase and cargo center",
    seoTitleEn: "Free Truck & Semi-Trailer Axle Load Calculator | CargoFit",
    seoDescriptionEn: "Estimate static loads on two axle groups; check applicable limits using the vehicle’s documented ratings.",
    category: "compliance",
    iconName: "truck",
  },
  {
    slug: "packaging-size-optimizer",
    titleZh: "包装尺寸优化器",
    titleEn: "Packaging Size Optimizer",
    shortDescZh: "微调外箱长宽高 ±20mm，测算装柜量跃升与年度海运费节省",
    shortDescEn: "Tune carton L/W/H by ±20mm to unlock higher container fit & annual freight savings",
    seoTitleEn: "Free Carton Packaging Size Optimizer | CargoFit",
    seoDescriptionEn: "Simulate carton dimension adjustments to maximize container utilization and cut ocean freight costs.",
    category: "packaging",
    iconName: "sliders",
  },
  {
    slug: "space-utilization-calculator",
    titleZh: "空间利用率计算器",
    titleEn: "Space Utilization Calculator",
    shortDescZh: "对比装载净容积与空隙浪费，识别柜型升级或拼箱临界点",
    shortDescEn: "Measure container space efficiency, wasted void CBM & container upgrade threshold",
    seoTitleEn: "Free Container Space Utilization Calculator | CargoFit",
    seoDescriptionEn: "Compute exact container volume utilization percentage and remaining free space.",
    category: "container",
    iconName: "percent",
  },
  {
    slug: "unit-freight-calculator",
    titleZh: "单套运费计算器",
    titleEn: "Unit Freight Calculator",
    shortDescZh: "将整柜海运费、港杂与本地费精准分摊到每套/每箱 FOB/CIF 成本",
    shortDescEn: "Allocate container ocean freight & port fees down to per-unit landed cost",
    seoTitleEn: "Free Per-Unit Ocean Freight Cost Calculator | CargoFit",
    seoDescriptionEn: "Calculate landed freight cost per carton or product set across container types.",
    category: "cost",
    iconName: "dollar",
  },
  {
    slug: "multi-carton-kit-calculator",
    titleZh: "多箱套装计算器",
    titleEn: "Multi-Carton Kit Calculator",
    shortDescZh: "录入 2～5 个箱型和订单套数，用装载算法估算可装完整套数",
    shortDescEn: "Estimate full kits loaded from 2–5 carton types and an order quantity",
    seoTitleEn: "Free Multi-Carton Kit Container Calculator | CargoFit",
    seoDescriptionEn: "Plan container loads for multi-box products like sheds, greenhouses, and furniture kits.",
    category: "packaging",
    iconName: "packages",
  },
  {
    slug: "shipping-mark-generator",
    titleZh: "唛头标签生成器",
    titleEn: "Shipping Mark Generator",
    shortDescZh: "设计六面唛头、生成条码与二维码，导出 SVG、PNG 或 JSON",
    shortDescEn: "Design six faces, generate barcodes and QR codes, and export SVG, PNG or JSON",
    seoTitleEn: "Free Export Carton Shipping Mark Generator | CargoFit",
    seoDescriptionEn: "Design printable carton marks with six independent artboards.",
    category: "packaging",
    iconName: "tag",
  },
  {
    slug: "carton-box-designer",
    titleZh: "纸箱设计工具",
    titleEn: "Carton Box Designer",
    shortDescZh: "选择四种盒型，调整尺寸、纸厚与条码，预览折叠并导出毫米刀模",
    shortDescEn: "Choose from four box styles, edit dimensions and barcodes, and export millimeter dielines",
    seoTitleEn: "Free FEFCO 0201 Corrugated Box Designer & BCT Calculator | CargoFit",
    seoDescriptionEn: "Design corrugated cartons with instant blank area, material cost, and McKee compression strength.",
    category: "packaging",
    iconName: "scissors",
  },
  {
    slug: "logistics-unit-converter",
    titleZh: "单位换算工具",
    titleEn: "Logistics Unit Converter",
    shortDescZh: "mm / cm / m / inch / ft、kg / lbs / MT、CBM / CFT 外贸全单位互转",
    shortDescEn: "Convert mm/cm/in/ft, kg/lbs/MT, and CBM/CFT for international trade",
    seoTitleEn: "Free Logistics & Freight Unit Converter (CBM, CFT, kg, lbs) | CargoFit",
    seoDescriptionEn: "Instant unit conversion for export logistics dimensions, weights, and volumes.",
    category: "cost",
    iconName: "repeat",
  },
];

export function getSeoToolBySlug(slug: string): SeoToolDefinition | undefined {
  return GLOBAL_SEO_TOOLS.find((t) => t.slug === slug);
}

export type QuickContainerId = "20GP" | "40GP" | "40HQ" | "45HQ";

export function quickContainer(containerId: QuickContainerId) {
  const container = TRANSPORT_PRESETS.find(preset => preset.id === containerId.toLowerCase());
  if (!container) throw new Error("Unknown container preset");
  return container;
}

export function computeQuickContainerLoad(
  cartonL: number,
  cartonW: number,
  cartonH: number,
  cartonWeightKg: number,
  containerId: QuickContainerId
) {
  const space = quickContainer(containerId);
  const { length, width, height, doorWidth, doorHeight, maxWeight } = space;
  const valid = [cartonL, cartonW, cartonH, cartonWeightKg].every(value => Number.isFinite(value) && value > 0);
  const verticalFits = valid && cartonH <= (doorHeight ?? height);
  const countGrid = (l: number, w: number) => verticalFits && w <= (doorWidth ?? width)
    ? quickFloorRatio(length, l) * quickFloorRatio(width, w) * quickFloorRatio(height, cartonH)
    : 0;
  const geomMax = Math.max(countGrid(cartonL, cartonW), countGrid(cartonW, cartonL));
  const weightMax = valid ? payloadCapacity(maxWeight, cartonWeightKg) : 0;
  const geometryCountExact = Number.isSafeInteger(geomMax);
  const maxCartons = Math.min(geomMax, weightMax);
  const usedCbm = maxCartons ? maxCartons * cartonL * cartonW * cartonH / 1e9 : 0;
  const contCbm = length * width * height / 1e9;
  const grossKg = maxCartons ? payloadMass([[cartonWeightKg, maxCartons]]) : 0;
  return { containerId, maxCartons, geomMax: geometryCountExact ? geomMax : null, weightMax, usedCbm, contCbm, utilPct: usedCbm / contCbm * 100,
    grossKg, weightUtilPct: grossKg / maxWeight * 100 };
}
