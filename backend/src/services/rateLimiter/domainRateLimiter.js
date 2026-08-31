import { env } from "../../config/env.js";

// A process-local limiter protects each upstream hostname independently.
const buckets = new Map();

export class DomainRateLimiter {
  constructor(requestsPerSecond = env.upstreamRequestsPerSecond) {
    this.intervalMs = Math.max(1, 1000 / requestsPerSecond);
  }

  async acquire(url) {
    const domain = new URL(url).hostname;
    const nextAllowedAt = Math.max(Date.now(), buckets.get(domain) || 0);
    buckets.set(domain, nextAllowedAt + this.intervalMs);
    const delay = nextAllowedAt - Date.now();
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
  }
}
