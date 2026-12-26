const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** Places a value of the domain on the range, in proportion. The two ends of the domain must differ. */
export function linearScale(
  [low, high]: readonly [number, number],
  [start, end]: readonly [number, number],
): (value: number) => number {
  return (value) => {
    const share = (value - low) / (high - low);
    return start * (1 - share) + end * share;
  };
}

/** The steps a short time axis may take. A step counts from the first UTC midnight of 1970, and a week starts on Sunday. */
const CALENDAR_STEPS = [
  { size: HOUR_MS, from: 0 },
  { size: 3 * HOUR_MS, from: 0 },
  { size: 6 * HOUR_MS, from: 0 },
  { size: 12 * HOUR_MS, from: 0 },
  { size: DAY_MS, from: 0 },
  { size: 2 * DAY_MS, from: 0 },
  { size: 7 * DAY_MS, from: 3 * DAY_MS },
] as const;
const MONTH_STEP = 30 * DAY_MS;

/**
 * About `count` round UTC moments between two times, for a period with fewer than two month starts: hours, days, weeks,
 * or the one month start there is. Observations are whole days, so nothing finer than an hour is offered.
 */
export function shortPeriodTicks(minTime: number, maxTime: number, count: number): number[] {
  const target = (maxTime - minTime) / count;
  // The step whose size is nearest the target in proportion, so 2 days is as far from 1 as from 4.
  const distance = (size: number): number => Math.max(size / target, target / size);
  const nearest = CALENDAR_STEPS.reduce((best, step) => (distance(step.size) <= distance(best.size) ? step : best));
  if (distance(MONTH_STEP) <= distance(nearest.size)) {
    const start = new Date(minTime);
    const month = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1);
    const first = month >= minTime ? month : Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1);
    return first <= maxTime ? [first] : [];
  }
  const { size, from } = nearest;
  const ticks: number[] = [];
  for (let time = Math.ceil((minTime - from) / size) * size + from; time <= maxTime; time += size) ticks.push(time);
  return ticks;
}
