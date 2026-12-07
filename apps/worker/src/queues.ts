import { createQueues } from "@repo/shared/queues";

/** Workers also produce follow-up jobs (e.g. payment → ship → deliver). */
export const queues = createQueues();
