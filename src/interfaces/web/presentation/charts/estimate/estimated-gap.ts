import type { MarketDay } from "../../../../../core/prices/market-days";
import { DAY_MILLISECONDS } from "../../../../../core/values/iso-date";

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
  /** Half-way through the interval, where the line passes its straight-line value: it keeps the curve's shape. */
  readonly middle: number;
  readonly end: number;
  readonly startCents: number;
  /** The illustrated value half-way, on the straight line from the start to the value before the cash moved. */
  readonly middleCents: number;
  /** The value just before the cash moved, at the closing statement (FD-033): the recorded value less the net cash. */
  readonly beforeCashCents: number;
  readonly endCents: number;
  /** Net invested on every day of the interval, known exactly when the later statement records no money in or out. */
  readonly heldNetInvestedCents?: number | null;
  /** The days inside it that a published price draws, oldest first. */
  readonly days?: readonly MarketDay[];
  /** Every such day, also where the chosen step draws only some of them. */
  readonly known?: readonly MarketDay[];
  /** The days a reading stops at for a week or month inside it with no price and no statement, where the step has those. */
  readonly estimates?: readonly number[];
  /** The statements inside it that are no point of the chosen step. */
  readonly replaced?: readonly number[];
  /** It follows the last statement: nothing recorded ends it, so its end is a market day. */
  readonly tail?: boolean;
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

/**
 * Join adjacent endpoints only. Where the chart is stepped, the caller passes the stepped points (`steppedEndpoints`).
 * Statements on two days running have nothing between them to illustrate; `nextDay` gives that link too, for a caller that
 * joins stretches over the statements it leaves out.
 */
export function estimatedGaps(endpoints: readonly GapEndpoint[], nextDay = false): readonly EstimatedGapPath[] {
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
      (!nextDay && isNextDay(before.time, after.time))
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
 * Construct a visual-only path whose cash movement counts at the closing statement,
 * the statement that records it (FD-033). The line follows the market movement to
 * the recorded value less the net cash, then steps to the recorded value at that
 * statement. No part of this path is a recorded observation or an input to a
 * financial calculation.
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
  const beforeCashCents = endCents - netCashCents;
  if (!Number.isSafeInteger(beforeCashCents) || beforeCashCents < 0) return null;
  const middleCents = (startCents + beforeCashCents) / 2;
  return { start, middle: start + (end - start) / 2, end, startCents, middleCents, beforeCashCents, endCents };
}

/** A statement's price of one share in euros, with a boundary preventing a link from its predecessor. */
export interface PriceEndpoint {
  readonly time: number;
  readonly price: number | null;
  readonly breakBefore?: boolean;
}

/**
 * The same illustration for a price line: between two adjacent prices, a smooth curve through both. No cash is
 * involved, so there is no step. The estimate layer draws a path in hundredths of a euro, so a price is carried
 * there as euros times 100 and comes back out as the same euros; this is only how the one layer is shared, and none
 * of it is a recorded price or an input to a calculation. Where either price is missing, nothing is illustrated.
 */
export function estimatedPriceGaps(endpoints: readonly PriceEndpoint[], nextDay = false): readonly EstimatedGapPath[] {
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
      before?.price == null ||
      after?.price == null ||
      after.breakBefore === true ||
      !Number.isFinite(before.price) ||
      !Number.isFinite(after.price) ||
      (!nextDay && isNextDay(before.time, after.time))
    )
      continue;
    const startCents = before.price * 100;
    const endCents = after.price * 100;
    paths.push({
      start: before.time,
      middle: before.time + (after.time - before.time) / 2,
      end: after.time,
      startCents,
      middleCents: (startCents + endCents) / 2,
      beforeCashCents: endCents,
      endCents,
      heldNetInvestedCents: null,
    });
  }
  return paths;
}

/** Whether one day follows the other, so that no day lies between them. */
export function isNextDay(from: number, to: number): boolean {
  return to - from <= DAY_MILLISECONDS;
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
  if (candidate === undefined || time <= candidate.start) return null;
  return time < candidate.end || (candidate.tail === true && time === candidate.end) ? candidate : null;
}
