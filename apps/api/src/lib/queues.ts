import { createQueues } from "@repo/shared/queues";

/** Producer-side BullMQ queues. The worker app consumes them. */
export const queues = createQueues();
