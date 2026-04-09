import { createHash } from "node:crypto";
import { createRedisConnection } from "@mergetasks/queues";
import { Redis } from "ioredis";

let redis: Redis | null = null;

function getOptionalRedis(): Redis | null {
  if (redis === null && process.env.REDIS_URL?.trim()) {
    try {
      redis = createRedisConnection();
    } catch {
      return null;
    }
  }
  return redis;
}

/**
 * JSON cache for supplier search (tenant + hashed query). TTL 0 or missing Redis → skip.
 */
export async function cachedSupplierSearchJson<T extends object>(
  tenantSlug: string,
  cacheKeyParts: string,
  ttlSec: number,
  miss: () => Promise<T>,
): Promise<{ data: T; cache: "hit" | "miss" | "skip" }> {
  if (ttlSec <= 0) {
    return { data: await miss(), cache: "skip" };
  }

  const r = getOptionalRedis();
  if (!r) {
    return { data: await miss(), cache: "skip" };
  }

  const h = createHash("sha256")
    .update(cacheKeyParts)
    .digest("hex")
    .slice(0, 24);
  const key = `mt:supplier:search:${tenantSlug}:${h}`;

  const hit = await r.get(key);
  if (hit) {
    try {
      return { data: JSON.parse(hit) as T, cache: "hit" };
    } catch {
      await r.del(key);
    }
  }

  const data = await miss();
  await r.set(key, JSON.stringify(data), "EX", ttlSec);
  return { data, cache: "miss" };
}

export async function closeSupplierCacheRedis(): Promise<void> {
  if (redis) {
    await redis.quit();
    redis = null;
  }
}
