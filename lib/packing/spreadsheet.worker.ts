import { readBusinessWorkbook } from "./business-manifest";
import { parseSpreadsheet } from "./spreadsheet";
self.onmessage = async (event: MessageEvent<{ buffer: ArrayBuffer; colors: string[] }>) => {
  try { self.postMessage({ products: await parseSpreadsheet(event.data.buffer, event.data.colors) }); }
  catch (e) {
    // A business packing list is a separate order. Never coerce it to loose cartons.
    try {
      const sheets=await readBusinessWorkbook(event.data.buffer);
      if(sheets.some(s=>s.rows.length&&!s.error)){self.postMessage({sheets});return;}
    } catch { /* retain the validator's original field error */ }
    self.postMessage({ error: e instanceof Error ? e.message : "Excel 读取失败。" });
  }
};
