import { and, eq, isNull, lt, sql } from "drizzle-orm";
import type { DB } from "./index";
import { cartItems, carts } from "./schema";
import type { Exec } from "./stock";

export const MAX_LINE_QUANTITY = 30;
/** Guest carts nobody touched for this long are deleted by maintenance */
export const GUEST_CART_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A member's cart id (created on first use when `create`). */
export async function memberCartId(exec: Exec, userId: string, create: boolean) {
  const [c] = await exec.select({ id: carts.id }).from(carts).where(eq(carts.userId, userId));
  if (c || !create) return c?.id ?? null;
  const [row] = await exec
    .insert(carts)
    .values({ userId })
    .onConflictDoUpdate({ target: carts.userId, set: { updatedAt: new Date() } })
    .returning({ id: carts.id });
  return row!.id;
}

/** The guest cart behind a cookie value; anything else (stale, malformed, a member's cart) is ignored. */
export async function guestCartId(exec: Exec, cookie: string | undefined | null) {
  if (!cookie || !UUID.test(cookie)) return null;
  const [c] = await exec.select({ id: carts.id }).from(carts).where(and(eq(carts.id, cookie), isNull(carts.userId)));
  return c?.id ?? null;
}

export async function createGuestCart(exec: Exec) {
  const [row] = await exec.insert(carts).values({}).returning({ id: carts.id });
  return row!.id;
}

/** Adds to a line (or creates it), never above `max` (stock) nor the line limit. The price seen is today's price. */
export async function addToCart(
  exec: Exec,
  cartId: string,
  line: { productId: number; variantId: number | null; quantity: number; priceCents: number; max: number },
) {
  const cap = Math.max(1, Math.min(line.max, MAX_LINE_QUANTITY));
  await exec
    .insert(cartItems)
    .values({ cartId, productId: line.productId, variantId: line.variantId, quantity: Math.min(line.quantity, cap), seenPriceCents: line.priceCents })
    .onConflictDoUpdate({
      target: [cartItems.cartId, cartItems.productId, cartItems.variantId],
      set: {
        quantity: sql`least(${cartItems.quantity} + excluded.quantity, ${cap})`,
        seenPriceCents: sql`excluded.seen_price_cents`,
      },
    });
  await touch(exec, cartId);
}

export const touch = (exec: Exec, cartId: string) => exec.update(carts).set({ updatedAt: new Date() }).where(eq(carts.id, cartId));

/**
 * Signing in with a guest cart: its lines move into the member's cart. The same product + option
 * becomes one line (quantities added, capped); the member keeps the price they had seen.
 * The guest cart is deleted. Safe to run twice (the second run finds no guest cart).
 */
export async function mergeGuestCart(db: DB, guestId: string, userId: string) {
  return db.transaction(async (tx) => {
    const [guest] = await tx
      .select({ id: carts.id })
      .from(carts)
      .where(and(eq(carts.id, guestId), isNull(carts.userId)))
      .for("update");
    if (!guest) return 0;
    const target = (await memberCartId(tx, userId, true))!;
    const moved = await tx.execute(sql`
      insert into ${cartItems} (cart_id, product_id, variant_id, quantity, seen_price_cents, created_at)
      select ${target}, product_id, variant_id, quantity, seen_price_cents, created_at
      from ${cartItems} where cart_id = ${guest.id}
      on conflict (cart_id, product_id, variant_id) do update
        set quantity = least(${cartItems}.quantity + excluded.quantity, ${MAX_LINE_QUANTITY})`);
    await tx.delete(carts).where(eq(carts.id, guest.id));
    await touch(tx, target);
    return (moved as unknown as { count?: number }).count ?? 0;
  });
}

export async function deleteStaleGuestCarts(exec: Exec) {
  const gone = await exec
    .delete(carts)
    .where(and(isNull(carts.userId), lt(carts.updatedAt, new Date(Date.now() - GUEST_CART_TTL_MS))))
    .returning({ id: carts.id });
  return gone.length;
}
