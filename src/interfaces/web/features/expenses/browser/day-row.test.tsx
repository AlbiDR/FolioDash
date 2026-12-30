import { render } from "preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import type { IsoDate } from "../../../../../core/values/iso-date";
import { DayRow } from "../day-row";
import { ShortDate } from "../expense-format";
import "../../../shared/tokens.css";
import "../../../app/styles/rows.css";
import "../../../app/styles/status-tags.css";
import "../styles/day-rows.css";

let host: HTMLElement;
const picked = vi.fn();

beforeEach(async () => {
  picked.mockClear();
  host = document.createElement("div");
  host.className = "shell";
  document.body.append(host);
  render(
    <ul class="expense-week-list">
      {(["2026-11-16", "2026-11-17"] as IsoDate[]).map((date, index) => (
        <li key={date}>
          <DayRow
            date={<ShortDate date={date} week={[date]} />}
            tone="done"
            state="Complete"
            amount="12,05€"
            pressed={index === 0}
            disabled={false}
            onClick={picked}
          />
        </li>
      ))}
    </ul>,
    host,
  );
  await page.viewport(1000, 800);
});
afterEach(() => {
  render(null, host);
  host.remove();
});

const rows = (): HTMLElement[] => [...host.querySelectorAll<HTMLElement>("button")];

it("names the day, its state and its amount, and says which day is open", () => {
  const said = (row: HTMLElement): string =>
    [".length-stages-words:not([data-words])", ".day-row-state", ".day-row-amount"]
      .map((part) => row.querySelector(part)?.textContent)
      .join(", ");
  expect(rows().map(said)).toEqual(["Monday 16 November, Complete, 12,05€", "Tuesday 17 November, Complete, 12,05€"]);
  expect(rows().map((row) => row.getAttribute("aria-pressed"))).toEqual(["true", "false"]);
  rows()[1]?.click();
  expect(picked).toHaveBeenCalledOnce();
});

it("stands as a row under a row on a wide screen and as a tile beside a tile on a phone", async () => {
  const [first, second] = rows().map((row) => row.getBoundingClientRect());
  expect(second?.top).toBeGreaterThan(first?.bottom ?? Infinity);
  // The day is drawn once: whole words in a row, a weekday over its number in a tile.
  const drawn = (part: string): boolean => rows()[0]?.querySelector(part)?.checkVisibility() === true;
  expect([drawn(".day-row-whole"), drawn(".day-row-weekday")]).toEqual([true, false]);
  await page.viewport(390, 800);
  const [left, right] = rows().map((row) => row.getBoundingClientRect());
  expect(right?.left).toBeGreaterThan(left?.right ?? Infinity);
  expect(right?.top).toBe(left?.top);
  expect([drawn(".day-row-whole"), drawn(".day-row-weekday")]).toEqual([false, true]);
  // The word leaves the tile for the eye only: it is still in the button's name.
  expect(rows()[0]?.textContent).toContain("Complete");
});
