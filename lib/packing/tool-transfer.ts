import {MAX_WORKSPACE_LINE_CARTONS,workspaceLineLimitWarning} from "./order-quantity-limit";
import type {OnePalletSpec} from "./one-pallet-handoff";
export const TOOL_TRANSFER_KEY = "cargofit_tool_transfer_v1";
export const TOOL_TRANSFER_CONSUMED_KEY = "cargofit_tool_transfer_consumed_v1";
export const TOOL_TRANSFER_TTL_MS = 30 * 60 * 1000; // 30 minutes

export type ToolTransfer = {
  version: 1;
  sourceTool: string;
  containerId: string;
  length: number;
  width: number;
  height: number;
  weight: number;
  quantity: number;
  sku?: string;
  name?: string;
  boxType?: string;
  onePallet?: OnePalletSpec;
  token?: string;
  createdAt?: number;
};

export type ToolTransferParseResult =
  | { ok: true; transfer: ToolTransfer }
  | { ok: false; reason: "missing" | "invalid" | "quantity_limit" | "expired" | "duplicate" | "source_mismatch"; message: string };

export function createTransferToken(): string {
  return `tr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Serializes a validated transfer payload into sessionStorage without rounding dimensions
 * and returns the canonical `/app?transfer=...&token=...` URL (CF-205).
 */
export function writeToolTransfer(
  payload: Omit<ToolTransfer, "version" | "token" | "createdAt">,
): { url: string; transfer: ToolTransfer; stored: boolean } {
  const token = createTransferToken();
  const transfer: ToolTransfer = {
    version: 1,
    sourceTool: payload.sourceTool,
    containerId: payload.containerId,
    length: payload.length,
    width: payload.width,
    height: payload.height,
    weight: payload.weight,
    quantity: payload.quantity,
    ...(payload.sku ? { sku: payload.sku.trim().slice(0, 64) } : {}),
    ...(payload.name ? { name: payload.name.trim().slice(0, 100) } : {}),
    ...(payload.boxType ? { boxType: payload.boxType.trim().slice(0, 32) } : {}),
    ...(payload.onePallet ? {onePallet: payload.onePallet} : {}),
    token,
    createdAt: Date.now(),
  };
  let stored = false;
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(TOOL_TRANSFER_KEY, JSON.stringify(transfer));
      stored = true;
    } catch {}
  }
  const params = new URLSearchParams({
    transfer: transfer.sourceTool,
    token,
  });
  return { url: `/app?${params.toString()}`, transfer, stored };
}

export function parseToolTransferDetailed(
  raw: string | null,
  sourceTool: string,
  expectedToken?: string | null,
  consumedTokens?: readonly string[],
  nowMs = Date.now(),
): ToolTransferParseResult {
  if (expectedToken && consumedTokens?.includes(expectedToken)) {
    return {
      ok: false,
      reason: "duplicate",
      message: "该导入令牌已使用过，为避免重复覆盖草稿已拦截。请返回工具重新发起导入。",
    };
  }
  if (!raw || raw.length > 2048) {
    return {
      ok: false,
      reason: "missing",
      message: "未找到有效的工具导入数据（可能已过期或被清空），请返回工具重新导入。",
    };
  }
  let item: Partial<ToolTransfer> | null = null;
  try {
    item = JSON.parse(raw) as Partial<ToolTransfer> | null;
  } catch {
    return {
      ok: false,
      reason: "invalid",
      message: "工具导入数据格式损坏，请返回工具重新导入。",
    };
  }
  if (!item || item.version !== 1 || typeof item.containerId !== "string") {
    return {
      ok: false,
      reason: "invalid",
      message: "工具导入协议版本或柜型字段无效。",
    };
  }
  if (item.sourceTool !== sourceTool) {
    return {
      ok: false,
      reason: "source_mismatch",
      message: "导入来源与当前令牌不匹配，请返回对应工具重新导入。",
    };
  }
  // A URL without a stamp may consume only an older, also unstamped
  // handoff. Do not let a stale tab consume its replacement. Omission
  // (undefined) is reserved for the standalone legacy parser below.
  if (expectedToken !== undefined && (item.token ?? null) !== expectedToken) {
    return {
      ok: false,
      reason: "duplicate",
      message: "导入令牌不匹配或已被新的导入覆盖，请返回工具重新发起导入。",
    };
  }
  if (typeof item.createdAt === "number" && Number.isFinite(item.createdAt) && nowMs - item.createdAt > TOOL_TRANSFER_TTL_MS) {
    return {
      ok: false,
      reason: "expired",
      message: "工具导入参数已超过 30 分钟有效期，请返回工具重新导入。",
    };
  }
  if (
    ![item.length, item.width, item.height, item.weight].every(
      (value) => typeof value === "number" && Number.isFinite(value) && value > 0,
    )
  ) {
    return {
      ok: false,
      reason: "invalid",
      message: "导入尺寸或毛重必须为正实数。",
    };
  }
  if (!Number.isSafeInteger(item.quantity) || item.quantity! <= 0) {
    return {
      ok: false,
      reason: "invalid",
      message: "导入箱数必须为正整数。",
    };
  }
  if (item.quantity! > MAX_WORKSPACE_LINE_CARTONS) {
    return {ok:false,reason:"quantity_limit",message:workspaceLineLimitWarning("zh")};
  }
  return { ok: true, transfer: item as ToolTransfer };
}

/** Backwards-compatible wrapper used by existing callers and tests. */
export function parseToolTransfer(raw: string | null, sourceTool: string): ToolTransfer | null {
  const res = parseToolTransferDetailed(raw, sourceTool);
  return res.ok ? res.transfer : null;
}
