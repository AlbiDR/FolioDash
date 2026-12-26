// Opens each popup of a screen in turn, the way capture:popups and capture:svg both need: every row that opens a panel
// (CardDialog) is clicked on a fresh page, with the panel open and settled, and handed to `handle` with the window onto the
// page that a person sees and where the panel sits in it.
import { MOTION_SETTLED } from "../lib/demo-page.ts";
import type { LocalBrowser } from "../lib/local-browser.ts";
import { type Device, openScreen, type Screen, type Theme } from "./screen-page.ts";
import type { PageView } from "./svg/export-page.ts";

const ROWS = ".card-dialog > button";
const slug = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export interface OpenPopup {
  /** The panel's heading as a file-name part: it says more than the row ("Chart details" is on two cards). */
  readonly name: string;
  /** The heading as written. */
  readonly title: string;
  readonly view: PageView;
  /** The panel's rectangle inside the view. */
  readonly region: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
}

/** `nextLoad` gives each page load its own number, so no load looks like the one before. */
export async function eachPopup(
  browser: LocalBrowser,
  screen: Screen,
  device: Device,
  theme: Theme,
  nextLoad: () => number,
  handle: (popup: OpenPopup) => Promise<void>,
): Promise<void> {
  const { call, evaluate, evaluateWith, waitFor } = browser;
  await openScreen(browser, screen, device, theme, nextLoad());
  const labels = (await evaluateWith(
    (rows) => [...document.querySelectorAll(rows)].map((row) => row.textContent.trim()),
    ROWS,
  )) as string[];
  const used = new Map<string, number>();
  for (const [index, label] of labels.entries()) {
    // Each panel starts from a fresh page, so no panel inherits what the one before it left behind.
    await openScreen(browser, screen, device, theme, nextLoad());
    await call("Emulation.setDeviceMetricsOverride", {
      width: device.width,
      height: device.height,
      deviceScaleFactor: device.scale,
      mobile: device.mobile,
    });
    await evaluateWith(
      (rows, position) => {
        const row = document.querySelectorAll<HTMLElement>(rows)[position];
        if (row === undefined) throw new Error("The row that opens the panel is gone.");
        row.scrollIntoView({ block: "center" });
        row.click();
      },
      ROWS,
      index,
    );
    await waitFor(async () => (await evaluate("!!document.querySelector('dialog:modal')")) === true, label);
    await waitFor(async () => (await evaluate(MOTION_SETTLED)) === true, `${label} settled`);
    const title = String(
      await evaluate(
        `(() => { const panel = document.querySelector("dialog:modal"); return (document.getElementById(panel.getAttribute("aria-labelledby") ?? "") ?? panel.querySelector("h1, h2, h3"))?.textContent ?? ""; })()`,
      ),
    );
    const name = slug(title === "" ? label : title);
    used.set(name, (used.get(name) ?? 0) + 1);
    const count = used.get(name) ?? 1;
    const view = (await evaluate("({ x: scrollX, y: scrollY, width: innerWidth, height: innerHeight })")) as PageView;
    const region = (await evaluate(
      `(() => { const r = document.querySelector("dialog:modal").getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; })()`,
    )) as OpenPopup["region"];
    await handle({
      name: `${name}${count > 1 ? `-${String(count)}` : ""}`,
      title: title === "" ? label : title,
      view,
      region,
    });
  }
}
