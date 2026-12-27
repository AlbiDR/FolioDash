import { computeMetrics, type StatementMetrics, ratio } from "../../core/portfolio/metrics";
import { shownIsin } from "../../core/values/isin";
import type { LedgerState } from "../../core/portfolio/ledger";
import { type Grid, type GridCell, bufferedGrid, dateCell, euroCell, plainCell } from "./sheet-grid";

const PERCENT = "0.00%";

/** What the total of all funds is called in the generated tab. Earlier builds wrote OLD_TOTAL_LABEL. */
const TOTAL_LABEL = "Portfolio value";
const OLD_TOTAL_LABEL = "Fund value";

/**
 * How the fund rows give what was invested. A closed fund's gain is over all the money paid into it (FD-038), as in the
 * app. Earlier builds gave every fund's net invested, which for a closed one is only what the sale left.
 */
const INVESTED = ["Net invested (if closed: total invested)", "Gain as a share of invested"] as const;
const OLD_INVESTED = ["Net invested", "Gain as a share of net invested"] as const;

const percent = (value: number | null): GridCell =>
  value === null ? plainCell("") : { value, format: PERCENT, emphasis: null };

/** The line under the title. The earlier ones stay here, so that a tab they are still on is known as the app's own. */
const FIRST_NOTICE =
  "This tab is rebuilt by FolioDash every time you save. Do not edit it: changes are overwritten. Your records are kept in the hidden tab _FolioDash ledger.";
const BANK_TABS_GUIDE =
  "Workbook guide: FolioDash shows portfolio totals, holdings and statement history. Work expenses contains daily costs and recaps. Blue Bank tabs preserve each kept statement. Grey hidden tabs hold the checked records. Edit financial history in FolioDash; these readable views are rebuilt after saves. Personal tabs are preserved.";
const GUIDE =
  "Workbook guide: FolioDash shows portfolio totals, holdings and statement history. Work expenses contains daily costs and recaps. A readable copy of each kept statement is in the file FolioDash statements, or in the blue Bank tabs of a sheet that still has them. Grey hidden tabs hold the checked records. Edit financial history in FolioDash; these readable views are rebuilt after saves. Personal tabs are preserved.";

/**
 * The readable tab in the person's spreadsheet: the latest figures at a glance, so
 * the sheet is useful on its own. It is rebuilt from the ledger on every save, so
 * it is a view and never a record, and it says so.
 */
export function readableView(state: LedgerState): Grid {
  return reportGrid(state, computeMetrics(state), GUIDE, TOTAL_LABEL, INVESTED);
}

/** Known previous layouts and saved dates, for validating unmarked generated views.
 * Uses the canonical metrics once; only presentation and its as-of date differ. A tab written before the total was
 * renamed Portfolio value says Fund value, so every layout is also listed with the old label: renaming a label must
 * never make a person's existing generated tab look like their own edit.
 */
export function previousReadableViews(state: LedgerState): readonly Grid[] {
  const metrics = computeMetrics(state);
  return Array.from({ length: metrics.length + 1 }, (_, count) => {
    const prefix = metrics.slice(0, count);
    return [
      reportGrid(state, prefix, FIRST_NOTICE, OLD_TOTAL_LABEL, OLD_INVESTED),
      reportGrid(state, prefix, BANK_TABS_GUIDE, OLD_TOTAL_LABEL, OLD_INVESTED),
      reportGrid(state, prefix, BANK_TABS_GUIDE, TOTAL_LABEL, OLD_INVESTED),
      reportGrid(state, prefix, GUIDE, TOTAL_LABEL, OLD_INVESTED),
      ...(count < metrics.length ? [reportGrid(state, prefix, GUIDE, TOTAL_LABEL, INVESTED)] : []),
    ];
  }).flat();
}

function reportGrid(
  state: LedgerState,
  metrics: readonly StatementMetrics[],
  notice: string,
  totalLabel: string,
  invested: typeof INVESTED | typeof OLD_INVESTED,
): Grid {
  const title = [plainCell("FolioDash", "strong")];
  const latest = metrics[metrics.length - 1];
  if (latest === undefined)
    return bufferedGrid([title, [plainCell(notice)], [], [plainCell("No statements recorded yet.")]], [220]);

  const label = (text: string): GridCell => plainCell(text);
  const head = (text: string): GridCell => plainCell(text, "header");
  const lines: (readonly GridCell[])[] = [
    title,
    [plainCell(notice)],
    [],
    [label("Latest statement"), dateCell(latest.date)],
    [label("Statements recorded"), plainCell(metrics.length)],
    [label(totalLabel), euroCell(latest.total)],
    [label("Net invested"), euroCell(latest.invested)],
    [label("Gain"), euroCell(latest.gain)],
    [label("Gain as a share of net invested"), percent(latest.gainPercent)],
    [],
    ["Fund", "ISIN", "Status", "Value", invested[0], "Gain", invested[1]].map(head),
  ];
  const names = new Map(state.funds.map((fund) => [fund.isin, fund.name]));
  const funds = Object.entries(latest.funds).sort(([, left], [, right]) =>
    left.status === right.status ? right.value - left.value : left.status === "active" ? -1 : 1,
  );
  for (const [isin, fund] of funds) {
    lines.push([
      plainCell(names.get(isin) ?? shownIsin(isin) ?? ""),
      plainCell(shownIsin(isin) ?? ""),
      plainCell(fund.status === "closed" ? "Closed" : "Active"),
      euroCell(fund.value),
      euroCell(invested === INVESTED && fund.status === "closed" ? fund.totalInvested : fund.netInvested),
      euroCell(fund.gain),
      percent(invested === INVESTED ? fund.gainPercent : ratio(fund.gain, fund.netInvested)),
    ]);
  }
  if (notice === FIRST_NOTICE) return bufferedGrid(lines, [230, 150, 90, 120, 120, 120, 200]);
  lines.push([], ["Statement date", totalLabel, "Net invested", "Gain", "Gain as a share of net invested"].map(head));
  for (const point of metrics) {
    lines.push([
      dateCell(point.date),
      euroCell(point.total),
      euroCell(point.invested),
      euroCell(point.gain),
      percent(point.gainPercent),
    ]);
  }
  return bufferedGrid(lines, [230, 150, 120, 140, 180, 140, 220]);
}
