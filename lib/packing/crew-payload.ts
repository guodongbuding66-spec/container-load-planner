import type { PackingResult } from "./types";
import { deflateSync, inflateSync } from "fflate";

import { isCrewPayload, type CrewSlicePayload } from "./crew-share-contract";
export { isCrewPayload, type CrewSlicePayload } from "./crew-share-contract";

export const QR_SAFE_URL_LIMIT = 750;
const MAX_CREW_BYTES = 512_000;

export function buildCrewSlicePayload(plan: PackingResult, draft = false): CrewSlicePayload {
  const sorted = [...plan.placements].sort((a, b) => a.x - b.x || a.z - b.z || a.y - b.y);
  const slices: CrewSlicePayload["slices"] = [];
  const bandMm = 1200;
  const maxL = Math.max(1, Math.round(plan.container.length));

  for (const box of sorted) {
    const band = Math.min(Math.floor(Math.max(0, maxL - 1) / bandMm), Math.floor(Math.max(0, box.x) / bandMm));
    let slice = slices.find((s) => s.idx === band + 1);
    if (!slice) {
      const xFrom = Math.min(maxL - 1, band * bandMm);
      const xTo = Math.min(maxL, (band + 1) * bandMm);
      slice = { idx: band + 1, xFrom, xTo: Math.max(xFrom + 1, xTo), items: [] };
      slices.push(slice);
    }
    const existing = slice.items.find(
      (it) =>
        it.sku === box.sku &&
        it.dx === Math.round(box.dx) &&
        it.dy === Math.round(box.dy) &&
        it.dz === Math.round(box.dz),
    );
    if (existing) existing.qty += 1;
    else {
      slice.items.push({
        sku: box.sku,
        qty: 1,
        dx: Math.round(box.dx),
        dy: Math.round(box.dy),
        dz: Math.round(box.dz),
        col: box.color,
      });
    }
  }

  return {
    v: 1,
    c: plan.container.name,
    L: maxL,
    W: Math.round(plan.container.width),
    H: Math.round(plan.container.height),
    tot: plan.metrics.loadedCount,
    wt: Math.round(plan.metrics.grossWeight),
    vol: Number((plan.metrics.loadedVolume / 1e9).toFixed(2)),
    ...(draft ? { draft } : {}),
    slices,
  };
}

export function encodeCrewPayload(payload: CrewSlicePayload): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Lossless URL format: preserves every row and SKU; old uncompressed links remain readable. */
export function encodeCompactCrewPayload(payload: CrewSlicePayload): string {
  const bytes = deflateSync(new TextEncoder().encode(JSON.stringify(payload)), { level: 9 });
  let bin = "";
  bytes.forEach(b => { bin += String.fromCharCode(b); });
  return "z1_" + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeCrewPayload(rawToken: string): CrewSlicePayload | null {
  try {
    if (rawToken.length > MAX_CREW_BYTES * 2) return null;
    const compressed = rawToken.startsWith("z1_");
    const rawB64 = (compressed ? rawToken.slice(3) : rawToken).replace(/-/g, "+").replace(/_/g, "/");
    const b64 = rawB64 + "=".repeat((4 - (rawB64.length % 4)) % 4);
    const bin = atob(b64);
    const source = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const bytes = compressed ? inflateSync(source, { out: new Uint8Array(MAX_CREW_BYTES + 1) }) : source;
    if (bytes.length > MAX_CREW_BYTES) return null;
    const parsed: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    return isCrewPayload(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function decodeCrewHash(hash: string): CrewSlicePayload | null {
  const match = hash.match(/plan=([A-Za-z0-9_-]+)/);
  return match ? decodeCrewPayload(match[1]) : null;
}

/** Never omit SKU, dimensions, quantities or loading rows to force QR capacity. */
export function compactCrewPayloadForQr(
  payload: CrewSlicePayload,
  originLength = 40,
  maxUrlLen = QR_SAFE_URL_LIMIT,
): { payload: CrewSlicePayload; token: string; compacted: boolean; fitsQr: boolean } {
  const token = encodeCompactCrewPayload(payload);
  return { payload, token, compacted: false, fitsQr: originLength + 12 + token.length <= maxUrlLen };
}

/** Full identity, not the common Base64 prefix of the container header. */
export function crewDraftKey(hash: string, shortId: string): string {
  if (hash) return `cargofit-crew-draft:hash:${hash}`;
  if (shortId) return `cargofit-crew-draft:kv:${shortId}`;
  return "cargofit-crew-draft:default";
}
