import { Router } from "express";
import { getJobs, refreshJobs, refreshStatus } from "../controllers/jobsController.js";
import { generalRateLimiter, refreshRateLimiter } from "../middleware/rateLimiter.js";

const router = Router();
router.get("/refresh/status", generalRateLimiter, refreshStatus);
router.post("/refresh", refreshRateLimiter, refreshJobs);
router.get("/", generalRateLimiter, getJobs);

export default router;
