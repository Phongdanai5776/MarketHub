import { db, productImages, products } from "@repo/db";
import type { ImageJob } from "@repo/shared";
import { publicUrl, storage } from "@repo/shared/storage";
import type { Job } from "bullmq";
import { and, asc, eq } from "drizzle-orm";
import sharp from "sharp";

/**
 * Downloads an uploaded original from R2, produces a large + thumbnail WebP,
 * uploads both back to R2 and marks the image ready.
 */
export async function processImage(job: Job<ImageJob>) {
  const [image] = await db.select().from(productImages).where(eq(productImages.id, job.data.imageId));
  if (!image?.originalKey) return { skipped: "missing image" };

  try {
    const original = Buffer.from(await storage.file(image.originalKey).arrayBuffer());
    const base = sharp(original, { failOn: "error" }).rotate(); // honour EXIF orientation

    const [large, thumb] = await Promise.all([
      base.clone().resize(1200, 1200, { fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer(),
      base.clone().resize(320, 320, { fit: "inside", withoutEnlargement: true }).webp({ quality: 75 }).toBuffer(),
    ]);
    await job.updateProgress(60);

    const prefix = `products/${image.productId}/${image.id}`;
    await Promise.all([
      storage.write(`${prefix}-lg.webp`, large, { type: "image/webp" }),
      storage.write(`${prefix}-sm.webp`, thumb, { type: "image/webp" }),
    ]);

    await db
      .update(productImages)
      .set({ url: publicUrl(`${prefix}-lg.webp`), thumbUrl: publicUrl(`${prefix}-sm.webp`), status: "ready" })
      .where(eq(productImages.id, image.id));

    // Keep the denormalised primary image on the product in sync
    const [first] = await db
      .select({ url: productImages.url })
      .from(productImages)
      .where(and(eq(productImages.productId, image.productId), eq(productImages.status, "ready")))
      .orderBy(asc(productImages.position))
      .limit(1);
    if (first?.url) await db.update(products).set({ imageUrl: first.url }).where(eq(products.id, image.productId));

    return { ok: true };
  } catch (err) {
    if (job.attemptsMade + 1 >= (job.opts.attempts ?? 1)) {
      await db.update(productImages).set({ status: "failed" }).where(eq(productImages.id, image.id));
    }
    throw err;
  }
}
