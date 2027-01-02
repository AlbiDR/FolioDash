# Growth assessment and synthetic history measurements

How the app behaves as history and fund counts grow: a reproducible synthetic benchmark, the causes found and fixed, the limits that remain, and a dense-chart inspection measurement. Architecture authority: [CleanStack](../architecture/cleanstack.md). Quality targets and supported devices remain open under FD-012 in the maintainer's private decision register.

Status: **Measured locally on synthetic data (recorded 2026-11-04; dense-chart sample 2026-12-02). These are engineering evidence, not accepted product capacity or a Google quota guarantee.**

## Reproduce

Run `npm ci --ignore-scripts`, then `npm run audit:history`. The command bundles the benchmark with the existing esbuild dependency into ignored `dist/benchmarks/history.mjs` and runs it in Node. No production dependency, cloud resource, credential, network access or private data is required. The benchmark exits unsuccessfully if a measured operation throws or a stored ledger fails validation. Timing values are reported, not used as flaky CI pass/fail thresholds.

The output names the Node version, operating system, architecture, CPU and synthetic dimensions. Each operation gets one untimed warm-up followed by seven timed samples; output reports median, nearest-rank p95 and worst. With seven samples, p95 is the worst sample. No forced garbage collection is used. Timing includes ordinary runtime and allocation variability. These are warm operation measurements, not cold starts or input-to-pixel latency. Operations are measured separately; adding medians does not establish an end-to-end percentile.

`tests/fixtures/synthetic-history.ts` constructs valid monthly histories directly, outside measured operations. Every fund remains active, opens with 100,000 cents invested, starts with a deterministic additional value and gains 10 cents per month without cash movement. ISINs are synthetic and checksum-valid. Existing kernel tests cover cash flows, closure, gaps and other financial cases; these growth fixtures do not replace them.

The pipeline measures ledger validation, canonical metrics, overview projection, dashboard data, actual production chart geometry, checksummed row-ledger loading and serialization. Row-ledger setup publishes one complete synthetic revision with snapshot references and no source statements. It does not represent the cumulative journal rows of years of separate commits or retained bank statements. No Google calls, XLSX parsing, source replay, DOM/SVG rendering, browser storage or network timing is measured.

## Local results

Environment: Apple M3 Pro, macOS arm64, Node 26.13.0. Baseline: `2e92105`; after: the commit containing this record. Independent runs on the same machine, same fixtures and seven samples per operation. Times are milliseconds and rounded to two decimals below; the command prints three decimals.

| Months / funds | Holdings | Chart points | Metrics median before / after | Overview median before / after | Geometry median before / after |
| -------------- | -------: | -----------: | ----------------------------: | -----------------------------: | -----------------------------: |
| 120 / 10       |    1,200 |        2,400 |                   0.80 / 0.13 |                    0.97 / 0.18 |                    1.04 / 0.97 |
| 360 / 50       |   18,000 |       36,000 |                  12.03 / 4.97 |                   11.41 / 4.90 |                  13.71 / 12.73 |
| 1,200 / 100    |  120,000 |      240,000 |                103.89 / 33.46 |                 109.27 / 42.29 |   Argument-limit crash / 93.49 |

| After, months / funds | Metrics p95 | Overview p95 | Geometry p95 | Validated ledger read median / p95 | Serialized ledger characters |
| --------------------- | ----------: | -----------: | -----------: | ---------------------------------: | ---------------------------: |
| 120 / 10              |        0.41 |         0.36 |         1.42 |                      13.05 / 13.54 |                      182,197 |
| 360 / 50              |        6.74 |         5.22 |        13.06 |                    174.01 / 187.55 |                    2,636,677 |
| 1,200 / 100           |       34.68 |        44.81 |       124.70 |                1,098.34 / 1,158.69 |                   17,482,839 |

The 100-year case is a stress case, not a plausible supported-history promise. The largest case's validation median was 9.06 ms, dashboard-data median 21.29 ms and serialization median 26.17 ms. The remaining ledger-read cost includes parsing and checksum verification; this assessment does not remove or weaken integrity checks.

## Confirmed causes and changes

Metrics previously copied and searched the earlier history twice per statement for calendar baselines. It now indexes the first earlier statement in each month while traversing history, reducing baseline lookup from quadratic history work to linear work. The index is updated after calculating the current statement, preserving the existing first-earlier January and prior-year rules. Financial formulas, denominators and unavailable values are unchanged. Local exact JSON comparisons against the baseline implementation matched for 1/1, 13/2, 360/50 and 1,200/100 month/fund fixtures; independent expected-value tests remain in the suite.

Chart bounds previously flattened observed points and spread each dimension into `Math.min` and `Math.max`, exceeding the engine's argument limit at 240,000 points in this environment. A bounded-argument scan now visits every observation. Point counts, gaps, all-series bounds and plotted values are preserved. A 150,000-observation regression test uses the production geometry code; it does not claim a browser rendered those points responsively.

## Remaining limits and revisit triggers

- **Device cache:** the cache keeps the existing two-million-character cap. A large copy first tries a lossless version 2 encoding. It stores common holdings as fund references and amounts and preserves every other holding in full. Read-back checks the copy checksum, expands its data, and runs the existing ledger validator. Old version 1 copies remain readable. The 1,096-statement, 50-fund monthly storage proxy now fits without truncation. Larger or more varied portfolios can still exceed the cap, and browser quota and large restores remain to be tested on real devices.
- **Google persistence:** the 45,000-character per-record safety limit, fund metadata size, snapshot size, growing timeline records and retained statement pieces are bounded by the current protocol. The benchmark is not proof of unlimited fund counts or workbook history. Larger workloads need synthetic live API payload, quota, concurrency and recovery tests before support claims. Do not compact or migrate records without an approved recovery path.
- **History replay:** rebuild and verification invoke canonical validation over growing history prefixes. That work can grow faster than a simple read. Measure source-backed histories separately before moving work to a worker or designing incremental replay; do not skip validation to reduce latency.
- **Rendering and interaction:** SVG point counts and UI table/card counts grow with history and fund count. Node geometry success is not a rendering budget. Measure supported browsers and devices before choosing aggregation, virtualization or a worker; any aggregation must preserve financial meaning and accessible source values.
- **Composition and contracts:** the present app shell and session orchestrator have current composition responsibilities. Their line counts alone do not justify more layers. Extract a cohesive use case when unrelated workflows share behavior or when a change cannot be tested without constructing the whole shell. Do not allow features to import one another to avoid designing a contract.
- **Provider lifecycle:** the Apps Script implementation was removed on 2026-11-19 by maintainer decision. Additional providers require a present need and narrow ports, not parallel feature implementations.

Organized growth means a change has an owner, respects dependency and environment boundaries, has representative synthetic correctness evidence, and records any new capacity assumptions. The next capacity work should follow measured browser, source-replay or provider pressure rather than add infrastructure in anticipation.

## Dense chart inspection

A local synthetic Chrome test on macOS (2026-12-02) used 1,096 daily statements and dispatched 60 pointer moves across the chart, one per animation frame. The source fixture was `tests/fixtures/history/points-browser.ts`, temporarily extended to 1,096 dates outside the repository. No personal data was used.

| Chrome DevTools Performance metric | Before | After memoizing the values table and omitting invisible point circles |
| ---------------------------------- | -----: | --------------------------------------------------------------------: |
| Aggregate script time              | 354 ms |                                                                106 ms |
| Total measured task time           | 577 ms |                                                                268 ms |

These are single runs, not a statistical benchmark or a measurement of actual scrolling.

The date and values table remains complete and updates for privacy and data changes. Browser component tests cover these changes and exact active and latest point coordinates. Hatch spacing is 12 chart units, up from 6, to reduce closely spaced diagonal lines; both were visually inspected in a local WebKit render at a simulated 2x device scale. The user's physical device, real scrolling and the reported artifact are not verified.

## Closed rows build nothing

A row that ends a card (`CardDisclosure`) can build its content only when somebody opens it (`onOpening`: a press on the row, Enter or Space on its summary, or any other opening). The Portfolio's chart values tables do this, as its Recent fund history did until it was removed on 2027-01-02: on the synthetic demo, the Portfolio's page went from 3,276 elements to 1,705, and the commit that mounts it when going back from a nested page (Month by month, a fund) from about 90 ms to about 55 ms in Chromium on a fast laptop (single runs, not a benchmark; a phone is several times slower). Once built, the content stays, so closing and reopening a row costs nothing. The complete table is still in the page for any reader who opens the row; the audits that read it open the row first.

## Daily imports and the workbook's tabs

Since 2026-12-27 a new statement adds its readable page to the separate statement archive and no tab to the portfolio workbook, so what follows applies to the archive, and to an older workbook that still has its Bank tabs.

One import a day adds one Bank tab a day. `npm run audit:tab-scale` builds synthetic Bank tabs with the app's own builder and organizer against the in-memory Google and measures what can be known offline (2026-12-20).

- **Cells are not the limit.** A synthetic Bank tab holds 154 cells (11 rows by 14 columns), so a year of daily imports adds about 56,000 cells. Google's limit is 10 million cells, reportedly 20 million for new and imported files from September 2026 ([Google Workspace Updates](https://workspaceupdates.googleblog.com/2026/09/doubled-cell-limits-in-google-sheets-now-generally-available.html?hl=en_TT)), which is over a century of headroom even for tabs several times taller. The ledger tab grows in characters, not cells: about 5,900 characters per statement (section 8 of the Google backend document), under the 50,000-character cell limit because each record stays within 45,000.
- **Request size and time are the pressure.** A tab's organization requests measure about 49 KiB, so one atomic batch of 181 tabs was about 9 MB against Google's advice of about 2 MB. The 2026-11-29 live run took 32 seconds for about 180 tabs, past the browser's 30-second limit, and a year of tabs would have taken about a minute. A full organization is now written in groups of 20 tabs (about 1 MB each). Only the last group carries the completion and run markers, so the organization is current only when every group applied. A group that fails stops the run and is never resent; the next maintenance run organizes again. The views are rebuildable and the financial records are not touched.
- **Unverified:** Google's own time per group, the per-minute write quota during a full organization (about 19 batches for a year of tabs), and any hard limit on the number of tabs in a workbook. Third-party pages quote 200 tabs and Google's page was not read, while the 2026-11-29 run held 184. A live synthetic workbook with 250 to 400 Bank tabs is the test that settles this. Your data showed the workbook's tab count, with a note from 150 tabs, until the lean workbook made it untrue.
