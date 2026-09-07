import "dotenv/config";

const memoryBucketTtl = Number(
  process.env.MEMORY_BUCKET_TTL || 10 * 60 * 1000
);

const maxMemoryBuckets = Number(
  process.env.MAX_MEMORY_BUCKETS || 10_000
);

if (!Number.isFinite(memoryBucketTtl) || memoryBucketTtl <= 0) {
  throw new Error("MEMORY_BUCKET_TTL must be a positive number");
}

if (!Number.isInteger(maxMemoryBuckets) || maxMemoryBuckets <= 0) {
  throw new Error("MAX_MEMORY_BUCKETS must be a positive integer");
}

export const env = {
  port: Number(process.env.PORT || 8000),
  mongoUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/careeros",
  useLocalData: process.env.USE_LOCAL_DATA === "true",
  redisUrl: process.env.REDIS_URL || "",
  cacheTtlSeconds: Number(process.env.CACHE_TTL_SECONDS || 300),
  upstreamRequestsPerSecond: Number(
    process.env.UPSTREAM_REQUESTS_PER_SECOND || 1
  ),
  amazonUrl:
    process.env.AMAZON_JOBS_URL ||
    "https://www.amazon.jobs/en/search.json",

  memoryBucketTtl,
  maxMemoryBuckets
};