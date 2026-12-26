import process from "node:process";
import { setTimeout as delay } from "node:timers/promises";
import { BUILD_JOB, buildState, type Job } from "./build-wait-policy.ts";

// Waits, in a CI lane, until the build job of this run has passed. It asks for the job and not for the artifact: when a
// whole run is started again, the site of the earlier attempt is still kept and must not be mistaken for the new one.
// The build job may take five minutes, so six without an answer is a failure, and so is a build that did not pass.

const LIMIT = 6 * 60_000;
const PAUSE = 3_000;

const setting = (name: string): string => {
  const value = process.env[name];
  if (value === undefined || value === "") throw new Error(`${name} is not set; this script runs in a CI lane.`);
  return value;
};
const url = `${setting("GITHUB_API_URL")}/repos/${setting("GITHUB_REPOSITORY")}/actions/runs/${setting("GITHUB_RUN_ID")}/jobs?filter=latest&per_page=100`;
const headers = { Accept: "application/vnd.github+json", Authorization: `Bearer ${setting("GH_TOKEN")}` };

const started = performance.now();
let problem: string;
for (;;) {
  try {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`GitHub answered ${String(response.status)}`);
    const state = buildState(((await response.json()) as { jobs: Job[] }).jobs);
    if (state === "failed") {
      console.error(`::error::The job "${BUILD_JOB}" did not pass, so this lane has no site to check.`);
      process.exit(1);
    }
    if (state === "ready") break;
    problem = "it had not finished";
  } catch (error) {
    // One unanswered question says nothing about the build, so it is asked again until the limit.
    problem = error instanceof Error ? error.message : String(error);
  }
  if (performance.now() - started > LIMIT) {
    console.error(`::error::No passed "${BUILD_JOB}" job within ${String(LIMIT / 60_000)} minutes: ${problem}.`);
    process.exit(1);
  }
  await delay(PAUSE);
}
console.log(`The site is built. This lane waited ${((performance.now() - started) / 1000).toFixed(0)} s for it.`);
