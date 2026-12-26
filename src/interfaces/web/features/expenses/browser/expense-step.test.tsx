// The app loads preact/compat, so the page is tested with it.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { date, euros } from "../../../../../../tests/fixtures/ledger-builders";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import "../../../shared/tokens.css";
import "../../../app/styles/controls-and-charts.css";
import "../../../shared/ui/motion/layers.css";
import "../../../shared/ui/motion/screens.css";
import { ExpensesView } from "../expenses-view";

// Another week or another day: what it changes comes in beside its place, and a picture of the old goes out.
const host = document.createElement("div");
host.className = "shell";
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const amounts = (lunch: number) => [euros(2.4), euros(lunch), euros(2.4), null, null] as const;
const DAYS = [
  { date: date("2026-11-03"), amounts: amounts(7), revision: "a" },
  { date: date("2026-11-04"), amounts: amounts(9.5), revision: "b" },
];
function open(hidden = false, days = DAYS): void {
  render(
    <PrivacyProvider hidden={hidden}>
      <ExpensesView
        days={days}
        today={date("2026-11-04")}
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
const lunchField = (): HTMLInputElement => {
  const field = find("#expense-1");
  if (!(field instanceof HTMLInputElement)) throw new Error("No field for lunch");
  return field;
};
const drawn = (): Promise<unknown> => new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
const copies = (): HTMLElement[] => [...host.querySelectorAll<HTMLElement>(".step-copy")];
const ended = async (): Promise<void> => {
  while (host.querySelector("[data-stepping], [data-passing]") !== null) await drawn();
};
/** Holds every movement at one moment of its time. */
function hold(time: number): void {
  for (const animation of document.getAnimations()) {
    animation.pause();
    animation.currentTime = time;
  }
}
const shift = (element: Element): number => Number.parseFloat(getComputedStyle(element).translate) || 0;
const press = async (label: RegExp): Promise<void> => {
  [...host.querySelectorAll("button")].find((button) => label.test(button.ariaLabel ?? ""))?.click();
  await Promise.resolve();
};

it("an earlier day comes from the left, exact in the frame of the press, and leaves nothing behind", async () => {
  open();
  await press(/^Previous day/);
  const lunch = lunchField();
  expect(lunch.value).toBe("7,00");
  hold(0);
  expect(shift(lunch)).toBeLessThan(0);
  const old = copies().find((copy) => copy instanceof HTMLInputElement && copy.value === "9,50");
  expect(old === undefined ? null : shift(old)).toBe(0);
  // The picture of the old total is drawn and never read.
  expect(find(".expense-day-total").textContent).not.toContain("14,30");
  for (const animation of document.getAnimations()) animation.finish();
  await ended();
  expect(copies()).toEqual([]);
  expect(host.querySelector("[data-step-host], .passing-marker")).toBeNull();
});

it("a day that is taken back midway returns from where it is drawn", async () => {
  open();
  await press(/^Previous day/);
  hold(20);
  const old = copies().find((copy) => copy instanceof HTMLInputElement && copy.value === "9,50");
  const place = old === undefined ? Number.NaN : shift(old);
  expect(place).toBeGreaterThan(0);
  await press(/^Next day/);
  const lunch = lunchField();
  expect(lunch.value).toBe("9,50");
  hold(0);
  expect(shift(lunch)).toBeCloseTo(place, 1);
});

it("hiding the amounts takes every picture of them away in the same task", async () => {
  open();
  await press(/^Previous day/);
  expect(copies().length).toBeGreaterThan(0);
  open(true);
  await Promise.resolve();
  expect(copies()).toEqual([]);
});

it("typing ends the movement of that field and not of the others", async () => {
  open();
  await press(/^Previous day/);
  const lunch = lunchField();
  lunch.value = "8";
  lunch.dispatchEvent(new Event("input", { bubbles: true }));
  expect(lunch.getAnimations()).toEqual([]);
  expect(find(".expense-date").getAnimations().length).toBeGreaterThan(0);
});

it("the marker of the chosen day flows from the one to the other and hands over exactly", async () => {
  open();
  const rows = [...host.querySelectorAll<HTMLElement>(".expense-week-list button")];
  const list = find(".expense-week-list");
  await press(/^Previous day/);
  hold(0);
  const marker = find(".passing-marker").getBoundingClientRect();
  const from = rows[2]?.getBoundingClientRect();
  expect(marker.top).toBeCloseTo(from?.top ?? Number.NaN, 0);
  expect(marker.bottom).toBeCloseTo(from?.bottom ?? Number.NaN, 0);
  for (const animation of document.getAnimations()) animation.finish();
  await ended();
  expect(list.querySelector(".passing-marker")).toBeNull();
  expect(rows[1]?.getAttribute("aria-pressed")).toBe("true");
});

it("the marker of the year flows from one chip to the next, and the chips have the last word", async () => {
  const years = ["2024-11-05", "2025-11-05"].map((day) => ({ date: date(day), amounts: amounts(7), revision: day }));
  open(false, [...years, ...DAYS]);
  const chips = [...host.querySelectorAll<HTMLElement>(".expense-year-chip")];
  const [now, , oldest] = chips;
  if (now === undefined || oldest === undefined) throw new Error("No years");
  oldest.click();
  await Promise.resolve();
  expect(oldest.ariaPressed).toBe("true");
  const marker = find(".expense-year-strip > .passing-marker");
  hold(0);
  expect(marker.getBoundingClientRect().left).toBeCloseTo(now.getBoundingClientRect().left, 0);
  for (const animation of document.getAnimations()) animation.play();
  await ended();
  expect(host.querySelector(".passing-marker")).toBeNull();
});

it("the button for a day without costs leaves in its room, and typing goes on", async () => {
  open();
  find(".day-row").click();
  await ended();
  const room = find(".expense-no-costs-room");
  const lunch = lunchField();
  lunch.focus();
  lunch.value = "7";
  lunch.dispatchEvent(new InputEvent("input", { bubbles: true }));
  await drawn();
  expect(room.isConnected).toBe(true);
  expect(room.inert).toBe(true);
  expect(document.activeElement).toBe(lunch);
  while (room.isConnected) await drawn();
});

/** How far the button for a day without costs reaches under Save, below it or beside it, and Save past its panel. */
function reach(): { readonly under: number; readonly past: number } {
  const save = find(".expense-save-slot").getBoundingClientRect();
  const quiet = find(".expense-no-costs").getBoundingClientRect();
  return {
    under: Math.min(quiet.right - save.left, quiet.bottom - save.top),
    past: save.right - find(".expense-save-dock").getBoundingClientRect().right,
  };
}

it.each([760, 480, 330])(
  "in %ipx no half button shows beside Save on the way to a day with costs or back",
  async (width) => {
    host.style.width = `${String(width)}px`;
    open();
    await ended();
    const [empty, , full] = [...host.querySelectorAll<HTMLElement>(".day-row")];
    if (empty === undefined || full === undefined) throw new Error("No days");
    for (const day of [empty, full, empty]) {
      day.click();
      await drawn();
      const start = performance.now();
      while (performance.now() - start < 500) {
        const room = host.querySelector(".expense-no-costs-room");
        if (room !== null) {
          const { under, past } = reach();
          expect(past).toBeLessThan(0);
          // On a phone the last pixels of the way are left when the button starts to show.
          if (Number(getComputedStyle(room).opacity) > 0.5) expect(under).toBeLessThanOrEqual(width < 400 ? 14 : 0.5);
        }
        await drawn();
      }
    }
  },
);

it("a picture of the old date and of the old mark leaves, and Save's old name stays in its middle", async () => {
  host.style.width = "760px";
  const free = {
    date: date("2026-11-03"),
    amounts: [euros(0), euros(0), euros(0), null, null] as const,
    revision: "a",
  };
  open(false, [free, ...DAYS.slice(1)]);
  await press(/^Previous day/);
  await ended();
  const name = find(".expense-save-button .pending-label > span:first-child").getBoundingClientRect();
  find(".day-row").click();
  await Promise.resolve();
  hold(0);
  const picture = find(".expense-jump input.step-copy");
  expect(picture instanceof HTMLInputElement && picture.value).toBe("2026-11-03");
  expect(getComputedStyle(find(".expense-zero-slot.step-copy")).visibility).toBe("visible");
  expect(find(".expense-save-button .step-copy").getBoundingClientRect().left).toBeCloseTo(name.left, 0);
  for (const animation of document.getAnimations()) animation.finish();
  await ended();
  expect(copies()).toEqual([]);
});
