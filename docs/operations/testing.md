# Testing

This document owns what each kind of check proves, where it runs, its recorded floors and the measured gaps. The rules behind it are `STD-5`, `STD-6`, `STD-11`, `GAT-1` and `GAT-3` to `GAT-6` in [CleanStack](../architecture/cleanstack.md).

Status: **Implemented. Every check runs on synthetic data and none is live-Google or real-device proof (`GAT-5`); the mutation audit runs on demand, not in CI.**

## The layers

| Layer                   | Command                                                                                                                                  | Proves                                                                                                                                                                                                                           | Runs                                                                                                                                           |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit and contract       | `npm test` (Vitest, with coverage)                                                                                                       | Behaviour of the kernel, applications, adapters and session logic against fakes                                                                                                                                                  | `npm run verify`, CI                                                                                                                           |
| Quick loop (not a gate) | `npm run test:changed` (only tests affected by uncommitted changes), `npm run test:failed` (only what failed last run)                   |
| Property                | part of `npm test`                                                                                                                       | Invariants of the pure kernel over generated inputs: exact cents, dates, decimals, ISIN checksums, canonical JSON, SHA-256                                                                                                       | `npm run verify`, CI                                                                                                                           |
| Script                  | part of `npm test` (Vitest, in `tests/scripts`)                                                                                          | The tooling: icon drawing, PNG integrity, Pages assembly, README manifest                                                                                                                                                        | `npm run verify`, CI                                                                                                                           |
| Cross-engine            | `npm run audit:cross-engine` (Playwright WebKit, Firefox, Chrome; desktop, iPhone 15 and Pixel 7 emulation; motion on and Reduce Motion) | The device checks a person would make by hand, run on every push, with video and screenshots per run in `dist/cross-engine/`. Not real hardware, screen readers or the installed app                                             | CI (the three `*-cross-engine` lanes, on Linux, see [GitHub Actions](github-actions.md#lanes)), and locally after a change to motion or layout |
| Browser component       | `npm run test:browser` (Vitest browser mode; Chrome, WebKit and Firefox)                                                                 | A motion component or hook mounted in a real browser: the Web Animations API, view transitions, layout and computed styles behave as for people. Seconds, not the minutes of a rendered audit, and a failure names the component | CI (inside the same `*-cross-engine` lanes, one engine each), and locally after changing a component                                           |
| Rendered interaction    | `npm run audit:interactions` and the synthetic journeys listed in the rendered audit runner                                              | Real Chrome, signed-out demo: control feedback, journeys, recovery, sale and reopening                                                                                                                                           | CI, and locally after an interface change                                                                                                      |
| Accessibility           | `npm run audit:accessibility`                                                                                                            | axe-core rules on 8 screens, 2 widths and 2 colour schemes, with Expenses audited once for each selected weekday so the result does not depend on the date of the run (48 screens)                                               | CI, and locally after an interface change                                                                                                      |
| Reduced motion          | `npm run audit:reduced-motion`                                                                                                           | With `prefers-reduced-motion`, no transition or animation on any element or pseudo-element of 7 screens at 2 widths, smooth scrolling off, amounts hide at once                                                                  | CI, and locally after an interface change                                                                                                      |
| Hover frames            | `npm run audit:hover-frames` (Chrome and Playwright WebKit)                                                                              | Hovering, pressing and releasing 24 controls on 3 screens reflows nothing and stalls no frame: layout of the control, its parent and its neighbours read every frame, frame times against the idle page                          |
| Mutation                | `npm run audit:mutation`                                                                                                                 | Whether the kernel tests notice a deliberate bug                                                                                                                                                                                 | On demand, about 9 minutes                                                                                                                     |

None of this is live-Google or real-device proof (`GAT-5`). Every run uses synthetic data.

To see what a slow device does to the rendered audits, `AUDIT_CPU_THROTTLE=10` slows the page tenfold in the interaction audit (for example `AUDIT_CPU_THROTTLE=10 npm run audit:interactions -- portfolio`). It is off by default and not part of CI. A check that passes at normal speed and fails there has found a timing assumption, as the sidebar journey did on 2026-11-27 ([the trace and fix](../design/polished-by-default.md#the-sidebar-journey-flake-2026-11-27)).

## Looking at your own change

`npm run preview` serves the built `dist` on `http://localhost:1234`, the address the installed app always loads, so it builds first and can never show a stale bundle. The dev server (`npm run dev`) is a different address and does not update what 1234 shows. An installed app keeps its old bundle until its "Get the latest version" prompt is accepted; the banner names the commit it now runs.

## Browser component tests

Unit tests run in Node, with no document, so they test logic and cannot mount a component. Components that move are tested in a real browser instead (`config/vitest.browser.config.ts`, files named `*.test.tsx` in a `browser/` folder beside what they test, such as `src/interfaces/web/shared/ui/browser/`). Chrome is the installed Google Chrome, or the `CHROME_PATH` override, and is not downloaded. WebKit and Firefox come from Playwright's builds: locally from `npm run test:browser:install` (about 620 MB in Playwright's cache, outside the repository), on CI from the pinned Playwright image ([dependencies](dependencies.md#browser-component-tests)). A failing test's screenshot goes under `dist/browser-tests/`, never the repository root. `*.test.tsx` files are not product code, so the coverage ratchet excludes them as it excludes `*.test.ts`; coverage still measures only Node runs, and the floors did not move. The suite covers the change cue, Presence's exit and sibling shift, the count-up's in-view rules (including a figure clipped sideways in a scroll container, which needs real layout) and the page motion hook against real view transitions. It is not a substitute for the rendered audits: it tests one component at a time, with no router, data or theme around it.

## Ratchets

- **Coverage.** `npm test` measures V8 coverage and `npm run verify:coverage` compares each area of `src/` with `config/coverage-baseline.json`. A drop in lines or branches fails, a new area needs a floor, and `-- --raise` only ever raises a floor. Measured when the floors were set (2026-11-18): `src/core` 97.8% lines and 92.4% branches, `src/applications` 97.0% and 88.6%, `src/adapters` 94.8% and 82.7%. The web layers are low in unit coverage (features 13.2%, presentation 22.0%, shared 34.8%) because the rendered audits, not unit tests, exercise them; the floors record that honestly.
- **Accessibility.** The demo screens pass the automated rules, and the audit was proven to detect an injected missing label, missing alt text and low contrast. It started with an empty record, so under STD-6 it is plainly blocking: any violation fails and no baseline file exists. Automated rules find roughly a third of real problems, so a pass is not a conformance claim.
- **Style.** `npm run verify:style` is plainly blocking. It began with ten recorded exceptions and has none: the four raw colours became the tokens `--color-caution` and `--shadow-handle` with the same computed values (all 15 README screenshots, light and dark, stayed byte-identical), and the six layout transitions each carry a reasoned `style-allow` waiver beside the declaration, such as the sidebar grid track, the progress fill, the disclosure rows and two chart strokes. A waiver needs a reason, covers one declaration and is itself a failure when unused.
- **Shared components.** `npm run verify:shared` is blocking: what a shared component owns may not be written by hand again, and each rule names the component to use instead. It has four recorded exceptions, each written beside its code with a reason. The rules and how to add one are in [Shared components](../design/components.md#guardrails). Adopted on 18 December 2026 at the owner's direction, reversing an earlier decision not to add such a rule: `npm run verify:interactions` finds every control and checks that it has a contract, but it accepts a hand-written date box or list as readily as the shared one, and an audit found copies it had let through.
- **Structure and documents.** See [Repository policy](repository-policy.md).

## Property tests

A property test states an invariant and lets a library try many generated inputs, then shrinks a failure to a minimal counterexample. They sit beside their subject as `<name>.property.test.ts`; one that needs the platform, such as the SHA-256 comparison against Node's own implementation, lives in `tests/properties/`, because the kernel is compiled without Node types. The seed is set once in `tests/setup/fast-check.ts`, so no test reads the environment: it is fixed by default (`FOLIODASH_FC_SEED`, default 20261118) and the run count is `FOLIODASH_FC_RUNS` (default 300), so CI is reproducible and a failure can be replayed. Set a new seed or a large count to explore. When introduced, 24 properties held over 30,000 runs each on two further seeds with no counterexample.

## Mutation testing

Stryker changes the kernel in small ways and checks that a test fails. Static mutants (changes to top-level constants) are skipped, because each costs a full test run. The first run, 2026-11-18, scored **80.06%**: 2,092 of 2,613 mutants caught, 456 survived, 65 in code no test reaches. The run is held by a floor of 80% (`break` in `config/stryker.config.json`), so the score cannot silently fall. It is not part of `verify` because of its length.

| File                  | Score | Survived | Not covered |
| --------------------- | ----- | -------- | ----------- |
| `isin.ts`             | 97.1% | 1        | 0           |
| `decimal.ts`          | 94.0% | 2        | 1           |
| `iso-date.ts`         | 93.5% | 11       | 0           |
| `canonical-json.ts`   | 90.7% | 4        | 0           |
| `money.ts`            | 89.7% | 9        | 3           |
| `raw-sheet.ts`        | 88.4% | 17       | 0           |
| `percent.ts`          | 88.6% | 4        | 0           |
| `statement-labels.ts` | 87.1% | 8        | 1           |
| `checkpoints.ts`      | 86.1% | 33       | 3           |
| `statement-date.ts`   | 83.3% | 4        | 1           |
| `metrics.ts`          | 82.4% | 27       | 0           |
| `work-expenses.ts`    | 79.8% | 117      | 1           |
| `import-plan.ts`      | 77.4% | 59       | 2           |
| `ledger.ts`           | 65.9% | 101      | 30          |
| `backfill.ts`         | 58.0% | 47       | 21          |

**Ranked backlog.** `backfill.ts` and `ledger.ts` come first: they are the least tested business rules and 51 of their mutants are in code no test reaches. Then `work-expenses.ts` (117 survivors) and `import-plan.ts`. A survivor is not always a bug: some are equivalent mutants (a change with no observable effect) or changes to a message string. Each file needs a human reading of its survivors before a test is written, and these gaps are fixed in their own commits, never inside a refactor (`STD-7`). The run included one test-helper file as if it were product code (`work-expenses-builders.ts`, 71%); it is now excluded.

**Session code.** The session classes in `src/interfaces/web/app/session/` were measured on 2026-11-18 before they were split (57.55%) and again after (57.63%), so the verbatim split did not lose a test's reach. The weakest layers are the readable-view organization (`session-tidy.ts`, 46%) and the save port (`session-records.ts`, 51%, with 139 mutants in code no test reaches). That is a backlog for tests written in their own commits, not a floor yet; the configuration was a one-off and is not part of `npm run audit:mutation`.

## Decisions not taken

- **Component tests with jsdom.** Not adopted. The rendered audits already exercise the real components in real Chrome with real layout, focus and pseudo-states; a simulated DOM would duplicate that with weaker evidence and add a dependency. Revisit if a component needs fast isolated tests.
- **Visual baselines.** Not adopted as a gate. Screenshots differ by operating system and Chrome build, so a baseline taken on one machine would fail on CI. Screenshots were compared byte for byte as a one-off proof during the file splits, on one machine.
- **A separate browser-matrix gate for real browsers.** Not adopted: WebKit, Firefox and Chrome engines are covered by the cross-engine audit and the browser component tests above, and real Android and Safari proof remains an Open gate (`GAT-5`).
- **Property tests for `metrics.ts` and `ledger.ts`.** Next after the mutation backlog, since those files are where the survivors are.

## Style and motion: decisions not taken

- **Stylelint.** Not adopted. The rules needed are three, Prettier already puts one declaration on each line, and Stylelint would add a large dependency tree for them. The checker is one pure module with its own tests (`scripts/verify/code/style-policy.ts`) and follows the same pattern as the other policy modules. Revisit if the rule set grows well beyond motion, colour and cheap properties.
- **A `new:feature` generator.** Not adopted yet. The features do not share one shape (overview has a `model/` folder, import has many step views), and generating a shape that does not exist would break PRN-1. When the next feature is added, its folder becomes the template and the generator can follow.

## Conventions

Unit tests sit beside their subject. A long file's tests are cut along `describe` blocks into a `<subject>-suites/` folder, and shared builders go in `tests/fixtures/<area>/`, because production source may not import tests. A test file must live in `src/`, `tests/` or `scripts/`, where a runner looks; the repository policy rejects one anywhere else. A test file must also assert something: `npm run verify:tests` fails a file with no assertion (STD-15). When introduced it found one, an exploration script that only printed numbers, which was deleted. `npm test` is the fast loop (a few seconds); `npm run verify` adds the script tests, the rendered checks in CI, and every gate.
