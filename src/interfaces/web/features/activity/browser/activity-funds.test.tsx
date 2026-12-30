// The app loads preact/compat, so the page is tested with it.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { date, euros } from "../../../../../../tests/fixtures/ledger-builders";
import type { ExpenseConflict } from "../../../../../core/expenses/expense-history";
import type { ExpenseDay } from "../../../../../core/expenses/work-expenses";
import { computeMetrics } from "../../../../../core/portfolio/metrics";
import { formatEuro } from "../../../../../core/values/money";
import { demoLedger } from "../../../app/demo/demo-portfolio";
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
  const month = host.querySelector("select") as HTMLSelectElement;
  month.value = "2026-11";
  month.dispatchEvent(new Event("change", { bubbles: true }));
  await vi.waitFor(() => {
    expect(lead()).toBe("Change in net invested0,00€");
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
    expect(row.querySelector(".list-row-state")?.textContent).toMatch(/^You (paid|received)$/u);
  }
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
  expect(notice()).toContain("1 day has conflicting versions");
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
