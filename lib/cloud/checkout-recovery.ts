import type { CloudCheckoutReceipt, SandboxOffer } from "./protocol.ts";
import { writeDigest, PendingWriteError } from "./pending-write.ts";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type Plan = SandboxOffer["code"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const terminal = new Set(["paid", "partial_refund", "refunded", "disputed", "failed", "expired"]);
export async function checkoutScope(orgId: string, actorEmail: string, plan: Plan) {
  return `cargofit.checkout.v1:${await writeDigest([orgId, actorEmail.trim().toLowerCase(), plan])}`;
}
export function readCheckoutKey(storage: StorageLike, scope: string): string | null {
  try {
    const raw = storage.getItem(scope);
    if (raw !== null && !UUID.test(raw)) throw new Error();
    return raw;
  } catch { throw new PendingWriteError("pending-write-storage"); }
}
export function reserveCheckoutKey(storage: StorageLike, scope: string, generate = () => crypto.randomUUID()): string {
  const existing = readCheckoutKey(storage, scope);
  if (existing) return existing;
  const key = generate();
  try {
    if (!UUID.test(key)) throw new Error();
    storage.setItem(scope, key);
    if (readCheckoutKey(storage, scope) !== key) throw new Error();
  } catch { throw new PendingWriteError("pending-write-storage"); }
  return key;
}
/** Missing or pending receipts are not authorization to create a new payment attempt. */
export function canStartNewCheckout(receipt: CloudCheckoutReceipt): boolean {
  return receipt.state === "found" && terminal.has(receipt.order.state);
}
export function clearCheckoutKey(storage: StorageLike, scope: string, expected: string, receipt: CloudCheckoutReceipt): boolean {
  if (!canStartNewCheckout(receipt) || readCheckoutKey(storage, scope) !== expected) return false;
  try {
    storage.removeItem(scope);
    if (storage.getItem(scope) !== null) throw new Error();
  } catch { throw new PendingWriteError("pending-write-storage"); }
  return true;
}
