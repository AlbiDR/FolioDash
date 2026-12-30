// The app loads preact/compat, so the page is tested with it.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { date, euros } from "../../../../../../tests/fixtures/ledger-builders";
import type { ExpenseDay } from "../../../../../core/expenses/work-expenses";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import "../../../shared/tokens.css";
import "../../../app/styles/controls-and-charts.css";
import "../../../shared/ui/motion/layers.css";
import "../../../shared/ui/motion/screens.css";
import { EMPTY_LEDGER } from "../../../../../core/portfolio/ledger";
import { ActivityView } from "../activity-view";

// Another month, status or order: the new list stands in its place from the first frame, and a picture of the old leaves.
const host = document.createElement("div");
host.className = "shell";
// Wide enough for the columns of the amounts.
host.style.width = "900px";
// As the page sets it, so what the list inherits is known.
host.style.lineHeight = "1.4";
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const day = (text: string, lunch: number | null): ExpenseDay => ({
  date: date(text),
  amounts: [euros(2.4), lunch === null ? null : euros(lunch), euros(2.4), null, null],
  revision: text,
});
const DAYS = [
  ...["2026-10-12", "2026-10-13", "2026-10-20"].map((text) => day(text, 7)),
  ...["2026-11-09", "2026-11-10"].map((text) => day(text, 9)),
];
function open(hidden = false, days: readonly ExpenseDay[] = DAYS): void {
  render(
    <PrivacyProvider hidden={hidden}>
      <ActivityView days={days} conflicts={[]} ledger={EMPTY_LEDGER} />
    </PrivacyProvider>,
    host,
  );
}
const find = (selector: string): HTMLElement => {
  const found = host.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`No ${selector}`);
  return found;
};
const copies = (): HTMLElement[] => [...host.querySelectorAll<HTMLElement>(".step-copy")];
const live = (): HTMLElement[] =>
  [...host.querySelectorAll<HTMLElement>(".activity-row")].filter((row) => row.closest(".step-copy") === null);
const names = (): (string | undefined)[] => live().map((row) => row.querySelector("b")?.textContent);
const place = (element: Element): number =>
  element.getBoundingClientRect().top - find(".activity-list").getBoundingClientRect().top;
const drawn = (): Promise<unknown> => new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
const finish = async (): Promise<void> => {
  for (const animation of document.getAnimations()) animation.finish();
  while (host.querySelector("[data-stepping]") !== null) await drawn();
};
function hold(time: number): void {
  for (const animation of document.getAnimations()) {
    animation.pause();
    animation.currentTime = time;
  }
}
const choose = async (list: number, value: string): Promise<void> => {
  const select = host.querySelectorAll("select")[list];
  if (select === undefined) throw new Error("No such list");
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
  await Promise.resolve();
};
const press = async (group: string, name: string): Promise<void> => {
  [...host.querySelectorAll<HTMLElement>(`${group} button`)].find((one) => one.textContent === name)?.click();
  await Promise.resolve();
};
const showDays = async (): Promise<void> => {
  await press(".activity-show", "Expenses");
  await finish();
};
const status = (name: string): Promise<void> => press(".activity-list .card-head", name);

it("another month stands in its place in the frame of the press, and the old one leaves as a picture", async () => {
  open();
  await showDays();
  await choose(0, "2026-11");
  await finish();
  const first = live()[0];
  if (first === undefined) throw new Error("No day");
  const top = place(first);
  const height = find(".activity-days").getBoundingClientRect().height;
  await choose(0, "2026-10");
  hold(0);
  expect(names()).toEqual(["Tuesday 20 October", "Tuesday 13 October", "Monday 12 October"]);
  expect(place(live()[0] ?? first)).toBeCloseTo(top, 0);
  // The picture is as the list was, line for line, and says nothing.
  const picture = find(".activity-days.step-copy");
  expect(picture.getBoundingClientRect().height).toBeCloseTo(height, 0);
  expect(place(picture.querySelector(".activity-row") ?? first)).toBeCloseTo(top, 0);
  expect(picture.textContent).toBe("");
  // The totals step with it, and the names of the columns, which say the same, do not.
  expect(find(".hero-value").getAnimations().length).toBeGreaterThan(0);
  expect(find(".hero-value").textContent).toBe("35,40€");
  expect(find(".activity-columns").getAnimations()).toEqual([]);
  await finish();
  expect(copies()).toEqual([]);
});

it("a change of status keeps no day of the old list among the new ones", async () => {
  open(false, [...DAYS, day("2026-11-17", null)]);
  await showDays();
  await status("Incomplete");
  expect(names()).toEqual(["Tuesday 17 November"]);
  await status("Complete");
  expect(names()).toEqual([
    "Tuesday 10 November",
    "Monday 9 November",
    "Tuesday 20 October",
    "Tuesday 13 October",
    "Monday 12 October",
  ]);
  // No day travels by itself through the others.
  expect(live().flatMap((row) => row.getAnimations())).toEqual([]);
});

it("a month chosen back midway returns from where its picture is drawn", async () => {
  open();
  await showDays();
  await choose(0, "2026-11");
  await finish();
  await choose(0, "2026-10");
  hold(100);
  const { opacity, translate } = getComputedStyle(find(".activity-days.step-copy"));
  await choose(0, "2026-11");
  hold(0);
  const list = getComputedStyle(find(".activity-days:not(.step-copy)"));
  expect(Number(list.opacity)).toBeCloseTo(Number(opacity), 2);
  expect(Number.parseFloat(list.translate)).toBeCloseTo(Number.parseFloat(translate), 1);
});

it("with no match the note comes in while the days and the names of their columns go out", async () => {
  open();
  await showDays();
  await choose(0, "2026-10");
  await finish();
  await status("Incomplete");
  hold(0);
  const list = find(".activity-days:not(.step-copy)");
  expect(list.querySelector(".empty-note")).not.toBeNull();
  expect(getComputedStyle(list).opacity).toBe("0");
  expect(getComputedStyle(find(".activity-days.step-copy")).opacity).toBe("1");
  expect(host.querySelectorAll(".activity-columns")).toHaveLength(1);
  expect(find(".activity-columns").matches(".step-copy")).toBe(true);
});

it("hiding the amounts takes every picture of them away in the same task", async () => {
  open();
  await showDays();
  await choose(0, "2026-10");
  expect(copies().length).toBeGreaterThan(0);
  open(true);
  await Promise.resolve();
  expect(copies()).toEqual([]);
});
