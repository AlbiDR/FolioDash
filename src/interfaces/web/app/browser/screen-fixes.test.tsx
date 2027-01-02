// First, as in the app: it changes how fields report what is typed.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { date } from "../../../../../tests/fixtures/ledger-builders";
import { settle } from "../../../../../tests/fixtures/saves/screen";
import { EMPTY_LEDGER } from "../../../../core/portfolio/ledger";
import { ExpensesView } from "../../features/expenses/expenses-view";
import { FundView } from "../../features/overview/fund-view";
import { ReportView } from "../../features/overview/reports/report-view";
import { ReportsView } from "../../features/overview/reports/reports-view";
import { PrivacyProvider } from "../../presentation/privacy/privacy";
import "../../shared/tokens.css";
import { demoLedger } from "../demo/demo-portfolio";
import { overviewFromLedger } from "../session/overview-from-ledger";

// Fixes from the audit of 19 December 2026: the week arrows speak, and the screens with nothing to show lead
// somewhere.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

it("says the new week when an arrow changes it", async () => {
  render(
    <PrivacyProvider hidden={false}>
      <ExpensesView
        days={[]}
        today={date("2026-11-04")}
        mode="online"
        ready
        onSave={() => Promise.reject(new Error("No save is expected."))}
        onDirtyChange={() => undefined}
      />
    </PrivacyProvider>,
    host,
  );
  await settle();
  const range = (): Element | null => host.querySelector(".expense-week .card-subtitle");
  const before = range()?.textContent ?? "";
  host.querySelector<HTMLButtonElement>('[aria-label="Previous week"]')?.click();
  await expect.poll(() => range()?.textContent).not.toBe(before);
  const after = range()?.textContent ?? "";
  expect(after).toMatch(/^\d+ \w+ \d{4} to \d+ \w+ \d{4}$/u);
  await expect.poll(() => document.querySelector('[data-announcer="polite"]')?.textContent).toContain(after);
});

it.each([
  ["Reports", ReportsView],
  ["a report", ReportView],
])("offers Import on %s when no month is there yet", async (_, View) => {
  render(<View model={overviewFromLedger(EMPTY_LEDGER, "recorded")} month="2026-01" />, host);
  await settle();
  const link = host.querySelector<HTMLAnchorElement>('a[href="#import"]');
  expect(link?.textContent).toContain("Add your first statement");
});

it("leads to every month when the address names one the history has not", async () => {
  render(<ReportView model={overviewFromLedger(demoLedger("long"), "recorded")} month="1999-01" />, host);
  await settle();
  expect(host.textContent).toContain("No report for this month");
  expect(host.textContent).toContain("January 1999");
  expect(host.querySelector<HTMLAnchorElement>('a[href="#reports"]')?.textContent).toContain("See every month");
});

it("leads back to the funds when a fund is not found", async () => {
  render(
    <FundView
      model={overviewFromLedger(demoLedger("long"), "recorded")}
      isin="XX0000000000"
      range="All"
      onRangeChange={() => undefined}
    />,
    host,
  );
  await settle();
  expect(host.textContent).toContain("Fund not found");
  expect(host.querySelector<HTMLAnchorElement>('a[href="#overview"]')?.textContent).toContain("See the funds you hold");
});
