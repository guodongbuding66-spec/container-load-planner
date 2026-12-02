export const TOOL_TRANSFER_KEY = "cargofit_tool_transfer_v1";

export type ToolTransfer = {
  version: 1;
  sourceTool: string;
  containerId: string;
  length: number;
  width: number;
  height: number;
  weight: number;
  quantity: number;
};

export function parseToolTransfer(raw: string | null, sourceTool: string): ToolTransfer | null {
  if (!raw || raw.length > 500) return null;
  const item = JSON.parse(raw) as Partial<ToolTransfer> | null;
  if (!item || item.version !== 1 || item.sourceTool !== sourceTool || typeof item.containerId !== "string") return null;
  if (![item.length, item.width, item.height, item.weight].every(value => typeof value === "number" && Number.isFinite(value) && value > 0)) return null;
  if (!Number.isSafeInteger(item.quantity) || item.quantity! <= 0) return null;
  return item as ToolTransfer;
}
