import { relations, sql } from "drizzle-orm";
import type { EmailJob, OrderJob, OrderJobName } from "@repo/shared";
import { defaultCurrency } from "@repo/config";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  serial,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/* ------------------------------------------------------------------ */
/* Better Auth core tables                                             */
/* ------------------------------------------------------------------ */

export const userRole = pgEnum("user_role", ["customer", "seller", "admin"]);

export const user = pgTable("user", {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  role: userRole().notNull().default("customer"),
  /** Suspended by an admin: cannot sign in, sessions are revoked */
  bannedAt: timestamp({ withTimezone: true }),
  banReason: text(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const session = pgTable(
  "session",
  {
    id: text().primaryKey(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    token: text().notNull().unique(),
    ipAddress: text(),
    userAgent: text(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text().primaryKey(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    password: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable("verification", {
  id: text().primaryKey(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

/* ------------------------------------------------------------------ */
/* Sellers                                                             */
/* ------------------------------------------------------------------ */

/** A seller applies, an admin approves; only approved stores can sell and are shown in the storefront. */
export const storeStatus = pgEnum("store_status", ["pending", "approved", "rejected", "suspended"]);

export const stores = pgTable(
  "stores",
  {
    id: serial().primaryKey(),
    ownerId: text()
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text().notNull(),
    slug: text().notNull().unique(),
    description: text().notNull().default(""),
    phone: text().notNull(),
    status: storeStatus().notNull().default("pending"),
    /** Why the admin rejected or suspended the store, shown to the seller */
    statusNote: text(),
    approvedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("stores_status_idx").on(t.status)],
);

/* ------------------------------------------------------------------ */
/* Catalog                                                             */
/* ------------------------------------------------------------------ */

export const productStatus = pgEnum("product_status", ["draft", "active", "archived"]);
export const imageStatus = pgEnum("image_status", ["processing", "ready", "failed"]);

export const categories = pgTable("categories", {
  id: serial().primaryKey(),
  name: text().notNull(),
  slug: text().notNull().unique(),
  imageUrl: text(),
  position: integer().notNull().default(0),
});

export const brands = pgTable("brands", {
  id: serial().primaryKey(),
  name: text().notNull().unique(),
});

export const attributes = pgTable("attributes", {
  id: serial().primaryKey(),
  name: text().notNull().unique(),
});

export const homepageBanners = pgTable("homepage_banners", {
  id: serial().primaryKey(),
  title: text().notNull(),
  description: text().notNull().default(""),
  imageUrl: text(),
  href: text().notNull().default("/s"),
  active: boolean().notNull().default(true),
  position: integer().notNull().default(0),
});

export const homepageRecommendations = pgTable("homepage_recommendations", {
  productId: integer().primaryKey().references(() => products.id, { onDelete: "cascade" }),
  position: integer().notNull(),
});

export const products = pgTable(
  "products",
  {
    id: serial().primaryKey(),
    slug: text().notNull().unique(),
    title: text().notNull(),
    brand: text().notNull(),
    description: text().notNull().default(""),
    bullets: jsonb().$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    /** Prices are stored in satang (1 THB = 100) to avoid float maths */
    priceCents: integer().notNull(),
    currency: text().notNull().default(defaultCurrency),
    stock: integer().notNull().default(0),
    categoryId: integer()
      .notNull()
      .references(() => categories.id),
    /** Denormalised primary image, kept in sync by the image worker */
    imageUrl: text(),
    ratingAvg: real().notNull().default(0),
    ratingCount: integer().notNull().default(0),
    soldCount: integer().notNull().default(0),
    status: productStatus().notNull().default("active"),
    sellerId: text().references(() => user.id, { onDelete: "set null" }),
    /** Owning store; null = sold by brand2.store itself */
    storeId: integer().references(() => stores.id, { onDelete: "set null" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("products_category_idx").on(t.categoryId),
    index("products_status_idx").on(t.status),
    index("products_price_idx").on(t.priceCents),
    index("products_store_idx").on(t.storeId),
    index("products_title_trgm_idx").using("gin", t.title.op("gin_trgm_ops")),
    index("products_brand_trgm_idx").using("gin", t.brand.op("gin_trgm_ops")),
  ],
);

export type OutboxJob =
  | { queue: "orders"; name: OrderJobName; data: OrderJob; delay?: number }
  | { queue: "emails"; name: EmailJob["type"]; data: EmailJob; delay?: number };

export const outboxEvents = pgTable(
  "outbox_events",
  {
    id: uuid().defaultRandom().primaryKey(),
    job: jsonb().$type<OutboxJob>().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    dispatchedAt: timestamp({ withTimezone: true }),
  },
  (t) => [index("outbox_pending_idx").on(t.createdAt, t.id).where(sql`${t.dispatchedAt} IS NULL`)],
);

export const productImages = pgTable(
  "product_images",
  {
    id: serial().primaryKey(),
    productId: integer()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    /** Object key of the uploaded original in R2 (null for external seed images) */
    originalKey: text(),
    url: text(),
    thumbUrl: text(),
    position: integer().notNull().default(0),
    status: imageStatus().notNull().default("processing"),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("product_images_product_idx").on(t.productId)],
);

export const productAttributeValues = pgTable("product_attribute_values", {
  productId: integer().notNull().references(() => products.id, { onDelete: "cascade" }),
  attributeId: integer().notNull().references(() => attributes.id, { onDelete: "cascade" }),
  value: text().notNull(),
}, (t) => [primaryKey({ columns: [t.productId, t.attributeId] }), index("product_attribute_values_attribute_idx").on(t.attributeId)]);

/**
 * Sellable options of a product (colour / size), each with its own SKU, price and stock.
 * When a product has active variants, products.price_cents = lowest variant price and
 * products.stock = sum of variant stock (kept in sync by syncVariantTotals).
 */
export const productVariants = pgTable(
  "product_variants",
  {
    id: serial().primaryKey(),
    productId: integer()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    sku: text().notNull().unique(),
    color: text(),
    size: text(),
    priceCents: integer().notNull(),
    stock: integer().notNull().default(0),
    position: integer().notNull().default(0),
    active: boolean().notNull().default(true),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("product_variants_product_idx").on(t.productId)],
);

export const reviews = pgTable(
  "reviews",
  {
    id: serial().primaryKey(),
    productId: integer()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    rating: integer().notNull(),
    title: text().notNull(),
    body: text().notNull(),
    verifiedPurchase: boolean().notNull().default(false),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("reviews_product_user_uq").on(t.productId, t.userId)],
);

/* ------------------------------------------------------------------ */
/* Shopping                                                            */
/* ------------------------------------------------------------------ */

/**
 * A member's cart (userId set, one per user) or a guest cart (userId null), found by the
 * random id in the guest's `cart_id` cookie. Signing in merges the guest cart into the member's.
 */
export const carts = pgTable(
  "carts",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .unique()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("carts_updated_idx").on(t.updatedAt)],
);

export const cartItems = pgTable(
  "cart_items",
  {
    id: serial().primaryKey(),
    cartId: uuid()
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    productId: integer()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    /** Chosen option for products that have variants */
    variantId: integer().references(() => productVariants.id, { onDelete: "cascade" }),
    quantity: integer().notNull().default(1),
    /** Unit price the customer last saw; the cart flags the line when the price has changed since */
    seenPriceCents: integer().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  // One line per product + option; NULLS NOT DISTINCT keeps a product without options to a single line
  (t) => [
    unique("cart_items_line_uq").on(t.cartId, t.productId, t.variantId).nullsNotDistinct(),
    check("cart_items_quantity_ck", sql`${t.quantity} between 1 and 30`),
  ],
);

/**
 * Delivery options. storeId null = platform defaults, offered by every store that has none of its own.
 * Free when the store's part of the order reaches freeOverCents.
 */
export const shippingMethods = pgTable(
  "shipping_methods",
  {
    id: serial().primaryKey(),
    storeId: integer().references(() => stores.id, { onDelete: "cascade" }),
    name: text().notNull(),
    feeCents: integer().notNull(),
    freeOverCents: integer(),
    minDays: integer().notNull(),
    maxDays: integer().notNull(),
    position: integer().notNull().default(0),
    active: boolean().notNull().default(true),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("shipping_methods_store_idx").on(t.storeId),
    check("shipping_methods_fee_ck", sql`${t.feeCents} >= 0`),
    check("shipping_methods_days_ck", sql`${t.minDays} >= 0 and ${t.maxDays} >= ${t.minDays}`),
  ],
);

export const wishlistItems = pgTable(
  "wishlist_items",
  {
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    productId: integer()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.productId] })],
);

export const addresses = pgTable(
  "addresses",
  {
    id: serial().primaryKey(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    fullName: text().notNull(),
    phone: text().notNull(),
    line1: text().notNull(),
    line2: text(),
    district: text().notNull(),
    province: text().notNull(),
    postalCode: text().notNull(),
    isDefault: boolean().notNull().default(false),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("addresses_user_idx").on(t.userId)],
);

export const paymentMethod = pgEnum("payment_method", ["card", "promptpay", "banking", "cod"]);

/** requested by the customer → approved (refund issued) or rejected by the shop */
export const returnStatus = pgEnum("return_status", ["requested", "approved", "rejected"]);

export const orderStatus = pgEnum("order_status", [
  "pending",
  "paid",
  "shipped",
  "delivered",
  "cancelled",
]);

/** Why an order was cancelled: expired orders may still be paid late (see confirmPayment). */
export const cancelReason = pgEnum("cancel_reason", ["customer", "expired"]);

/** Each store's part of an order: unfulfilled → preparing → shipped → delivered, or cancelled with the order. */
export const fulfillmentStatus = pgEnum("fulfillment_status", ["unfulfilled", "preparing", "shipped", "delivered", "cancelled"]);

export const shipmentStatus = pgEnum("shipment_status", ["shipped", "delivered"]);

export type ShippingAddress = {
  fullName: string;
  phone: string;
  line1: string;
  line2?: string | null;
  district: string;
  province: string;
  postalCode: string;
};

export const orders = pgTable(
  "orders",
  {
    id: serial().primaryKey(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    status: orderStatus().notNull().default("pending"),
    subtotalCents: integer().notNull(),
    shippingCents: integer().notNull(),
    totalCents: integer().notNull(),
    shippingAddress: jsonb().$type<ShippingAddress>().notNull(),
    /** What the customer picked at checkout (display only, all go through the demo payment). Null on older orders. */
    paymentMethod: paymentMethod(),
    paidAt: timestamp({ withTimezone: true }),
    shippedAt: timestamp({ withTimezone: true }),
    deliveredAt: timestamp({ withTimezone: true }),
    cancelledAt: timestamp({ withTimezone: true }),
    cancelReason: cancelReason(),
    /** VAT included in totalCents (prices are VAT-inclusive), sum of the store parts' taxCents */
    taxCents: integer().notNull().default(0),
    /** Customer asked to return a delivered order (request only; handled by the shop). */
    returnRequestedAt: timestamp({ withTimezone: true }),
    returnReason: text(),
    returnStatus: returnStatus(),
    /** Shop's answer to the return request, shown to the customer */
    returnNote: text(),
    returnResolvedAt: timestamp({ withTimezone: true }),
    /** Coupon discount (satang); totalCents = subtotal + shipping - discount */
    discountCents: integer().notNull().default(0),
    couponCode: text(),
    /** Sent by the checkout page so a double submit returns the same order */
    idempotencyKey: text(),
    currency: text().notNull().default(defaultCurrency),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("orders_user_idx").on(t.userId),
    index("orders_status_idx").on(t.status),
    uniqueIndex("orders_idempotency_uq").on(t.userId, t.idempotencyKey),
    check(
      "orders_money_ck",
      sql`${t.subtotalCents} >= 0 and ${t.shippingCents} >= 0 and ${t.discountCents} >= 0 and ${t.taxCents} >= 0 and ${t.totalCents} = ${t.subtotalCents} + ${t.shippingCents} - ${t.discountCents}`,
    ),
  ],
);

/**
 * One row per store in an order: each store picks its delivery method, ships its own part
 * (shipments) and is paid its own share. storeId null = items sold by brand2.store itself.
 * storeName and the shipping method are snapshots. discountCents is this part's share of the
 * order's coupon (the platform pays for it); taxCents is the VAT included in
 * subtotal + shipping − discount.
 */
export const sellerOrders = pgTable(
  "seller_orders",
  {
    id: serial().primaryKey(),
    orderId: integer()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    storeId: integer().references(() => stores.id, { onDelete: "set null" }),
    storeName: text().notNull(),
    subtotalCents: integer().notNull(),
    shippingMethodId: integer().references(() => shippingMethods.id, { onDelete: "set null" }),
    shippingMethodName: text(),
    shippingCents: integer().notNull().default(0),
    discountCents: integer().notNull().default(0),
    taxCents: integer().notNull().default(0),
    fulfillmentStatus: fulfillmentStatus().notNull().default("unfulfilled"),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("seller_orders_order_idx").on(t.orderId),
    index("seller_orders_store_idx").on(t.storeId, t.fulfillmentStatus),
  ],
);

/** A parcel sent by one store for its part of an order. */
export const shipments = pgTable(
  "shipments",
  {
    id: serial().primaryKey(),
    orderId: integer()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    sellerOrderId: integer()
      .notNull()
      .references(() => sellerOrders.id, { onDelete: "cascade" }),
    /** Null when the demo worker shipped the part without a tracking number */
    carrier: text(),
    trackingNumber: text(),
    status: shipmentStatus().notNull().default("shipped"),
    shippedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deliveredAt: timestamp({ withTimezone: true }),
  },
  (t) => [index("shipments_order_idx").on(t.orderId), index("shipments_seller_order_idx").on(t.sellerOrderId)],
);

export const shipmentItems = pgTable(
  "shipment_items",
  {
    id: serial().primaryKey(),
    shipmentId: integer()
      .notNull()
      .references(() => shipments.id, { onDelete: "cascade" }),
    orderItemId: integer()
      .notNull()
      .references(() => orderItems.id, { onDelete: "cascade" }),
    quantity: integer().notNull(),
  },
  (t) => [index("shipment_items_shipment_idx").on(t.shipmentId), check("shipment_items_quantity_ck", sql`${t.quantity} > 0`)],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: serial().primaryKey(),
    orderId: integer()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: integer().references(() => products.id, { onDelete: "set null" }),
    title: text().notNull(),
    slug: text().notNull(),
    imageUrl: text(),
    priceCents: integer().notNull(),
    quantity: integer().notNull(),
    sellerOrderId: integer().references(() => sellerOrders.id, { onDelete: "set null" }),
    variantId: integer().references(() => productVariants.id, { onDelete: "set null" }),
    /** Snapshot of the chosen option, e.g. "สีดำ · M" */
    variantName: text(),
    sku: text(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId), index("order_items_seller_order_idx").on(t.sellerOrderId)],
);

/* ------------------------------------------------------------------ */
/* Inventory                                                           */
/* ------------------------------------------------------------------ */

/**
 * products.stock / product_variants.stock hold AVAILABLE stock.
 * Checkout moves units into a reservation ("reserved") that expires if the order is not paid;
 * payment commits it, cancel or expiry releases it back. On hand = available + reserved.
 */
export const reservationStatus = pgEnum("reservation_status", ["reserved", "committed", "released"]);

export const stockReservations = pgTable(
  "stock_reservations",
  {
    id: serial().primaryKey(),
    orderId: integer()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: integer().references(() => products.id, { onDelete: "set null" }),
    variantId: integer().references(() => productVariants.id, { onDelete: "set null" }),
    quantity: integer().notNull(),
    status: reservationStatus().notNull().default("reserved"),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    resolvedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("stock_reservations_order_idx").on(t.orderId),
    index("stock_reservations_status_idx").on(t.status, t.expiresAt),
  ],
);

export const movementReason = pgEnum("movement_reason", ["checkout", "cancel", "expire", "adjust", "return"]);

/** Every change to available stock, shown newest first in the stock history panel. */
export const inventoryMovements = pgTable(
  "inventory_movements",
  {
    id: serial().primaryKey(),
    productId: integer()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    variantId: integer().references(() => productVariants.id, { onDelete: "set null" }),
    delta: integer().notNull(),
    reason: movementReason().notNull(),
    orderId: integer().references(() => orders.id, { onDelete: "set null" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("inventory_movements_product_idx").on(t.productId, t.createdAt)],
);

/* ------------------------------------------------------------------ */
/* Coupons                                                             */
/* ------------------------------------------------------------------ */

export const couponType = pgEnum("coupon_type", ["percent", "fixed"]);

export const coupons = pgTable("coupons", {
  id: serial().primaryKey(),
  /** Stored upper-case; customers may type any case */
  code: text().notNull().unique(),
  description: text().notNull().default(""),
  type: couponType().notNull(),
  /** percent: 1–100 · fixed: satang */
  value: integer().notNull(),
  minSubtotalCents: integer().notNull().default(0),
  /** Cap for percent coupons */
  maxDiscountCents: integer(),
  startsAt: timestamp({ withTimezone: true }),
  endsAt: timestamp({ withTimezone: true }),
  /** Total uses across all customers (null = unlimited) */
  usageLimit: integer(),
  usedCount: integer().notNull().default(0),
  perUserLimit: integer().notNull().default(1),
  featured: boolean().notNull().default(false),
  active: boolean().notNull().default(true),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const couponRedemptions = pgTable(
  "coupon_redemptions",
  {
    id: serial().primaryKey(),
    couponId: integer()
      .notNull()
      .references(() => coupons.id, { onDelete: "cascade" }),
    orderId: integer()
      .notNull()
      .unique()
      .references(() => orders.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    discountCents: integer().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("coupon_redemptions_coupon_user_idx").on(t.couponId, t.userId)],
);

/* ------------------------------------------------------------------ */
/* Relations (for db.query.* relational API)                           */
/* ------------------------------------------------------------------ */

export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const storesRelations = relations(stores, ({ one, many }) => ({
  owner: one(user, { fields: [stores.ownerId], references: [user.id] }),
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, { fields: [products.categoryId], references: [categories.id] }),
  store: one(stores, { fields: [products.storeId], references: [stores.id] }),
  images: many(productImages),
  variants: many(productVariants),
  reviews: many(reviews),
}));

export const productVariantsRelations = relations(productVariants, ({ one }) => ({
  product: one(products, { fields: [productVariants.productId], references: [products.id] }),
}));

export const productImagesRelations = relations(productImages, ({ one }) => ({
  product: one(products, { fields: [productImages.productId], references: [products.id] }),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  product: one(products, { fields: [reviews.productId], references: [products.id] }),
  user: one(user, { fields: [reviews.userId], references: [user.id] }),
}));

export const cartsRelations = relations(carts, ({ many }) => ({
  items: many(cartItems),
}));

export const cartItemsRelations = relations(cartItems, ({ one }) => ({
  cart: one(carts, { fields: [cartItems.cartId], references: [carts.id] }),
  product: one(products, { fields: [cartItems.productId], references: [products.id] }),
  variant: one(productVariants, { fields: [cartItems.variantId], references: [productVariants.id] }),
}));

export const wishlistItemsRelations = relations(wishlistItems, ({ one }) => ({
  product: one(products, { fields: [wishlistItems.productId], references: [products.id] }),
}));

/* ------------------------------------------------------------------ */
/* Payments, refunds and the ledger                                    */
/* ------------------------------------------------------------------ */

/**
 * pending → succeeded | cancelled (voided: the customer cancelled, nothing can be charged)
 *         | expired (the 15-minute window closed; money may still arrive late, see confirmPayment)
 *         | failed. expired → succeeded when a late payment lands.
 */
export const paymentStatus = pgEnum("payment_status", ["pending", "succeeded", "failed", "cancelled", "expired"]);

/** One payment per order (demo gateway). refundedCents grows with each refund. */
export const payments = pgTable(
  "payments",
  {
    id: serial().primaryKey(),
    orderId: integer()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    method: paymentMethod(),
    provider: text().notNull().default("demo"),
    /** Gateway reference, e.g. a charge id */
    providerRef: text(),
    amountCents: integer().notNull(),
    refundedCents: integer().notNull().default(0),
    status: paymentStatus().notNull().default("pending"),
    paidAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("payments_order_uq").on(t.orderId), index("payments_status_idx").on(t.status)],
);

/** What happened to a payment, in order: the history behind its current status. */
export const paymentEvents = pgTable(
  "payment_events",
  {
    id: serial().primaryKey(),
    paymentId: integer()
      .notNull()
      .references(() => payments.id, { onDelete: "cascade" }),
    /** created · captured · cancelled · expired · late_reinstated · late_refunded · refund_requested · refunded */
    type: text().notNull(),
    detail: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("payment_events_payment_idx").on(t.paymentId, t.createdAt)],
);

export const refundStatus = pgEnum("refund_status", ["pending", "succeeded", "failed"]);
/** late_payment: money arrived after the order expired and its stock was gone, so all of it goes back */
export const refundKind = pgEnum("refund_kind", ["cancel", "return", "late_payment"]);

export const refunds = pgTable(
  "refunds",
  {
    id: serial().primaryKey(),
    orderId: integer()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    paymentId: integer()
      .notNull()
      .references(() => payments.id, { onDelete: "cascade" }),
    amountCents: integer().notNull(),
    kind: refundKind().notNull(),
    reason: text(),
    status: refundStatus().notNull().default("pending"),
    providerRef: text(),
    /** Who asked for it: the customer (cancel) or an admin (return) */
    createdBy: text().references(() => user.id, { onDelete: "set null" }),
    processedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("refunds_order_idx").on(t.orderId), index("refunds_status_idx").on(t.status)],
);

/**
 * sale: a store's goods (+) · commission: platform fee (− store / + platform) · shipping, discount: platform
 * refund: money given back, split between parties · payout: money paid out to a store (−).
 */
/** suspense: money received that belongs to no sale yet (a late payment on an expired order, refunded in full) */
export const ledgerAccount = pgEnum("ledger_account", ["sale", "commission", "shipping", "discount", "refund", "payout", "suspense"]);

/**
 * Who is owed what. storeId null = the platform (brand2.store).
 * For each order, the entries add up to what the customer paid minus refunds.
 * A store's balance = sum of its entries (sales − fees − refunds − payouts).
 */
export const ledgerEntries = pgTable(
  "ledger_entries",
  {
    id: serial().primaryKey(),
    storeId: integer().references(() => stores.id, { onDelete: "set null" }),
    orderId: integer().references(() => orders.id, { onDelete: "set null" }),
    refundId: integer().references(() => refunds.id, { onDelete: "set null" }),
    account: ledgerAccount().notNull(),
    amountCents: integer().notNull(),
    memo: text(),
    createdBy: text().references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("ledger_store_idx").on(t.storeId, t.createdAt),
    index("ledger_order_idx").on(t.orderId),
  ],
);

export const paymentsRelations = relations(payments, ({ one, many }) => ({
  order: one(orders, { fields: [payments.orderId], references: [orders.id] }),
  refunds: many(refunds),
  events: many(paymentEvents),
}));

export const paymentEventsRelations = relations(paymentEvents, ({ one }) => ({
  payment: one(payments, { fields: [paymentEvents.paymentId], references: [payments.id] }),
}));

export const refundsRelations = relations(refunds, ({ one }) => ({
  order: one(orders, { fields: [refunds.orderId], references: [orders.id] }),
  payment: one(payments, { fields: [refunds.paymentId], references: [payments.id] }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(user, { fields: [orders.userId], references: [user.id] }),
  items: many(orderItems),
  sellerOrders: many(sellerOrders),
  payment: one(payments, { fields: [orders.id], references: [payments.orderId] }),
  refunds: many(refunds),
  shipments: many(shipments),
}));

export const sellerOrdersRelations = relations(sellerOrders, ({ one, many }) => ({
  order: one(orders, { fields: [sellerOrders.orderId], references: [orders.id] }),
  store: one(stores, { fields: [sellerOrders.storeId], references: [stores.id] }),
  items: many(orderItems),
  shipments: many(shipments),
}));

export const shipmentsRelations = relations(shipments, ({ one, many }) => ({
  order: one(orders, { fields: [shipments.orderId], references: [orders.id] }),
  sellerOrder: one(sellerOrders, { fields: [shipments.sellerOrderId], references: [sellerOrders.id] }),
  items: many(shipmentItems),
}));

export const shipmentItemsRelations = relations(shipmentItems, ({ one }) => ({
  shipment: one(shipments, { fields: [shipmentItems.shipmentId], references: [shipments.id] }),
  orderItem: one(orderItems, { fields: [shipmentItems.orderItemId], references: [orderItems.id] }),
}));

export const shippingMethodsRelations = relations(shippingMethods, ({ one }) => ({
  store: one(stores, { fields: [shippingMethods.storeId], references: [stores.id] }),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
  sellerOrder: one(sellerOrders, { fields: [orderItems.sellerOrderId], references: [sellerOrders.id] }),
}));

/* ------------------------------------------------------------------ */
/* Admin audit log                                                     */
/* ------------------------------------------------------------------ */

/** Every back-office action that changes something: who, what, on which record, and the details. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: serial().primaryKey(),
    actorId: text().references(() => user.id, { onDelete: "set null" }),
    /** e.g. "store.status", "order.return", "user.ban" */
    action: text().notNull(),
    targetType: text().notNull(),
    targetId: text().notNull(),
    detail: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_log_created_idx").on(t.createdAt), index("audit_log_target_idx").on(t.targetType, t.targetId)],
);

export const auditLogRelations = relations(auditLog, ({ one }) => ({
  actor: one(user, { fields: [auditLog.actorId], references: [user.id] }),
}));
