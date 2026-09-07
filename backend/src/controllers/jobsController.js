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

    const { location, company, page, limit, type } = req.query;

    if (page !== undefined && (!Number.isInteger(Number(page)) || Number(page) < 1)) {
      throw new ApiError(400, "Page must be a positive integer");
    }
    const currentPage = page ? Number(page) : 1;

    if( limit !== undefined && (!Number.isInteger(Number(limit)) || Number(limit) < 1 || Number(limit) > 100)){
      throw new ApiError(400, "Limit must be a positive integer between 1 and 100");
    }
    
    const pageLimit = limit ? Number(limit) : 10;
    if (type && !["job", "internship"].includes(type)) {
      throw new ApiError(400, "type must be job or internship");
    }

    const key = `jobs:page=${currentPage}:limit=${pageLimit}:location=${location || ""}:company=${company || ""}:type=${type || ""}`;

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
        Job.find(filter).sort({ postedAt: -1, createdAt: -1 }).skip((currentPage - 1) * pageLimit).limit(pageLimit).lean(),
        Job.countDocuments(filter)
      ]);

      return new ApiResponse(200, "Jobs fetched successfully", {
        jobs,
        pagination: { page: currentPage, limit: pageLimit, total, pages: Math.ceil(total / pageLimit) }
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
