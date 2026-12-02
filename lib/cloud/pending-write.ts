/** Tab-scoped recovery journal: no order data, file contents or credentials are persisted. */
export type PendingWriteAction = "create-project" | "save-revision" | "save-asset";
export type PendingWrite = { version: 1; key: string; action: PendingWriteAction; digest: string };
type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIGEST = /^[0-9a-f]{64}$/;
const actions: readonly PendingWriteAction[] = ["create-project", "save-revision", "save-asset"];
export class PendingWriteError extends Error {
  constructor(readonly code: "pending-write-conflict" | "pending-write-storage") { super(code); }
}
export async function writeDigest(value: unknown): Promise<string> {
  const data = new TextEncoder().encode(JSON.stringify(value));
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data)), b => b.toString(16).padStart(2, "0")).join("");
}
export async function pendingWriteScope(orgId: string, actorEmail: string) {
  return `cargofit.pending-write.v1:${await writeDigest([orgId, actorEmail.trim().toLowerCase()])}`;
}
export function readPendingWrite(storage: StorageLike, scope: string): PendingWrite | null {
  try {
    const raw = storage.getItem(scope);
    if (raw === null) return null;
    const value = JSON.parse(raw) as PendingWrite;
    if (value.version !== 1 || typeof value.key !== "string" || !UUID.test(value.key) || !actions.includes(value.action) || typeof value.digest !== "string" || !DIGEST.test(value.digest)) throw new Error();
    return { version: 1, key: value.key, action: value.action, digest: value.digest };
  } catch { throw new PendingWriteError("pending-write-storage"); }
}
export function reservePendingWrite(storage: StorageLike, scope: string, action: PendingWriteAction, digest: string, newKey = () => crypto.randomUUID()): PendingWrite {
  const prior = readPendingWrite(storage, scope);
  if (prior) {
    if (prior.action !== action || prior.digest !== digest) throw new PendingWriteError("pending-write-conflict");
    return prior;
  }
  const next: PendingWrite = { version: 1, key: newKey(), action, digest };
  if (!actions.includes(action) || !DIGEST.test(digest) || !UUID.test(next.key)) throw new PendingWriteError("pending-write-storage");
  try {
    storage.setItem(scope, JSON.stringify(next));
    if (readPendingWrite(storage, scope)?.key !== next.key) throw new Error();
  } catch { throw new PendingWriteError("pending-write-storage"); }
  return next;
}
/** Never remove a different operation's recovery record. */
export function clearPendingWrite(storage: StorageLike, scope: string, expectedKey: string): boolean {
  if (readPendingWrite(storage, scope)?.key !== expectedKey) return false;
  try { storage.removeItem(scope); if (storage.getItem(scope) !== null) throw new Error(); } catch { throw new PendingWriteError("pending-write-storage"); }
  return true;
}
