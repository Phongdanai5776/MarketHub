import {
  categories,
  attributes,
  coupons,
  db,
  homepageBanners,
  homepageRecommendations,
  isMarketHubProduct,
  orderItems,
  orders,
  productImages,
  productAttributeValues,
  products,
  productVariants,
  reviews,
  user,
} from "@repo/db";
import { and, asc, count, desc, eq, gte, ilike, inArray, lte, ne, or, sql, type SQL } from "drizzle-orm";
import { Elysia, t } from "elysia";
import { cached, HOME_CACHE_KEY } from "../lib/cache";
import { queues } from "../lib/queues";
import { authPlugin } from "../plugins/auth";

/** Columns returned for product cards everywhere in the storefront */
export const productCard = {
  id: products.id,
  slug: products.slug,
  title: products.title,
  brand: products.brand,
  priceCents: products.priceCents,
  imageUrl: products.imageUrl,
  ratingAvg: products.ratingAvg,
  ratingCount: products.ratingCount,
  soldCount: products.soldCount,
  stock: products.stock,
  currency: products.currency,
};

const active = and(eq(products.status, "active"), isMarketHubProduct)!;

const sorts = {
  relevance: [desc(products.soldCount), desc(products.id)],
  "price-asc": [asc(products.priceCents), desc(products.id)],
  "price-desc": [desc(products.priceCents), desc(products.id)],
  rating: [desc(products.ratingAvg), desc(products.ratingCount)],
  newest: [desc(products.createdAt), desc(products.id)],
  sales: [desc(products.soldCount), desc(products.id)],
} as const;

const contains = (value: string) => `%${value.replace(/[\\%_]/g, "\\$&")}%`;

async function receivedProduct(userId: string, productId: number) {
  const [purchase] = await db.select({ id: orderItems.id }).from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(and(eq(orders.userId, userId), eq(orderItems.productId, productId), eq(orders.status, "delivered")))
    .limit(1);
  return !!purchase;
}

function searchWord(word: string) {
  const pattern = contains(word);
  return or(
    ilike(products.title, pattern),
    ilike(products.brand, pattern),
    sql`exists (select 1 from categories c where c.id = products.category_id and (c.name ilike ${pattern} or c.slug ilike ${pattern}))`,
    sql`exists (select 1 from product_variants v where v.product_id = products.id and v.active and v.sku ilike ${pattern})`,
  )!;
}

export const catalogRoutes = new Elysia({ prefix: "/api" })
  .use(authPlugin)

  .get(
    "/categories",
    () => cached("categories", 300, () => db.select().from(categories).orderBy(asc(categories.position))),
    { detail: { tags: ["Catalog"] } },
  )
  .get("/deals", () => db.select({
    id: coupons.id, code: coupons.code, type: coupons.type, value: coupons.value, description: coupons.description,
    minSubtotalCents: coupons.minSubtotalCents, maxDiscountCents: coupons.maxDiscountCents, endsAt: coupons.endsAt,
  }).from(coupons).where(and(
    eq(coupons.active, true),
    eq(coupons.featured, true),
    sql`(${coupons.startsAt} is null or ${coupons.startsAt} <= now())`,
    sql`${coupons.endsAt} > now()`,
    sql`(${coupons.usageLimit} is null or ${coupons.usedCount} < ${coupons.usageLimit})`,
  )).orderBy(asc(coupons.endsAt)).limit(8))

  .get(
    "/home",
    () =>
      cached(HOME_CACHE_KEY, 60, async () => {
        const [bestSellers, topRated, cats, newest, banners, recommended] = await Promise.all([
          db.select(productCard).from(products).where(active).orderBy(desc(products.soldCount)).limit(12),
          db.select(productCard).from(products)
            .where(and(active, gte(products.ratingCount, 3)))
            .orderBy(desc(products.ratingAvg), desc(products.ratingCount)).limit(12),
          db.select().from(categories).orderBy(asc(categories.position)),
          db.select(productCard).from(products).where(active).orderBy(...sorts.newest).limit(12),
          db.select().from(homepageBanners).where(eq(homepageBanners.active, true))
            .orderBy(asc(homepageBanners.position), asc(homepageBanners.id)),
          db.select(productCard).from(homepageRecommendations)
            .innerJoin(products, eq(homepageRecommendations.productId, products.id)).where(active)
            .orderBy(asc(homepageRecommendations.position), asc(products.id)).limit(12),
        ]);

        // Four products per category for the "shop by category" cards
        const categoryCards = await Promise.all(
          cats.map(async (c) => ({
            ...c,
            products: await db
              .select({ id: products.id, slug: products.slug, title: products.title, imageUrl: products.imageUrl })
              .from(products)
              .where(and(active, eq(products.categoryId, c.id)))
              .orderBy(desc(products.soldCount))
              .limit(4),
          })),
        );
        return { bestSellers, topRated, newest, banners, recommended, categories: categoryCards };
      }),
    { detail: { tags: ["Catalog"] } },
  )

  .get(
    "/products",
    async ({ query }) => {
      const page = query.page ?? 1;
      const limit = Math.min(query.limit ?? 24, 60);
      const filters: SQL[] = [active];

      const term = query.q?.trim();
      if (term) filters.push(...term.split(/\s+/).slice(0, 6).map(searchWord));
      let category: typeof categories.$inferSelect | undefined;
      if (query.category) {
        [category] = await db.select().from(categories).where(eq(categories.slug, query.category));
        filters.push(eq(products.categoryId, category?.id ?? -1));
      }
      if (query.minPrice != null) filters.push(gte(products.priceCents, query.minPrice * 100));
      if (query.maxPrice != null) filters.push(lte(products.priceCents, query.maxPrice * 100));
      if (query.rating != null) filters.push(gte(products.ratingAvg, query.rating));
      if (query.stock === "in") filters.push(gte(products.stock, 1));
      if (query.stock === "out") filters.push(eq(products.stock, 0));

      // Brand facet is computed before applying the brand filter itself
      const facetWhere = and(...filters);
      const brands = query.brand?.split(",").filter(Boolean) ?? [];
      if (brands.length) filters.push(inArray(products.brand, brands));
      const where = and(...filters);

      const sort = query.sort ?? "relevance";
      const ranking = term && sort === "relevance"
        ? [sql`case
            when exists (select 1 from product_variants v where v.product_id = products.id and v.active and lower(v.sku) = lower(${term})) then 0
            when lower(${products.title}) = lower(${term}) then 1
            when ${products.title} ilike ${contains(term)} then 2
            else 3 end`, ...sorts.relevance]
        : sorts[sort];
      const [items, [{ total } = { total: 0 }], brandFacet] = await Promise.all([
        db.select(productCard).from(products).where(where)
          .orderBy(...ranking)
          .limit(limit).offset((page - 1) * limit),
        db.select({ total: count() }).from(products).where(where),
        db.select({ brand: products.brand, count: count() }).from(products)
          .where(facetWhere).groupBy(products.brand).orderBy(desc(count())).limit(20),
      ]);

      return { items, total, page, pageSize: limit, totalPages: Math.ceil(total / limit), category, facets: { brands: brandFacet } };
    },
    {
      query: t.Object({
        q: t.Optional(t.String({ maxLength: 200 })),
        category: t.Optional(t.String()),
        brand: t.Optional(t.String()),
        store: t.Optional(t.String({ maxLength: 100 })),
        stock: t.Optional(t.UnionEnum(["in", "out"])),
        minPrice: t.Optional(t.Numeric({ minimum: 0 })),
        maxPrice: t.Optional(t.Numeric({ minimum: 0 })),
        rating: t.Optional(t.Numeric({ minimum: 0, maximum: 5 })),
        sort: t.Optional(t.UnionEnum(["relevance", "price-asc", "price-desc", "rating", "newest", "sales"])),
        page: t.Optional(t.Numeric({ minimum: 1 })),
        limit: t.Optional(t.Numeric({ minimum: 1, maximum: 60 })),
      }),
      detail: { tags: ["Catalog"] },
    },
  )

  .get(
    "/products/:slug",
    async ({ params, status }) => {
      const product = await db.query.products.findFirst({
        where: and(eq(products.slug, params.slug), active),
        with: {
          category: true,
          variants: {
            where: eq(productVariants.active, true),
            orderBy: asc(productVariants.position),
            columns: { id: true, sku: true, color: true, size: true, priceCents: true, stock: true },
          },
          images: {
            where: eq(productImages.status, "ready"),
            orderBy: asc(productImages.position),
          },
        },
      });
      if (!product) return status(404, { message: "Product not found" });

      const [related, histogram, specifications] = await Promise.all([
        db.select(productCard).from(products)
          .where(and(active, eq(products.categoryId, product.categoryId), ne(products.id, product.id)))
          .orderBy(desc(products.soldCount)).limit(12),
        db.select({ rating: reviews.rating, count: count() }).from(reviews)
          .where(eq(reviews.productId, product.id)).groupBy(reviews.rating),
        db.select({ name: attributes.name, value: productAttributeValues.value }).from(productAttributeValues)
          .innerJoin(attributes, eq(productAttributeValues.attributeId, attributes.id))
          .where(eq(productAttributeValues.productId, product.id)).orderBy(asc(attributes.name)),
      ]);
      return { product, related, histogram, specifications };
    },
    { params: t.Object({ slug: t.String() }), detail: { tags: ["Catalog"] } },
  )

  .get(
    "/reviews/:id",
    async ({ params, query }) => {
      const page = query.page ?? 1;
      const limit = 10;
      const rows = await db
        .select({
          id: reviews.id,
          rating: reviews.rating,
          title: reviews.title,
          body: reviews.body,
          verifiedPurchase: reviews.verifiedPurchase,
          createdAt: reviews.createdAt,
          author: user.name,
          authorImage: user.image,
        })
        .from(reviews)
        .innerJoin(products, eq(products.id, reviews.productId))
        .innerJoin(user, eq(user.id, reviews.userId))
        .where(and(eq(reviews.productId, params.id), active))
        .orderBy(desc(reviews.createdAt))
        .limit(limit)
        .offset((page - 1) * limit);
      return { items: rows, page };
    },
    {
      params: t.Object({ id: t.Numeric() }),
      query: t.Object({ page: t.Optional(t.Numeric({ minimum: 1 })) }),
      detail: { tags: ["Reviews"] },
    },
  )

  .get("/reviews/:id/eligibility", async ({ user: me, params }) => ({
    eligible: await receivedProduct(me.id, params.id),
  }), { auth: true, params: t.Object({ id: t.Numeric() }) })
  .post(
    "/reviews/:id",
    async ({ params, body, user: me, status }) => {
      const [product] = await db.select({ id: products.id }).from(products).where(and(eq(products.id, params.id), active));
      if (!product) return status(404, { message: "Product not found" });

      if (!(await receivedProduct(me.id, params.id)))
        return status(403, { message: "เขียนรีวิวได้เมื่อได้รับสินค้าที่สั่งซื้อแล้ว" });

      const [review] = await db
        .insert(reviews)
        .values({ productId: params.id, userId: me.id, ...body, verifiedPurchase: true })
        .onConflictDoUpdate({
          target: [reviews.productId, reviews.userId],
          set: { rating: body.rating, title: body.title, body: body.body, verifiedPurchase: true, createdAt: new Date() },
        })
        .returning();

      // Recompute the product's average rating asynchronously
      await queues.reviews.add("recompute-rating", { productId: params.id });
      return review;
    },
    {
      auth: true,
      params: t.Object({ id: t.Numeric() }),
      body: t.Object({
        rating: t.Integer({ minimum: 1, maximum: 5 }),
        title: t.String({ minLength: 1, maxLength: 120 }),
        body: t.String({ minLength: 1, maxLength: 5000 }),
      }),
      detail: { tags: ["Reviews"] },
    },
  );
