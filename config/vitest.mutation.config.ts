import { defineConfig } from "vitest/config";

// The tests that Stryker runs against each deliberate mistake: the kernel's own. Tests that open a whole demo account
// reach the kernel too, but Stryker counts every step they take, and one then needed over 30 s instead of 0.7 s.
export default defineConfig({
  test: {
    setupFiles: ["tests/setup/fast-check.ts"],
    include: ["src/core/**/*.test.ts"],
  },
});
