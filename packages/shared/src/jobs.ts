/** Queue names shared by the API (producer) and the worker (consumer). */
export const QUEUE = {
  orders: "orders",
  emails: "emails",
  images: "images",
  reviews: "reviews",
  maintenance: "maintenance",
} as const;

export type QueueName = (typeof QUEUE)[keyof typeof QUEUE];

/* ---- orders ---------------------------------------------------------- */
export type OrderJobName = "process-payment" | "ship" | "deliver" | "process-refund";
/** refundId is set for "process-refund" */
export type OrderJob = { orderId: number; refundId?: number };

/* ---- emails ---------------------------------------------------------- */
export type EmailJob =
  | { type: "welcome"; to: string; name: string }
  | { type: "order-confirmation"; to: string; name: string; orderId: number; totalCents: number }
  | { type: "order-paid"; to: string; name: string; orderId: number }
  | { type: "order-shipped"; to: string; name: string; orderId: number }
  | { type: "order-cancelled"; to: string; name: string; orderId: number; refund: boolean }
  | { type: "verify-email"; to: string; name: string; url: string }
  | { type: "reset-password"; to: string; name: string; url: string }
  | { type: "refund-issued"; to: string; name: string; orderId: number; amountCents: number; kind: "cancel" | "return" | "late_payment" }
  | { type: "return-rejected"; to: string; name: string; orderId: number; note: string | null };

/* ---- images ---------------------------------------------------------- */
export type ImageJob = { imageId: number };

/* ---- reviews --------------------------------------------------------- */
export type ReviewJob = { productId: number };

/* ---- maintenance ----------------------------------------------------- */
export type MaintenanceJobName = "cancel-stale-orders";
