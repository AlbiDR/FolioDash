import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createPageGate, loadInBackground, within } from "./background-loading";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const never = new Promise<unknown>(() => undefined);
const atOnce = (): Promise<void> => Promise.resolve();

it("opens a loaded page at once", () => {
  const open = vi.fn();
  expect(createPageGate(() => null).pass("reports", open)).toBe(true);
  expect(open).not.toHaveBeenCalled();
});

it("opens a page as soon as it has loaded", async () => {
  let arrive: (value?: unknown) => void = () => undefined;
  const loading = new Promise((resolve) => {
    arrive = resolve;
  });
  const open = vi.fn();
  expect(createPageGate(() => loading, 400).pass("reports", open)).toBe(false);
  await vi.advanceTimersByTimeAsync(100);
  expect(open).not.toHaveBeenCalled();
  arrive();
  await vi.advanceTimersByTimeAsync(0);
  expect(open).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(1000);
  expect(open).toHaveBeenCalledOnce();
});

it("stops waiting at its limit, and when the load fails", async () => {
  const slow = vi.fn();
  createPageGate(() => never, 400).pass("reports", slow);
  await vi.advanceTimersByTimeAsync(399);
  expect(slow).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(slow).toHaveBeenCalledOnce();

  const settled = vi.fn();
  void within(400, Promise.reject(new Error("offline"))).then(settled);
  await vi.advanceTimersByTimeAsync(0);
  expect(settled).toHaveBeenCalledOnce();
});

it("opens only the page asked for last", async () => {
  const gate = createPageGate((page) => (page === "overview" ? null : never), 400);
  const reports = vi.fn();
  const expenses = vi.fn();
  gate.pass("reports", reports);
  gate.pass("expenses", expenses);
  await vi.advanceTimersByTimeAsync(400);
  expect(reports).not.toHaveBeenCalled();
  expect(expenses).toHaveBeenCalledOnce();

  gate.pass("reports", reports);
  expect(gate.pass("overview", vi.fn())).toBe(true);
  await vi.advanceTimersByTimeAsync(400);
  expect(reports).not.toHaveBeenCalled();
});

it("loads views one after the other in the background, and stops at the first failure", async () => {
  const order: string[] = [];
  const view = (name: string, fails = false) => ({
    load: async () => {
      order.push(`${name} starts`);
      await atOnce();
      if (fails) throw new Error("offline");
      order.push(`${name} ends`);
    },
  });
  await loadInBackground([view("fund"), view("reports"), view("expenses", true), view("activity")], atOnce);
  expect(order).toEqual(["fund starts", "fund ends", "reports starts", "reports ends", "expenses starts"]);
});
