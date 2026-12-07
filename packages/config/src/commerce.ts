/** The development worker simulates payment, refunds and delivery. */
export function demoCommerceEnabled(env: { NODE_ENV?: string; COMMERCE_MODE?: string }) {
  if (env.COMMERCE_MODE !== undefined) return env.COMMERCE_MODE === "demo";
  return env.NODE_ENV !== "production";
}
