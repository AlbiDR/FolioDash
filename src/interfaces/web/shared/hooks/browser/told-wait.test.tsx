import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { TOLD_MS, UNTOLD_MS, useToldBusy, useToldWait } from "../told-wait";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

const pause = (time: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, time));
/** How long the message was on the page while `during` ran, by the frame, and how often it came. */
async function watch(during: () => Promise<unknown>): Promise<{ readonly times: number; readonly shown: number }> {
  let times = 0;
  let shown = 0;
  let since: number | null = null;
  let running = true;
  const look = (now: number): void => {
    const there = host.textContent !== "";
    if (there && since === null) {
      times++;
      since = now;
    } else if (!there && since !== null) {
      shown += now - since;
      since = null;
    }
    if (running) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
  await during();
  await pause(100);
  running = false;
  return { times, shown };
}

let wait: ReturnType<typeof useToldWait>["wait"];
function Waiting() {
  const told = useToldWait();
  wait = told.wait;
  return told.told ? <p>Reading…</p> : null;
}
function Busy(props: { readonly busy: boolean }) {
  return useToldBusy(props.busy) ? <p>Checking…</p> : null;
}
const busyFor = async (time: number): Promise<void> => {
  render(<Busy busy />, host);
  await pause(time);
  render(<Busy busy={false} />, host);
  await pause(UNTOLD_MS + TOLD_MS);
};

it("shows no message for a short wait", async () => {
  render(<Waiting />, host);
  expect(await watch(() => wait(pause(40)))).toEqual({ times: 0, shown: 0 });
  render(null, host);
  expect(await watch(() => busyFor(40))).toEqual({ times: 0, shown: 0 });
});

it("shows a message once and long enough to read when the wait ends just after it came", async () => {
  // Two frames of leeway: the page is looked at once a frame.
  const least = TOLD_MS - 40;
  render(<Waiting />, host);
  const waited = await watch(() => wait(pause(UNTOLD_MS + 40)));
  expect(waited.times).toBe(1);
  expect(waited.shown).toBeGreaterThan(least);
  render(null, host);
  const busy = await watch(() => busyFor(UNTOLD_MS + 40));
  expect(busy.times).toBe(1);
  expect(busy.shown).toBeGreaterThan(least);
});

it("lets only the latest of two waits speak", async () => {
  render(<Waiting />, host);
  const first = wait(pause(UNTOLD_MS + 100));
  await pause(UNTOLD_MS - 100);
  const second = wait(pause(40));
  expect(await watch(() => Promise.all([first, second]))).toEqual({ times: 0, shown: 0 });
});
