// Local browser harness: the Portfolio over synthetic histories, one dense and one with a statement a month.
import { h, render } from "preact";
import { useState } from "preact/hooks";
import { applyImport } from "../../../src/core/statements/import-plan";
import { EMPTY_LEDGER, type LedgerState } from "../../../src/core/portfolio/ledger";
import {
  type IsoDate,
  fromSpreadsheetSerial,
  parseIsoDate,
  toSpreadsheetSerial,
} from "../../../src/core/values/iso-date";
import { parseIsin } from "../../../src/core/values/isin";
import { ZERO_CENTS, toEuroCents } from "../../../src/core/values/money";
import { overviewFromLedger } from "../../../src/interfaces/web/app/session/overview-from-ledger";
import type { ChartRange } from "../../../src/interfaces/web/features/overview/model/chart/chart-range";
import { OverviewView } from "../../../src/interfaces/web/features/overview/overview-view";
import { PrivacyProvider } from "../../../src/interfaces/web/presentation/privacy/privacy";

function fund(): string {
  for (let digit = 0; digit < 10; digit++) {
    const candidate = parseIsin(`XSPOINTS000${String(digit)}`);
    if (candidate !== null) return candidate;
  }
  throw new Error("no check digit");
}
const A = fund();

function day(text: string): IsoDate {
  const date = parseIsoDate(text);
  if (date === null) throw new Error("Invalid synthetic date");
  return date;
}

function ledger(dates: readonly string[]): LedgerState {
  let state = EMPTY_LEDGER;
  dates.forEach((on, index) => {
    const cents = toEuroCents(Math.round((1250 + index * 1.4 + Math.sin(index / 5) * 18) * 100));
    if (cents === null) throw new Error("Invalid synthetic amount");
    const result = applyImport(
      state,
      { funds: [{ isin: A, name: "Example Fund", marketValue: cents }], fundsSubtotal: cents },
      day(on),
      [
        {
          isin: A,
          action: index === 0 ? "Start" : "Keep",
          moneyIn: ZERO_CENTS,
          moneyOut: ZERO_CENTS,
          comment: "",
          ...(index === 0 ? { openingNetInvested: toEuroCents(120_000) ?? ZERO_CENTS } : {}),
        },
      ],
      `p-${on}`,
      "valuation-date",
    );
    if (!result.ok) throw new Error(JSON.stringify(result.issues));
    state = result.state;
  });
  return state;
}

/** Every day from 1 July to 5 November 2026: 128 statements. */
const DENSE = Array.from({ length: 128 }, (_, offset) => {
  const date = fromSpreadsheetSerial(toSpreadsheetSerial(day("2026-07-01")) + offset, false);
  if (date === null) throw new Error("Invalid synthetic date");
  return date;
});
/** One statement at the end of each month from July to November 2026. */
const MONTHLY = ["2026-07-31", "2026-08-31", "2026-09-30", "2026-10-31", "2026-11-30"];

function Harness(props: { readonly dates: readonly string[] }) {
  const [range, setRange] = useState<ChartRange>("All");
  return h(PrivacyProvider, {
    hidden: false,
    children: h(OverviewView, {
      model: overviewFromLedger(ledger(props.dates), "recorded"),
      range,
      onRangeChange: setRange,
    }),
  });
}

function mount(kind: "dense" | "monthly"): void {
  const root = document.getElementById("root");
  if (root === null) throw new Error("Synthetic mount missing");
  render(null, root);
  render(h(Harness, { dates: kind === "dense" ? DENSE : MONTHLY }), root);
}

Object.assign(window, { syntheticPoints: { mount } });
try {
  mount("dense");
} catch (error: unknown) {
  const root = document.getElementById("root");
  if (root !== null) root.textContent = `Synthetic setup error: ${error instanceof Error ? error.message : "unknown"}`;
}
