import { sqlClient } from "@repo/db";
import { QUEUE } from "@repo/shared";
import { redisConnection } from "@repo/shared/queues";
import { Worker, type Processor } from "bullmq";
import { processEmail } from "./processors/emails";
import { processImage } from "./processors/images";
import { processMaintenance } from "./processors/maintenance";
import { processOrder } from "./processors/orders";
import { processReview } from "./processors/reviews";
import { queues } from "./queues";
import { startOutbox } from "./outbox";

const connection = redisConnection();

function start(name: string, processor: Processor, concurrency: number) {
  const worker = new Worker(name, processor, { connection, concurrency });
  worker.on("completed", (job) => console.log(`[${name}] ✓ ${job.name}#${job.id}`));
  worker.on("failed", (job, err) =>
    console.error(`[${name}] ✗ ${job?.name}#${job?.id} (attempt ${job?.attemptsMade}): ${err.message}`),
  );
  worker.on("error", (err) => console.error(`[${name}] worker error`, err));
  return worker;
}

const workers = [
  start(QUEUE.orders, processOrder as Processor, 10),
  start(QUEUE.emails, processEmail as Processor, 5),
  start(QUEUE.images, processImage as Processor, 2),
  start(QUEUE.reviews, processReview as Processor, 5),
  start(QUEUE.maintenance, processMaintenance, 1),
];

// Repeatable housekeeping job (idempotent upsert, safe across restarts)
await queues.maintenance.upsertJobScheduler(
  "cancel-stale-orders",
  { every: 60 * 1000 },
  { name: "cancel-stale-orders" },
);

console.log(`⚙️  Worker running: ${workers.map((w) => w.name).join(", ")}`);
const stopOutbox = startOutbox();

const shutdown = async () => {
  console.log("Shutting down workers...");
  await stopOutbox();
  await Promise.all(workers.map((w) => w.close()));
  await Promise.all(Object.values(queues).map((q) => q.close()));
  await sqlClient.end();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
