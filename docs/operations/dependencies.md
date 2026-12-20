# Dependency maintenance

This document owns how dependencies are audited and updated, the security override in force, and the recorded purpose, version, licence and footprint of the development dependencies. Run `npm ci --ignore-scripts`, `npm run audit:dependencies` and `npm run verify` after a dependency change. The audit covers production dependencies (`--omit=dev`) and fails on moderate or greater severity. Do not dismiss an alert or lower the threshold as a substitute for a fix.

Status: **Maintained reference. The audit covers production dependencies only; development tooling is excluded while GHSA-fc5q-39xc-vjpf (picomatch) has no patched release.**

## Audit scope

Development tooling is excluded (maintainer decision, 2026-11-17): GHSA-fc5q-39xc-vjpf (picomatch ReDoS, high, no patched version; 4.0.7 is the latest release) is reachable only through vite, vitest and typescript-eslint at build and test time and is not shipped. Run `npm audit --audit-level=moderate` without the flag to see the full tree and restore the full gate once picomatch publishes a fix.

## Current security override

`package.json` overrides minimatch to the exact patched release `11.0.10`. The locked package is used by ESLint 10.17.0, `@eslint/config-array` 0.23.5 and TypeScript-ESLint 8.76.0. Their latest published versions still request vulnerable version 10.

The override addresses [GHSA-g3hv-75wg-m249 / CVE-2026-118764](https://github.com/advisories/GHSA-g3hv-75wg-m249), tracked by [Dependabot alert 1](https://github.com/AlbiDR/FolioDash/security/dependabot/1). Crafted glob patterns can amplify preprocessing work and consume excessive CPU/memory. This dependency is development tooling, not part of the browser's bank statement reader.

The advisory identifies 11.0.1 as the first patched release. The override applies to all minimatch requests; review its scope when dependencies change. Version 11.0.10 supports the project's Node 22 CI version. Remove it when the parent packages naturally resolve to patched versions, after a clean install, audit and project checks pass.

Recorded verification of this major-version override (applied at 11.0.1; the pin was later raised to 11.0.10):

- Clean `npm ci --ignore-scripts` succeeds and `npm run audit:dependencies` reports zero vulnerabilities.
- All 536 tests, type checking, linting, production build, PWA and Apps Script bundle checks pass.
- ESLint's complete before/after file lists are identical: 142 files, zero errors and warnings. This checks that the glob-library change did not quietly omit lint targets.
- `npm ls minimatch` shows only 11.0.1 across the affected dependency chains.

The lockfile also synchronises its root Node requirement with the existing `package.json` requirement of `>=22.18.0`; the declared supported version was not changed by this fix.

## Later Dependabot alerts

Alerts 8 and 10 identified later vulnerabilities in minimatch; the override is 11.0.10, which also fixes the subsequent low-severity GHSA-3924-r96c-gp9w advisory. Alerts 9, 11 and 12 identified Windows command or argument injection in cross-spawn; the lockfile resolves 7.1.2, newer than the listed fixes (reviewed 2026-12-06). Both packages are development-only transitive dependencies. Reconsider the minimatch override when parent packages resolve to a patched release without it.

## Compiler: TypeScript 7

Since 2026-12-20 the project is type-checked by TypeScript 7.1.2, the native compiler (Apache-2.0, development dependency only, exact-pinned), installed under the alias `typescript-7`. `npm run verify:types` calls `node_modules/typescript-7/bin/tsc` for the four configurations; it takes under a second where TypeScript 6 took about six.

TypeScript 7 has no JavaScript compiler API, and typescript-eslint (and so the lint) still reads that API. The package named `typescript` is therefore `@typescript/typescript6` 6.0.2, Microsoft's compatibility build of TypeScript 6, installed under that name for tools that import it. Nothing is compiled with it. The aim is for it to disappear: remove it when typescript-eslint supports TypeScript 7 (its experimental native backend, `projectService.EXPERIMENTAL_backend`, exists since 8.73) or when the lint moves to a tool built on the native compiler. Until then both versions must be updated together.

## Formatter: Prettier

Prettier was added on 2026-11-17 for the organization standard. Prettier 3.10.3, MIT licence, development dependency only, exact-pinned. It is pinned exactly because formatter output changes between releases, and a drifting range would make the format check flaky. Release 3.10.3 was published on 2026-12-14; the owner chose to keep every dependency on its latest release (2026-12-20). It runs only at development time through `npm run format` and `npm run verify:format`, with configuration in `config/prettier.json`, and ships nothing to the browser. It is installed with `--ignore-scripts` like every other dependency. Markdown, YAML and the public asset folder are outside its scope for now.

## Browser component tests

Added on 2026-11-26 as the FD-008 evaluation for this dependency. Both are development dependencies, exact-pinned, installed with `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`, and neither ships in the application (`npm ls --omit=dev` finds neither). `npm audit` reports no vulnerability.

| Package                      | Version | Licence    | Published  | Purpose                                                                                                                                                                             |
| ---------------------------- | ------- | ---------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@vitest/browser-playwright` | 5.1.2   | MIT        | 2026-11-25 | Vitest browser mode with Playwright as its provider, pinned to the installed Vitest 5.1.2 exactly                                                                                   |
| `playwright`                 | 1.66.1  | Apache-2.0 | 2026-12-17 | Starts and drives the browser for those tests. No browser is downloaded: the tests use the Google Chrome already installed, or the `CHROME_PATH` override, like the rendered audits |

Together they add about 20 MB to `node_modules` (`playwright-core` is 14 MB) and no application bytes. They exist for one purpose: component tests of motion in a real browser (`npm run test:browser`, [Testing](testing.md#browser-component-tests)). If those tests stop earning their place, removing the two packages and `config/vitest.browser.config.ts` leaves nothing else behind.

The same tests also run in Playwright's WebKit and Firefox builds (since 2026-11-27). Locally they are downloaded by `npm run test:browser:install` into Playwright's cache (about 620 MB, outside the repository and not committed). No new package is added.

CI does not download them; the component tests run in the cross-engine lanes. The WebKit and Firefox lanes run in `mcr.microsoft.com/playwright:v1.66.1-noble`, the container image the Playwright project publishes for each release (Apache-2.0, like the package), pinned in `.github/workflows/check-and-release.yml` by its digest. It carries those builds, ffmpeg and their system libraries, so no job installs about 180 packages from the Ubuntu mirror any more. The image is about 1 GB compressed and is pulled only by those four jobs. It is a CI environment, not a dependency: nothing from it enters `node_modules` or the application. `npm run verify:workflows` fails if its version differs from the installed `playwright` package, so the tag and digest change with every Playwright update. Read a new digest from the registry (`mcr.microsoft.com/v2/playwright/manifests/v<version>-noble`, the `Docker-Content-Digest` header) and never use a floating tag.

## Test layer

Added on 2026-11-18 for phase 7 of the organization standard. All are development dependencies, installed with `--ignore-scripts`, exact-pinned, and none ships in the application.

| Package                                                   | Version | Licence    | Published  | Purpose                                                                                                                                                                                                        |
| --------------------------------------------------------- | ------- | ---------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@vitest/coverage-v8`                                     | 5.1.2   | MIT        | 2026-11-25 | V8 coverage for the coverage ratchet. Pinned to the installed Vitest 5.1.2 exactly: a caret range moved Vitest itself to 5.1.0 during installation, which was reverted                                         |
| `fast-check`                                              | 5.0.1   | MIT        | 2026-12-17 | Property-based tests for the pure kernel, with a fixed default seed                                                                                                                                            |
| `axe-core`                                                | 4.14.1  | MPL-2.0    | 2026-11-16 | Automated accessibility rules injected into the existing rendered audit. MPL-2.0 is file-level copyleft that applies to modified axe files; it is used unmodified as a development tool and is not distributed |
| `@stryker-mutator/core`, `@stryker-mutator/vitest-runner` | 10.2.0  | Apache-2.0 | 2026-12-18 | Mutation testing of the kernel, run on demand with `npm run audit:mutation`                                                                                                                                    |

Stryker brings about 200 transitive packages, the largest footprint of the four. It is kept only for the kernel mutation audit and is a candidate for removal if that audit stops finding gaps. `npm run audit:dependencies` covers production dependencies only (see above), so none of these is in its scope.
