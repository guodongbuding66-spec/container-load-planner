export interface CrewSlicePayload {
  v: 1;
  c: string;
  L: number;
  W: number;
  H: number;
  tot: number;
  wt: number;
  vol: number;
  draft?: boolean;
  compacted?: boolean;
  slices: Array<{
    idx: number;
    xFrom: number;
    xTo: number;
    items: Array<{ sku: string; qty: number; dx: number; dy: number; dz: number; col: string }>;
  }>;
}

/** Shared strict validation for URL tokens and KV payloads; rejects corrupt or out-of-bounds instructions. */
export function isCrewPayload(value: unknown): value is CrewSlicePayload {
  const record = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === "object" && !Array.isArray(v));
  const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
  const positive = (v: unknown): v is number => finite(v) && v > 0;
  const integer = (v: unknown): v is number => finite(v) && Number.isSafeInteger(v);
  if (
    !record(value) ||
    value.v !== 1 ||
    typeof value.c !== "string" ||
    !value.c.trim() ||
    !positive(value.L) ||
    !positive(value.W) ||
    !positive(value.H) ||
    value.L > 50_000 ||
    value.W > 25_000 ||
    value.H > 20_000 ||
    !integer(value.tot) ||
    !finite(value.wt) ||
    !finite(value.vol) ||
    (value.draft !== undefined && typeof value.draft !== "boolean") ||
    !Array.isArray(value.slices) ||
    value.compacted === true
  ) {
    return false;
  }
  let total = 0;
  let prevXTo = -1;
  const indices = new Set<number>();
  for (const s of value.slices) {
    if (
      !record(s) ||
      !integer(s.idx) ||
      s.idx < 1 ||
      indices.has(s.idx) ||
      !finite(s.xFrom) ||
      !positive(s.xTo) ||
      s.xTo <= s.xFrom ||
      s.xFrom >= value.L ||
      s.xTo > value.L ||
      s.xFrom < prevXTo ||
      !Array.isArray(s.items)
    ) {
      return false;
    }
    prevXTo = s.xTo;
    indices.add(s.idx);
    for (const i of s.items) {
      if (
        !record(i) ||
        typeof i.sku !== "string" ||
        !i.sku.trim() ||
        !integer(i.qty) ||
        i.qty < 1 ||
        !positive(i.dx) ||
        !positive(i.dy) ||
        !positive(i.dz) ||
        i.dx > value.L ||
        i.dy > value.W ||
        i.dz > value.H ||
        typeof i.col !== "string" ||
        !/^#[0-9a-f]{6}$/i.test(i.col)
      ) {
        return false;
      }
      total += i.qty;
    }
  }
  return total === value.tot;
}

/** New links have 128 bits of cryptographic randomness. Legacy links remain readable. */
export const CREW_SHARE_MAX_BYTES = 200_000;
export const CREW_SHARE_TTL_SECONDS = 30 * 24 * 3600;
export function isCrewShareId(value: unknown): value is string {
  return typeof value === "string" && (/^[0-9a-f]{32}$/.test(value) || /^[a-z0-9]{6,16}$/i.test(value));
}
export function newCrewShareId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
}
export class CrewShareBodyError extends Error {
  constructor(readonly status: 400 | 413, readonly code: string) { super(code); }
}
/** Limit bytes before decoding, even for chunked or incorrectly declared requests. */
export async function readCrewShareBody(request: Request, max = CREW_SHARE_MAX_BYTES): Promise<string> {
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || !Number.isSafeInteger(Number(length)))) throw new CrewShareBodyError(400, "INVALID_LENGTH");
  if (length !== null && Number(length) > max) throw new CrewShareBodyError(413, "PAYLOAD_TOO_LARGE");
  if (!request.body) throw new CrewShareBodyError(400, "INVALID_JSON");
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", {fatal:true});
  const chunks: string[] = [];
  let size = 0;
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) throw new CrewShareBodyError(413, "PAYLOAD_TOO_LARGE");
      chunks.push(decoder.decode(value,{stream:true}));
    }
    chunks.push(decoder.decode());
    if (size === 0) throw new CrewShareBodyError(400,"INVALID_JSON");
    return chunks.join("");
  } catch (error) {
    await reader.cancel().catch(() => {});
    if (error instanceof CrewShareBodyError) throw error;
    throw new CrewShareBodyError(400,"INVALID_JSON");
  } finally { reader.releaseLock(); }
}

/** Restrict the privacy preference to actual cargo uploads, not sign-out or account recovery. */
export function isCargoCloudUpload(path:string, body?:object):boolean {
  if (path !== "/data" || !body || !("action" in body)) return false;
  return body.action === "create-project" || body.action === "save-revision" || body.action === "save-asset";
}
