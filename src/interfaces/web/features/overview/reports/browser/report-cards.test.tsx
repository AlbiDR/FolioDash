import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import type { IsoDate } from "../../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../../core/values/money";
import { comparisonHints, comparisonNote } from "../month-words";
import { MonthFunds } from "../month-funds";
import { MonthSteps } from "../month-steps";
import { ReportValueCard } from "../report-value-card";
import { WhatChanged } from "../what-changed";
import { PrivacyProvider } from "../../../../presentation/privacy/privacy";
import type { useFixing } from "../../../../presentation/statement-fix/use-fixing";
import type { OverviewFund, OverviewFundLatest, OverviewMonth } from "../../model/overview-model";
import "../../../../shared/tokens.css";
import "../../styles/summary.css";
import "../../../../app/styles/tables.css";
import "../../styles/report.css";

/** The cards of one month's report show none of these. */
const NO_YEARS = {
  yearToDateGain: null,
  yearToDatePercent: null,
  yearToDateChange: null,
  yearOverYearGain: null,
  yearOverYearPercent: null,
};

const host = document.createElement("div");
host.style.width = "358px";
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const date = (text: string) => text as IsoDate;
const cents = (value: number) => value as EuroCents;

const month: OverviewMonth = {
  date: date("2026-11-15"),
  period: date("2026-11-01"),
  market: null,
  value: cents(4_424_171),
  invested: cents(4_100_000),
  gain: cents(324_171),
  gainPercent: 0.0791,
  monthlyGain: cents(-81_544),
  monthlyGainPercent: -0.0181,
  yearToDateGain: cents(255_485),
  yearToDatePercent: 0.0639,
  yearToDateChange: null,
  yearOverYearGain: null,
  yearOverYearPercent: null,
  previousDate: date("2026-10-15"),
  yearToDateFrom: date("2025-12-15"),
  yearOverYearFrom: null,
  change: null,
  money: { opening: cents(0), paid: cents(0), received: cents(0), change: cents(0) },
  funds: [],
};

it("titles the month card with its day and what that stands on and keeps the Portfolio value card's ledger", () => {
  render(<ReportValueCard month={month} />, host);
  expect(host.querySelector("h2")?.textContent).toBe("Portfolio value · 15 November 2026 · Statement");
  expect(host.querySelector("time")?.getAttribute("datetime")).toBe("2026-11-15");
  const labels = [...host.querySelectorAll(".value-ledger dt")].map((label) => label.textContent);
  expect(labels).toEqual(["Net invested", "Total gain", "Year to date gain", "Year on year gain"]);
  expect(host.querySelectorAll(".value-ledger-month .loss")).toHaveLength(0);
});

it("names the days the changes were compared with in a panel its one row opens", async () => {
  render(<ReportValueCard month={month} />, host);
  const row = host.querySelector(".card-dialog > button") as HTMLButtonElement;
  expect(row.textContent).toBe("Compared with which days");
  const panel = host.querySelector(".card-dialog > dialog") as HTMLDialogElement;
  expect(panel.open).toBe(false);
  row.click();
  await vi.waitFor(() => {
    expect(panel.open).toBe(true);
  });
  expect(panel.textContent).toContain("15 October 2026 (month on month)");
  // The panel is called by its whole title, and a small phone draws the shorter one.
  expect(panel.querySelector("h2")?.textContent).toBe("Compared with which days");
  expect(panel.querySelector("h2 .length-stages-last")?.getAttribute("data-words")).toBe("Compared with");
});

it("names a day once, and says why two figures are equal or point opposite ways", () => {
  const december = { ...month, yearOverYearGain: month.yearToDateGain, yearOverYearFrom: month.yearToDateFrom };
  expect(comparisonNote(december)).toContain("15 December 2025 (year to date and year on year)");
  expect(comparisonHints(december)[0]).toContain("start from the same day");
  // A month whose two years start apart only says how euros and percentages differ, and a first month says nothing.
  expect(comparisonHints(month)).toHaveLength(1);
  expect(comparisonHints({ ...month, monthlyGain: null, yearToDateGain: null, yearOverYearGain: null })).toEqual([]);
});

it("keeps the row on the first month, where it says that nothing came before", async () => {
  const first = { ...month, monthlyGain: null, yearToDateGain: null, yearOverYearGain: null };
  render(<ReportValueCard month={first} />, host);
  (host.querySelector(".card-dialog > button") as HTMLButtonElement).click();
  await vi.waitFor(() => {
    expect(host.querySelector(".card-dialog > dialog")?.textContent).toContain("There is no earlier month");
  });
});

it("says what the day stands on: a statement, published prices or an estimate", () => {
  const title = (market: OverviewMonth["market"]): string | undefined => {
    render(<ReportValueCard month={{ ...month, date: date("2026-11-30"), market }} />, host);
    return host.querySelector("h2")?.textContent;
  };
  expect(title({ priced: 4, held: 4 })).toBe("Portfolio value · 30 November 2026 · Market");
  expect(title({ priced: 3, held: 4 })).toBe("Portfolio value · 30 November 2026 · Market · 3 of 4 funds");
  expect(title({ priced: 0, held: 4 })).toBe("Portfolio value · 30 November 2026 · Estimated");
});

const point = (value: number): OverviewFundLatest => ({
  value: cents(value),
  netInvested: cents(2_000_000),
  totalInvested: cents(2_000_000),
  gain: cents(value - 2_000_000),
  closedGain: cents(0),
  openGain: cents(value - 2_000_000),
  gainPercent: (value - 2_000_000) / 2_000_000,
  monthlyGain: null,
  monthlyGainPercent: null,
  ...NO_YEARS,
  share: 0.5,
});

const fund = (isin: string, name: string): OverviewFund => ({
  isin,
  name,
  fullName: name,
  status: "active",
  values: [],
  netInvested: [],
  latest: null,
});

/** Three months, the last of them running. */
const series: readonly OverviewMonth[] = [
  { ...month, date: date("2026-09-30"), period: date("2026-09-01") },
  { ...month, date: date("2026-10-31"), period: date("2026-10-01") },
  month,
];
const stepsAt = (index: number): readonly HTMLButtonElement[] => {
  render(<MonthSteps month={series[index] ?? month} before={series[index - 1]} after={series[index + 1]} />, host);
  return [...host.querySelectorAll<HTMLButtonElement>(".month-steps button")];
};

it("steps to the month beside it in the place of the one read, each step named after the month it opens", async () => {
  location.replace("#reports/2026-10");
  const entries = history.length;
  const [before, here, after] = stepsAt(1);
  expect(before?.textContent).toContain("Earlier month, Sep 2026");
  expect(here?.textContent).toBe("October 2026, to the top");
  expect(here?.getAttribute("aria-current")).toBe("date");
  expect(after?.textContent).toContain("Later month, Nov 2026");
  before?.click();
  await expect.poll(() => location.hash).toBe("#reports/2026-09");
  after?.click();
  await expect.poll(() => location.hash).toBe("#reports/2026-11");
  expect(history.length).toBe(entries);
});

it("keeps both steps at the ends of the history, and the focus on the bar once there is nothing left to press", () => {
  const [, , later] = stepsAt(1);
  later?.focus();
  const [earlier, here, none] = stepsAt(2);
  expect([earlier?.disabled, none?.disabled]).toEqual([false, true]);
  expect(none?.textContent).toContain("No later month");
  expect(document.activeElement).toBe(here);
  expect(stepsAt(0)[0]?.textContent).toContain("No earlier month");
});

const changed = (of: Partial<OverviewMonth>, open = false): string[] => {
  render(
    <PrivacyProvider hidden={false}>
      <WhatChanged month={{ ...month, ...of }} funds={[fund("A", "Alpha"), fund("B", "Beta")]} open={open} />
    </PrivacyProvider>,
    host,
  );
  return [...host.querySelectorAll(".report-causes > li")].map((row) => row.textContent);
};
const own = (isin: string, gain: number, percent: number): OverviewMonth["funds"][number] => ({
  isin,
  status: "active",
  monthlyGain: cents(gain),
  monthlyGainPercent: percent,
  ...NO_YEARS,
  point: point(2_000_000),
});

it("says how far the value moved and what moved it: the money paid in and the gain, which add up to it", () => {
  const [paid, gain] = changed({
    change: {
      value: cents(-71_544),
      invested: cents(10_000),
      from: { date: date("2026-10-31"), value: cents(4_495_715), invested: cents(4_090_000) },
    },
    money: { opening: cents(0), paid: cents(15_000), received: cents(5_000), change: cents(10_000) },
    funds: [own("A", -90_000, -0.01), own("B", 8_456, 0.2)],
  });
  expect(host.querySelector(".report-answer .month-change-amount")?.textContent).toBe("−715,44€");
  expect(host.querySelector(".report-from")?.textContent).toContain("From 44˙957,15€ on 31 October 2026");
  expect(paid).toContain("You paid150,00€,you received50,00€");
  expect(paid).toContain("+100,00€");
  expect(gain).toContain("Largest amount: Alpha");
  expect(gain).toContain("Largest percentage: Beta");
  expect(gain).toContain("−815,44€");
  expect(host.querySelector<HTMLAnchorElement>("a.row-link")?.getAttribute("href")).toBe("#activity/2026-11");
});

it("says one fund once when it leads by both, and a month without money has no way to an empty Activity", () => {
  const none = { opening: cents(0), paid: cents(0), received: cents(0), change: cents(0) };
  const from = { date: date("2026-10-31"), value: cents(1), invested: cents(1) };
  const [paid, gain] = changed(
    {
      change: { value: cents(1), invested: cents(0), from },
      money: none,
      funds: [own("A", 900, 0.2), own("B", 1, 0.1)],
    },
    true,
  );
  expect(paid).toContain("No money in or out");
  expect(gain).toContain("Month so far");
  expect(gain).toContain("Largest: Alpha");
  expect(gain).not.toContain("Beta");
  expect(host.querySelector("a.row-link")).toBeNull();
  expect(host.querySelector(".report-no-activity")?.textContent).toBe("ActivityNone");
});

it("counts the first month from the first statement, with nothing to compare it with", () => {
  const [paid, gain] = changed({ change: null });
  expect(host.querySelector(".report-answer")?.textContent).toContain("No earlier month to compare with");
  for (const line of host.querySelectorAll(".report-answer > [aria-hidden]"))
    expect(getComputedStyle(line).visibility).toBe("hidden");
  expect(paid).toContain("Put in by your first statement");
  expect(gain).toContain("Total gain");
});

it("shows the funds a month held as Holdings boxes at that day's figures, and leaves the others out", () => {
  const funds = [fund("A", "Alpha"), fund("B", "Beta")];
  const held: OverviewMonth = {
    ...month,
    funds: [
      {
        isin: "A",
        status: "active",
        monthlyGain: null,
        monthlyGainPercent: null,
        ...NO_YEARS,
        point: point(2_402_847),
      },
    ],
  };
  render(<MonthFunds funds={funds} month={held} />, host);
  expect(host.querySelector(".card-subtitle")?.textContent).toBe("1 held");
  const boxes = [...host.querySelectorAll(".holdings-list > li")];
  expect(boxes).toHaveLength(1);
  expect(boxes[0]?.querySelector(".holding-name")?.textContent).toBe("Alpha");
  expect(boxes[0]?.querySelector("a")?.getAttribute("href")).toBe("#fund/A");
});

it("turns to the month's own statement while it is edited, and has no Edit without one", () => {
  const row = (isin: string, value: number) => ({
    ...month,
    funds: [
      {
        isin,
        status: "active" as const,
        monthlyGain: null,
        monthlyGainPercent: null,
        ...NO_YEARS,
        point: point(value),
      },
    ],
  });
  const fix = (picking: boolean) =>
    ({
      picking,
      takenOff: [],
      fixedDate: null,
      deleted: null,
      saved: null,
      saving: false,
      locked: false,
    }) as unknown as ReturnType<typeof useFixing>;
  const show = (picking: boolean, statement: OverviewMonth | undefined): void => {
    render(
      <MonthFunds
        funds={[fund("A", "Alpha"), fund("B", "Beta")]}
        month={row("A", 2_402_847)}
        statement={statement}
        fix={fix(picking)}
      />,
      host,
    );
  };
  const statement = { ...row("B", 1_500_000), date: date("2026-12-01") };
  show(false, statement);
  expect(host.querySelector(".card-subtitle")?.textContent).toBe("1 held");
  show(true, statement);
  expect(host.querySelector(".card-subtitle")?.textContent).toBe("Statement of 1 December 2026 · 1 held");
  expect([...host.querySelectorAll(".fix-pick")].at(-1)?.getAttribute("aria-label")).toBe("Edit Beta");
  show(false, undefined);
  expect(host.querySelector(".fix-start")).toBeNull();
});

it("keeps a fund the next month did not hold on screen while it leaves, then drops it", async () => {
  const funds = [fund("A", "Alpha"), fund("B", "Beta")];
  const both: OverviewMonth = {
    ...month,
    funds: [
      {
        isin: "A",
        status: "active",
        monthlyGain: null,
        monthlyGainPercent: null,
        ...NO_YEARS,
        point: point(2_402_847),
      },
      {
        isin: "B",
        status: "active",
        monthlyGain: null,
        monthlyGainPercent: null,
        ...NO_YEARS,
        point: point(1_500_000),
      },
    ],
  };
  const onlyA: OverviewMonth = { ...both, funds: [both.funds[0] as (typeof both.funds)[number]] };
  render(<MonthFunds funds={funds} month={both} />, host);
  render(<MonthFunds funds={funds} month={onlyA} />, host);
  const leaving = host.querySelector(".holdings-list > li.row-leaving");
  expect(leaving?.querySelector(".holding-name")?.textContent).toBe("Beta");
  expect(leaving?.hasAttribute("inert")).toBe(true);
  expect(host.querySelector(".card-subtitle")?.textContent).toBe("1 held");
  await vi.waitFor(() => {
    expect(host.querySelectorAll(".holdings-list > li")).toHaveLength(1);
  });
});

it("gives the place of a fund that is gone to the one that comes, while the old one fades there", async () => {
  const funds = [fund("A", "Alpha"), fund("B", "Beta")];
  const only = (isin: string): OverviewMonth => ({
    ...month,
    funds: [
      { isin, status: "active", monthlyGain: null, monthlyGainPercent: null, ...NO_YEARS, point: point(2_402_847) },
    ],
  });
  render(<MonthFunds funds={funds} month={only("A")} />, host);
  render(<MonthFunds funds={funds} month={only("B")} />, host);
  const boxes = [...host.querySelectorAll<HTMLElement>(".holdings-list > li")];
  const leaving = boxes.find((box) => box.classList.contains("row-leaving"));
  const arriving = boxes.find((box) => !box.classList.contains("row-leaving"));
  expect(leaving?.style.position).toBe("absolute");
  expect(arriving?.getBoundingClientRect().top).toBeCloseTo(leaving?.getBoundingClientRect().top ?? 0, 0);
  await vi.waitFor(() => {
    expect(host.querySelectorAll(".holdings-list > li")).toHaveLength(1);
  });
});
