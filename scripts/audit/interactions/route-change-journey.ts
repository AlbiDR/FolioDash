// Route change journey: what stays on screen across a page change stays still. The sample notice carries on with its new
// words instead of arriving again over the page-change transition, and neither the toolbar nor the notice's top edge
// moves while the page changes (its height follows its words) (docs/design/ui-history.md, rule 17).
import type { JourneyContext } from "./browser-steps.ts";

interface Watch {
  readonly arrivals: number;
  readonly continued: boolean;
  readonly moved: number;
}

export async function routeChangeJourney({
  evaluateWith,
  evaluate,
  check,
  visit,
  waitFor,
}: JourneyContext): Promise<void> {
  await visit("overview", 1440);
  for (const target of ["expenses", "activity", "connection", "overview"]) {
    const watch = (await evaluateWith(async (route) => {
      const box = (selector: string): string => {
        const rect = document.querySelector(selector)?.getBoundingClientRect();
        return rect === undefined ? "" : `${String(Math.round(rect.top))},${String(Math.round(rect.height))}`;
      };
      const before = { notice: box(".demo-notice"), toolbar: box(".topbar") };
      // The notice is drawn again for each page (keyed by route), so the one on screen now belongs to the old page and
      // can still be there for a frame on a slow runner. Only the new page's notice is judged on how it arrived; every
      // frame still counts for the place the notice and the toolbar hold.
      const old = document.querySelector(".demo-notice");
      const link = document.querySelector<HTMLAnchorElement>(`.main-nav a[href="#${route}"]`);
      link?.click();
      let arrivals = 0;
      let moved = 0;
      let continued = true;
      const end = performance.now() + 900;
      while (performance.now() < end) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const notice = document.querySelector(".demo-notice");
        if (notice === null) continue;
        if (box(".demo-notice").split(",")[0] !== before.notice.split(",")[0] || box(".topbar") !== before.toolbar)
          moved += 1;
        if (notice === old) continue;
        if (
          notice.getAnimations().some((animation) => (animation as CSSAnimation).animationName === "disclosure-enter")
        )
          arrivals += 1;
        if (!notice.classList.contains("notice-continued")) continued = false;
      }
      // A new page's notice that never appeared is not one that carried on.
      if (document.querySelector(".demo-notice") === old) continued = false;
      return { arrivals, continued, moved };
    }, target)) as Watch;
    await waitFor(async () => (await evaluate(`location.hash === '#${target}'`)) === true, `route change to ${target}`);
    await check(
      String(watch.arrivals === 0 && watch.continued),
      `route change to ${target}: the sample notice carries on without arriving again`,
    );
    await check(
      String(watch.moved === 0),
      `route change to ${target}: the notice and the toolbar hold their place (${String(watch.moved)} frames moved)`,
    );
  }
}
