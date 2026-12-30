import { performance } from "node:perf_hooks";
import { arch, cpus, platform } from "node:os";
import { syntheticHistory } from "../../tests/fixtures/synthetic-history";
import { validateLedger } from "../../src/core/portfolio/ledger";
import { computeMetrics } from "../../src/core/portfolio/metrics";
import { overviewFromLedger } from "../../src/interfaces/web/app/session/overview-from-ledger";
import { computeDashboard, computeFundSeries } from "../../src/interfaces/web/features/overview/model/dashboard-data";
import { computeLineChart } from "../../src/interfaces/web/presentation/charts/line-chart-geometry";
import { type LedgerRow, RowLedgerStore } from "../../src/adapters/ledger/row-ledger-store";
import { createLedgerCache } from "../../src/adapters/browser/storage/ledger-cache";
import { parseIsoDate, toSpreadsheetSerial } from "../../src/core/values/iso-date";

const SAMPLES = 7;
const start = parseIsoDate("2024-01-01");
const end = parseIsoDate("2026-12-31");
if (start === null || end === null) throw new Error("Invalid three-year benchmark interval.");
const dailyCount = toSpreadsheetSerial(end) - toSpreadsheetSerial(start) + 1;
function measure(run: () => unknown): { medianMs: number; p95Ms: number; worstMs: number } | { error: string } {
  try {
    run(); // One untimed warm-up. This is not a cold-start or browser benchmark.
    const times = Array.from({ length: SAMPLES }, () => {
      const start = performance.now();
      run();
      return performance.now() - start;
    }).sort((left, right) => left - right);
    const rounded = (index: number): number => Number((times[index] ?? 0).toFixed(3));
    return {
      medianMs: rounded(Math.floor(SAMPLES / 2)),
      p95Ms: rounded(Math.ceil(SAMPLES * 0.95) - 1),
      worstMs: rounded(SAMPLES - 1),
    };
  } catch (error) {
    process.exitCode = 1;
    return { error: error instanceof Error ? error.message : "Benchmark failed" };
  }
}

console.log(
  JSON.stringify({
    node: process.version,
    platform: platform(),
    arch: arch(),
    cpu: cpus()[0]?.model,
    samples: SAMPLES,
    warmups: 1,
    data: "synthetic monthly history, no network or browser rendering",
  }),
);
for (const [months, funds] of [
  [120, 10],
  [360, 50],
  [dailyCount, 10],
  [dailyCount, 50],
  [1200, 100],
] as const) {
  const ledger = syntheticHistory(months, funds);
  if (validateLedger(ledger).length > 0) throw new Error("Benchmark fixture is not a valid ledger.");
  const model = overviewFromLedger(ledger, "recorded");
  const fundSeries = computeFundSeries(model, "All", "day");
  const rows: LedgerRow[] = [];
  const store = new RowLedgerStore({
    readRows: () => rows,
    appendRows: (added) => {
      for (const row of added) rows.push(row);
    },
    flush: () => undefined,
  });
  store.publish(ledger, { commandId: "synthetic-growth", revision: ledger.revision, requestHash: "synthetic" });
  const deviceValues = new Map<string, string>();
  const cache = createLedgerCache(() => ({
    getItem: (key) => deviceValues.get(key) ?? null,
    setItem: (key, value) => {
      deviceValues.set(key, value);
    },
    removeItem: (key) => {
      deviceValues.delete(key);
    },
  }));
  const fitsDeviceCopy = cache.save({
    workbook: { id: "synthetic-benchmark", url: "https://example.invalid" },
    ledger,
    syncedAt: 0,
  });
  console.log(
    JSON.stringify({
      months,
      workload: months === dailyCount ? "three-years-of-daily-count; monthly storage proxy" : "monthly",
      funds,
      holdings: months * funds,
      chartPoints: months * funds * 2,
      serializedCharacters: JSON.stringify(ledger).length,
      fitsDeviceCopy,
      storedDeviceCopyCharacters: [...deviceValues.values()][0]?.length ?? 0,
      // Schema 2 repeats the effective source set on each append. This is the number of source
      // entries, before splitting large sources into pieces, when saving one source per revision.
      schema2SourceEntriesForSequentialSaves: (months * (months + 1)) / 2,
      validate: measure(() => {
        if (validateLedger(ledger).length > 0) throw new Error("Invalid ledger");
      }),
      metrics: measure(() => computeMetrics(ledger)),
      overview: measure(() => overviewFromLedger(ledger, "recorded")),
      dashboard: measure(() => {
        computeDashboard(model, "All");
        computeFundSeries(model, "All", "day");
      }),
      chartGeometry: measure(() =>
        computeLineChart(fundSeries, {
          width: 900,
          height: 300,
          margin: { top: 20, right: 20, bottom: 30, left: 70 },
          includeZero: false,
        }),
      ),
      ledgerRead: measure(() => {
        if (store.load().status !== "ok") throw new Error("Stored history did not validate");
      }),
      serialize: measure(() => JSON.stringify(ledger)),
    }),
  );
}
