import assert from "node:assert/strict";
import type { LocalBrowser } from "../lib/local-browser.ts";
import { judgeSteadySlide } from "../lib/steady-slide.ts";

/**
 * The sidebar collapse is a live slide (src/interfaces/web/shared/motion/sidebar-slide.ts), both ways: the shell's
 * sidebar column is animated as a registered length on the page time and the morph curve, so the page is laid out for
 * real at every frame. No view transition is used, so no card is ever a picture of a layout that is gone and no label is
 * drawn twice or jumps. Each frame the audit reads the column and the width of the widest card: both must pass through
 * many values in small steps, without a frame that jumps most of the way, and end exactly where the new state puts
 * them. The collapsed sidebar releases its track and reopening restores the exact one. A later stylesheet once replaced
 * the sidebar's motion with colour-only transitions, so the collapse snapped (docs/design/polished-by-default.md,
 * phase 0). Needs a wide viewport and motion allowed.
 */
export async function assertSidebarCollapse(
  browser: Pick<LocalBrowser, "evaluate" | "waitFor">,
): Promise<{ readonly openTrack: number; readonly steps: number }> {
  const { evaluate, waitFor } = browser;
  const track = "parseFloat(getComputedStyle(document.querySelector('.shell')).gridTemplateColumns)";
  // Toggles, then records the column and the card width on every frame until nothing runs on the shell.
  const toggle = `(() => {
    const run = (window.sidebarSlide = { done: false, columns: [], widths: [], times: [], transition: false, animated: null });
    const card = () => [...document.querySelectorAll('.content-inner section, .content-inner article')]
      .sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
    const frame = (now) => {
      const shell = document.querySelector('.shell');
      run.times.push(now);
      run.columns.push(${track});
      run.widths.push(card()?.getBoundingClientRect().width ?? 0);
      if (document.activeViewTransition || document.documentElement.hasAttribute('data-layout-glide')) run.transition = true;
      const slide = shell.getAnimations().find((a) => a.effect.getKeyframes().some((k) => '--nav-w' in k));
      if (slide && run.animated === null) {
        const timing = slide.effect.getTiming();
        const root = getComputedStyle(document.documentElement);
        const token = root.getPropertyValue('--time-page').trim();
        const time = parseFloat(token) * (token.endsWith('ms') ? 1 : 1000);
        run.animated = { duration: timing.duration, time, easing: timing.easing, token: root.getPropertyValue('--ease-morph').trim() };
      }
      if (shell.getAnimations().length === 0 && run.columns.length > 3) run.done = true;
      else requestAnimationFrame(frame);
    };
    document.querySelector('.topbar .sidebar-toggle').click();
    requestAnimationFrame(frame);
  })()`;
  const openTrack = (await evaluate(track)) as number;
  assert.ok(openTrack > 0, "the sidebar starts open on a wide viewport");
  let steps = 0;
  for (const direction of ["collapse", "reopening"] as const) {
    const target = direction === "collapse" ? 0 : openTrack;
    await evaluate(toggle);
    await waitFor(async () => (await evaluate("window.sidebarSlide.done")) === true, `sidebar ${direction} ends`);
    const run = (await evaluate("window.sidebarSlide")) as {
      readonly columns: readonly number[];
      readonly widths: readonly number[];
      readonly times: readonly number[];
      readonly transition: boolean;
      readonly animated: {
        readonly duration: number;
        readonly time: number;
        readonly easing: string;
        readonly token: string;
      } | null;
    };
    assert.equal(run.transition, false, `sidebar ${direction} is real layout, not a view transition`);
    assert.ok(run.animated !== null, `sidebar ${direction} animates the shell's sidebar column`);
    // A curve is compared by its numbers: a minified stylesheet writes .37 where the browser writes 0.37.
    const curve = (value: string): string => (value.match(/-?[\d.]+/gu) ?? []).map(Number).join();
    assert.ok(Math.abs(run.animated.duration - run.animated.time) <= 1, `sidebar ${direction} lasts the page time`);
    assert.equal(
      curve(run.animated.easing),
      curve(run.animated.token),
      `sidebar ${direction} eases on the morph curve`,
    );
    for (const [name, values] of [
      ["column", run.columns],
      ["card width", run.widths],
    ] as const) {
      steps = Math.max(
        steps,
        assertSteadySlide(`sidebar ${direction}: the ${name}`, values, run.times, run.animated.time),
      );
    }
    assert.equal(await evaluate(track), target, `sidebar ${direction} ends on its exact track`);
    await waitFor(
      async () => (await evaluate("document.querySelector('.shell').getAnimations().length === 0")) === true,
      `sidebar ${direction} settles`,
    );
  }
  assert.equal(await evaluate(track), openTrack, "reopened sidebar restores its exact track");
  return { openTrack, steps };
}

/** A slide moves continuously, judged by time and not by frame count (`scripts/lib/steady-slide.ts`). Returns how many distinct values it passed. */
export function assertSteadySlide(
  label: string,
  values: readonly number[],
  times: readonly number[],
  duration: number,
): number {
  const { distinct, problems } = judgeSteadySlide(label, values, times, duration);
  assert.ok(problems.length === 0, problems[0]);
  return distinct;
}
