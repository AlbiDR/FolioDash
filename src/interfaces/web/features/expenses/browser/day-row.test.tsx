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
            date={<ShortDate date={date} />}
            tone="done"
            state="Recorded"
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
  expect(rows().map((row) => row.textContent)).toEqual(["Mon 16Recorded12,05€", "Tue 17Recorded12,05€"]);
  expect(rows().map((row) => row.getAttribute("aria-pressed"))).toEqual(["true", "false"]);
  rows()[1]?.click();
  expect(picked).toHaveBeenCalledOnce();
});

it("stands as a row under a row on a wide screen and as a tile beside a tile on a phone", async () => {
  const [first, second] = rows().map((row) => row.getBoundingClientRect());
  expect(second?.top).toBeGreaterThan(first?.bottom ?? Infinity);
  await page.viewport(390, 800);
  const [left, right] = rows().map((row) => row.getBoundingClientRect());
  expect(right?.left).toBeGreaterThan(left?.right ?? Infinity);
  expect(right?.top).toBe(left?.top);
  // The word leaves the tile for the eye only: it is still in the button's name.
  expect(rows()[0]?.textContent).toContain("Recorded");
});
