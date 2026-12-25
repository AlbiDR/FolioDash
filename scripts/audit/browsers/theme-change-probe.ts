// What a theme change does to the sample notice and to the presses made while it runs, in any engine (cross-engine.ts). The new theme is
// revealed as one circle (src/interfaces/web/app/toolbar/theme-morph.ts), so nothing on the notice may start to move or
// fade, during the reveal or when it ends. WebKit once restarted the notice's colours from its anchored icon's style at
// that end, a grey flash (docs/design/ui-system.md, 2026-12-08). The theme is flipped twice, so it ends where it began.
import { setTimeout as delay } from "node:timers/promises";
import type { Page } from "playwright";
import { WAIT } from "../../lib/audit-timing.ts";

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
    await act();
  };
  const settled = (): Promise<unknown> =>
    page.waitForFunction("!document.documentElement.matches('[data-theme-reveal],[data-theme-quiet]')", undefined, {
      timeout: WAIT.still * 4,
    });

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
    await during(async () => {
      await page.mouse.move(...eyeAt);
      await page.mouse.down();
      await page.mouse.move(eyeAt[0], eyeAt[1] + 200, { steps: 4 });
      await page.mouse.up();
    });
    await settled();
    if (!(await hidden())) wrong.push("a press that slid off the amounts button before it was let go still counted");
    await during(() => Promise.resolve());
    await settled();
  }
  if ((await hidden()) !== before) await press(eyeAt);
  return wrong;
}
