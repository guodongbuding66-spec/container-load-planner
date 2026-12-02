export interface BatchMarkRow {
  rowNumber: number;
  variables: Record<string, string>;
}

export interface BatchMarkResult {
  headers: string[];
  rows: BatchMarkRow[];
  rendered: Array<{ rowNumber: number; text: string; sku: string }>;
  errors: Array<{ rowNumber: number; message: string }>;
  hasStructuralError?: boolean;
  inputBytes?: number;
  outputBytes?: number;
}

export interface BatchBoardElementLike {
  id: string;
  kind: string;
  value: string;
}

export interface BatchBoardLike {
  elements: BatchBoardElementLike[];
}

export interface BatchBindingError {
  rowNumber: number;
  face: string;
  layerId: string;
  layerKind: string;
  message: string;
}

export const BATCH_MARKS_MAX_BYTES = 5 * 1024 * 1024; // 5 MiB UTF-8 safety cap
export const BATCH_MARKS_MAX_ROWS = 10_000;
export const BATCH_MARKS_MAX_FIELD_BYTES = 64 * 1024; // 64 KiB per single field
export const BATCH_MARKS_MAX_TEMPLATE_BYTES = 64 * 1024; // 64 KiB per template
export const BATCH_MARKS_MAX_OUTPUT_BYTES = 32 * 1024 * 1024; // 32 MiB expanded text budget
export const BATCH_MARKS_MAX_EXPORT_BYTES = 64 * 1024 * 1024; // 64 MiB uncompressed SVG/HTML/ZIP export budget

/**
 * Exact zero-allocation UTF-8 byte length calculation matching TextEncoder / Buffer.byteLength
 * across ASCII, multi-byte CJK, 4-byte emoji surrogate pairs, and lone surrogates.
 */
export function utf8ByteLength(str: string): number {
  let bytes = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        i++;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

interface ParsedRecord {
  rowNumber: number;
  fields: string[];
  hasParseError: boolean;
}

type TemplateSegment =
  | { type: "literal"; value: string }
  | { type: "var"; key: string; defaultValue?: string };

function detectDelimiter(input: string): "," | "\t" {
  let inQuotes = false;
  let tabs = 0;
  let commas = 0;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '"') {
      if (inQuotes && input[i + 1] === '"') {
        i++;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (!inQuotes) {
      if (ch === "\n" || ch === "\r") break;
      if (ch === "\t") tabs++;
      else if (ch === ",") commas++;
    }
  }
  return tabs > commas ? "\t" : ",";
}

/**
 * Strict RFC 4180 CSV/TSV parser with explicit post-quote state machine.
 * - Strips UTF-8 BOM and normalizes CRLF/CR
 * - Preserves quoted commas, quoted multiline fields, escaped quotes (""), and leading zeros
 * - Rejects bare quotes inside unquoted fields (e.g. A,12"3)
 * - Rejects stray characters after a closing quote (e.g. A,"123"X)
 * - Rejects unclosed quoted fields
 */
function parseDelimitedRecords(
  rawText: string,
  delimiter: "," | "\t",
): { records: ParsedRecord[]; parseErrors: Array<{ rowNumber: number; message: string }> } {
  const text = rawText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const records: ParsedRecord[] = [];
  const parseErrors: Array<{ rowNumber: number; message: string }> = [];

  let field = "";
  let fields: string[] = [];
  let inQuotes = false;
  let afterClosingQuote = false;
  let fieldWasQuoted = false;
  let atFieldStart = true;
  let lineNumber = 1;
  let recordStartLine = 1;
  let rowHasParseError = false;
  let rowErrorReportedOnField = false;

  const pushRecord = () => {
    fields.push(fieldWasQuoted ? field : field.trim());
    const isBlankRow = fields.length === 1 && fields[0] === "" && !fieldWasQuoted && !rowHasParseError;
    if (!isBlankRow) {
      records.push({ rowNumber: recordStartLine, fields, hasParseError: rowHasParseError });
    }
    field = "";
    fields = [];
    fieldWasQuoted = false;
    afterClosingQuote = false;
    atFieldStart = true;
    rowHasParseError = false;
    rowErrorReportedOnField = false;
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
          afterClosingQuote = true;
        }
      } else {
        if (ch === "\n") lineNumber++;
        field += ch;
      }
      continue;
    }

    if (afterClosingQuote) {
      if (ch === delimiter) {
        fields.push(field);
        field = "";
        fieldWasQuoted = false;
        afterClosingQuote = false;
        atFieldStart = true;
        rowErrorReportedOnField = false;
        continue;
      }
      if (ch === "\n") {
        pushRecord();
        lineNumber++;
        recordStartLine = lineNumber;
        continue;
      }
      if ((ch === " " || ch === "\t") && ch !== delimiter) {
        // Optional trailing horizontal whitespace after closing quote before delimiter/EOL
        continue;
      }
      if (!rowErrorReportedOnField) {
        rowHasParseError = true;
        rowErrorReportedOnField = true;
        parseErrors.push({
          rowNumber: recordStartLine,
          message: `Invalid character "${ch}" after closing quote in column ${fields.length + 1}.`,
        });
      }
      continue;
    }

    if (atFieldStart && ch === '"') {
      if (fields.length === 0 && field === "") {
        recordStartLine = lineNumber;
      }
      inQuotes = true;
      fieldWasQuoted = true;
      atFieldStart = false;
      continue;
    }

    if (ch === delimiter) {
      if (fields.length === 0 && field === "" && !fieldWasQuoted) {
        recordStartLine = lineNumber;
      }
      fields.push(fieldWasQuoted ? field : field.trim());
      field = "";
      fieldWasQuoted = false;
      atFieldStart = true;
      rowErrorReportedOnField = false;
      continue;
    }

    if (ch === "\n") {
      pushRecord();
      lineNumber++;
      recordStartLine = lineNumber;
      continue;
    }

    if (atFieldStart && (ch === " " || ch === "\t") && ch !== delimiter) {
      // Allow leading spaces before an opening quote
      let look = i;
      while (look < text.length && text[look] === " ") look++;
      if (text[look] === '"') {
        i = look - 1;
        continue;
      }
    }

    if (ch === '"') {
      // Bare unescaped quote inside an unquoted field
      if (fields.length === 0 && field === "" && !fieldWasQuoted) {
        recordStartLine = lineNumber;
      }
      if (!rowErrorReportedOnField) {
        rowHasParseError = true;
        rowErrorReportedOnField = true;
        parseErrors.push({
          rowNumber: recordStartLine,
          message: `Unescaped quote in unquoted field in column ${fields.length + 1}.`,
        });
      }
      field += ch;
      atFieldStart = false;
      continue;
    }

    if (fields.length === 0 && field === "" && !fieldWasQuoted) {
      recordStartLine = lineNumber;
    }
    field += ch;
    atFieldStart = false;
  }

  if (inQuotes) {
    parseErrors.push({ rowNumber: recordStartLine, message: "Unclosed quoted field." });
  } else if (field !== "" || fields.length > 0 || fieldWasQuoted || rowHasParseError) {
    pushRecord();
  }

  return { records, parseErrors };
}

/**
 * Deterministic template tokenizer supporting:
 * - {{VAR}} and {{VAR|default}}
 * - Escaped literal braces: \{{ and \}}
 * - Strict rejection of empty tokens {{}}, empty keys {{|x}}, unclosed {{VAR, nested {{, and stray }}
 */
export function tokenizeBatchTemplate(template: string): {
  segments: TemplateSegment[];
  errors: string[];
} {
  const segments: TemplateSegment[] = [];
  const errors: string[] = [];
  let literalBuf = "";
  let i = 0;

  const flushLiteral = () => {
    if (literalBuf.length > 0) {
      segments.push({ type: "literal", value: literalBuf });
      literalBuf = "";
    }
  };

  while (i < template.length) {
    // Escaped literal braces: \{{ or \}}
    if (template[i] === "\\" && (template.startsWith("{{", i + 1) || template.startsWith("}}", i + 1))) {
      literalBuf += template.slice(i + 1, i + 3);
      i += 3;
      continue;
    }

    if (template.startsWith("{{", i)) {
      flushLiteral();
      const closeIdx = template.indexOf("}}", i + 2);
      const nestedOpenIdx = template.indexOf("{{", i + 2);
      if (closeIdx === -1 || (nestedOpenIdx !== -1 && nestedOpenIdx < closeIdx)) {
        errors.push(`Unterminated template token near position ${i + 1}.`);
        break;
      }
      const innerRaw = template.slice(i + 2, closeIdx);
      const trimmed = innerRaw.trim();
      if (!trimmed) {
        errors.push(`Empty template token "{{}}" at position ${i + 1}.`);
      } else {
        const pipeIdx = trimmed.indexOf("|");
        if (pipeIdx >= 0) {
          const key = trimmed.slice(0, pipeIdx).trim();
          const defaultValue = trimmed.slice(pipeIdx + 1);
          if (!key) {
            errors.push(`Empty variable name in template token "{{${trimmed}}}" at position ${i + 1}.`);
          } else {
            segments.push({ type: "var", key, defaultValue });
          }
        } else {
          segments.push({ type: "var", key: trimmed });
        }
      }
      i = closeIdx + 2;
      continue;
    }

    if (template.startsWith("}}", i)) {
      errors.push(`Unexpected closing template token "}}" at position ${i + 1}.`);
      i += 2;
      continue;
    }

    literalBuf += template[i];
    i++;
  }

  flushLiteral();
  return { segments, errors };
}

/**
 * Renders an arbitrary template string against a single BatchMarkRow using prototype-safe lookups.
 * Useful for binding variables across all 6 faces / multiple layers of a shipping mark board.
 */
export function renderBatchTemplateForRow(
  template: string,
  variables: Record<string, string>,
  headerLookup?: Map<string, string>,
): { text: string; errors: string[] } {
  const { segments, errors } = tokenizeBatchTemplate(template);
  if (errors.length > 0) {
    return { text: "", errors };
  }

  const lookup =
    headerLookup ??
    new Map<string, string>(Object.keys(variables).map((k) => [k.toUpperCase(), k]));

  const rowErrors: string[] = [];
  let out = "";
  for (const seg of segments) {
    if (seg.type === "literal") {
      out += seg.value;
      continue;
    }
    const canonical = lookup.get(seg.key.toUpperCase());
    const hasOwn =
      canonical !== undefined && Object.prototype.hasOwnProperty.call(variables, canonical);
    const val = hasOwn ? variables[canonical!] : undefined;
    if (typeof val === "string" && val !== "") {
      out += val;
    } else if (seg.defaultValue !== undefined) {
      out += seg.defaultValue;
    } else {
      rowErrors.push(`Missing required value for "{{${seg.key}}}".`);
    }
  }
  return { text: rowErrors.length === 0 ? out : "", errors: rowErrors };
}

const BINDABLE_LAYER_KINDS = new Set(["text", "qr", "barcode", "code"]);

/**
 * CF-150: Preflight validator for all target faces and every bindable layer (text, qr, barcode, code)
 * across all batch rows. Any invalid template syntax or unresolved/empty variable blocks Apply & Export
 * with exact rowNumber, face, layerId, and layerKind.
 */
export function validateBatchBoardsBinding(
  rows: BatchMarkRow[],
  headers: string[],
  boardsByFace: Record<string, BatchBoardLike | undefined>,
  targetFaces: string[],
  maxErrors = 50,
): BatchBindingError[] {
  const bindingErrors: BatchBindingError[] = [];
  if (rows.length === 0 || targetFaces.length === 0) return bindingErrors;

  const headerLookup = new Map<string, string>(headers.map((h) => [h.toUpperCase(), h]));

  for (const face of targetFaces) {
    const board = boardsByFace[face];
    if (!board || !Array.isArray(board.elements)) continue;

    for (const el of board.elements) {
      if (!BINDABLE_LAYER_KINDS.has(el.kind)) continue;
      if (typeof el.value !== "string") continue;
      if (!el.value.includes("{{") && !el.value.includes("}}")) continue;

      if (utf8ByteLength(el.value) > BATCH_MARKS_MAX_TEMPLATE_BYTES) {
        bindingErrors.push({
          rowNumber: 1,
          face,
          layerId: el.id,
          layerKind: el.kind,
          message: `Layer template exceeds ${Math.round(BATCH_MARKS_MAX_TEMPLATE_BYTES / 1024)} KiB UTF-8 limit.`,
        });
        if (bindingErrors.length >= maxErrors) return bindingErrors;
        continue;
      }

      const { segments, errors: tokErrors } = tokenizeBatchTemplate(el.value);
      if (tokErrors.length > 0) {
        for (const msg of tokErrors) {
          bindingErrors.push({
            rowNumber: 1,
            face,
            layerId: el.id,
            layerKind: el.kind,
            message: msg,
          });
          if (bindingErrors.length >= maxErrors) return bindingErrors;
        }
        continue;
      }

      // Check for unknown variables not in headers (without fallback default) once per layer
      const unknownKeys = new Set<string>();
      for (const seg of segments) {
        if (seg.type !== "var") continue;
        if (seg.defaultValue === undefined && !headerLookup.has(seg.key.toUpperCase())) {
          unknownKeys.add(seg.key);
        }
      }
      if (unknownKeys.size > 0) {
        for (const key of unknownKeys) {
          bindingErrors.push({
            rowNumber: rows[0]?.rowNumber ?? 1,
            face,
            layerId: el.id,
            layerKind: el.kind,
            message: `Unknown template variable "{{${key}}}" not present in headers [${headers.join(", ")}].`,
          });
          if (bindingErrors.length >= maxErrors) return bindingErrors;
        }
        continue;
      }

      // Validate per-row values for all required variables on this layer
      for (const row of rows) {
        for (const seg of segments) {
          if (seg.type !== "var") continue;
          const canonical = headerLookup.get(seg.key.toUpperCase());
          const hasOwn =
            canonical !== undefined &&
            Object.prototype.hasOwnProperty.call(row.variables, canonical);
          const val = hasOwn ? row.variables[canonical!] : undefined;
          if ((typeof val !== "string" || val === "") && seg.defaultValue === undefined) {
            bindingErrors.push({
              rowNumber: row.rowNumber,
              face,
              layerId: el.id,
              layerKind: el.kind,
              message: `Missing required value for "{{${seg.key}}}".`,
            });
            if (bindingErrors.length >= maxErrors) return bindingErrors;
          }
        }
      }
    }
  }

  return bindingErrors;
}

/**
 * Parses CSV/TSV batch shipping mark data with header row (e.g. SKU,PO,CARTON_NO,QTY,GW,ORIGIN)
 * and renders a template string containing {{VARIABLE}} (or {{VARIABLE|default}}) placeholders
 * with strict RFC 4180 parsing, UTF-8 byte-accurate size caps, prototype-safe variable maps,
 * template tokenization, output byte budget, and structural error gating.
 */
export function generateBatchMarks(csvText: string, template: string): BatchMarkResult {
  if (typeof csvText !== "string") {
    return {
      headers: [],
      rows: [],
      rendered: [],
      errors: [{ rowNumber: 1, message: "Batch input must be a string." }],
      hasStructuralError: true,
      inputBytes: 0,
      outputBytes: 0,
    };
  }

  // CF-147: Enforce true UTF-8 byte length (not JS UTF-16 string.length)
  const inputBytes = utf8ByteLength(csvText);
  if (inputBytes > BATCH_MARKS_MAX_BYTES) {
    return {
      headers: [],
      rows: [],
      rendered: [],
      errors: [
        {
          rowNumber: 1,
          message: `Batch input is ${inputBytes.toLocaleString()} UTF-8 bytes, exceeding the ${BATCH_MARKS_MAX_BYTES.toLocaleString()} byte (5 MiB) safety limit.`,
        },
      ],
      hasStructuralError: true,
      inputBytes,
      outputBytes: 0,
    };
  }

  if (typeof template !== "string") {
    return {
      headers: [],
      rows: [],
      rendered: [],
      errors: [{ rowNumber: 1, message: "Batch template must be a string." }],
      hasStructuralError: true,
      inputBytes,
      outputBytes: 0,
    };
  }

  const templateBytes = utf8ByteLength(template);
  if (templateBytes > BATCH_MARKS_MAX_TEMPLATE_BYTES) {
    return {
      headers: [],
      rows: [],
      rendered: [],
      errors: [
        {
          rowNumber: 1,
          message: `Batch template is ${templateBytes.toLocaleString()} UTF-8 bytes, exceeding the ${BATCH_MARKS_MAX_TEMPLATE_BYTES.toLocaleString()} byte (64 KiB) limit.`,
        },
      ],
      hasStructuralError: true,
      inputBytes,
      outputBytes: 0,
    };
  }

  const delimiter = detectDelimiter(csvText);
  const { records, parseErrors } = parseDelimitedRecords(csvText, delimiter);
  const errors: Array<{ rowNumber: number; message: string }> = [...parseErrors];

  if (records.length < 2) {
    errors.push({ rowNumber: 1, message: "Need a header row and at least one data row." });
    return { headers: [], rows: [], rendered: [], errors, hasStructuralError: true, inputBytes, outputBytes: 0 };
  }

  if (records.length - 1 > BATCH_MARKS_MAX_ROWS) {
    errors.push({
      rowNumber: 1,
      message: `Batch input has ${records.length - 1} data rows, exceeding maximum limit of ${BATCH_MARKS_MAX_ROWS} rows.`,
    });
    return { headers: [], rows: [], rendered: [], errors, hasStructuralError: true, inputBytes, outputBytes: 0 };
  }

  const headerRecord = records[0];
  const headers = headerRecord.fields.map((h) => h.trim());
  const headerLookup = new Map<string, string>();
  const seenUpper = new Set<string>();
  let hasStructuralError = headerRecord.hasParseError;

  for (const h of headers) {
    if (!h) {
      errors.push({ rowNumber: headerRecord.rowNumber, message: "Empty column header is not allowed." });
      hasStructuralError = true;
      continue;
    }
    if (utf8ByteLength(h) > BATCH_MARKS_MAX_FIELD_BYTES) {
      errors.push({
        rowNumber: headerRecord.rowNumber,
        message: `Column header exceeds ${BATCH_MARKS_MAX_FIELD_BYTES.toLocaleString()} UTF-8 byte limit.`,
      });
      hasStructuralError = true;
      continue;
    }
    const upper = h.toUpperCase();
    if (seenUpper.has(upper)) {
      errors.push({ rowNumber: headerRecord.rowNumber, message: `Duplicate column header: "${h}"` });
      hasStructuralError = true;
      continue;
    }
    seenUpper.add(upper);
    headerLookup.set(upper, h);
  }

  // Tokenize and validate template before rendering any rows
  const { segments, errors: templateErrors } = tokenizeBatchTemplate(template);
  for (const msg of templateErrors) {
    errors.push({ rowNumber: headerRecord.rowNumber, message: msg });
    hasStructuralError = true;
  }

  const unknownKeys = new Set<string>();
  for (const seg of segments) {
    if (seg.type !== "var") continue;
    if (seg.defaultValue === undefined && !headerLookup.has(seg.key.toUpperCase())) {
      unknownKeys.add(seg.key);
    }
  }
  for (const missingKey of unknownKeys) {
    errors.push({
      rowNumber: headerRecord.rowNumber,
      message: `Unknown template variable "{{${missingKey}}}" not present in headers [${headers.join(", ")}].`,
    });
    hasStructuralError = true;
  }

  // Structural header or template errors MUST block printable output across all entry points
  if (hasStructuralError) {
    return { headers, rows: [], rendered: [], errors, hasStructuralError: true, inputBytes, outputBytes: 0 };
  }

  const rows: BatchMarkRow[] = [];
  const rendered: Array<{ rowNumber: number; text: string; sku: string }> = [];
  let totalOutputBytes = 0;

  for (let i = 1; i < records.length; i++) {
    const rec = records[i];
    const rowNumber = rec.rowNumber;
    if (rec.hasParseError) {
      continue;
    }
    if (rec.fields.length !== headers.length) {
      errors.push({
        rowNumber,
        message: `Expected ${headers.length} columns, got ${rec.fields.length}.`,
      });
      continue;
    }

    // Per-field UTF-8 byte cap
    let fieldExceeded = false;
    for (let idx = 0; idx < rec.fields.length; idx++) {
      const fBytes = utf8ByteLength(rec.fields[idx] ?? "");
      if (fBytes > BATCH_MARKS_MAX_FIELD_BYTES) {
        errors.push({
          rowNumber,
          message: `Column "${headers[idx]}" is ${fBytes.toLocaleString()} UTF-8 bytes, exceeding the ${BATCH_MARKS_MAX_FIELD_BYTES.toLocaleString()} byte per-field limit.`,
        });
        fieldExceeded = true;
      }
    }
    if (fieldExceeded) {
      continue;
    }

    // Prototype-safe null-prototype object + Map so __proto__/constructor/toString work literally
    const variables: Record<string, string> = Object.create(null);
    const rowMap = new Map<string, string>();
    headers.forEach((h, idx) => {
      const value = rec.fields[idx] ?? "";
      Object.defineProperty(variables, h, {
        value,
        writable: true,
        enumerable: true,
        configurable: true,
      });
      rowMap.set(h, value);
    });

    let rowHasMissingValue = false;
    let out = "";
    for (const seg of segments) {
      if (seg.type === "literal") {
        out += seg.value;
        continue;
      }
      const canonical = headerLookup.get(seg.key.toUpperCase());
      const value = canonical !== undefined ? rowMap.get(canonical) : undefined;
      if (value !== undefined && value !== "") {
        out += value;
      } else if (seg.defaultValue !== undefined) {
        out += seg.defaultValue;
      } else {
        rowHasMissingValue = true;
        errors.push({ rowNumber, message: `Missing required value for "{{${seg.key}}}".` });
      }
    }

    const rowOutBytes = utf8ByteLength(out);
    if (totalOutputBytes + rowOutBytes > BATCH_MARKS_MAX_OUTPUT_BYTES) {
      errors.push({
        rowNumber,
        message: `Expanded batch output exceeds the ${BATCH_MARKS_MAX_OUTPUT_BYTES.toLocaleString()} byte (32 MiB) memory safety budget.`,
      });
      return {
        headers,
        rows: [],
        rendered: [],
        errors,
        hasStructuralError: true,
        inputBytes,
        outputBytes: totalOutputBytes + rowOutBytes,
      };
    }

    rows.push({ rowNumber, variables });
    if (!rowHasMissingValue) {
      totalOutputBytes += rowOutBytes;
      const skuHeader = headerLookup.get("SKU");
      const skuValue = skuHeader !== undefined ? rowMap.get(skuHeader) : undefined;
      rendered.push({
        rowNumber,
        text: out,
        sku: skuValue || `ROW-${rowNumber}`,
      });
    }
  }

  return {
    headers,
    rows,
    rendered,
    errors,
    hasStructuralError: false,
    inputBytes,
    outputBytes: totalOutputBytes,
  };
}
