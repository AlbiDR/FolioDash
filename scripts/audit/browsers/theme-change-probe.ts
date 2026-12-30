// What a theme change does to the sample notice and to the presses made while it runs, in any engine (cross-engine.ts). The new theme is
// revealed as one circle (src/interfaces/web/app/toolbar/theme-morph.ts), so nothing on the notice may start to move or
// fade, during the reveal or when it ends. WebKit once restarted the notice's colours from its anchored icon's style at
// that end, a grey flash (docs/design/ui-history.md, 2026-12-08). The theme is flipped twice, so it ends where it began.
import { setTimeout as delay } from "node:timers/promises";
import type { Browser, Page } from "playwright";
import { WAIT, untilTrue } from "../../lib/audit-timing.ts";

/** What started on the sample notice during a theme change, and in how many frames its top edge moved. */
export interface ThemeChangeOnNotice {
  readonly started: readonly string[];
  readonly moved: number;
}

/** Flips the theme and watches the sample notice for two seconds, then flips it back; null where either is not shown. */
export async function themeChangeOnNotice(page: Page): Promise<ThemeChangeOnNotice | null> {
  return page.evaluate(async () => {
    const notice = document.querySelector(".demo-notice");
    const flip = document.querySelector<HTMLButtonElement>(".theme-flip");
    if (notice === null || flip === null) return null;
    // Measured on the page, not the viewport, so a scroll that is still settling is not counted as the notice moving.
    const place = (): number => notice.getBoundingClientRect().top + window.scrollY;
    const top = place();
    const started = new Set<string>();
    let moved = 0;
    flip.click();
    // The reveal lasts 800 ms; its end is where WebKit restarted the notice, so the watch runs well past it.
    const end = performance.now() + 2000;
    while (performance.now() < end) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      for (const animation of notice.getAnimations({ subtree: true }))
        started.add(
          animation instanceof CSSTransition
            ? animation.transitionProperty
            : animation instanceof CSSAnimation
              ? animation.animationName
              : "a script animation",
        );
      if (Math.abs(place() - top) > 0.5) moved += 1;
    }
    flip.click();
    return { started: [...started], moved };
  });
}

/**
 * How many pictures Chromium really drew between the two themes while the light spread, for a press on each half. The
 * computed style of the circle is no proof: for some places of the button Chromium's compositor once drew only the first
 * frame of a growing path and then the whole new theme, while the style said that the circle grew (theme-morph.ts).
 * It is read on a wide window of its own, where it happened. Returns the presses that jumped.
 */
export async function themeJumps(browser: Browser, address: string): Promise<readonly string[]> {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });
  const page = await context.newPage();
  await page.goto(address);
  await page.locator(".theme-flip").first().waitFor();
  await delay(WAIT.still);
  const session = await context.newCDPSession(page);
  let pictures: string[] = [];
  session.on("Page.screencastFrame", ({ data, sessionId }) => {
    pictures.push(data);
    void session.send("Page.screencastFrameAck", { sessionId }).catch(() => undefined);
  });
  await session.send("Page.startScreencast", { format: "jpeg", quality: 40, maxWidth: 240, maxHeight: 240 });
  const jumped: string[] = [];
  // The device is light, so Auto brings the light theme back as the icon does.
  for (const half of ["flip", "auto", "flip", "flip"]) {
    pictures = [];
    await page.locator(`.theme-${half}`).first().click();
    await delay(WAIT.still);
    const light = await page.evaluate(
      async (list) =>
        Promise.all(
          list.map(async (data) => {
            const bytes = Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0));
            const picture = await createImageBitmap(new Blob([bytes]));
            const context = new OffscreenCanvas(picture.width, picture.height).getContext("2d");
            if (context === null) throw new Error("No canvas to read a picture with.");
            context.drawImage(picture, 0, 0);
            // The light of the whole picture: one point alone goes from one theme to the other at once.
            const values = context.getImageData(0, 0, picture.width, picture.height).data;
            return (values.reduce((sum, value) => sum + value, 0) / values.length) * 4 - 255;
          }),
        ),
      pictures,
    );
    const least = Math.min(...light);
    const most = Math.max(...light);
    const between = light.filter((value) => value > least + 25 && value < most - 25).length;
    if (between < 3)
      jumped.push(`${half}: ${String(between)} of ${String(light.length)} pictures lay between the two themes`);
  }
  await context.close();
  return jumped;
}

/**
 * Waits, in the page, until the hole in the old theme's picture grows. While the browser still takes that picture every press
 * lands on the root and is lost, as theme-presses.ts says, and on a slow machine that outlasts any fixed wait. Without
 * a reveal, as under reduced motion, there is nothing to wait for.
 */
async function untilSpreading(): Promise<void> {
  const spreading = (): boolean =>
    document
      .getAnimations()
      .some(
        ({ effect, currentTime }) =>
          effect instanceof KeyframeEffect &&
          effect.pseudoElement === "::view-transition-old(root)" &&
          effect.getKeyframes()[0]?.["clipPath"] !== undefined &&
          Number(currentTime ?? 0) > 0,
      );
  while (document.documentElement.hasAttribute("data-theme-reveal") && !spreading())
    await new Promise(requestAnimationFrame);
}

/**
 * Presses made while the new theme spreads, with a real pointer or finger: the amounts button hears each press once and the
 * amounts are hidden two frames later, a double press counts as two, and a press that slides off before it is let go does
 * nothing. Returns what went wrong; null where the theme or the amounts button is not shown.
 */
export async function pressesDuringThemeChange(page: Page, touch: boolean): Promise<readonly string[] | null> {
  const theme = page.locator(".theme-flip").first();
  const eye = page.locator(".privacy-toggle").first();
  if (!(await theme.isVisible()) || !(await eye.isVisible())) return null;
  const wrong: string[] = [];
  const middle = async (control: typeof eye): Promise<readonly [number, number]> => {
    const box = await control.boundingBox();
    if (box === null) throw new Error("A control of the toolbar has no box.");
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const press = async (at: readonly [number, number]): Promise<void> => {
    await (touch ? page.touchscreen.tap(...at) : page.mouse.click(...at));
  };
  const hidden = async (): Promise<boolean> => (await eye.getAttribute("aria-pressed")) === "true";
  const themeAt = await middle(theme);
  const eyeAt = await middle(eye);
  const before = await hidden();
  if (before) await press(eyeAt);
  /** Starts a change of theme, makes the press while it runs, and waits until the change is over. */
  const during = async (act: () => Promise<void>): Promise<void> => {
    await press(themeAt);
    await delay(WAIT.reflow);
    await page.evaluate(untilSpreading);
    await act();
  };
  const settled = (): Promise<unknown> =>
    untilTrue(page, "!document.documentElement.matches('[data-theme-reveal],[data-theme-quiet]')", WAIT.still * 4);

  await during(() => press(eyeAt));
  const told = await page.evaluate(async () => {
    for (let drawn = 0; drawn < 2; drawn += 1) await new Promise(requestAnimationFrame);
    return document.querySelector(".hero-value")?.textContent ?? "";
  });
  if (!(await hidden())) wrong.push("a press on the amounts button did not reach it");
  if (/\d/u.test(told)) wrong.push(`the amount still read ${told} two frames after the press`);
  await settled();

  await during(async () => {
    await press(eyeAt);
    await press(eyeAt);
  });
  await settled();
  if (!(await hidden())) wrong.push("a double press on the amounts button did not count as two");

  if (!touch) {
    // Compared with what it was, so a press lost above is not told a second time as one that slid off.
    const was = await hidden();
    await during(async () => {
      await page.mouse.move(...eyeAt);
      await page.mouse.down();
      await page.mouse.move(eyeAt[0], eyeAt[1] + 200, { steps: 4 });
      await page.mouse.up();
    });
    await settled();
    if ((await hidden()) !== was)
      wrong.push("a press that slid off the amounts button before it was let go still counted");
    await during(() => Promise.resolve());
    await settled();
  }
  if ((await hidden()) !== before) await press(eyeAt);
  return wrong;
}
