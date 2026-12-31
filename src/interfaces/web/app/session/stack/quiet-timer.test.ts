import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QuietTimer } from "./quiet-timer";
import type { SessionCore } from "./session-core";

function makeTimer(quietMilliseconds?: number) {
  const later = vi.fn();
  const work = vi.fn(() => Promise.resolve());
  const core = { deps: { quietMilliseconds }, later } as unknown as SessionCore;
  return { later, work, quiet: new QuietTimer(core, work) };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("QuietTimer", () => {
  it("works once after a burst, a quiet moment after the last request, as background work", () => {
    const { later, work, quiet } = makeTimer();
    quiet.restart();
    vi.advanceTimersByTime(1000);
    quiet.restart();
    vi.advanceTimersByTime(1499);
    expect(work).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(work).toHaveBeenCalledTimes(1);
    expect(later).toHaveBeenCalledExactlyOnceWith(work.mock.results[0]?.value);
    vi.runAllTimers();
    expect(work).toHaveBeenCalledTimes(1);
  });

  it("waits as long as the session says", () => {
    const { work, quiet } = makeTimer(20);
    quiet.restart();
    vi.advanceTimersByTime(20);
    expect(work).toHaveBeenCalledTimes(1);
  });

  it("finishes waiting work at once and only once, and does nothing when none waits", async () => {
    const { later, work, quiet } = makeTimer();
    await quiet.finish();
    expect(work).not.toHaveBeenCalled();
    quiet.restart();
    await quiet.finish();
    vi.runAllTimers();
    expect(work).toHaveBeenCalledTimes(1);
    expect(later).not.toHaveBeenCalled();
  });

  it("forgets canceled work, and can wait again", () => {
    const { work, quiet } = makeTimer();
    quiet.restart();
    quiet.cancel();
    vi.runAllTimers();
    expect(work).not.toHaveBeenCalled();
    quiet.restart();
    vi.runAllTimers();
    expect(work).toHaveBeenCalledTimes(1);
  });
});
