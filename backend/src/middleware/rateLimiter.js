import ApiError from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { TokenBucket } from "../utils/TokenBucket.js";

const generalBucket = new TokenBucket(60, 1, "general");
const refreshBucket = new TokenBucket(2, 1 / 30, "refresh");

function clientId(req) {
  return req.ip || req.user?.id || "anonymous";
}

function rateLimit(bucket, message) {
  return asyncHandler(async (req, _res, next) => {
    if (!(await bucket.isAllowed(clientId(req)))) {
      throw new ApiError(429, message);
    }
    next();
  });
}

export const generalRateLimiter = rateLimit(generalBucket, "Too many requests. Please try again later.");
export const refreshRateLimiter = rateLimit(refreshBucket, "Refresh rate limit exceeded. Please try again later.");
