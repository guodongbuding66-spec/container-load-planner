import type { ProductInput } from "./types";

export type ByoAiProvider = "openai" | "gemini" | "anthropic" | "openai-compatible";

export interface ByoAiConfig {
  provider: ByoAiProvider;
  apiKey: string;
  model: string;
  baseUrl?: string;
}

export interface ImportedOrderRow {
  sku: string;
  name: string;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  weightKg: number;
  quantity: number | null;
  setCode?: string;
  unitsPerSet?: number;
  confidence: number;
  sourceLine?: string;
}

export interface ByoAiImportResult {
  source: "byo-ai" | "local-heuristic";
  rows: ImportedOrderRow[];
  products: ProductInput[];
  warnings: string[];
}

const DEFAULT_COLORS = [
  "#2f8592", "#c97a2b", "#4f7c4a", "#7c5fa8",
  "#c4515c", "#3e6ea8", "#a88332", "#478a7c",
];

function normalizeUnitToMm(val: number, unitHint?: string): number {
  const u = (unitHint ?? "mm").toLowerCase().trim();
  if (u === "cm") return Math.round(val * 10);
  if (u === "m") return Math.round(val * 1000);
  if (u === "in" || u === "inch" || u === "inches" || u === '"') return Math.round(val * 25.4);
  return Math.round(val);
}

export function parseOrderTextHeuristic(rawText: string): ImportedOrderRow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 5);

  const rows: ImportedOrderRow[] = [];
  const dimRe = /(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)\s*[xX×*]\s*(\d+(?:\.\d+)?)\s*(mm|cm|m|in|inch|")?/i;
  const weightRe = /(\d+(?:\.\d+)?)\s*(kg|kgs|lb|lbs|克|g)\b/i;
  const qtyRe = /(?:qty[:：\s]*|数量[:：\s]*|×\s*|x\s*)?(\d+)\s*(箱|件|ctns?|pcs?|boxes?|cartons?)/i;
  const qtyLabelRe = /(?:qty|quantity|数量|箱数)\s*[:：=]?\s*(\d+)/i;

  for (const line of lines) {
    const dimMatch = line.match(dimRe);
    if (!dimMatch) continue;

    const unit = dimMatch[4] || (Number(dimMatch[1]) < 150 && Number(dimMatch[2]) < 150 && Number(dimMatch[3]) < 150 ? "cm" : "mm");
    const lengthMm = normalizeUnitToMm(Number(dimMatch[1]), unit);
    const widthMm = normalizeUnitToMm(Number(dimMatch[2]), unit);
    const heightMm = normalizeUnitToMm(Number(dimMatch[3]), unit);
    if (lengthMm <= 0 || widthMm <= 0 || heightMm <= 0) continue;

    const restWithoutDim = line.replace(dimMatch[0], " ");
    const wMatch = restWithoutDim.match(weightRe);
    let weightKg = 10;
    if (wMatch) {
      const rawW = Number(wMatch[1]);
      const wu = wMatch[2].toLowerCase();
      weightKg = wu.startsWith("lb") ? Number((rawW * 0.453592).toFixed(2)) : wu === "g" || wu === "克" ? Number((rawW / 1000).toFixed(3)) : rawW;
    }

    const qMatch = restWithoutDim.match(qtyRe) || restWithoutDim.match(qtyLabelRe);
    const quantity = qMatch ? Number(qMatch[1]) : null;

    const prefix = line.slice(0, dimMatch.index ?? 0).replace(/[,，|;；\t]+$/g, "").trim();
    const tokens = prefix.split(/[\s,，|;；\t]+/).filter(Boolean);
    const sku = tokens[0] ? tokens[0].slice(0, 32) : `ITEM-${rows.length + 1}`;
    const name = tokens.length > 1 ? tokens.slice(1).join(" ").slice(0, 64) : sku;

    rows.push({
      sku,
      name,
      lengthMm,
      widthMm,
      heightMm,
      weightKg: Math.max(0.1, weightKg),
      quantity,
      confidence: wMatch ? 0.92 : 0.75,
      sourceLine: line,
    });
  }

  return rows;
}

export function importedRowsToProducts(rows: readonly ImportedOrderRow[]): ProductInput[] {
  return rows.map((row, idx) => ({
    id: `byo-${idx + 1}-${row.sku.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 16) || "sku"}`,
    sku: row.sku,
    name: row.name || row.sku,
    length: Math.max(1, Math.round(row.lengthMm)),
    width: Math.max(1, Math.round(row.widthMm)),
    height: Math.max(1, Math.round(row.heightMm)),
    weight: Math.max(0.1, Number(row.weightKg.toFixed(3))),
    quantity: row.quantity === null ? 0 : Math.max(0, Math.round(row.quantity)),
    ...(row.quantity === null ? { autoQuantity: true } : {}),
    ...(row.setCode ? { setCode: row.setCode, unitsPerSet: row.unitsPerSet ?? 1 } : {}),
    priority: 50,
    rotationPolicy: "upright",
    stackable: true,
    maxStackLayers: 0,
    color: DEFAULT_COLORS[idx % DEFAULT_COLORS.length],
  }));
}

export function buildByoAiExtractionPrompt(rawText: string): string {
  return [
    "Extract cargo carton rows from the text below and return ONLY a JSON array.",
    "Each object must have: sku (string), name (string), lengthMm (number), widthMm (number), heightMm (number), weightKg (number), quantity (integer or null if blank/auto-fill).",
    "Convert cm/m/in to mm and lb/g to kg.",
    "",
    rawText,
  ].join("\n");
}

export async function importOrderWithByoAi(
  rawText: string,
  config?: Partial<ByoAiConfig>,
  fetchImpl: typeof fetch = fetch,
): Promise<ByoAiImportResult> {
  const warnings: string[] = [];
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { source: "local-heuristic", rows: [], products: [], warnings: ["输入文本为空 / Input text is empty."] };
  }

  if (config?.apiKey && config.provider && config.model) {
    try {
      const prompt = buildByoAiExtractionPrompt(trimmed);
      let content = "";
      if (config.provider === "gemini") {
        const endpoint =
          config.baseUrl ??
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:generateContent?key=${encodeURIComponent(config.apiKey)}`;
        const res = await fetchImpl(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
        content = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      } else {
        const endpoint = config.baseUrl ?? "https://api.openai.com/v1/chat/completions";
        const res = await fetchImpl(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${config.apiKey}`,
          },
          body: JSON.stringify({
            model: config.model,
            temperature: 0,
            messages: [{ role: "user", content: prompt }],
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        content = data.choices?.[0]?.message?.content ?? "";
      }

      const jsonMatch = content.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]) as Array<Partial<ImportedOrderRow>>;
        const validRows: ImportedOrderRow[] = parsed
          .filter((r) => Number(r.lengthMm) > 0 && Number(r.widthMm) > 0 && Number(r.heightMm) > 0)
          .map((r, i) => ({
            sku: String(r.sku || `AI-${i + 1}`),
            name: String(r.name || r.sku || `AI-${i + 1}`),
            lengthMm: Number(r.lengthMm),
            widthMm: Number(r.widthMm),
            heightMm: Number(r.heightMm),
            weightKg: Math.max(0.1, Number(r.weightKg) || 10),
            quantity: r.quantity === null || r.quantity === undefined ? null : Math.max(0, Math.round(Number(r.quantity))),
            setCode: r.setCode ? String(r.setCode) : undefined,
            unitsPerSet: r.unitsPerSet ? Math.max(1, Math.round(Number(r.unitsPerSet))) : undefined,
            confidence: 0.96,
          }));
        if (validRows.length > 0) {
          return {
            source: "byo-ai",
            rows: validRows,
            products: importedRowsToProducts(validRows),
            warnings,
          };
        }
      }
      warnings.push("BYO-AI 返回结构不完整，已自动回退至本地规则解析。 / BYO-AI response was incomplete; fell back to local parser.");
    } catch (err) {
      warnings.push(`BYO-AI 请求失败（${err instanceof Error ? err.message : String(err)}），已自动回退至本地解析。`);
    }
  }

  const rows = parseOrderTextHeuristic(trimmed);
  if (rows.length === 0) {
    warnings.push("未能识别出有效的长×宽×高尺寸行，请检查格式（如 60x40x35cm 12kg 50箱）。");
  }
  return {
    source: "local-heuristic",
    rows,
    products: importedRowsToProducts(rows),
    warnings,
  };
}
