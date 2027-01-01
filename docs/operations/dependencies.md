# Dependency maintenance

This document owns how dependencies are audited and updated, the security override in force, and the recorded purpose, version, licence and footprint of the development dependencies. Run `npm ci --ignore-scripts`, `npm run audit:dependencies` and `npm run verify` after a dependency change. The audit covers production dependencies (`--omit=dev`) and fails on moderate or greater severity. Do not dismiss an alert or lower the threshold as a substitute for a fix.

Status: **Maintained reference. The audit covers production dependencies only; development tooling is excluded while GHSA-fc5q-39xc-vjpf (picomatch) has no patched release.**

## Audit scope

Development tooling is excluded (maintainer decision, 2026-11-17): GHSA-fc5q-39xc-vjpf (picomatch ReDoS, high, no patched version; 4.0.7 is the latest release) is reachable only through vite and vitest at build and test time and is not shipped. Run `npm audit --audit-level=moderate` without the flag to see the full tree and restore the full gate once picomatch publishes a fix.

## Current security override

`package.json` overrides minimatch to the exact patched release `11.0.33`. The locked package is used by Stryker core 10.3.0 (ESLint and typescript-eslint, the other users, were removed on 2026-12-20), whose latest release still requests vulnerable version 10.

The override addresses [GHSA-g3hv-75wg-m249 / CVE-2026-118764](https://github.com/advisories/GHSA-g3hv-75wg-m249), tracked by [Dependabot alert 1](https://github.com/AlbiDR/FolioDash/security/dependabot/1). Crafted glob patterns can amplify preprocessing work and consume excessive CPU/memory. This dependency is development tooling, not part of the browser's bank statement reader.

The advisory identifies 11.0.1 as the first patched release. The override applies to all minimatch requests; review its scope when dependencies change. Version 11.0.33 supports the project's Node 26 CI version. Remove it when the parent packages naturally resolve to patched versions, after a clean install, audit and project checks pass.

Recorded verification of this major-version override (applied at 11.0.1; the pin was later raised to 11.0.10 and then 11.0.33):

- Clean `npm ci --ignore-scripts` succeeds and `npm run audit:dependencies` reports zero vulnerabilities.
- All 536 tests, type checking, linting, production build, PWA and Apps Script bundle checks pass.
- (2026-11, ESLint era) ESLint's complete before/after file lists are identical: 142 files, zero errors and warnings. This checks that the glob-library change did not quietly omit lint targets.
- `npm ls minimatch` shows only 11.0.1 across the affected dependency chains.

The lockfile also synchronises its root Node requirement with the existing `package.json` requirement of `>=22.18.0`; the declared supported version was not changed by this fix.

## Keeping current

Decided 2026-12-20. Nothing here depends on a person remembering, on Dependabot or on an account outside the repository.

- **Weekly, automatic, in three jobs** (Monday 06:11 UTC), so that no package's code ever runs beside a token that can write (since 2026-12-26; one job did all of it before).
  1. `find-updates` checks out `beta` and runs `node scripts/audit/dependencies/outdated.ts --apply --hold-workflows`, which uses Node and npm alone and runs no package. It moves every npm package to the newest release of the **same major line** (below 1.0 the minor is the breaking part) and writes the change down with its SHA-256.
  2. `check-updates` applies that change, installs the new packages and runs `npm run verify`, with read access only.
  3. `update-dependencies` runs only when the check is green. It compares the SHA-256, refuses any file but `package.json`, `package-lock.json` and `config/pending-majors.json`, and pushes one commit to `beta`. The new packages never ran near this job.

  The commit carries the author of `beta`'s previous commit, so the contributors list and `verify:contributors` are unchanged. A push made with the workflow token starts no run, so releasing `stable` repeats every lane on the combined state before anything is published. A red job changes nothing; a person or an agent fixes it. This limits what a bad package can do to the repository during the check; it does not prove that a new release is good.

- **Actions and Playwright wait for a person.** GitHub refuses a push that changes a workflow file when it is made with the workflow token, and the pinned actions, the Playwright image and the `playwright` package that must match it live there. The run names a newer one in a warning. Apply it with `node scripts/audit/dependencies/outdated.ts --apply`, then run `npm run verify:workflows` and `npm run verify`.
- **When a formatter or linter update asks for changed source,** the check turns red instead of rewriting files. Apply the update by hand, run `npm run format` and commit both.
- **Majors are held, never applied.** Each new major (npm package, action, or a newer Node LTS line) is recorded in `config/pending-majors.json` with the date it was first seen. The date stays while the same major waits, so the age is visible. `npm run doctor` lists them, oldest first, as a `Majors` warning.
- **Taking a major is a task.** Read the release notes, change the code it needs, run `npm run verify`, then commit. The entry leaves the record on the next weekly run. Report to the owner before starting one; do not leave one aging without saying so.
- **By hand.** `npm run audit:outdated` prints the same report and changes nothing; add `--apply` to edit the files.
- **Not covered by the weekly run:** the browser lanes (they run when `stable` is released), real Google sign-in and physical devices.

## Later Dependabot alerts

Alerts 8 and 10 identified later vulnerabilities in minimatch; the override was raised to 11.0.10, which also fixes the subsequent low-severity GHSA-3924-r96c-gp9w advisory. Alerts 9, 11 and 12 identified Windows command or argument injection in cross-spawn; the lockfile resolves 7.1.2, newer than the listed fixes (reviewed 2026-12-06). Both packages are development-only transitive dependencies. Alerts 15, 16 and 17 identified three more in minimatch, fixed by 11.0.25 at the latest; the override is 11.0.33 and the lockfile resolves its helper `@isaacs/nonrecursive-glob-match` to 1.1.15, so `npm audit` of the full tree reports nothing (reviewed 2027-01-01). Reconsider the minimatch override when parent packages resolve to a patched release without it.

## Compiler and linter: TypeScript 7 and oxlint

Since 2026-12-20 the project is type-checked by TypeScript 7.1.2, the native compiler (Apache-2.0, development dependency only, exact-pinned) installed as `typescript`. `npm run verify:types` runs it on the four configurations in under a second; TypeScript 6 took about six.

The linter is oxlint 1.99.0 with type-aware rules from `oxlint-tsgolint` 7.1.2000 (both MIT, development only, exact-pinned), which run on the native compiler. It replaced ESLint with typescript-eslint, which reads the compiler API that TypeScript 7 does not have. The rules are listed explicitly in `config/oxlint.json`: all 120 rules ESLint ran, except `no-octal` (a syntax error in a module). The type-aware backend finds its projects through the solution file `tsconfig.json` at the root (REP-1); without it, type information silently falls back to default compiler options. `npm run verify:lint-canary` lints `tests/lint-canary/`, which holds a deliberate violation for each rule, and fails if any configured rule stops reporting, so a renamed rule or a broken type backend cannot pass unnoticed. Before the switch both linters ran on that canary: 190 of 191 findings were identical; the one difference is `no-extraneous-class` on a class holding only a static block, which oxlint does not report. oxlint also reported four places ESLint had missed, since fixed.

TypeScript 7 has no JavaScript compiler API, so nothing in the repository imports `typescript`; it is only the compiler. The five repository scripts that read source (the repository policy, shared-code policy, interaction inventory, repository map and component catalogue) parse it with oxc-parser 0.165.1 (MIT, development only, exact-pinned, the parser inside oxlint and Vite's toolchain) through `scripts/lib/source-ast.ts`. The interaction inventory also reads the two plain HTML pages through `scripts/lib/html-elements.ts`, since they are not JSX. The ported scripts reproduce the committed repository map, component catalogue and interaction inventory exactly, and the existing policy tests pass unchanged. The compatibility build `@typescript/typescript6` was removed on 2026-12-20.

## Formatter: Prettier

Prettier was added on 2026-11-17 for the organization standard. Prettier 3.10.3, MIT licence, development dependency only, exact-pinned. It is pinned exactly because formatter output changes between releases, and a drifting range would make the format check flaky. Release 3.10.3 was published on 2026-12-14; the owner chose to keep every dependency on its latest release (2026-12-20). It runs only at development time through `npm run format` and `npm run verify:format`, with configuration in `config/prettier.json`, and ships nothing to the browser. It is installed with `--ignore-scripts` like every other dependency. Markdown, YAML and the public asset folder are outside its scope for now.

## Charts: d3-array

`d3-array` 3.2.5 (ISC, with `@types/d3-array` 3.2.2, MIT, development only) is the one chart package in the application. It supplies `ticks`, the round values on a value axis. On 2026-12-26 it replaced `d3-scale` and `d3-shape`, which also brought in d3's color, format, interpolation, path and calendar packages. The linear scale and the ticks of a short period are in `src/interfaces/web/presentation/charts/axis/plot-scale.ts`; the line paths are in `src/interfaces/web/presentation/charts/line-chart-geometry.ts`.

Before the packages were removed, both versions of `computeLineChart` drew 461,703 random synthetic charts, 315,661 of them shorter than 62 days, with whole-day dates. Every result was identical, character for character.

## Browser component tests

Added on 2026-11-26 as the FD-008 evaluation for this dependency. Both are development dependencies, exact-pinned, installed with `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`, and neither ships in the application (`npm ls --omit=dev` finds neither). `npm audit` reports no vulnerability.

| Package                      | Version | Licence    | Published  | Purpose                                                                                                                                                                             |
| ---------------------------- | ------- | ---------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@vitest/browser-playwright` | 5.1.2   | MIT        | 2026-11-25 | Vitest browser mode with Playwright as its provider, pinned to the installed Vitest 5.1.2 exactly                                                                                   |
| `playwright`                 | 1.66.1  | Apache-2.0 | 2026-12-17 | Starts and drives the browser for those tests. No browser is downloaded: the tests use the Google Chrome already installed, or the `CHROME_PATH` override, like the rendered audits |

Together they add about 20 MB to `node_modules` (`playwright-core` is 14 MB) and no application bytes. They exist for one purpose: component tests of motion in a real browser (`npm run test:browser`, [Testing](testing.md#browser-component-tests)). If those tests stop earning their place, removing the two packages and `config/vitest.browser.config.ts` leaves nothing else behind.

The same tests also run in Playwright's WebKit and Firefox builds (since 2026-11-27). Locally they are downloaded by `npm run test:browser:install` into Playwright's cache (about 620 MB, outside the repository and not committed). No new package is added.

CI does not download them; the component tests run in the [lanes](github-actions.md#lanes) of each engine. The WebKit and Firefox lanes run in `mcr.microsoft.com/playwright:v1.66.1-noble`, the container image the Playwright project publishes for each release (Apache-2.0, like the package), pinned in `.github/workflows/check-and-release.yml` by its digest. It carries those builds, ffmpeg and their system libraries, so no job installs about 180 packages from the Ubuntu mirror any more. The image is about 1 GB compressed and is pulled only by those jobs. It is a CI environment, not a dependency: nothing from it enters `node_modules` or the application. `npm run verify:workflows` fails if its version differs from the installed `playwright` package, so the tag and digest change with every Playwright update. Read a new digest from the registry (`mcr.microsoft.com/v2/playwright/manifests/v<version>-noble`, the `Docker-Content-Digest` header) and never use a floating tag.

## Test layer

Added on 2026-11-18 for phase 7 of the organization standard. All are development dependencies, installed with `--ignore-scripts`, exact-pinned, and none ships in the application.

| Package                                                   | Version | Licence    | Published  | Purpose                                                                                                                                                                                                        |
| --------------------------------------------------------- | ------- | ---------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@vitest/coverage-v8`                                     | 5.1.2   | MIT        | 2026-11-25 | V8 coverage for the coverage ratchet. Pinned to the installed Vitest 5.1.2 exactly: a caret range moved Vitest itself to 5.1.0 during installation, which was reverted                                         |
| `fast-check`                                              | 5.0.1   | MIT        | 2026-12-17 | Property-based tests for the pure kernel, with a fixed default seed                                                                                                                                            |
| `axe-core`                                                | 4.14.1  | MPL-2.0    | 2026-11-16 | Automated accessibility rules injected into the existing rendered audit. MPL-2.0 is file-level copyleft that applies to modified axe files; it is used unmodified as a development tool and is not distributed |
| `@stryker-mutator/core`, `@stryker-mutator/vitest-runner` | 10.2.0  | Apache-2.0 | 2026-12-18 | Mutation testing of the kernel, run on demand with `npm run audit:mutation`                                                                                                                                    |

Stryker brings about 200 transitive packages, the largest footprint of the four. It is kept only for the kernel mutation audit and is a candidate for removal if that audit stops finding gaps. `npm run audit:dependencies` covers production dependencies only (see above), so none of these is in its scope.
