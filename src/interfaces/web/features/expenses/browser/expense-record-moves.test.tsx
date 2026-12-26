// The app loads preact/compat, so the page is tested with it.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { date, euros } from "../../../../../../tests/fixtures/ledger-builders";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import "../../../shared/tokens.css";
import "../../../app/styles/typography-and-structure.css";
import "../../../app/styles/controls-and-charts.css";
import "../../../shared/ui/motion/layers.css";
import "../../../shared/ui/motion/screens.css";
import { ExpensesView } from "../expenses-view";

const host = document.createElement("div");
host.className = "shell";
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
  window.scrollTo(0, 0);
});

const DAYS = [2, 3, 4, 5, 6, 9, 10, 11].map((day) => ({
  date: date(`2026-11-${String(day).padStart(2, "0")}`),
  amounts: [euros(2.4), day % 2 === 0 ? null : euros(7), euros(2.4), null, null] as const,
  revision: String(day),
}));
function open(): void {
  render(
    <PrivacyProvider hidden={false}>
      <ExpensesView
        days={DAYS}
        today={date("2026-11-11")}
        mode="online"
        ready
        onSave={() => Promise.reject(new Error("The test saves nothing."))}
      />
    </PrivacyProvider>,
    host,
  );
}
const find = (selector: string): HTMLElement => {
  const found = host.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`No ${selector}`);
  return found;
};
const frame = (): Promise<unknown> => new Promise((done) => requestAnimationFrame(done));
/** Frames for a while, each of them kept busy for `late` milliseconds. */
async function framesFor(time: number, late = 0): Promise<void> {
  const start = performance.now();
  while (performance.now() - start < time) {
    const from = performance.now();
    while (performance.now() - from < late);
    await frame();
  }
}
const chooseMonth = async (month: string): Promise<void> => {
  const select = find(".expense-record-filters select") as HTMLSelectElement;
  select.value = month;
  select.dispatchEvent(new Event("change", { bubbles: true }));
  await Promise.resolve();
};
/** How far a part stands under the top of its card. */
const under = (selector: string): number =>
  find(selector).getBoundingClientRect().top - find("#expense-record").getBoundingClientRect().top;

it("the days of a month leave where they stand when the next one has none, and the note leaves at its own place", async () => {
  open();
  const place = under(".expense-record-list > li");
  await chooseMonth("03");
  expect(under(".expense-record-list > li.step-copy")).toBeCloseTo(place, 0);
  // The empty list takes no room: the note stands where the first day stood.
  expect(under(".empty-note")).toBeCloseTo(place, 0);
  await chooseMonth("");
  expect(under(".expense-record-list > li:not(.step-copy)")).toBeCloseTo(place, 0);
  expect(under(".empty-note.step-copy")).toBeCloseTo(place, 0);
});

it("the page arrives at the question about an unsaved day on a machine that is late with every frame", async () => {
  open();
  const field = find("#expense-1") as HTMLInputElement;
  field.value = "15";
  field.dispatchEvent(new InputEvent("input", { bubbles: true }));
  await framesFor(500);
  const day = find(".expense-record-list > li:nth-child(3) .day-row");
  day.scrollIntoView({ block: "end", behavior: "instant" });
  await framesFor(200);
  day.focus({ preventScroll: true });
  day.click();
  // Every frame of the way comes late, as it does while other programs keep the processor busy.
  await framesFor(1500, 60);
  const question = [...host.querySelectorAll(".presence")].find((room) =>
    room.textContent.includes("Your changes are still here"),
  );
  const top = question?.getBoundingClientRect().top ?? Number.NaN;
  expect(top).toBeGreaterThanOrEqual(-1);
  expect(top).toBeLessThan(window.innerHeight * 0.8);
});
