import { type JSX, render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { parseExpenseAmounts, type ExpenseDay } from "../../../../../core/expenses/work-expenses";
import { parseIsoDate } from "../../../../../core/values/iso-date";
import "../../../shared/tokens.css";
import "../../../shared/ui/motion/state-content.css";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { EMPTY_LEDGER } from "../../../../../core/portfolio/ledger";
import { ActivityView } from "../activity-view";

/** The page with nothing but expenses, in the view that lists them by day. */
function Expenses(props: { readonly days: readonly ExpenseDay[] }): JSX.Element {
  return <ActivityView days={props.days} conflicts={[]} ledger={EMPTY_LEDGER} />;
}
async function showDays(): Promise<void> {
  [...host.querySelectorAll<HTMLElement>(".activity-show button")]
    .find((one) => one.textContent === "Expenses")
    ?.click();
  await vi.waitFor(() => {
    expect(host.querySelector(".activity-day")).not.toBeNull();
  });
  for (const animation of document.getAnimations()) animation.finish();
  await vi.waitFor(() => {
    expect(host.querySelector("[data-stepping]")).toBeNull();
  });
}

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
  render(<Expenses days={[day("2026-10-12"), day("2026-11-09")]} />, host);
  await showDays();
  const select = host.querySelector("select") as HTMLSelectElement;
  select.value = "2026-10";
  select.dispatchEvent(new Event("change", { bubbles: true }));
  await vi.waitFor(() => {
    expect(host.querySelectorAll(".activity-row")).toHaveLength(1);
  });
  render(<Expenses days={[day("2026-11-09")]} />, host);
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
      <Expenses days={days} />
    </PrivacyProvider>
  );
  render(shown(false), host);
  await showDays();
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
  render(<Expenses days={[day("2026-11-09"), day("2026-11-10"), day("2026-11-17"), day("2026-11-18")]} />, host);
  await showDays();
  const card = host.querySelector(".activity-list");
  // A row out of sight takes its place without a glide.
  card?.scrollIntoView();
  const search = host.querySelector('input[type="search"]') as HTMLInputElement;
  // A person has the cursor in the search before a letter arrives, which draws every month.
  search.focus({ preventScroll: true });
  search.value = "9 Nov";
  search.dispatchEvent(new Event("input", { bubbles: true }));
  await vi.waitFor(() => {
    expect(host.querySelectorAll(".activity-row.row-leaving[inert]")).toHaveLength(3);
  });
  if (card === null) throw new Error("no list");
  // Every frame of the glide is read as it is drawn. Between two frames Safari's engine can answer with the height of one
  // moment and the row of another, which nobody sees and a slow machine met in half of the runs (2026-12-30).
  let glided = 0;
  let lowest = -Infinity;
  await vi.waitFor(async () => {
    await new Promise((drawn) => requestAnimationFrame(drawn));
    const [row, ...others] = host.querySelectorAll(".activity-row");
    const glides = card.getAnimations({ subtree: true }).filter((item) => !(item instanceof CSSAnimation));
    const gliding = row !== undefined && others.length === 0 && glides.length > 1;
    if (gliding) {
      glided += 1;
      lowest = Math.max(lowest, row.getBoundingClientRect().bottom - card.getBoundingClientRect().bottom);
    }
    expect(glided > 0 && !gliding).toBe(true);
  }, 3000);
  expect(lowest).toBeLessThanOrEqual(1);
});

it("turns a day round at the strength it is drawn when the search is changed back while it fades", async () => {
  render(<Expenses days={[day("2026-11-09"), day("2026-11-10")]} />, host);
  await showDays();
  const search = host.querySelector('input[type="search"]') as HTMLInputElement;
  const type = (words: string): void => {
    search.value = words;
    search.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const row = [...host.querySelectorAll(".activity-row")].find((found) => found.textContent.includes("10 Nov"));
  if (row === undefined) throw new Error("no day");
  const strength = (): number => Number(getComputedStyle(row).opacity);
  type("9 Nov");
  await vi.waitFor(() => {
    expect(row.classList.contains("row-leaving")).toBe(true);
  });
  // Halfway out, held there so the speed of the machine does not matter.
  const [fade] = row.getAnimations();
  if (fade === undefined) throw new Error("the day does not fade");
  fade.pause();
  fade.currentTime = Number(fade.effect?.getComputedTiming().duration) / 2;
  const drawn = strength();
  expect(drawn).toBeGreaterThan(0.05);
  expect(drawn).toBeLessThan(0.95);
  type("");
  await vi.waitFor(
    () => {
      expect(row.classList.contains("row-leaving")).toBe(false);
    },
    { interval: 1 },
  );
  for (const back of row.getAnimations()) {
    back.pause();
    back.currentTime = 0;
  }
  expect(Math.abs(strength() - drawn)).toBeLessThan(0.05);
  expect(row.isConnected).toBe(true);
});
