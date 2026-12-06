// Resize journey: charts follow the sidebar glide and window resizes continuously, drawn at their true width.
import type { JourneyContext } from "./browser-steps.ts";

/** One drawn frame of the Performance plot: its laid-out size and the width its drawing was computed for. */
interface Frame {
  readonly width: number;
  readonly height: number;
  readonly drawn: number;
  readonly stretched: boolean;
}

/**
 * Samples the Performance plot on every frame its box changes, after `action` changes the page, until it has been still
 * for 20 frames. Each sample is read inside the frame, from a resize observer made after the chart's own: it runs after
 * the chart has redrawn at the new width and before the frame is painted, so it sees exactly what is painted. A read in
 * a task between frames could see a width the page never paints, because a forced layout there may move the sidebar's
 * transition on to the present moment; on a slow frame that showed as a drawing one frame behind.
 */
async function sampleFrames(
  evaluateWith: JourneyContext["evaluateWith"],
  action: "sidebar" | "none",
): Promise<readonly Frame[]> {
  return (await evaluateWith(async (start) => {
    const node = document.querySelector<SVGSVGElement>(".portfolio-trend .chart-svg");
    if (!node) return [];
    const frames: { width: number; height: number; drawn: number; stretched: boolean }[] = [];
    let quiet = 0;
    const observer = new ResizeObserver(() => {
      const box = node.getBoundingClientRect();
      frames.push({
        width: box.width,
        height: box.height,
        drawn: node.viewBox.baseVal.width,
        stretched: node.getAttribute("preserveAspectRatio") === "none",
      });
      quiet = 0;
    });
    observer.observe(node);
    if (start === "sidebar") document.querySelector<HTMLButtonElement>(".sidebar-toggle")?.click();
    const deadline = performance.now() + 3000;
    while (performance.now() < deadline && quiet < 20) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      quiet += 1;
    }
    observer.disconnect();
    return frames;
  }, action)) as readonly Frame[];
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
  // The sidebar glides the page's width: the chart is redrawn at its true width on many frames along the way, never
  // stretched, without its height bouncing, and ends drawn exactly at its final width. The drawing lands in the frame
  // its box changes, so at most two frames of a glide are drawn off their box; with reduced motion the sidebar moves
  // at once and at most one frame is. Closing and opening again leave the sidebar as the next journey expects it.
  for (const motion of ["full", "reduced"] as const) {
    await call("Emulation.setEmulatedMedia", {
      features: [
        { name: "prefers-color-scheme", value: "light" },
        { name: "prefers-reduced-motion", value: motion === "reduced" ? "reduce" : "no-preference" },
      ],
    });
    for (const direction of ["closing", "opening"]) {
      const frames = await sampleFrames(evaluateWith, "sidebar");
      const widths = new Set(frames.map((frame) => frame.drawn));
      if (motion === "full") {
        await check(
          String(frames.length > 0 && widths.size >= 6 && frames.every((frame) => !frame.stretched)),
          `sidebar ${direction}: Performance redraws at its true width through the glide`,
        );
      }
      await check(
        String(
          frames.length > 0 &&
            behind(frames) <= (motion === "full" ? 2 : 1) &&
            frames.every((frame) => !frame.stretched),
        ),
        `sidebar ${direction}, ${motion} motion: Performance is drawn at its box's width on every frame`,
      );
      await check(
        String(bounces(frames) === 0 && settled(frames)),
        `sidebar ${direction}, ${motion} motion: Performance height never bounces`,
      );
    }
  }
  // A window dragged narrower and back a step at a time, with no announced glide: no frame's height dips or spikes.
  const frames: Frame[] = [];
  for (const width of [1400, 1360, 1320, 1280, 1240, 1200, 1240, 1280, 1320, 1360, 1400, 1440]) {
    await call("Emulation.setDeviceMetricsOverride", {
      width,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    frames.push(...(await sampleFrames(evaluateWith, "none")));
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
}
