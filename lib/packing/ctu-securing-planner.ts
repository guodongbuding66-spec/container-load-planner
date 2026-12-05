import { scanTransportGaps } from "./transport-gaps";
import type { PackingResult } from "./types";

export type TransportMode = "sea" | "road" | "rail";

export interface CtuSecuringInput {
  mode: TransportMode;
  /** Measured or assumed sliding friction coefficient (0.15..0.60). */
  frictionCoefficient?: number;
  frictionVerified?: boolean;
  lashingPointRatingKn?: number;
}

export interface SecuringMaterialItem {
  id: string;
  nameZh: string;
  nameEn: string;
  spec: string;
  quantity: number;
  unit: string;
  reasonZh: string;
}

export interface CtuSecuringPlan {
  mode: TransportMode;
  designAccelG: { longitudinal: number; transverse: number; verticalDown: number };
  frictionUsed: number;
  complianceStatus: "advisory-only-unverified" | "engineering-preliminary";
  complianceNoticeZh: string;
  slidingRisk: "low" | "medium" | "high";
  tippingRisk: "low" | "medium" | "high";
  requiredLongitudinalRestraintKn: number;
  requiredTransverseRestraintKn: number;
  materials: SecuringMaterialItem[];
}

const CTU_ACCEL_G: Record<TransportMode, { longitudinal: number; transverse: number; verticalDown: number }> = {
  sea: { longitudinal: 0.4, transverse: 0.8, verticalDown: 0.2 },
  road: { longitudinal: 0.8, transverse: 0.5, verticalDown: 0.0 },
  rail: { longitudinal: 1.0, transverse: 0.5, verticalDown: 0.0 },
};

/**
 * IMO / ILO / UNECE CTU Code auxiliary securing & dunnage planner (Direction 16).
 * Strictly advisory when friction/lashing-point field certificates are not supplied.
 */
export function buildCtuSecuringPlan(plan: PackingResult, input: CtuSecuringInput): CtuSecuringPlan {
  const g = 9.81;
  const accel = CTU_ACCEL_G[input.mode];
  const mu = Math.max(0.1, Math.min(0.65, input.frictionCoefficient ?? 0.3));
  const verified = Boolean(input.frictionVerified && input.lashingPointRatingKn && input.lashingPointRatingKn > 0);

  const cargoMassKg = plan.metrics.grossWeight;
  const normalForceKn = (cargoMassKg * g * (1 - accel.verticalDown)) / 1000;
  const frictionResistanceKn = normalForceKn * mu;
  const reqLongKn = Math.max(0, Number(((cargoMassKg * g * accel.longitudinal) / 1000 - frictionResistanceKn).toFixed(2)));
  const reqTransKn = Math.max(0, Number(((cargoMassKg * g * accel.transverse) / 1000 - frictionResistanceKn).toFixed(2)));

  const gaps = scanTransportGaps(plan.placements, plan.container, plan.clearance, { internalOnly: true });
  const maxGapMm = gaps.largestInternalMm;
  const maxZ = plan.placements.reduce((m, b) => Math.max(m, b.z + b.dz), 0);
  const maxX = plan.placements.reduce((m, b) => Math.max(m, b.x + b.dx), 0);
  const rearVoidMm = Math.max(0, plan.container.length - maxX);

  const slidingRisk: "low" | "medium" | "high" = reqLongKn > 25 || reqTransKn > 25 ? "high" : reqLongKn > 5 || reqTransKn > 5 ? "medium" : "low";
  const tippingRisk: "low" | "medium" | "high" = maxGapMm > 200 && maxZ > 1500 ? "high" : maxGapMm > 100 || maxZ > 2000 ? "medium" : "low";

  const strapLcKn = Math.min(20, input.lashingPointRatingKn ?? 10);
  const strapCount = Math.max(2, Math.ceil(Math.max(reqLongKn, reqTransKn) / Math.max(2, strapLcKn * 0.7)));
  const dunnageBagCount = maxGapMm >= 80 ? Math.max(2, Math.ceil(maxGapMm / 250) * 2) : 0;
  const antiSlipAreaM2 = Math.max(1, Math.ceil((plan.container.length * plan.container.width) / 1e6 * 0.35));
  const cornerProtectors = strapCount * 2;
  const cargoBars = rearVoidMm >= 120 ? 2 : 0;
  const timberBlocks = rearVoidMm >= 300 ? Math.max(2, Math.ceil(plan.container.width / 800)) : 0;
  const dividerSheets = Math.max(0, Math.floor(maxZ / 900) * Math.max(1, Math.floor(maxX / 2400)));

  const materials: SecuringMaterialItem[] = [
    { id: "lashing-straps", nameZh: "聚酯捆扎绑带 (Lashing Straps)", nameEn: "Lashing straps", spec: `LC ≥ ${strapLcKn} kN`, quantity: strapCount, unit: "条", reasonZh: `平衡纵向 ${reqLongKn} kN / 横向 ${reqTransKn} kN 惯性力` },
    ...(dunnageBagCount > 0 ? [{ id: "dunnage-bags", nameZh: "充气缓冲气袋 (Dunnage Bags)", nameEn: "Dunnage air bags", spec: maxGapMm > 300 ? "Level 3 重型气袋 (900×1800mm)" : "Level 1-2 标准气袋 (900×1200mm)", quantity: dunnageBagCount, unit: "个", reasonZh: `填充最大 ${Math.round(maxGapMm)} mm 货物间空隙防倒塌` }] : []),
    { id: "anti-slip-mats", nameZh: "高摩擦防滑垫 (Anti-slip Mats)", nameEn: "Anti-slip mats", spec: "μ ≥ 0.60 橡胶防滑垫", quantity: antiSlipAreaM2, unit: "m²", reasonZh: "提高底面摩擦系数，降低滑移所需绑带数量" },
    ...(cargoBars > 0 ? [{ id: "cargo-bars", nameZh: "尾门防跌落挡杆 (Cargo Bars)", nameEn: "Rear cargo bars", spec: "可调钢制支撑杆", quantity: cargoBars, unit: "根", reasonZh: `尾门余留 ${Math.round(rearVoidMm)} mm，防止开门时货物倾倒` }] : []),
    ...(timberBlocks > 0 ? [{ id: "timber-dunnage", nameZh: "底部止滑垫木 (Timber Blocking)", nameEn: "Timber dunnage", spec: "ISPM-15 热处理方木 100×100mm", quantity: timberBlocks, unit: "根", reasonZh: "底部物理顶撑锁死尾排货物" }] : []),
    { id: "edge-protectors", nameZh: "捆扎护角 (Edge Protectors)", nameEn: "Edge protectors", spec: "重型 PP/纸护角", quantity: cornerProtectors, unit: "个", reasonZh: "保护外箱棱角不被绑带勒损" },
    ...(dividerSheets > 0 ? [{ id: "divider-sheets", nameZh: "层间防滑隔板 (Divider Sheets)", nameEn: "Tier divider sheets", spec: "高强瓦楞/防滑纸板", quantity: dividerSheets, unit: "张", reasonZh: "分散上层压强并增强层间整体性" }] : []),
  ];

  return {
    mode: input.mode,
    designAccelG: accel,
    frictionUsed: mu,
    complianceStatus: verified ? "engineering-preliminary" : "advisory-only-unverified",
    complianceNoticeZh: verified
      ? "基于 CTU Code 设计加速度与已填报摩擦/系固参数完成工程初算，正式出运仍须现场验收签核。"
      : "未提供实测摩擦系数与集装箱系固点铭牌载荷，本结果仅作工程辅助参考与风险提示，不构成 CTU Code 全项合规证明。",
    slidingRisk,
    tippingRisk,
    requiredLongitudinalRestraintKn: reqLongKn,
    requiredTransverseRestraintKn: reqTransKn,
    materials,
  };
}
