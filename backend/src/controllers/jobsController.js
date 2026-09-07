import { Job } from "../models/Job.js";
import { cacheService } from "../services/cache/cacheService.js";
import { getRefreshStatus, startRefresh } from "../services/ingestion/ingestionService.js";
import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const getJobs = asyncHandler(async (req, res) => {

    const { location, company, type } = req.query;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

    if (type && !["job", "internship"].includes(type)) {
      throw new ApiError(400, "type must be job or internship");
    }

    const key = `jobs:page=${page}:limit=${limit}:location=${location || ""}:company=${company || ""}:type=${type || ""}`;

    const filter = { isActive: true };
    if (location) filter.location = { $regex: escapeRegex(location), $options: "i" };
    if(location && typeof location !== "string"){
      throw new ApiError(400, "location must be a string");
    }
    if (company) filter.company = { $regex: escapeRegex(company), $options: "i" };
    if(company && typeof company !== "string"){
      throw new ApiError(400, "company must be a string");
    }
    if (type) filter.type = type;

    const response = await cacheService.getOrSetCache(key, async () => {
      const [jobs, total] = await Promise.all([
        Job.find(filter).sort({ postedAt: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
        Job.countDocuments(filter)
      ]);

      return new ApiResponse(200, "Jobs fetched successfully", {
        jobs,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) }
      });
    });

    return res.status(200).json(response);
});

export const refreshJobs = asyncHandler(async (_req, res) => {
  const result = startRefresh();
  const statusCode = result.started ? 202 : 409;
  return res.status(statusCode).json(new ApiResponse(
    statusCode,
    result.started ? "run started" : "run already in progress",
    result.run
  ));
});

export const refreshStatus = asyncHandler(async (_req, res) =>
  res.status(200).json(new ApiResponse(200, "Refresh status fetched successfully", getRefreshStatus()))
);
