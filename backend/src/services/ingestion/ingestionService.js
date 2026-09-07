import { Job } from "../../models/Job.js";
import { cacheService } from "../cache/cacheService.js";
import { DomainRateLimiter } from "../rateLimiter/domainRateLimiter.js";
import { createSourceRegistry } from "./sourceRegistry.js";
import { env } from "../../config/env.js";
import { fileJobStore } from "../storage/fileJobStore.js";

let activeRun = null;
let lastRun = null;

async function persistSourceJobs(source, jobs) {
  if (env.useLocalData) {
    await fileJobStore.replaceSource(source, jobs);
    return;
  }

  const now = new Date();
  if (jobs.length) {
    await Job.bulkWrite(jobs.map((job) => ({
      updateOne: {
        filter: { source: job.source, externalId: job.externalId },
        update: { $set: { ...job, isActive: true, lastSeenAt: now } },
        upsert: true
      }
    })), { ordered: false });
  }

  // A source is deactivated only after its complete scrape and persistence succeed.
  await Job.updateMany(
    { source, lastSeenAt: { $lt: now }, isActive: true },
    { $set: { isActive: false } }
  );
}

async function executeRun(run) {
  const results = [];
  const limiter = new DomainRateLimiter();

  for (const scraper of createSourceRegistry(limiter)) {
    try {
      const jobs = await scraper.scrape();
      await persistSourceJobs(scraper.source, jobs);
      results.push({ source: scraper.source, status: "success", jobs: jobs.length });
    } catch (error) {
      results.push({ source: scraper.source, status: "failed", error: error.message });
    }
  }

  await cacheService.invalidate("jobs:*");
  run.status = results.every((result) => result.status === "success") ? "completed" : "completed_with_errors";
  run.summary = results;
  run.completedAt = new Date().toISOString();
}

export function getRefreshStatus() {
  return activeRun || lastRun || { status: "idle" };
}

export function startRefresh() {
  if (activeRun) return { started: false, run: activeRun };

  const run = {
    id: `run_${Date.now()}`,
    status: "running",
    startedAt: new Date().toISOString(),
    completedAt: null,
    summary: null
  };
  activeRun = run;

  executeRun(run)
    .catch((error) => {
      run.status = "failed";
      run.summary = [{ status: "failed", error: error.message }];
      run.completedAt = new Date().toISOString();
    })
    .finally(() => {
      lastRun = { ...run };
      activeRun = null;
    });

  return { started: true, run };
}
