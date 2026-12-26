import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BUILD_JOB, buildState, type Job } from "../../../scripts/setup/build-wait-policy.ts";

const job = (status: string, conclusion: string | null, name = BUILD_JOB): Job => ({ name, status, conclusion });

describe("waiting for the build job", () => {
  it("is ready only when the build passed", () => {
    expect(buildState([job("completed", "success")])).toBe("ready");
  });

  it.each(["failure", "cancelled", "timed_out", "skipped", null])("fails when the build ended as %s", (conclusion) => {
    expect(buildState([job("completed", conclusion)])).toBe("failed");
  });

  it.each(["queued", "in_progress", "waiting"])("waits while the build is %s", (status) => {
    expect(buildState([job(status, null)])).toBe("waiting");
  });

  it("waits while the build is not listed, whatever else passed", () => {
    expect(buildState([])).toBe("waiting");
    expect(buildState([job("completed", "success", "Verify the source")])).toBe("waiting");
  });

  it("asks for the job by the name the workflow gives it", () => {
    const workflow = readFileSync(".github/workflows/check-and-release.yml", "utf8");
    expect(workflow).toMatch(new RegExp(`^  build:\\n    name: ${BUILD_JOB}$`, "mu"));
  });
});
