export const MAX_CSV_ROWS = 10_000;
export const MAX_CSV_BYTES = 5 * 1024 * 1024;

/** Validate ZIP directory sizes before ExcelJS inflates any entry. */
export function validateSpreadsheetZip(buffer: ArrayBuffer) {
  if (buffer.byteLength > MAX_CSV_BYTES) throw new Error("Excel 文件不能超过 5 MB。");
  const view = new DataView(buffer); let end = -1;
  for (let p = buffer.byteLength - 22; p >= Math.max(0, buffer.byteLength - 65557); p--) if (view.getUint32(p, true) === 0x06054b50 && p + 22 + view.getUint16(p + 20, true) === buffer.byteLength) { end = p; break; }
  if (end < 0) throw new Error("Excel 文件不是完整的 XLSX 文件。");
  const count = view.getUint16(end + 10, true), size = view.getUint32(end + 12, true), offset = view.getUint32(end + 16, true);
  if (view.getUint16(end + 4, true) || view.getUint16(end + 6, true) || view.getUint16(end + 8, true) !== count || count > 500 || offset + size > end || offset === 0xffffffff) throw new Error("不支持分卷、ZIP64 或过多条目的 Excel 文件。");
  let cursor = offset, total = 0;
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > end || view.getUint32(cursor, true) !== 0x02014b50) throw new Error("Excel 压缩目录损坏。");
    const flags = view.getUint16(cursor + 8, true), method = view.getUint16(cursor + 10, true), expanded = view.getUint32(cursor + 24, true);
    total += expanded;
    if (flags & 1 || ![0, 8].includes(method) || expanded > 16 * 1024 * 1024 || total > 64 * 1024 * 1024) throw new Error("Excel 文件加密或解压后过大，请使用精简清单。");
    cursor += 46 + view.getUint16(cursor + 28, true) + view.getUint16(cursor + 30, true) + view.getUint16(cursor + 32, true);
    if (cursor > offset + size) throw new Error("Excel 压缩目录越界。");
  }
}
