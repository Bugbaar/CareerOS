import { readFile, writeFile } from "node:fs/promises";
import { stat } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const jobsFile = path.resolve(process.cwd(), "src/data/jobs.js");

async function readJobs() {
  const { mtimeMs } = await stat(jobsFile);
  const moduleUrl = `${pathToFileURL(jobsFile).href}?v=${mtimeMs}`;
  const module = await import(moduleUrl);
  return module.localJobs || [];
}

async function writeJobs(jobs) {
  const contents = `export const localJobs = ${JSON.stringify(jobs, null, 2)};\n`;
  await writeFile(jobsFile, contents, "utf8");
}

export const fileJobStore = {
  read: readJobs,
  async replaceSource(source, jobs) {
    const existing = await readJobs();
    await writeJobs([...existing.filter((job) => job.source !== source), ...jobs]);
  }
};
