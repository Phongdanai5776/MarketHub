/**
 * One-off: reset every product's "ขายแล้ว" to what real orders say.
 * Reviews and ratings are not touched.
 *   bun run --cwd packages/db sync-sold
 */
import { db, sqlClient } from "./index";
import { syncSoldCount } from "./sold-count";

await syncSoldCount(db);
const [row] = await sqlClient`select count(*)::int as products, coalesce(sum(sold_count), 0)::int as sold from products`;
console.log(`sold_count recomputed: ${row!.products} products, ${row!.sold} items sold`);
await sqlClient.end();
