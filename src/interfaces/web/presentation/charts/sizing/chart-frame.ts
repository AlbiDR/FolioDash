/**
 * One frame shared by every chart that measures its page after a change, so that all of them read the layout before any
 * of them writes. Each chart in its own frame read the page, set its state and so changed the page for the next chart,
 * which then made the browser lay the whole page out again: one layout per chart on every frame of a resize.
 *
 * A job reads what it needs and returns what it will write, if anything; the writes run after every read of the frame.
 * State set in a write renders after the frame's callback, so it changes nothing that a later read would see.
 */
export type ChartFrameJob = () => (() => void) | undefined;

const jobs = new Set<ChartFrameJob>();
let frame: number | null = null;

function run(): void {
  frame = null;
  const queued = [...jobs];
  jobs.clear();
  const writes = queued.map((job) => job());
  for (const write of writes) write?.();
}

/** Runs `job` in the next shared frame, once however often it is asked for before then. Returns the way to cancel it. */
export function inChartFrame(job: ChartFrameJob): () => void {
  jobs.add(job);
  frame ??= requestAnimationFrame(run);
  return () => {
    jobs.delete(job);
    if (jobs.size === 0 && frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
  };
}
