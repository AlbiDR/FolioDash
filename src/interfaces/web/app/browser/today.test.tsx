import { render, type JSX } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useToday } from "../session/use-session";

// The date the app shows is this device's: it is another one at midnight, and after a night the device slept through.
const host = document.createElement("div");
document.body.append(host);
let draws = 0;

function Today(): JSX.Element {
  draws += 1;
  return <p>{useToday()}</p>;
}
const at = (day: number, hour: number, minute: number): Date => new Date(2026, 11, day, hour, minute, 30);
const pass = (minutes: number): Promise<void> =>
  act(() => {
    vi.advanceTimersByTime(minutes * 60_000);
  });

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  vi.setSystemTime(at(26, 23, 50));
  draws = 0;
  await act(() => {
    render(<Today />, host);
  });
});
afterEach(() => {
  render(null, host);
  vi.useRealTimers();
});

it("draws nothing again while the date is the same", async () => {
  await pass(9);
  expect(host.textContent).toBe("2026-12-26");
  expect(draws).toBe(1);
});

it("changes within a minute of midnight", async () => {
  await pass(9);
  expect(host.textContent).toBe("2026-12-26");
  await pass(1);
  expect(host.textContent).toBe("2026-12-27");
  await pass(60);
  expect(draws).toBe(2);
});

it("changes at the first look after the device slept for days", async () => {
  // A sleeping device moves its clock and runs no timer.
  vi.setSystemTime(at(29, 7, 0));
  expect(host.textContent).toBe("2026-12-26");
  await pass(1);
  expect(host.textContent).toBe("2026-12-29");
});

it("stops looking when it is gone", async () => {
  const looking = vi.getTimerCount();
  await act(() => {
    render(null, host);
  });
  expect(vi.getTimerCount()).toBe(looking - 1);
});
