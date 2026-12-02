import type { Query } from "./db.ts";
import { badInput, missing, uuid } from "./validation.ts";
import type { CloudAuditCategory, CloudAuditEntry, CloudAuditPage } from "./protocol.ts";

const groups: Record<Exclude<CloudAuditCategory, "all">, readonly string[]> = {
  members: ["member-invited", "member-joined", "member-role-changed", "member-removed"],
  projects: ["project-created", "revision-saved", "asset-saved"],
  sharing: ["share-created", "share-revoked"],
  billing: ["paid", "failed", "expired", "partial_refund", "refunded", "disputed", "trial-started"],
  settings: ["writes-paused", "writes-resumed"],
};
const PAGE_SIZE = 50;
function category(raw: unknown): CloudAuditCategory {
  if (raw === undefined || raw === "all") return "all";
  if (typeof raw === "string" && Object.hasOwn(groups, raw)) return raw as CloudAuditCategory;
  throw badInput();
}
// Never return raw provider metadata, invitation tokens, share tokens, or cargo contents.
export function publicAuditDetail(raw: unknown): CloudAuditEntry["detail"] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const source = raw as Record<string, unknown>;
  const detail: CloudAuditEntry["detail"] = {};
  for (const key of ["projectId", "revisionId", "assetId", "shareId"] as const) {
    if (typeof source[key] === "string") { try { detail[key] = uuid(source[key]); } catch { /* omit invalid identifiers */ } }
  }
  if (source.role === "owner" || source.role === "editor" || source.role === "viewer") detail.role = source.role;
  if (typeof source.memberId === "string" && source.memberId.length <= 100 && /^[A-Za-z0-9_-]+$/.test(source.memberId)) detail.memberId = source.memberId;
  if (typeof source.refunded === "number" && Number.isSafeInteger(source.refunded) && source.refunded >= 0) detail.refunded = source.refunded;
  return detail;
}

/** Caller must verify owner role before entering. Cursor lookup and page query share the same org scope. */
export async function readAuditHistory(db: Query, orgId: string, body: Record<string, unknown>): Promise<CloudAuditPage> {
  const group = category(body.category);
  const cursor = body.cursor === undefined || body.cursor === null ? null : uuid(body.cursor);
  const kinds = group === "all" ? null : [...groups[group]];
  if (cursor) {
    const existing = await db.query("SELECT id FROM cf_entitlement_event WHERE org_id=$1 AND id=$2 AND ($3::text[] IS NULL OR kind=ANY($3))", [orgId, cursor, kinds]);
    if (!existing.rows.length) throw missing();
  }
  // Compare database timestamps directly; a JS Date would lose microsecond precision.
  const { rows } = await db.query<CloudAuditEntry>(`SELECT id,kind,actor_id AS "actorId",order_id AS "orderId",created_at AS "createdAt",detail
    FROM cf_entitlement_event e WHERE e.org_id=$1 AND ($2::text[] IS NULL OR e.kind=ANY($2))
    AND ($3::uuid IS NULL OR (e.created_at,e.id)<(SELECT c.created_at,c.id FROM cf_entitlement_event c WHERE c.org_id=$1 AND c.id=$3))
    ORDER BY e.created_at DESC,e.id DESC LIMIT $4`, [orgId, kinds, cursor, PAGE_SIZE + 1]);
  const entries = rows.slice(0, PAGE_SIZE).map(row => ({ id:row.id, kind:row.kind, actorId:row.actorId, orderId:row.orderId, createdAt:row.createdAt, detail:publicAuditDetail(row.detail) }));
  return { entries, nextCursor: rows.length > PAGE_SIZE ? entries.at(-1)!.id : null };
}
