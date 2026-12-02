import { randomUUID } from "node:crypto";
import type { Query } from "./db.ts";
import type { SandboxOffer } from "./protocol.ts";
import { CloudFault } from "./validation.ts";

/** Caller must hold the organization row FOR UPDATE for the entire transaction. */
export async function reserveCheckout<T extends Record<string, unknown> & { id: string; plan: string }>(
  db: Query, fields: string, orgId: string, buyerId: string, key: string, origin: string, offer: SandboxOffer,
): Promise<T> {
  const one = async (sql: string, args: unknown[]) => (await db.query<T>(sql, args)).rows[0];
  // Existing orders retain their original key; every coalesced key is recorded separately.
  const existing = await one(`SELECT ${fields} FROM cf_order WHERE org_id=$1 AND buyer_id=$2 AND
    (request_key=$3 OR id=(SELECT order_id FROM cf_order_request WHERE org_id=$1 AND buyer_id=$2 AND request_key=$3))`, [orgId,buyerId,key]);
  if (existing) {
    if (existing.plan !== offer.code) throw new CloudFault(409,"request-conflict");
    return existing;
  }
  const pending = await one(`SELECT ${fields} FROM cf_order WHERE org_id=$1 AND buyer_id=$2 AND plan=$3 AND state='pending' AND expires_at>now() ORDER BY created_at DESC LIMIT 1`, [orgId,buyerId,offer.code]);
  if (pending) {
    await db.query("INSERT INTO cf_order_request(org_id,buyer_id,request_key,order_id) VALUES($1,$2,$3,$4)", [orgId,buyerId,key,pending.id]);
    return pending;
  }
  return (await one(`INSERT INTO cf_order(id,org_id,buyer_id,request_key,origin,plan,currency,amount,days,expires_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,date_trunc('second',now())+interval '1 hour') RETURNING ${fields}`,
    [randomUUID(),orgId,buyerId,key,origin,offer.code,offer.currency,offer.amount,offer.days]))!;
}
