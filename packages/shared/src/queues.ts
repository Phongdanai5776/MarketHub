import { Queue, type ConnectionOptions, type DefaultJobOptions } from "bullmq";
import { QUEUE, type EmailJob, type ImageJob, type OrderJob, type ReviewJob } from "./jobs";

/** Parse REDIS_URL into ioredis options understood by BullMQ. */
export function redisConnection(url = process.env.REDIS_URL ?? "redis://localhost:6379") {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: Number(u.port || 6379),
    username: u.username || undefined,
    password: u.password ? decodeURIComponent(u.password) : undefined,
    db: u.pathname.length > 1 ? Number(u.pathname.slice(1)) : 0,
    tls: u.protocol === "rediss:" ? {} : undefined,
    // Required by BullMQ for blocking connections used by workers
    maxRetriesPerRequest: null,
  } satisfies ConnectionOptions;
}

const defaultJobOptions: DefaultJobOptions = {
  attempts: 5,
  backoff: { type: "exponential", delay: 2_000 },
  removeOnComplete: { age: 24 * 3600, count: 1_000 },
  removeOnFail: { age: 7 * 24 * 3600 },
};

/** Lazily-created producer queues (one Redis connection each). */
export function createQueues(connection: ConnectionOptions = redisConnection()) {
  return {
    orders: new Queue<OrderJob>(QUEUE.orders, { connection, defaultJobOptions }),
    emails: new Queue<EmailJob>(QUEUE.emails, { connection, defaultJobOptions }),
    images: new Queue<ImageJob>(QUEUE.images, { connection, defaultJobOptions }),
    reviews: new Queue<ReviewJob>(QUEUE.reviews, {
      connection,
      defaultJobOptions: { ...defaultJobOptions, attempts: 3 },
    }),
    maintenance: new Queue(QUEUE.maintenance, { connection, defaultJobOptions }),
  };
}

export type Queues = ReturnType<typeof createQueues>;
