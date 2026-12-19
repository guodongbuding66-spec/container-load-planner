export type NumericDraftOptions = {
  integer?: boolean;
  min?: number;
  max?: number;
  locale?: string;
};

export type NumericDraftResult =
  | { state: "empty" | "invalid" }
  | { state: "valid"; value: number };

const decimalSymbols = new Map<string,{decimal:string;minus:string;digits:Map<string,string>}>();
function symbolsFor(locale:string) {
  let symbols=decimalSymbols.get(locale);
  if(!symbols){
    const formatter=new Intl.NumberFormat(locale,{useGrouping:false});
    const parts=formatter.formatToParts(-1.1);
    symbols={decimal:parts.find(p=>p.type==="decimal")?.value??".",minus:parts.find(p=>p.type==="minusSign")?.value??"-",
      digits:new Map(Array.from({length:10},(_,n)=>[formatter.format(n),String(n)]))};
    // Arabic locale defaults can differ by runtime/region. Accept the
    // decimal keyboard's Arabic digits as well as the Latin alternatives.
    if(new Intl.Locale(locale).language==="ar"){
      symbols.decimal="٫";
      for(const digits of ["٠١٢٣٤٥٦٧٨٩","۰۱۲۳۴۵۶۷۸۹"])Array.from(digits,(ch,n)=>symbols!.digits.set(ch,String(n)));
    }
    decimalSymbols.set(locale,symbols);
  }
  return symbols;
}
export function normalizeNumericDraft(draft:string,locale?:string) {
  if(!locale)return draft.trim();
  const {decimal,minus,digits}=symbolsFor(locale);
  // Accept the UI language's ungrouped number and the existing ASCII syntax.
  // Group separators are never silently stripped.
  return Array.from(draft.trim().replace(/[\u061C\u200E\u200F]/g,""),ch=>digits.get(ch)??(ch===decimal?".":ch===minus?"-":ch)).join("");
}

export function parseNumericDraft(draft: string, options: NumericDraftOptions = {}): NumericDraftResult {
  const trimmed = normalizeNumericDraft(draft,options.locale);
  if (!trimmed) return { state: "empty" };

  // Signed offsets are valid only for controls that explicitly allow negatives.
  const signed = (options.min ?? 0) < 0;
  const pattern = options.integer
    ? (signed ? /^-?\d+$/ : /^\d+$/)
    : (signed ? /^-?(?:\d+(?:\.\d*)?|\.\d+)$/ : /^(?:\d+(?:\.\d*)?|\.\d+)$/);
  if (!pattern.test(trimmed)) return { state: "invalid" };

  const value = Number(trimmed);
  const min = options.min ?? 0;
  const max = options.max ?? Number.MAX_SAFE_INTEGER;
  if (!Number.isFinite(value) || value < min || value > max) return { state: "invalid" };
  return { state: "valid", value };
}

export function formatEditableNumber(value: number, precision: number | "full" = 4) {
  if (!Number.isFinite(value)) return "";
  if (precision === "full") {
    // Use the round-tripping decimal, not an implicit field-resolution limit.
    // Keep it editable by the decimal-only parser even when JS uses e notation.
    const s=String(value);
    if (!s.includes("e")) return s;
    const [mantissa, exponent] = s.replace(/^-/,"").split("e");
    const [whole, fraction=""] = mantissa.split(".");
    const digits=whole+fraction, index=whole.length+Number(exponent);
    return (value<0?"-":"") + (index<=0 ? "0."+"0".repeat(-index)+digits
      : index>=digits.length ? digits+"0".repeat(index-digits.length) : digits.slice(0,index)+"."+digits.slice(index));
  }
  const factor = 10 ** Math.max(0, precision);
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  return String(rounded);
}
