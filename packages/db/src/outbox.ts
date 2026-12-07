import { outboxEvents, type OutboxJob } from "./schema";
import type { Exec } from "./stock";

export async function stageJob(tx: Exec, job: OutboxJob) {
  await tx.insert(outboxEvents).values({ job });
}
