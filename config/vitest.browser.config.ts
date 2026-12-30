// Component tests in real browsers: the Web Animations API, view transitions, layout and computed styles behave as they
// do for people, which a simulated document cannot give motion components. Chromium uses the Google Chrome already
// installed (or the CHROME_PATH override), like the rendered audits; WebKit and Firefox use Playwright's own builds,
// installed once with `npm run test:browser:install` (owner decision recorded under FD-030).
import { playwright } from "@vitest/browser-playwright";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { SUITE, takeCores } from "../scripts/lib/machine/cpu-budget.ts";

// On a developer's machine the workers are this run's share of the cores; in CI Vitest chooses.
// One engine takes under two minutes, also on a busy machine, and Firefox sometimes stops answering at the end.
const cores = await takeCores(SUITE, 5 * 60_000);

const chrome =
  process.env["CHROME_PATH"] === undefined ? { channel: "chrome" } : { executablePath: process.env["CHROME_PATH"] };

export default defineConfig({
  // The app's public files, so the body font that shared/tokens.css names is drawn here as in the app (FD-032): without
  // it every engine fell back to its own system font, and text geometry differed by runner.
  publicDir: fileURLToPath(new URL("../src/interfaces/web/public", import.meta.url)),
  // Vite searches the tests for the libraries to prepare before the first one runs; one found later reloads the page under
  // running tests. On an empty cache, as in every CI run, that search failed because it reads JSX as React's, and it never
  // sees the runtime that compiling adds. So the React names lead to Preact, and the runtime is named.
  resolve: {
    alias: {
      "react/jsx-dev-runtime": "preact/jsx-dev-runtime",
      "react/jsx-runtime": "preact/jsx-runtime",
    },
  },
  optimizeDeps: { include: ["preact/jsx-dev-runtime"] },
  oxc: { jsx: { runtime: "automatic", importSource: "preact" } },
  test: {
    ...(cores === undefined ? {} : { maxWorkers: cores }),
    include: ["src/**/*.test.tsx"],
    // Screenshots of a failing test go under the ignored build output, never the repository root.
    attachmentsDir: "dist/browser-tests/attachments",
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [
        { browser: "chromium", provider: playwright({ launchOptions: chrome }) },
        { browser: "webkit" },
        { browser: "firefox" },
      ],
    },
  },
});
