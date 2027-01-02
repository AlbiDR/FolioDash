// Resize journey: charts follow the page continuously while the sidebar slides and while a window is resized, always
// drawn at their true width.
import { judgeSteadySlide } from "../../lib/steady-slide.ts";
import type { JourneyContext } from "./browser-steps.ts";

/** One drawn frame of the Performance plot: its laid-out size and the width its drawing was computed for. */
interface Frame {
  /** Milliseconds since the sampling began. */
  readonly t: number;
  readonly width: number;
  readonly height: number;
  readonly drawn: number;
  readonly stretched: boolean;
}

/** What the sidebar's change left behind, read once the page was still. */
interface Morph {
  /** Elements still named for a view transition once it finished: the sidebar slide uses none. */
  readonly leftover: number;
}

/**
 * Samples the Performance plot on every frame its box changes, after `action` changes the page, until it has been still
 * for 20 frames. Each sample is read inside the frame, from a resize observer made after the chart's own: it runs after
 * the chart has redrawn at the new width and before the frame is painted, so it sees exactly what is painted. A read in
 * a task between frames could see a width the page never paints, because a forced layout there may move the sidebar's
 * transition on to the present moment; on a slow frame that showed as a drawing one frame behind. Every sample carries
 * its time, and `before` is read ahead of the change, so a slide is judged by time and not by how many frames a runner
 * managed to draw (`scripts/lib/steady-slide.ts`). `duration` is the page time the sidebar slide lasts, in milliseconds.
 */
async function sampleFrames(
  evaluateWith: JourneyContext["evaluateWith"],
  action: "sidebar" | "none",
): Promise<{
  readonly frames: readonly Frame[];
  readonly before: Frame | undefined;
  readonly duration: number;
  readonly morph: Morph;
}> {
  return (await evaluateWith(async (start) => {
    const node = document.querySelector<SVGSVGElement>(".portfolio-trend .chart-svg");
    const morph = { leftover: 0 };
    const duration = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--time-page"));
    if (!node) return { frames: [], before: undefined, duration, morph };
    const frames: {
      t: number;
      width: number;
      height: number;
      drawn: number;
      stretched: boolean;
    }[] = [];
    const began = performance.now();
    const read = () => {
      const box = node.getBoundingClientRect();
      return {
        t: performance.now() - began,
        width: box.width,
        height: box.height,
        drawn: node.viewBox.baseVal.width,
        stretched: node.getAttribute("preserveAspectRatio") === "none",
      };
    };
    const before = read();
    let quiet = 0;
    const observer = new ResizeObserver(() => {
      const box = node.getBoundingClientRect();
      frames.push({
        t: performance.now() - began,
        width: box.width,
        height: box.height,
        drawn: node.viewBox.baseVal.width,
        stretched: node.getAttribute("preserveAspectRatio") === "none",
      });
      quiet = 0;
    });
    observer.observe(node);
    if (start === "sidebar") document.querySelector<HTMLButtonElement>(".topbar .sidebar-toggle")?.click();
    const deadline = performance.now() + 3000;
    while (performance.now() < deadline && quiet < 20) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      quiet += 1;
    }
    observer.disconnect();
    morph.leftover = document.querySelectorAll("[style*='view-transition-name']").length;
    return { frames, before, duration, morph };
  }, action)) as {
    readonly frames: readonly Frame[];
    readonly before: Frame | undefined;
    readonly duration: number;
    readonly morph: Morph;
  };
}

/** A frame whose height leaves both neighbours by more than a few pixels in the same direction: a bounce. */
function bounces(frames: readonly Frame[]): number {
  let count = 0;
  for (let index = 1; index < frames.length - 1; index += 1) {
    const [before, now, after] = [frames[index - 1], frames[index], frames[index + 1]].map(
      (frame) => frame?.height ?? 0,
    );
    if (now === undefined || before === undefined || after === undefined) continue;
    if (now < Math.min(before, after) - 4 || now > Math.max(before, after) + 4) count += 1;
  }
  return count;
}

/** Frames whose drawing was computed for a width more than a pixel off the box it is painted in: a drawing that lags. */
const behind = (frames: readonly Frame[]): number =>
  frames.filter((frame) => Math.abs(frame.drawn - Math.round(frame.width)) > 1).length;

const settled = (frames: readonly Frame[]): boolean => {
  const last = frames.at(-1);
  return last !== undefined && Math.abs(last.drawn - Math.round(last.width)) <= 1;
};

export async function resizeJourney({
  call,
  evaluate,
  evaluateWith,
  waitFor,
  check,
  visit,
}: JourneyContext): Promise<void> {
  await visit("overview", 1440);
  await waitFor(
    async () => (await evaluate("!!document.querySelector('.portfolio-trend .chart-svg')")) === true,
    "Performance chart for the resize journey",
  );
  // The sidebar slides: the page is laid out for real on every frame, so the chart is redrawn at its true width on each
  // frame the width changes, never stretched and never off its box; its height never bounces; and no view transition
  // is left over. With reduced motion the sidebar changes at once and the chart is drawn at most at the old width and
  // the final one. Closing and opening again leave the sidebar as the next journey expects.
  for (const motion of ["full", "reduced"] as const) {
    await call("Emulation.setEmulatedMedia", {
      features: [
        { name: "prefers-color-scheme", value: "light" },
        {
          name: "prefers-reduced-motion",
          value: motion === "reduced" ? "reduce" : "no-preference",
        },
      ],
    });
    for (const direction of ["closing", "opening"]) {
      const { frames, before, duration, morph } = await sampleFrames(evaluateWith, "sidebar");
      const widths = new Set(frames.map((frame) => frame.drawn));
      // Full motion: the drawing follows the slide through as many widths as the runner's own frames allow, and no frame
      // moves further than its own elapsed time explains. A runner that draws fewer frames is slower, not wrong.
      const slide = before === undefined ? frames : [before, ...frames];
      const judged = judgeSteadySlide(
        "Performance",
        slide.map((frame) => frame.drawn),
        slide.map((frame) => frame.t),
        duration,
      );
      const followsSlide = Number.isFinite(duration) && duration > 0 && judged.problems.length === 0;
      await check(
        String(
          frames.length > 0 &&
            (motion === "full" ? followsSlide : widths.size <= 2) &&
            behind(frames) === 0 &&
            frames.every((frame) => !frame.stretched),
        ),
        `sidebar ${direction}, ${motion} motion: Performance is drawn at its true width on its box (${String(widths.size)} widths${motion === "full" ? `, ${String(judged.needed)} needed at this speed` : ""}${judged.problems.length > 0 && motion === "full" ? `: ${judged.problems.join("; ")}` : ""})`,
      );
      await check(
        String(bounces(frames) === 0 && settled(frames) && morph.leftover === 0),
        `sidebar ${direction}, ${motion} motion: Performance height never bounces and nothing is left named (${String(bounces(frames))} bounces, settled ${String(settled(frames))}, ${String(morph.leftover)} named)`,
      );
    }
  }
  // The monthly bars stand far below the window, so they wait while it is dragged (shared/ui/window/hold-unseen.ts).
  const barsHeight = "document.querySelector('.monthly-card .bars-svg')?.getBoundingClientRect().height ?? 0";
  const filled = Number(await evaluate(barsHeight));
  // A window dragged narrower and back a step at a time, with no announced glide: no frame's height dips or spikes.
  const frames: Frame[] = [];
  for (const width of [1400, 1360, 1320, 1280, 1240, 1200, 1240, 1280, 1320, 1360, 1400, 1440]) {
    await call("Emulation.setDeviceMetricsOverride", {
      width,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    frames.push(...(await sampleFrames(evaluateWith, "none")).frames);
  }
  await check(
    String(
      frames.length > 0 &&
        bounces(frames) === 0 &&
        behind(frames) === 0 &&
        settled(frames) &&
        frames.every((frame) => !frame.stretched),
    ),
    "window resize: Performance follows without its height bouncing",
  );
  await waitFor(
    async () =>
      filled > 0 &&
      (await evaluate("document.querySelector('[data-waiting]') === null")) === true &&
      Math.abs(Number(await evaluate(barsHeight)) - filled) <= 2,
    "window resize: the monthly bars, out of sight meanwhile, fill their card again once it is over",
  );
  // The demo with a statement every week offers the point step at the right end of the chart's title line, over the period's
  // own row (every width is checked by the chart points audit).
  await visit("overview", 1440, "frequent");
  await waitFor(
    async () =>
      (await evaluate(
        "(()=>{const r=(s)=>document.querySelector('.portfolio-trend '+s)?.getBoundingClientRect();const a=r('.chart-controls > .range-selector'),b=r('.line-interval .range-selector'),t=r('.chart-title'),row=r('.chart-controls');return !!(a&&b&&t&&row)&&Math.abs((t.top+t.bottom)/2-(b.top+b.bottom)/2)<1&&b.bottom<a.top&&Math.abs(b.right-row.right)<1})()",
      )) === true,
    "the point step stands on the chart's title line on the demo with a statement every week",
  );
}
