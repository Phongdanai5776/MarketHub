import { auditLog } from "./schema";
import type { Exec } from "./stock";

/** Records a back-office action. Pass the transaction so the log entry commits with the change. */
export async function audit(
  exec: Exec,
  actorId: string,
  action: string,
  target: { type: string; id: string | number },
  detail: Record<string, unknown> = {},
) {
  await exec.insert(auditLog).values({ actorId, action, targetType: target.type, targetId: String(target.id), detail });
}
