import { RedisClient } from "bun";

/**
 * Tiny read-through cache on Redis 8 using Bun's native Redis client.
 * Used for hot, rarely-changing reads (home page, categories).
 */
const redis = new RedisClient(process.env.REDIS_URL ?? "redis://localhost:6379");
export const HOME_CACHE_KEY = "home:v3";

export async function cached<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
  try {
    const hit = await redis.get(`cache:${key}`);
    if (hit) return JSON.parse(hit) as T;
  } catch (err) {
    console.warn("[cache] read failed", err);
  }
  const value = await load();
  try {
    await redis.set(`cache:${key}`, JSON.stringify(value));
    await redis.expire(`cache:${key}`, ttlSeconds);
  } catch (err) {
    console.warn("[cache] write failed", err);
  }
  return value;
}

export async function invalidate(...keys: string[]) {
  try {
    await Promise.all(keys.map((k) => redis.del(`cache:${k}`)));
  } catch (err) {
    console.warn("[cache] invalidate failed", err);
  }
}
