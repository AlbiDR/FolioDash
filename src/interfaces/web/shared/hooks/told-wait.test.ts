import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TOLD_MS, toldWait, UNTOLD_MS } from "./told-wait";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const after = <Result>(time: number, answer: () => Result): Promise<Result> =>
  new Promise((resolve, reject) => {
    setTimeout(() => {
      Promise.resolve().then(answer).then(resolve, reject);
    }, time);
  });
/** Runs a wait and says when it told, when it ended and with what. */
async function run(time: number, answer: () => string, untold?: number) {
  const start = performance.now();
  let told: number | null = null;
  const work = toldWait(
    after(time, answer),
    () => {
      told = performance.now() - start;
    },
    untold,
  ).then(
    (result) => ({ result, ended: performance.now() - start }),
    (error: unknown) => ({ result: (error as Error).message, ended: performance.now() - start }),
  );
  await vi.runAllTimersAsync();
  return { told, ...(await work) };
}

it("says nothing about a short wait, and holds nothing back", async () => {
  expect(await run(UNTOLD_MS - 1, () => "read")).toEqual({ told: null, result: "read", ended: UNTOLD_MS - 1 });
});

it("leaves a message it has shown long enough to be read, and no longer than the work once that takes more", async () => {
  expect(await run(UNTOLD_MS + 20, () => "read")).toEqual({
    told: UNTOLD_MS,
    result: "read",
    ended: UNTOLD_MS + TOLD_MS,
  });
  expect(await run(5000, () => "read")).toEqual({ told: UNTOLD_MS, result: "read", ended: 5000 });
});

it("passes an error on in the same way", async () => {
  const fail = (): string => {
    throw new Error("offline");
  };
  expect(await run(10, fail)).toEqual({ told: null, result: "offline", ended: 10 });
  expect(await run(UNTOLD_MS + 20, fail)).toEqual({ told: UNTOLD_MS, result: "offline", ended: UNTOLD_MS + TOLD_MS });
});
