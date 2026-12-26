import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { parseExpenseAmounts, type ExpenseDay } from "../../../../../core/expenses/work-expenses";
import { parseIsoDate } from "../../../../../core/values/iso-date";
import "../../../shared/tokens.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { ActivityView } from "../activity-view";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

function day(text: string): ExpenseDay {
  const date = parseIsoDate(text);
  const amounts = parseExpenseAmounts([24000, 70000, 24000, null, null]);
  if (date === null || amounts === null) throw new Error("bad fixture");
  return { date, amounts, revision: `synthetic:${text}` };
}

it("stops filtering by a month that is no longer listed when the days change", async () => {
  render(<ActivityView days={[day("2026-10-12"), day("2026-11-09")]} />, host);
  const select = host.querySelector("select") as HTMLSelectElement;
  select.value = "2026-10";
  select.dispatchEvent(new Event("change", { bubbles: true }));
  await vi.waitFor(() => {
    expect(host.querySelectorAll(".activity-row")).toHaveLength(1);
  });
  render(<ActivityView days={[day("2026-11-09")]} />, host);
  await vi.waitFor(() => {
    expect(host.querySelectorAll(".activity-row")).toHaveLength(1);
  });
  expect((host.querySelector("select") as HTMLSelectElement).value).toBe("");
});

function bigDay(text: string, first: number): ExpenseDay {
  const date = parseIsoDate(text);
  const amounts = parseExpenseAmounts([first, null, null, null, null]);
  if (date === null || amounts === null) throw new Error("bad fixture");
  return { date, amounts, revision: `synthetic:${text}` };
}

it("while amounts are hidden, a typed amount finds nothing and Largest first waits until they are shown", async () => {
  const days = [bigDay("2026-11-09", 90000), bigDay("2026-11-10", 1000)];
  const shown = (hidden: boolean) => (
    <PrivacyProvider hidden={hidden}>
      <ActivityView days={days} />
    </PrivacyProvider>
  );
  render(shown(false), host);
  const search = host.querySelector('input[type="search"]') as HTMLInputElement;
  const sort = host.querySelectorAll("select")[1] as HTMLSelectElement;
  sort.value = "largest";
  sort.dispatchEvent(new Event("change", { bubbles: true }));
  const order = () =>
    [...host.querySelectorAll(".activity-row")].map((row) => /\b(?:9|10) Nov/u.exec(row.textContent)?.[0] ?? "");
  await vi.waitFor(() => {
    expect(order()).toEqual(["9 Nov", "10 Nov"]);
  });

  render(shown(true), host);
  await vi.waitFor(() => {
    expect(sort.value).toBe("newest");
  });
  expect(order()).toEqual(["10 Nov", "9 Nov"]);
  expect((sort.querySelector('option[value="largest"]') as HTMLOptionElement).disabled).toBe(true);
  expect(search.placeholder).toBe("Dates or categories");
  search.value = "900";
  search.dispatchEvent(new Event("input", { bubbles: true }));
  await vi.waitFor(() => {
    expect(host.querySelectorAll(".activity-row")).toHaveLength(0);
  });

  render(shown(false), host);
  await vi.waitFor(() => {
    expect(host.querySelectorAll(".activity-row")).toHaveLength(1);
  });
  expect(sort.value).toBe("largest");
});

it("keeps a filtered day while it fades, out of reach, then glides the others with their card around them", async () => {
  render(<ActivityView days={[day("2026-11-09"), day("2026-11-10"), day("2026-11-17"), day("2026-11-18")]} />, host);
  const card = host.querySelector(".activity-list");
  // A row out of sight takes its place without a glide.
  card?.scrollIntoView();
  const search = host.querySelector('input[type="search"]') as HTMLInputElement;
  search.value = "9 Nov";
  search.dispatchEvent(new Event("input", { bubbles: true }));
  await vi.waitFor(() => {
    expect(host.querySelectorAll(".activity-row.row-leaving[inert]")).toHaveLength(3);
  });
  await vi.waitFor(
    () => {
      expect(host.querySelectorAll(".activity-row")).toHaveLength(1);
      const glides = card?.getAnimations({ subtree: true }).filter((item) => !(item instanceof CSSAnimation));
      expect(glides?.length).toBeGreaterThan(1);
    },
    { interval: 8 },
  );
  const row = host.querySelector(".activity-row");
  if (card === null || row === null) throw new Error("no list");
  expect(row.getBoundingClientRect().bottom).toBeLessThanOrEqual(card.getBoundingClientRect().bottom + 1);
});
