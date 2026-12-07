import {
  db,
  hasActiveVariants,
  inventoryMovements,
  productImages,
  products,
  productVariants,
  recordAdjustment,
  reservedUnits,
  syncVariantTotals,
} from "@repo/db";
import { ALLOWED_IMAGE_TYPES, MAX_UPLOAD_BYTES, presignUpload } from "@repo/shared/storage";
import { and, asc, desc, eq, max, sql, type SQL } from "drizzle-orm";
import { t } from "elysia";
import { HOME_CACHE_KEY, invalidate } from "./cache";
import { queues } from "./queues";

export const productBody = t.Object({
  title: t.String({ minLength: 3, maxLength: 300 }),
  brand: t.String({ minLength: 1, maxLength: 100 }),
  description: t.String({ maxLength: 10_000 }),
  bullets: t.Array(t.String({ maxLength: 300 }), { maxItems: 10 }),
  priceCents: t.Integer({ minimum: 0 }),
  stock: t.Integer({ minimum: 0 }),
  categoryId: t.Integer(),
  // Not t.UnionEnum: it carries default "draft", which t.Partial (PATCH) would fill in and unpublish the product
  status: t.Union([t.Literal("draft"), t.Literal("active"), t.Literal("archived")]),
});

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9ก-๙]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

export const uniqueSlug = (s: string) => `${slugify(s) || "item"}-${Date.now().toString(36)}`;

const extFor: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

export const presignBody = t.Object({ productId: t.Integer(), contentType: t.String(), size: t.Integer({ minimum: 1 }) });

export function presignProductImage(body: { productId: number; contentType: string; size: number }) {
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(body.contentType))
    return { error: "Unsupported image type" } as const;
  if (body.size > MAX_UPLOAD_BYTES) return { error: "File too large (max 10MB)" } as const;
  const key = `uploads/products/${body.productId}/${crypto.randomUUID()}.${extFor[body.contentType]}`;
  return { key, url: presignUpload(key, body.contentType), method: "PUT" as const, contentType: body.contentType };
}

export async function registerProductImage(productId: number, key: string) {
  if (!key.startsWith(`uploads/products/${productId}/`)) return null;
  const [{ next } = { next: 0 }] = await db
    .select({ next: sql<number>`coalesce(${max(productImages.position)} + 1, 0)` })
    .from(productImages)
    .where(eq(productImages.productId, productId));
  const [image] = await db
    .insert(productImages)
    .values({ productId, originalKey: key, position: Number(next), status: "processing" })
    .returning();
  await queues.images.add("process-product-image", { imageId: image!.id });
  return image!;
}

export async function removeProductImage(productId: number, imageId: number) {
  await db.delete(productImages).where(and(eq(productImages.id, imageId), eq(productImages.productId, productId)));
  // Keep products.image_url pointing at the first remaining ready image
  const [first] = await db
    .select({ url: productImages.url })
    .from(productImages)
    .where(and(eq(productImages.productId, productId), eq(productImages.status, "ready")))
    .orderBy(asc(productImages.position))
    .limit(1);
  await db.update(products).set({ imageUrl: first?.url ?? null }).where(eq(products.id, productId));
}

export const refreshStorefront = () => invalidate(HOME_CACHE_KEY);

/* ---------------- Variants & stock (admin and Seller Center) ---------------- */

export const variantBody = t.Object({
  color: t.Optional(t.Nullable(t.String({ maxLength: 40 }))),
  size: t.Optional(t.Nullable(t.String({ maxLength: 40 }))),
  sku: t.String({ minLength: 2, maxLength: 60, pattern: "^[A-Za-z0-9._-]+$" }),
  priceCents: t.Integer({ minimum: 0 }),
  stock: t.Integer({ minimum: 0 }),
  active: t.Optional(t.Boolean()),
});

type VariantInput = typeof variantBody.static;

const clean = (v?: string | null) => (v?.trim() ? v.trim() : null);

/** Unique-violation → friendly message (SKUs are unique across the whole marketplace) */
const skuTaken = (e: unknown) => (e as { code?: string; cause?: { code?: string } })?.code === "23505" || (e as { cause?: { code?: string } })?.cause?.code === "23505";

export async function createVariant(productId: number, body: VariantInput) {
  if (!clean(body.color) && !clean(body.size)) return { error: "ระบุสีหรือขนาดอย่างน้อยหนึ่งอย่าง" } as const;
  try {
    return await db.transaction(async (tx) => {
      const [{ next } = { next: 0 }] = await tx
        .select({ next: sql<number>`coalesce(max(${productVariants.position}) + 1, 0)::int` })
        .from(productVariants)
        .where(eq(productVariants.productId, productId));
      const [row] = await tx
        .insert(productVariants)
        .values({ productId, color: clean(body.color), size: clean(body.size), sku: body.sku.toUpperCase(), priceCents: body.priceCents, stock: body.stock, active: body.active ?? true, position: next })
        .returning();
      await recordAdjustment(tx, productId, row!.id, body.stock);
      await syncVariantTotals(tx, productId);
      return { variant: row! } as const;
    });
  } catch (e) {
    if (skuTaken(e)) return { error: "SKU นี้ถูกใช้แล้ว" } as const;
    throw e;
  }
}

export async function updateVariant(productId: number, variantId: number, body: Partial<VariantInput>) {
  try {
    return await db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(productVariants)
        .where(and(eq(productVariants.id, variantId), eq(productVariants.productId, productId)));
      if (!before) return { error: "Not found", code: 404 } as const;
      const [row] = await tx
        .update(productVariants)
        .set({
          ...(body.color !== undefined ? { color: clean(body.color) } : {}),
          ...(body.size !== undefined ? { size: clean(body.size) } : {}),
          ...(body.sku ? { sku: body.sku.toUpperCase() } : {}),
          ...(body.priceCents !== undefined ? { priceCents: body.priceCents } : {}),
          ...(body.stock !== undefined ? { stock: body.stock } : {}),
          ...(body.active !== undefined ? { active: body.active } : {}),
        })
        .where(eq(productVariants.id, variantId))
        .returning();
      if (body.stock !== undefined) await recordAdjustment(tx, productId, variantId, body.stock - before.stock);
      // Last variant switched off → the product keeps its own price/stock again
      if (!(await syncVariantTotals(tx, productId))) await tx.update(products).set({ stock: 0 }).where(eq(products.id, productId));
      return { variant: row! } as const;
    });
  } catch (e) {
    if (skuTaken(e)) return { error: "SKU นี้ถูกใช้แล้ว", code: 409 } as const;
    throw e;
  }
}

export async function deleteVariant(productId: number, variantId: number) {
  return db.transaction(async (tx) => {
    const gone = await tx
      .delete(productVariants)
      .where(and(eq(productVariants.id, variantId), eq(productVariants.productId, productId)))
      .returning();
    if (gone.length === 0) return false;
    if (!(await syncVariantTotals(tx, productId))) await tx.update(products).set({ stock: 0 }).where(eq(products.id, productId));
    return true;
  });
}

/**
 * Product edit shared by admin and seller. Stock typed in the form is recorded as an adjustment;
 * products with variants take price and stock from their variants instead.
 */
export async function patchProduct(productId: number, scope: SQL | undefined, body: Partial<typeof productBody.static>) {
  return db.transaction(async (tx) => {
    const [before] = await tx.select({ stock: products.stock }).from(products).where(and(eq(products.id, productId), scope));
    if (!before) return null;
    const variants = await hasActiveVariants(tx, productId);
    const { stock, priceCents, ...rest } = body;
    const [updated] = await tx
      .update(products)
      .set({ ...rest, ...(variants ? {} : { ...(stock !== undefined ? { stock } : {}), ...(priceCents !== undefined ? { priceCents } : {}) }) })
      .where(eq(products.id, productId))
      .returning();
    if (!variants && stock !== undefined) await recordAdjustment(tx, productId, null, stock - before.stock);
    return updated!;
  });
}

/** Available / reserved per product and variant, plus the latest stock movements. */
export async function stockReport(productId: number) {
  const [variants, reserved, movements] = await Promise.all([
    db.select().from(productVariants).where(eq(productVariants.productId, productId)).orderBy(asc(productVariants.position)),
    reservedUnits(db, productId),
    db
      .select({
        id: inventoryMovements.id,
        variantId: inventoryMovements.variantId,
        delta: inventoryMovements.delta,
        reason: inventoryMovements.reason,
        orderId: inventoryMovements.orderId,
        createdAt: inventoryMovements.createdAt,
      })
      .from(inventoryMovements)
      .where(eq(inventoryMovements.productId, productId))
      .orderBy(desc(inventoryMovements.createdAt), desc(inventoryMovements.id))
      .limit(30),
  ]);
  return { variants, reserved, movements };
}
