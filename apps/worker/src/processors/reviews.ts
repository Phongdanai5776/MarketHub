import { db, products, reviews } from "@repo/db";
import type { ReviewJob } from "@repo/shared";
import type { Job } from "bullmq";
import { avg, count, eq } from "drizzle-orm";

export async function processReview(job: Job<ReviewJob>) {
  const { productId } = job.data;
  const [agg] = await db
    .select({ avg: avg(reviews.rating), count: count() })
    .from(reviews)
    .where(eq(reviews.productId, productId));
  const ratingAvg = Math.round(Number(agg?.avg ?? 0) * 10) / 10;
  await db.update(products).set({ ratingAvg, ratingCount: agg?.count ?? 0 }).where(eq(products.id, productId));
  return { ratingAvg, ratingCount: agg?.count ?? 0 };
}
