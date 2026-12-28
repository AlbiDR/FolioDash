import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import type { CountChange } from "../../../../../core/portfolio/share-price";
import type { IsoDate } from "../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../core/values/money";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import "../../../shared/tokens.css";
import { FundView } from "../fund-view";
import type { OverviewFund, OverviewModel } from "../model/overview-model";

// The price of a share before and after a split are of different shares: one line through both would show a loss that
// never was.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const dates = ["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"] as IsoDate[];
const values = [100_000, 102_000, 104_000, 106_000] as EuroCents[];

async function show(countChanges: readonly (CountChange | null)[], hidden = false): Promise<Element> {
  const fund = {
    isin: "XSDEMOEQ0008",
    name: "Global Equity",
    fullName: "Demo Global Equity Fund",
    status: "active",
    values,
    netInvested: values,
    actions: ["Start", "Keep", "Keep", "Keep"],
    cashUnmoved: [false, true, true, true],
    prices: [10, 10.2, 5.2, 5.3],
    countChanges,
    latest: null,
  } as unknown as OverviewFund;
  const model = { dates, labels: new Map(), months: [], funds: [fund] } as unknown as OverviewModel;
  render(
    <PrivacyProvider hidden={hidden}>
      <FundView model={model} isin={fund.isin} range="All" onRangeChange={() => undefined} />
    </PrivacyProvider>,
    host,
  );
  await expect.poll(() => host.querySelector("#fund-price-chart, .fund-price .line")).not.toBeNull();
  const chart = host.querySelector(".fund-price");
  if (chart === null) throw new Error("No price chart");
  return chart;
}
/** How many separate strokes the price is drawn in. */
const strokes = (chart: Element): number =>
  [...chart.querySelectorAll("path.line")].reduce(
    (sum, path) => sum + (path.getAttribute("d")?.match(/M/gu)?.length ?? 0),
    0,
  );

it("draws one line while the shares stay the same", async () => {
  expect(strokes(await show([null, null, null, null]))).toBe(1);
});

it("stops and starts again where the shares were counted anew with no money", async () => {
  const chart = await show([null, null, { from: "100", to: "200" }, null]);
  expect(strokes(chart)).toBe(2);
  expect(chart.textContent).toContain("31 March 2026 (100 → 200)");
});

it("keeps the counts to itself while amounts are hidden", async () => {
  const chart = await show([null, null, { from: "100", to: "200" }, null], true);
  expect(chart.textContent).toContain("31 March 2026, so the line starts again there");
  expect(chart.textContent).not.toContain("100 → 200");
});
