// The app loads preact/compat, so the page is tested with it.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { date, euros } from "../../../../../../tests/fixtures/ledger-builders";
import type { ExpenseConflict } from "../../../../../core/expenses/expense-history";
import type { ExpenseDay } from "../../../../../core/expenses/work-expenses";
import { computeMetrics } from "../../../../../core/portfolio/metrics";
import { formatEuro } from "../../../../../core/values/money";
import { demoLedger, demoPortfolio } from "../../../app/demo/demo-portfolio";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import "../../../shared/tokens.css";
import { ActivityView } from "../activity-view";

const host = document.createElement("div");
host.className = "shell";
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const day = (text: string): ExpenseDay => ({
  date: date(text),
  amounts: [euros(2.4), euros(7), euros(2.4), null, null],
  revision: text,
});
const LEDGER = demoLedger("typical");
const DAYS = [day("2026-11-09"), day("2026-11-10")];
function open(hidden = false, conflicts: readonly ExpenseConflict[] = []): void {
  render(
    <PrivacyProvider hidden={hidden}>
      <ActivityView days={DAYS} conflicts={conflicts} ledger={LEDGER} />
    </PrivacyProvider>,
    host,
  );
}
const press = (name: string): void => {
  [...host.querySelectorAll<HTMLElement>(".activity-show button")].find((one) => one.textContent === name)?.click();
};
const lead = (): string => host.querySelector(".activity-lead")?.textContent ?? "";
const monthRow = (): HTMLButtonElement => {
  const row = host.querySelector<HTMLButtonElement>(".activity-row > button");
  if (row === null) throw new Error("no month of expenses");
  return row;
};

it("leads with the net invested of Portfolio, and with its change once a month is chosen", async () => {
  open();
  const invested = computeMetrics(LEDGER).at(-1)?.invested;
  if (invested === undefined) throw new Error("no statement");
  expect(lead()).toBe(`Net invested${formatEuro(invested)}`);
  // What Month by month shows between the last day of October and that of November.
  const months = demoPortfolio("typical").now?.months ?? [];
  const at = months.findIndex(({ period }) => period === "2026-11-01");
  const change = euros(((months[at]?.invested ?? 0) - (months[at - 1]?.invested ?? 0)) / 100);
  expect(change).not.toBe(0);
  const month = host.querySelector("select") as HTMLSelectElement;
  month.value = "2026-11";
  month.dispatchEvent(new Event("change", { bubbles: true }));
  await vi.waitFor(() => {
    expect(lead()).toBe(`Change in net invested${formatEuro(change)}`);
  });
});

it("leads from an entry to its fund, and says paid or received", async () => {
  open();
  press("Portfolio");
  await vi.waitFor(() => {
    expect(host.querySelector(".activity-list h2")?.textContent).toBe("Portfolio activity");
  });
  expect(host.querySelector(".activity-days:not(.step-copy) .activity-row > button")).toBeNull();
  for (const row of host.querySelectorAll(".activity-days:not(.step-copy) .activity-row")) {
    expect(row.querySelector("a")?.getAttribute("href")).toMatch(/^#fund\/[A-Z0-9]+$/u);
    expect(row.querySelector(".list-row-state")?.textContent).toMatch(/^(You paid|You received|Put in by then)$/u);
  }
});

it("starts with what each fund had been given by the first statement, and counts it once", async () => {
  open();
  press("Portfolio");
  const held = Object.entries(LEDGER.snapshots[0]?.holdings ?? {}).filter(([, holding]) => holding.netInvested !== 0);
  const rows = (): Element[] =>
    [...host.querySelectorAll(".activity-row:not(.step-copy *)")].filter(
      (row) => row.querySelector(".list-row-state")?.textContent === "Put in by then",
    );
  await vi.waitFor(() => {
    expect(rows()).toHaveLength(held.length);
  });
  expect(rows()[0]?.querySelector(".list-row-detail")?.textContent).toMatch(/^First statement, /u);
  // One fund alone adds up to its own net invested.
  const [isin] = held[0] ?? [];
  const invested = LEDGER.snapshots.at(-1)?.holdings[isin ?? ""]?.netInvested;
  if (isin === undefined || invested === undefined) throw new Error("no fund held from the start");
  const search = host.querySelector('input[type="search"]') as HTMLInputElement;
  search.value = isin;
  search.dispatchEvent(new Event("input", { bubbles: true }));
  await vi.waitFor(() => {
    expect(lead()).toBe(`Change in net invested${formatEuro(invested)}`);
  });
});

it("opens a month of expenses as its days, and gives that list the focus", async () => {
  open();
  monthRow().click();
  await vi.waitFor(() => {
    expect(document.activeElement?.id).toBe("activity-list-title");
  });
  expect(host.querySelector(".activity-list h2")?.textContent).toBe("Work expenses");
  expect((host.querySelector("select") as HTMLSelectElement).value).toBe("2026-11");
  expect(host.querySelectorAll(".activity-days:not(.step-copy) .activity-day")).toHaveLength(2);
});

it("says that conflicting days are not counted, where expenses are shown", async () => {
  open(false, [{ date: date("2026-11-11"), revision: "conflict:synthetic", versions: [] }]);
  const notice = (): string | undefined => host.querySelector(".notice")?.textContent;
  expect(notice()).toContain("1 day has two versions");
  press("Portfolio");
  await vi.waitFor(() => {
    expect(notice()).toBeUndefined();
  });
});

it("shows no amount while amounts are hidden", () => {
  open(true);
  expect(host.textContent).not.toMatch(/\d,\d\d€/u);
  expect((host.querySelector('input[type="search"]') as HTMLInputElement).placeholder).toBe("Funds or dates");
});
