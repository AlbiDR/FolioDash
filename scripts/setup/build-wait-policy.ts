// What a lane does while the site it audits is still being built. The lanes start beside the build job
// (docs/operations/github-actions.md#lanes), so each one asks GitHub how that job stands before it takes the site.

/** The display name of the build job in check-and-release.yml. */
export const BUILD_JOB = "Build the site";

export interface Job {
  readonly name: string;
  readonly status: string;
  readonly conclusion: string | null;
}

export type BuildState = "ready" | "waiting" | "failed";

/**
 * Only a build that passed is ready. A job that is not listed yet is waited for; one that ended in any other way
 * (failed, cancelled, timed out, skipped) will never give a site.
 */
export function buildState(jobs: readonly Job[]): BuildState {
  const build = jobs.find((job) => job.name === BUILD_JOB);
  if (build?.status !== "completed") return "waiting";
  return build.conclusion === "success" ? "ready" : "failed";
}
