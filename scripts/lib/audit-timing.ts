// Every fixed wait the rendered audits use, named by what it waits for, at the length each audit used before they
// were shared (phase 8 of the 2026-12-07 consolidation). Change a wait here, never at a call site. Waits
// inside browser code an audit installs (synthetic latency, in-page polling) stay with that code.
import { setTimeout as delay } from "node:timers/promises";
import type { Page } from "playwright";
import { MOTION_SETTLED } from "./demo-page.ts";

export const WAIT = {
  /** Browser code runs after a forced pseudo-state, with no time to paint. */
  turn: 0,
  /** A frame or two paints after an input. */
  frame: 40,
  /** A key press or an option click has re-rendered. */
  key: 50,
  /** A pointer or touch move has updated hover and press state. */
  pointer: 60,
  /** The range selector's references are in place before its first reading. */
  selectorReady: 70,
  /** A click's re-render has landed. */
  click: 100,
  /** How often `waitFor` checks its condition again. */
  poll: 100,
  /** A discarded draft has gone. */
  discard: 150,
  /** A pressed control has reached its pressed look. */
  press: 180,
  /** A viewport change or an injected note has reflowed the page. */
  reflow: 200,
  /** A save, a panel or a short transition has finished; also how often the choreography reads arrivals again. */
  transition: 250,
  /** The range selector's indicator has stopped after the pointer left it. */
  indicatorLeave: 260,
  /** A range change has redrawn the chart. */
  rangeRedraw: 280,
  /** A sort, a group, a resize, a hover or an opened section has finished moving. */
  move: 300,
  /** A search filter or a viewport change has laid the page out again. */
  layout: 400,
  /** A notice that appeared has finished shifting the notices after it. */
  noticeShift: 410,
  /** Opened details have finished expanding. */
  expand: 450,
  /** A viewport change or a disclosure toggle has settled in another engine. */
  engineStep: 500,
  /** How often the dense history journey checks its import again. */
  importPoll: 500,
  /** A clicked range option's pill has come to rest in another engine. */
  pillRest: 700,
  /** How long a page must add nothing to count as whole: longer than the app's 600 ms wait for what lies below. */
  whole: 800,
  /** A page in another engine has finished arriving. */
  arrival: 900,
  /** A jump link's scroll has ended. */
  jump: 1000,
  /** A fresh page in another engine has loaded its overview. */
  firstLoad: 1200,
  /** Everything on a page in another engine has stopped moving. */
  still: 1300,
  /** The longest a busy runner may take to start or finish a page's arrival; a page that is ready ends the wait at once. */
  slowStart: 15_000,
} as const;

/** The longest a screen visit waits for its arrival motion to end, the fixed wait this check replaced. */
export const VISIT_SETTLE_CAP = 500;
/** The longest the reduced-motion audit waits for motion to stop after switching, the fixed wait this check replaced. */
export const REDUCED_MOTION_SETTLE_CAP = 700;

/**
 * Waits until nothing on the page is moving on two readings `WAIT.frame` apart, or for `cap` milliseconds, whichever
 * comes first. It never waits longer than `cap`, so it is never slower than the fixed wait it replaced.
 */
export async function untilSettled(evaluate: (expression: string) => Promise<unknown>, cap: number): Promise<void> {
  const deadline = Date.now() + cap;
  let agreeing = 0;
  while (Date.now() < deadline) {
    await delay(Math.max(0, Math.min(WAIT.frame, deadline - Date.now())));
    agreeing = (await evaluate(MOTION_SETTLED)) === true ? agreeing + 1 : 0;
    if (agreeing >= 2) return;
  }
}

/**
 * Waits until the page has drawn everything it is going to: its count of parts stays the same for `WAIT.whole`. A page
 * opened from another one draws the rows and cards below the first screen later (`useNearRows`, `usePageSettled`), with
 * no motion to wait for, and a measurement taken across that moment reads the new rows as a card still moving.
 */
export async function untilWhole(evaluate: (expression: string) => Promise<unknown>): Promise<void> {
  const deadline = Date.now() + WAIT.slowStart;
  let count: unknown;
  let since = Date.now();
  while (Date.now() < deadline) {
    const now = await evaluate('document.querySelectorAll("main *").length');
    if (now !== count) since = Date.now();
    else if (Date.now() - since >= WAIT.whole) return;
    count = now;
    await delay(WAIT.poll);
  }
  throw new Error(`The page was still adding parts after ${String(WAIT.slowStart)} ms.`);
}

/**
 * What a page shows that did not come to what was asked of it. A screen that stops working says so in plain words and
 * keeps the error to itself (`DeferredView`), so the error is looked for in what Preact holds of the page.
 */
export function shownInstead(page: Page): Promise<string> {
  return page
    .evaluate(() => {
      const root = [document.body, ...document.querySelectorAll("body *")].find((element) => "__k" in element);
      const seen = new Set<unknown>();
      const next: unknown[] = root === undefined ? [] : [Reflect.get(root, "__k")];
      let error: Error | undefined;
      for (let index = 0; index < next.length && index < 300_000 && error === undefined; index += 1) {
        const value = next[index];
        if (value instanceof Error) error = value;
        if (typeof value !== "object" || value === null || value instanceof Node || value === window) continue;
        if (seen.has(value)) continue;
        seen.add(value);
        for (const key of Object.keys(value)) next.push(Reflect.get(value, key));
      }
      const words = (document.querySelector("#main-content") ?? document.body).textContent.trim().slice(0, 300);
      const kept = error === undefined ? "no error kept" : `${String(error)} at ${String(error.stack).slice(0, 1500)}`;
      return `${location.href}, ${document.readyState}, "${words}", ${kept}`;
    })
    .catch((failure: unknown) => `nothing, for the page does not answer (${String(failure).slice(0, 200)})`);
}

/**
 * Waits until something is true on the page, and fails when it is not in time. It asks from here, again and again:
 * Playwright's own `waitForFunction` repeats its question with `eval`, which the app's Content Security Policy refuses.
 */
export async function untilTrue(page: Page, condition: string | (() => boolean), timeout = 30_000): Promise<void> {
  const deadline = Date.now() + timeout;
  let failure: unknown;
  for (;;) {
    try {
      if ((await page.evaluate<unknown>(condition)) === true) return;
      failure = undefined;
    } catch (error) {
      // A page that is changing address has no document to ask for a moment.
      failure = error;
    }
    if (page.isClosed() || Date.now() >= deadline) break;
    await delay(WAIT.poll);
  }
  const shown = page.isClosed() ? "nothing, for it is closed" : await shownInstead(page);
  throw new Error(
    `Not true on the page within ${String(timeout)} ms: ${String(condition).slice(0, 200)}. It shows ${shown}`,
    { cause: failure },
  );
}
