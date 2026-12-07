import { sql } from "drizzle-orm";
import type { DB } from "./index";

/** Order statuses that count as a sale — the same ones the admin overview counts as revenue. */
export const SOLD_STATUSES = ["paid", "shipped", "delivered"] as const;

type Executor = Pick<DB, "execute">;

/**
 * Recomputes products.sold_count from real orders (paid, shipped or delivered),
 * so "ขายแล้ว" always matches the admin overview. Pass product ids to update
 * just those, or nothing to update every product.
 */
export async function syncSoldCount(exec: Executor, productIds?: (number | null)[]) {
  const ids = productIds?.filter((id): id is number => id != null);
  if (ids && ids.length === 0) return;
  await exec.execute(sql`
    update products p
    set sold_count = coalesce((
      select sum(oi.quantity)
      from order_items oi
      join orders o on o.id = oi.order_id
      where oi.product_id = p.id
        and o.status in ('paid', 'shipped', 'delivered')
    ), 0)
    ${ids ? sql`where p.id in ${ids}` : sql``}
  `);
}
