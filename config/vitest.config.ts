import { configDefaults, defineConfig } from "vitest/config";
import { SUITE, takeCores } from "../scripts/lib/machine/cpu-budget.ts";

// On a developer's machine the workers are this run's share of the cores; in CI Vitest chooses.
const cores = await takeCores(SUITE);

export default defineConfig({
  resolve: {
    alias: {
      "react/jsx-dev-runtime": "preact/jsx-dev-runtime",
      "react/jsx-runtime": "preact/jsx-runtime",
    },
  },
  test: {
    ...(cores === undefined ? {} : { maxWorkers: cores }),
    setupFiles: ["tests/setup/fast-check.ts"],
    // Two projects, so `npm test` measures coverage only where it is reported. The tooling tests in tests/scripts test
    // scripts/, which coverage does not measure, and V8 coverage slowed their per-pixel PNG checks tenfold (78 s against
    // 8 s for the Pages assembly test), so they run in their own pass without it.
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          // Threads start faster than separate processes, and each file still gets its own isolated environment. A unit
          // test cannot call process.chdir there; the script tests keep separate processes.
          pool: "threads",
          include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
          exclude: [...configDefaults.exclude, "tests/scripts/**"],
        },
      },
      { extends: true, test: { name: "scripts", include: ["tests/scripts/**/*.test.ts"] } },
    ],
    // Measured on every `npm test`; scripts/verify/code/coverage.ts holds the ratchet.
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts", "src/**/*.tsx"],
      exclude: ["src/**/*.test.ts", "src/**/*.test.tsx", "src/**/*.d.ts"],
      reporter: ["json-summary"],
      reportsDirectory: "dist/coverage",
    },
  },
});
