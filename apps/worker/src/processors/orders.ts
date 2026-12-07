import { completeRefund, confirmPayment, db, deliverOrder, orders, shipOrder, stageJob, user, type Exec } from "@repo/db";
import { demoCommerceEnabled } from "@repo/config/commerce";
import type { OrderJob, OrderJobName } from "@repo/shared";
import type { Job } from "bullmq";
import { eq } from "drizzle-orm";

/** Simulated fulfilment timings so the order timeline is visible in the UI */
const SHIP_DELAY_MS = 30_000;
const DELIVER_DELAY_MS = 60_000;

async function customerOf(tx: Exec, orderId: number) {
  const [row] = await tx
    .select({ email: user.email, name: user.name })
    .from(orders)
    .innerJoin(user, eq(user.id, orders.userId))
    .where(eq(orders.id, orderId));
  return row;
}

export async function processOrder(job: Job<OrderJob, unknown, OrderJobName>) {
  if (!demoCommerceEnabled(process.env)) throw new Error("Demo commerce is disabled");
  const { orderId } = job.data;

  switch (job.name) {
    case "process-payment": return db.transaction(async (tx) => {
      // Mock payment gateway — replace with Stripe/Omise/2C2P capture here. It charges pending
      // and expired payments alike; confirmPayment applies the late-payment policy to the latter.
      const out = await confirmPayment(tx, orderId);
      if (out.result === "late_refunded") {
        await stageJob(tx, { queue: "orders", name: "process-refund", data: { orderId, refundId: out.refundId } });
        return out;
      }
      if (out.result === "skipped") return out;
      const c = await customerOf(tx, orderId);
      if (c) await stageJob(tx, { queue: "emails", name: "order-paid", data: { type: "order-paid", to: c.email, name: c.name, orderId } });
      await stageJob(tx, { queue: "orders", name: "ship", data: { orderId }, delay: SHIP_DELAY_MS });
      return out;
    });

    case "ship": return db.transaction(async (tx) => {
      const shipped = await shipOrder(tx, orderId);
      if (!shipped) return { skipped: true };
      const c = await customerOf(tx, orderId);
      if (c) await stageJob(tx, { queue: "emails", name: "order-shipped", data: { type: "order-shipped", to: c.email, name: c.name, orderId } });
      await stageJob(tx, { queue: "orders", name: "deliver", data: { orderId }, delay: DELIVER_DELAY_MS });
      return { status: "shipped" };
    });

    case "process-refund": return db.transaction(async (tx) => {
      // Mock gateway refund — replace with the provider's refund API here.
      if (!job.data.refundId) return { skipped: true };
      const refund = await completeRefund(tx, job.data.refundId);
      if (!refund) return { skipped: true };
      const c = await customerOf(tx, orderId);
      if (c)
        await stageJob(tx, { queue: "emails", name: "refund-issued", data: {
          type: "refund-issued",
          to: c.email,
          name: c.name,
          orderId,
          amountCents: refund.amountCents,
          kind: refund.kind,
        } });
      return { refunded: refund.amountCents };
    });

    case "deliver": {
      const done = await db.transaction((tx) => deliverOrder(tx, orderId));
      return done ? { status: "delivered" } : { skipped: true };
    }
  }
}
