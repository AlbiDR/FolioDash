/** One illustrative value segment. Amounts are cents; dates are UTC milliseconds. */
export interface EstimatedGap {
  readonly start: number;
  readonly end: number;
  readonly startCents: number;
  readonly endCents: number;
  /** Net cash added during the interval; exact movement dates are not known. */
  readonly netCashCents: number;
}

export interface EstimatedGapPath {
  readonly start: number;
  readonly middle: number;
  readonly end: number;
  readonly startCents: number;
  readonly beforeCashCents: number;
  readonly afterCashCents: number;
  readonly endCents: number;
  /** Net invested on every day of the interval, known exactly when the later statement records no money in or out. */
  readonly heldNetInvestedCents?: number | null;
}

/** A recorded statement, with a boundary preventing a link from its predecessor. */
export interface GapEndpoint {
  readonly time: number;
  readonly valueCents: number | null;
  readonly netInvestedCents: number | null;
  readonly breakBefore?: boolean;
  /** This statement records no money in or out since the previous one, with confirmed cash figures. */
  readonly cashUnmoved?: boolean;
}

/** Use adjacent recorded statements only, even when the displayed chart is sampled. */
export function estimatedGaps(endpoints: readonly GapEndpoint[]): readonly EstimatedGapPath[] {
  if (
    endpoints.some(
      (endpoint, index) =>
        !Number.isFinite(endpoint.time) || (index > 0 && endpoint.time <= (endpoints[index - 1]?.time ?? Infinity)),
    )
  )
    return [];
  const paths: EstimatedGapPath[] = [];
  for (let index = 1; index < endpoints.length; index += 1) {
    const before = endpoints[index - 1];
    const after = endpoints[index];
    if (
      before === undefined ||
      after === undefined ||
      after.breakBefore === true ||
      before.valueCents === null ||
      after.valueCents === null ||
      before.netInvestedCents === null ||
      after.netInvestedCents === null ||
      after.time - before.time <= 86_400_000
    )
      continue;
    const path = estimatedGapPath({
      start: before.time,
      end: after.time,
      startCents: before.valueCents,
      endCents: after.valueCents,
      netCashCents: after.netInvestedCents - before.netInvestedCents,
    });
    const held = after.cashUnmoved === true && after.netInvestedCents === before.netInvestedCents;
    if (path !== null) paths.push({ ...path, heldNetInvestedCents: held ? before.netInvestedCents : null });
  }
  return paths;
}

/**
 * Construct a visual-only linear path with an assumed midpoint cash movement.
 * The two sides of the jump share a time but remain separate values. No part of
 * this path is a recorded observation or an input to a financial calculation.
 */
export function estimatedGapPath(gap: EstimatedGap): EstimatedGapPath | null {
  const { start, end, startCents, endCents, netCashCents } = gap;
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start >= end ||
    !Number.isSafeInteger(startCents) ||
    !Number.isSafeInteger(endCents) ||
    !Number.isSafeInteger(netCashCents) ||
    startCents < 0 ||
    endCents < 0
  )
    return null;
  const baselineTotal = startCents + endCents - netCashCents;
  if (!Number.isSafeInteger(baselineTotal)) return null;
  const beforeCashCents = baselineTotal / 2;
  const afterCashCents = beforeCashCents + netCashCents;
  if (
    !Number.isFinite(beforeCashCents) ||
    !Number.isFinite(afterCashCents) ||
    beforeCashCents < 0 ||
    afterCashCents < 0 ||
    afterCashCents > Number.MAX_SAFE_INTEGER
  )
    return null;
  return { start, middle: start + (end - start) / 2, end, startCents, beforeCashCents, afterCashCents, endCents };
}

/** A value strictly between the endpoints; the midpoint uses the post-movement side. */
export function estimatedGapValue(path: EstimatedGapPath, time: number): number | null {
  if (!Number.isFinite(time) || time <= path.start || time >= path.end) return null;
  if (time < path.middle) {
    const fraction = (time - path.start) / (path.middle - path.start);
    return path.startCents + fraction * (path.beforeCashCents - path.startCents);
  }
  const fraction = (time - path.middle) / (path.end - path.middle);
  return path.afterCashCents + fraction * (path.endCents - path.afterCashCents);
}

/** Locate the interval at a date without creating a point for every missing day. */
export function estimatedGapAt(paths: readonly EstimatedGapPath[], time: number): EstimatedGapPath | null {
  if (!Number.isFinite(time)) return null;
  let low = 0;
  let high = paths.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    const path = paths[middle];
    if (path === undefined) return null;
    if (path.start < time) low = middle + 1;
    else high = middle;
  }
  const candidate = paths[low - 1];
  return candidate !== undefined && time > candidate.start && time < candidate.end ? candidate : null;
}
