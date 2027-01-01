import type { PartialStrykerOptions } from "@stryker-mutator/api/core";
import { SUITE, takeCores } from "../scripts/lib/machine/cpu-budget.ts";

/** Longer than the whole run takes with the fewest cores. */
const LONGEST_RUN = 60 * 60_000;
// Stryker starts one test process per core of this run's share; in CI it chooses by itself.
const cores = await takeCores(SUITE, LONGEST_RUN);

const options: PartialStrykerOptions = {
  ...(cores === undefined ? {} : { concurrency: cores }),
  testRunner: "vitest",
  vitest: { configFile: "config/vitest.mutation.config.ts" },
  mutate: ["src/core/**/*.ts", "!src/core/**/*.test.ts"],
  coverageAnalysis: "perTest",
  ignorePatterns: ["dist", ".git", ".claude", "design", "docs", "scripts", "private", ".Monthly Exports"],
  // Checked by the compiler already, and the lint examples hold code that Stryker cannot read.
  disableTypeChecks: "src/core/**/*.ts",
  tempDirName: "dist/stryker-tmp",
  cleanTempDir: "always",
  reporters: ["clear-text", "json"],
  jsonReporter: { fileName: "dist/mutation/report.json" },
  thresholds: { high: 90, low: 80, break: 80 },
  ignoreStatic: true,
};

export default options;
