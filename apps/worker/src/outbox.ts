import { db, outboxEvents } from "@repo/db";
import { createQueues, redisConnection } from "@repo/shared/queues";
import { asc, eq, isNull } from "drizzle-orm";

export function startOutbox() {
  const queues = createQueues({
    ...redisConnection(),
    maxRetriesPerRequest: 1,
    commandTimeout: 3_000,
  });
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  let active: Promise<void>;

  async function dispatch() {
    try {
      for (let count = 0; count < 30 && !stopped; count++) {
        const found = await db.transaction(async (tx) => {
          const [event] = await tx.select().from(outboxEvents)
            .where(isNull(outboxEvents.dispatchedAt))
            .orderBy(asc(outboxEvents.createdAt), asc(outboxEvents.id))
            .limit(1).for("update", { skipLocked: true });
          if (!event) return false;
          const { job } = event;
          // If Redis accepted the job but the DB commit failed, BullMQ reuses the same ID.
          const options = { jobId: `outbox-${event.id}`, delay: job.delay };
          if (job.queue === "orders") await queues.orders.add(job.name, job.data, options);
          else await queues.emails.add(job.name, job.data, options);
          await tx.update(outboxEvents).set({ dispatchedAt: new Date() }).where(eq(outboxEvents.id, event.id));
          return true;
        });
        if (!found) break;
      }
    } catch (error) {
      console.error("[outbox] dispatch failed, will retry:", error);
    } finally {
      if (!stopped) timer = setTimeout(() => { active = dispatch(); }, 1_000);
    }
  }

  active = dispatch();
  return async () => {
    stopped = true;
    clearTimeout(timer);
    await active;
    await Promise.all(Object.values(queues).map((queue) => queue.close()));
  };
}
