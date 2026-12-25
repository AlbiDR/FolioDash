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
/** Boxes read in the current frame's read phase: nothing is written until every job has read, so a box is the same for all. */
let reads: Map<Element, DOMRect> | null = null;

/** An element's box. Inside a frame's read phase each element is measured once, however many charts ask for it. */
export function boxOf(element: Element): DOMRect {
  if (reads === null) return element.getBoundingClientRect();
  let box = reads.get(element);
  if (box === undefined) {
    box = element.getBoundingClientRect();
    reads.set(element, box);
  }
  return box;
}

function together(queued: readonly ChartFrameJob[]): void {
  reads = new Map();
  const writes = queued.map((job) => job());
  reads = null;
  for (const write of writes) write?.();
}

function run(): void {
  frame = null;
  const queued = [...jobs];
  jobs.clear();
  together(queued);
}

/** What a chart does to take its place at once. */
export interface SettlingChart {
  /** Takes the width there is now. */
  readonly resize: () => void;
  /** Takes the height that leaves. */
  readonly fill: ChartFrameJob;
}

const charts = new Set<SettlingChart>();
let settling = false;
/** A chart's height answers its neighbor's, so the heights are taken a few times over; the last changes nothing. */
const SETTLE_PASSES = 4;

/** Lets a chart take part in `settleCharts`. Returns the way to leave. */
export function joinSettling(chart: SettlingChart): () => void {
  charts.add(chart);
  return () => {
    charts.delete(chart);
  };
}

/**
 * Puts every chart of the page in its place before the next paint, for a page that changes width in one step: without
 * movement nothing may be seen on its way. Each pass waits for the render of the one before, which is a microtask.
 */
export function settleCharts(): void {
  if (settling) return;
  settling = true;
  for (const chart of charts) chart.resize();
  void (async () => {
    for (let pass = 0; pass < SETTLE_PASSES; pass += 1) {
      await Promise.resolve();
      together([...charts].map(({ fill }) => fill));
    }
    settling = false;
  })();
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
