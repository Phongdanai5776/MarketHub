import {
  addToCart,
  cartItems,
  createGuestCart,
  db,
  guestCartId,
  hasActiveVariants,
  loadCartLines,
  memberCartId,
  mergeGuestCart,
  products,
  productVariants,
  quoteLines,
  isMarketHubProduct,
  touch,
  wishlistItems,
  type QuoteInput,
} from "@repo/db";
import { and, desc, eq, sql } from "drizzle-orm";
import { Elysia, t, type Cookie } from "elysia";
import { authPlugin, signedIn } from "../plugins/auth";
import { productCard } from "./catalog";

/** Guests keep their cart in this cookie (the cart id); signing in merges it into the member's cart */
export const CART_COOKIE = "cart_id";
const COOKIE_MAX_AGE = 30 * 24 * 60 * 60;

type Jar = Record<string, Cookie<unknown>>;

/**
 * Whose cart this request is about. A signed-in request that still carries a guest cart
 * merges it first (same product + option → one line) and drops the cookie.
 * `create` makes the cart when there is none yet (only adding does that).
 */
export async function resolveCart(headers: Headers, cookie: Jar, create: boolean) {
  const session = await signedIn(headers);
  const raw = cookie[CART_COOKIE]?.value;
  const guestCookie = typeof raw === "string" ? raw : null;
  if (session) {
    const userId = session.user.id;
    if (guestCookie) {
      await mergeGuestCart(db, guestCookie, userId);
      cookie[CART_COOKIE]!.remove();
    }
    return { userId, cartId: await memberCartId(db, userId, create) };
  }
  let cartId = await guestCartId(db, guestCookie);
  if (!cartId && create) {
    cartId = await createGuestCart(db);
    cookie[CART_COOKIE]!.set({
      value: cartId,
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: COOKIE_MAX_AGE,
      secure: process.env.NODE_ENV === "production",
    });
  }
  return { userId: null, cartId };
}

/** The cart grouped by store, priced with each store's default delivery (or the one picked at checkout). */
export async function cartView(cartId: string | null, input: QuoteInput = {}) {
  const lines = cartId ? await loadCartLines(db, cartId) : [];
  return quoteLines(db, lines, input);
}

export const cartRoutes = new Elysia({ prefix: "/api" })
  .use(authPlugin)
  .group("", { detail: { tags: ["Cart"] } }, (app) =>
    app
      .get("/cart", async ({ request, cookie }) => {
        const { cartId } = await resolveCart(request.headers, cookie, false);
        return cartView(cartId);
      })

      .post(
        "/cart/items",
        async ({ request, cookie, body, status }) => {
          const [product] = await db
            .select({ id: products.id, stock: products.stock, status: products.status, priceCents: products.priceCents, open: isMarketHubProduct })
            .from(products)
            .where(eq(products.id, body.productId));
          if (!product || product.status !== "active" || !product.open) return status(404, { message: "Product not found" });

          let stock = product.stock;
          let priceCents = product.priceCents;
          const variantId = body.variantId ?? null;
          if (variantId) {
            const [v] = await db
              .select({ stock: productVariants.stock, active: productVariants.active, priceCents: productVariants.priceCents })
              .from(productVariants)
              .where(and(eq(productVariants.id, variantId), eq(productVariants.productId, product.id)));
            if (!v?.active) return status(404, { message: "ไม่พบตัวเลือกสินค้านี้" });
            stock = v.stock;
            priceCents = v.priceCents;
          } else if (await hasActiveVariants(db, product.id)) {
            return status(400, { message: "กรุณาเลือกตัวเลือกสินค้า" });
          }
          if (stock < 1) return status(409, { message: "สินค้าหมด" });

          const { cartId } = await resolveCart(request.headers, cookie, true);
          await addToCart(db, cartId!, { productId: product.id, variantId, quantity: body.quantity, priceCents, max: stock });
          return cartView(cartId);
        },
        {
          body: t.Object({
            productId: t.Integer(),
            variantId: t.Optional(t.Nullable(t.Integer())),
            quantity: t.Integer({ minimum: 1, maximum: 30 }),
          }),
        },
      )

      /* :id is the cart line id (one line per product + option) */
      .patch(
        "/cart/items/:id",
        async ({ request, cookie, params, body }) => {
          const { cartId } = await resolveCart(request.headers, cookie, false);
          if (cartId) {
            await db
              .update(cartItems)
              .set({ quantity: body.quantity })
              .where(and(eq(cartItems.cartId, cartId), eq(cartItems.id, params.id)));
            await touch(db, cartId);
          }
          return cartView(cartId);
        },
        {
          params: t.Object({ id: t.Numeric() }),
          body: t.Object({ quantity: t.Integer({ minimum: 1, maximum: 30 }) }),
        },
      )

      .delete(
        "/cart/items/:id",
        async ({ request, cookie, params }) => {
          const { cartId } = await resolveCart(request.headers, cookie, false);
          if (cartId) await db.delete(cartItems).where(and(eq(cartItems.cartId, cartId), eq(cartItems.id, params.id)));
          return cartView(cartId);
        },
        { params: t.Object({ id: t.Numeric() }) },
      )

      /* The customer has seen the new prices: stop flagging them */
      .post("/cart/ack-prices", async ({ request, cookie }) => {
        const { cartId } = await resolveCart(request.headers, cookie, false);
        if (cartId)
          await db.execute(sql`
            update ${cartItems} ci set seen_price_cents = coalesce(
              (select v.price_cents from product_variants v where v.id = ci.variant_id),
              (select p.price_cents from products p where p.id = ci.product_id))
            where ci.cart_id = ${cartId}`);
        return cartView(cartId);
      }),
  )
  .guard({ auth: true, detail: { tags: ["Cart"] } }, (app) =>
    app
      /* Check a coupon against the current cart (nothing is stored until checkout) */
      .post(
        "/cart/coupon",
        async ({ user, body, status }) => {
          const cartId = await memberCartId(db, user.id, false);
          const quote = await cartView(cartId, { userId: user.id, couponCode: body.code, shipping: body.shipping });
          if (!quote.coupon) return status(400, { message: quote.couponError ?? "ไม่พบโค้ดส่วนลดนี้" });
          return {
            code: quote.coupon.code,
            description: quote.coupon.description,
            discountCents: quote.discountCents,
            totalCents: quote.totalCents,
          };
        },
        {
          body: t.Object({
            code: t.String({ minLength: 1, maxLength: 40 }),
            shipping: t.Optional(t.Record(t.String(), t.Integer())),
          }),
        },
      )

      /* Checkout: the price of the cart with the chosen delivery per store and coupon */
      .post(
        "/checkout/quote",
        async ({ user, body }) => {
          const cartId = await memberCartId(db, user.id, false);
          return cartView(cartId, { userId: user.id, couponCode: body.couponCode, shipping: body.shipping });
        },
        {
          body: t.Object({
            couponCode: t.Optional(t.Nullable(t.String({ maxLength: 40 }))),
            shipping: t.Optional(t.Record(t.String(), t.Integer())),
          }),
        },
      )

      /* ---- Wishlist ("Your Lists") -------------------------------- */
      .get("/wishlist", ({ user }) =>
        db
          .select({ addedAt: wishlistItems.createdAt, product: productCard })
          .from(wishlistItems)
          .innerJoin(products, eq(products.id, wishlistItems.productId))
          .where(and(eq(wishlistItems.userId, user.id), eq(products.status, "active"), isMarketHubProduct))
          .orderBy(desc(wishlistItems.createdAt)),
      )
      .post(
        "/wishlist/:productId",
        async ({ user, params, status }) => {
          const [product] = await db.select({ id: products.id }).from(products)
            .where(and(eq(products.id, params.productId), eq(products.status, "active"), isMarketHubProduct));
          if (!product) return status(404, { message: "Product not found" });
          await db.insert(wishlistItems).values({ userId: user.id, productId: params.productId }).onConflictDoNothing();
          return { ok: true };
        },
        { params: t.Object({ productId: t.Numeric() }) },
      )
      .delete(
        "/wishlist/:productId",
        async ({ user, params }) => {
          await db
            .delete(wishlistItems)
            .where(and(eq(wishlistItems.userId, user.id), eq(wishlistItems.productId, params.productId)));
          return { ok: true };
        },
        { params: t.Object({ productId: t.Numeric() }) },
      ),
  );
