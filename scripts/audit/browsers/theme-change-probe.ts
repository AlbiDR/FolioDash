// What a theme change does to the sample notice, read inside the page in any engine (cross-engine.ts). The new theme is
// revealed as one circle (src/interfaces/web/app/toolbar/theme-morph.ts), so nothing on the notice may start to move or
// fade, during the reveal or when it ends. WebKit once restarted the notice's colours from its anchored icon's style at
// that end, a grey flash (docs/design/ui-system.md, 2026-12-08). The theme is flipped twice, so it ends where it began.
import type { Page } from "playwright";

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
