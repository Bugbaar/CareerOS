import Redis from "ioredis";
import { env } from "../config/env.js";

const redis = env.redisUrl
  ? new Redis(env.redisUrl, { maxRetriesPerRequest: 1, enableOfflineQueue: false })
  : null;
const memoryBuckets = new Map();

const MEMORY_BUCKET_TTL = env.memoryUsageTimeLimit;
const MAX_MEMORY_BUCKETS = env.maxMemoryBuckets;
const LUA_TOKEN_BUCKET = `
  local countKey = KEYS[1]
  local refillKey = KEYS[2]
  local capacity = tonumber(ARGV[1])
  local refillRate = tonumber(ARGV[2])
  local now = tonumber(ARGV[3])
  local lastRefill = redis.call('GET', refillKey)
  local count = redis.call('GET', countKey)
  local lastRefillTime = lastRefill and tonumber(lastRefill) or now
  local tokens = count and tonumber(count) or capacity
  local elapsed = (now - lastRefillTime) / 1000
  local added = math.floor(elapsed * refillRate)
  tokens = math.min(capacity, tokens + added)

  if tokens <= 0 then return 0 end
  tokens = tokens - 1
  local newRefillTime = lastRefillTime + (added * 1000 / refillRate)
  redis.call('SET', countKey, tokens, 'EX', 60)
  redis.call('SET', refillKey, newRefillTime, 'EX', 60)
  return 1
`;

function memoryAllowed(key, capacity, refillRate) {
  const now = Date.now();
  const current = memoryBuckets.get(key);

  if (current && now - current.updatedAt > MEMORY_BUCKET_TTL) {
    memoryBuckets.delete(key);
  }

  const bucket = memoryBuckets.get(key) || { tokens: capacity, updatedAt: now };

  const elapsedSeconds = (now - bucket.updatedAt) / 1000;

  bucket.tokens = Math.min(
    capacity,
    bucket.tokens + elapsedSeconds * refillRate
  );

  bucket.updatedAt = now;

  if (bucket.tokens < 1) {
    memoryBuckets.set(key, bucket);
    return false;
  }

  bucket.tokens -= 1;
  memoryBuckets.set(key, bucket);

  if (memoryBuckets.size > MAX_MEMORY_BUCKETS) {
    const oldestKey = memoryBuckets.keys().next().value;
    memoryBuckets.delete(oldestKey);
  }

  return true;
}

export class TokenBucket {
  constructor(capacity, refillRate, namespace = "api") {
    this.capacity = capacity;
    this.refillRate = refillRate;
    this.namespace = namespace;
  }

  async isAllowed(clientId) {
    const id = encodeURIComponent(clientId || "anonymous");
    const memoryKey = `${this.namespace}:${id}`;

    if (!redis) return memoryAllowed(memoryKey, this.capacity, this.refillRate);

    try {
      const result = await redis.eval(
        LUA_TOKEN_BUCKET,
        2,
        `rate_limit:${this.namespace}:${id}:count`,
        `rate_limit:${this.namespace}:${id}:lastRefill`,
        this.capacity,
        this.refillRate,
        Date.now()
      );
      return result === 1;
    } catch (error) {
      // Redis is optional for local development and should not make the API unavailable.
      return memoryAllowed(memoryKey, this.capacity, this.refillRate);
    }
  }
}
