import { render, type JSX } from "preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { type PendingAction, usePendingAction } from "../use-pending-action";

const host = document.createElement("div");
document.body.append(host);

/** What the last render was given, and an action the test settles when it chooses. */
let shown: PendingAction;
let settle: { readonly resolve: (value: string) => void; readonly reject: (reason: Error) => void };
const action = vi.fn(
  () =>
    new Promise<string>((resolve, reject) => {
      settle = { resolve, reject };
    }),
);

function Screen(): JSX.Element {
  shown = usePendingAction();
  return <button type="button" disabled={shown.busy} />;
}

const waiting = (): boolean => (host.querySelector("button") as HTMLButtonElement).disabled;

beforeEach(() => {
  render(<Screen />, host);
});
afterEach(() => {
  render(null, host);
  action.mockClear();
});

it("runs once when two presses arrive before a render, and the second does nothing", async () => {
  const { run } = shown;
  const first = run(action);
  const second = run(action);
  expect(waiting()).toBe(false);
  await expect(second).resolves.toBeUndefined();
  expect(action).toHaveBeenCalledOnce();
  // The dropped press must not end the busy state of the one that is running.
  await vi.waitFor(() => {
    expect(waiting()).toBe(true);
  });
  settle.resolve("saved");
  await expect(first).resolves.toBe("saved");
});

it.each(["saved", "refused"])("is busy until the action comes to %s, and then runs again", async (outcome) => {
  const first = shown.run(action);
  await vi.waitFor(() => {
    expect(waiting()).toBe(true);
  });
  settle.resolve(outcome);
  await expect(first).resolves.toBe(outcome);
  await vi.waitFor(() => {
    expect(waiting()).toBe(false);
  });
  const again = shown.run(action);
  settle.resolve("again");
  await expect(again).resolves.toBe("again");
  expect(action).toHaveBeenCalledTimes(2);
});

it("ends and hands the error to its caller when the action throws, without trying again", async () => {
  const lost = new Error("The answer was lost.");
  const first = shown.run(action);
  await vi.waitFor(() => {
    expect(waiting()).toBe(true);
  });
  settle.reject(lost);
  await expect(first).rejects.toBe(lost);
  await vi.waitFor(() => {
    expect(waiting()).toBe(false);
  });
  expect(action).toHaveBeenCalledOnce();
  const again = shown.run(action);
  settle.resolve("again");
  await expect(again).resolves.toBe("again");
});

it("ends as well when the action throws before it waits for anything", async () => {
  const early = new Error("Nothing was sent.");
  await expect(
    shown.run(() => {
      throw early;
    }),
  ).rejects.toBe(early);
  await vi.waitFor(() => {
    expect(waiting()).toBe(false);
  });
  const again = shown.run(action);
  settle.resolve("again");
  await expect(again).resolves.toBe("again");
});

it.each(["resolve", "reject"] as const)("lets an action finish after its screen is gone (%s)", async (end) => {
  const logged = vi.spyOn(console, "error");
  const lost = new Error("The answer was lost.");
  const first = shown.run(action);
  render(null, host);
  if (end === "resolve") {
    settle.resolve("saved");
    await expect(first).resolves.toBe("saved");
  } else {
    settle.reject(lost);
    await expect(first).rejects.toBe(lost);
  }
  await new Promise((done) => setTimeout(done, 50));
  expect(host.childElementCount).toBe(0);
  expect(logged).not.toHaveBeenCalled();
  logged.mockRestore();
});
