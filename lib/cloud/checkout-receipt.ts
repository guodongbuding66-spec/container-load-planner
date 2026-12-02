import type { Query } from "./db.ts";
import type { CloudCheckoutReceipt, CloudOrder } from "./protocol.ts";
import { uuid } from "./validation.ts";

/** Caller must authorize the current organization owner inside the transaction. */
export async function readCheckoutReceipt(db: Query, orgId: string, buyerId: string, rawKey: unknown): Promise<CloudCheckoutReceipt> {
  const key = uuid(rawKey);
  const { rows } = await db.query<CloudOrder>(`SELECT id,plan,amount,currency,refunded,state,created_at AS "createdAt",valid_until AS "validUntil"
    FROM cf_order WHERE org_id=$1 AND buyer_id=$2 AND (request_key=$3 OR id=(SELECT order_id FROM cf_order_request
      WHERE org_id=$1 AND buyer_id=$2 AND request_key=$3))`, [orgId,buyerId,key]);
  const row = rows[0];
  if (!row) return { state: "not-found" };
  const { id,plan,amount,currency,refunded,state,createdAt,validUntil } = row;
  return { state: "found", order: { id,plan,amount,currency,refunded,state,createdAt,validUntil } };
}
