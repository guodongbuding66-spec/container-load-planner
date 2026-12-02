import type { Query } from "./db.ts";
import type { CloudWriteReceipt } from "./protocol.ts";
import { uuid } from "./validation.ts";
/** Caller must first authorize organization membership in its transaction. No payload/fingerprint is disclosed. */
export async function readWriteReceipt(db: Query, orgId: string, actorId: string, rawKey: unknown): Promise<CloudWriteReceipt> {
  const key = uuid(rawKey);
  const { rows } = await db.query<{ projectId: string; resourceId: string }>(
    'SELECT project_id as "projectId",resource_id as "resourceId" FROM cf_usage WHERE org_id=$1 AND actor_id=$2 AND task_key=$3',
    [orgId, actorId, key]);
  const row = rows[0];
  return row ? { state: "committed", projectId: row.projectId, resourceId: row.resourceId } : { state: "not-found" };
}
