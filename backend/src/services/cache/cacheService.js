import Redis from "ioredis";
import { env } from "../../config/env.js";

if (!env.redisUrl) {
  throw new Error("REDIS_URL is required. Configure Redis before starting the backend.");
}

const redis = new Redis(env.redisUrl);
const pendingRequests = new Map();

  let cacheVersion = 0;

export const cacheService = {
  async get(key) {
    const value = await redis.get(key);
    return value ? JSON.parse(value) : null;
  },

  async getOrSetCache(key, fetchFunction, ttlSeconds = env.cacheTtlSeconds) {
    const cached = await this.get(key);
    if (cached !== null) return cached;

    if (pendingRequests.has(key)) {
      return pendingRequests.get(key);
    }

    const version = cacheVersion;

    const pendingRequest = (async () => {
      try {
        const value = await fetchFunction();

        if (version === cacheVersion) {
          await this.set(key, value, ttlSeconds);
        }
        
        return value;
      } finally {
        pendingRequests.delete(key);
      }
    })();

    pendingRequests.set(key, pendingRequest);
    return pendingRequest;
  },

  async set(key, value, ttlSeconds = env.cacheTtlSeconds) {
    await redis.set(key, JSON.stringify(value), "EX", ttlSeconds);
  },

  async invalidate(pattern) {
  cacheVersion++;

  let cursor = "0";

  do {
    const [nextCursor, keys] = await redis.scan(
      cursor,
      "MATCH",
      pattern,
      "COUNT",
      100
    );

    cursor = nextCursor;

    if (keys.length) await redis.del(...keys);
  } while (cursor !== "0");
}

};
