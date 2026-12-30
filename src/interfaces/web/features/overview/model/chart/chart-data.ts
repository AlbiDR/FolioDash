import {
  formatDayMonth,
  formatMonthShort,
  formatMonthYear,
  type IsoDate,
  monthStart,
  toIsoDate,
  utcMidnight,
} from "../../../../../../core/values/iso-date";
import { formatEuro, toEuroCents } from "../../../../../../core/values/money";
import { MINUS_SIGN, THOUSANDS_MARK, groupThousands } from "../../../../../../core/values/signs";
import { type StatementLabel, reportingMonths } from "../../../../../../core/statements/statement-labels";
import { type ObservationName, dayName } from "../../../../presentation/charts/inspection/observation-name";
import { marketKind } from "../../../../presentation/charts/estimate/market-day";
import type { OverviewModel } from "../overview-model";

const dateOf = (time: number): IsoDate | null => {
  const moment = new Date(time);
  return toIsoDate(moment.getUTCFullYear(), moment.getUTCMonth() + 1, moment.getUTCDate());
};

export function monthLabel(time: number): string {
  const date = dateOf(time);
  return date === null ? "" : formatMonthShort(date);
}

/** A day on the time axis of a range so short that its months say nothing. */
export function dayLabel(time: number): string {
  const date = dateOf(time);
  return date === null ? "" : formatDayMonth(date);
}

export function euroLabel(value: number): string {
  const cents = toEuroCents(Math.round(value * 100));
  return cents === null ? "" : formatEuro(cents);
}

/**
 * One share's euro price (FD-034), in the same style as an amount but to the four decimal places a bank prints, with
 * trailing zeros past the cents left out: 12,3456€, 12,30€, 1˙204,50€.
 */
export function priceLabel(value: number): string {
  if (!Number.isFinite(value)) return "";
  const scaled = Math.round(Math.abs(value) * 10_000);
  const whole = groupThousands(Math.trunc(scaled / 10_000).toString());
  const fraction = (scaled % 10_000)
    .toString()
    .padStart(4, "0")
    .replace(/0{1,2}$/u, "");
  return `${value < 0 && scaled > 0 ? MINUS_SIGN : ""}${whole},${fraction}€`;
}

/** Building a number formatter costs far more than using one, so each number of decimals keeps its own from first use. */
const axisFormats = new Map<string, Intl.NumberFormat>();
function axisFormat(digits: number, least: number): Intl.NumberFormat {
  const key = `${String(least)}-${String(digits)}`;
  let format = axisFormats.get(key);
  if (format === undefined) {
    format = new Intl.NumberFormat("it-IT", {
      minimumFractionDigits: least,
      maximumFractionDigits: digits,
      // Italian leaves 1250 unmarked by itself, and every amount beside the axis is written 1.250.
      useGrouping: "always",
    });
    axisFormats.set(key, format);
  }
  return format;
}

/** The number formatter writes a hyphen for a negative figure; an axis shows the same minus sign as every amount. */
function axisNumber(value: number, digits: number, least = 0): string {
  // The formatter is the Italian one, whose only point is between thousands.
  return axisFormat(digits, least).format(value).replace("-", MINUS_SIGN).replaceAll(".", THOUSANDS_MARK);
}

/** The most decimals an axis price is written with, as many as a bank prints. */
const PRICE_DIGITS = 4;

/**
 * A price on the axis: up to two decimals below ten euros and one above, so close ticks such as 11,5 and 12 stay apart.
 * On an axis so narrow that this would round one of its `ticks`, every label takes the decimals the finest one needs.
 */
export function priceAxisLabel(value: number, ticks: readonly number[] = []): string {
  if (!Number.isFinite(value)) return "";
  const usual = (tick: number): number => (tick !== 0 && Math.abs(tick) < 10 ? 2 : 1);
  const written = (tick: number, digits: number): boolean => Math.abs(Number(tick.toFixed(digits)) - tick) < 1e-9;
  if (ticks.every((tick) => written(tick, usual(tick)))) return axisNumber(value, usual(value));
  let digits = 2;
  while (digits < PRICE_DIGITS && !ticks.every((tick) => written(tick, digits))) digits += 1;
  return axisNumber(value, digits, digits);
}

/** Axis display only: k denotes thousands, M millions. Readouts and tables always retain euroLabel's exact cents. */
export function euroAxisLabel(value: number): string {
  if (!Number.isFinite(value)) return "";
  const units = [
    { scale: 1, suffix: "", digits: 0 },
    { scale: 1_000, suffix: "k", digits: 1 },
    { scale: 1_000_000, suffix: "M", digits: 1 },
  ] as const;
  const magnitude = Math.abs(value);
  let at = magnitude >= 1_000_000 ? 2 : magnitude >= 1_000 ? 1 : 0;
  const roundedIn = (index: number): number => {
    const unit = units[index] ?? units[0];
    const factor = 10 ** unit.digits;
    // Half away from zero, as the number formatter rounds, so -1,25k and 1,25k are mirror images.
    return (Math.sign(value) * Math.round((Math.abs(value) / unit.scale) * factor)) / factor;
  };
  // Rounding can reach the next unit (999 999 is "1M", not "1000k"), so the unit follows the rounded figure.
  while (at < 2 && Math.abs(roundedIn(at)) >= 1_000) at += 1;
  const unit = units[at] ?? units[0];
  const shown = roundedIn(at);
  return `${axisNumber(shown === 0 ? 0 : shown, unit.digits)}${unit.suffix}`;
}

/**
 * Names each observation on a chart in the one shape every popup uses: the exact day, then what it is. A month's close
 * is named after the month it closes (owner decision D1), on the second line, so the first line is always a calendar
 * day. A checkpoint, alone or beside a statement, says so in the same place. A position that is not an observation
 * keeps its calendar label and has no kind.
 */
export function observationName(
  dates: readonly IsoDate[],
  labels: readonly StatementLabel[],
  checkpointDates: readonly IsoDate[] = [],
): (time: number) => ObservationName {
  const months = reportingMonths(dates);
  const byTime = new Map(
    dates.map((date, index) => {
      const label = labels[index];
      const month = months[index];
      const period = month === undefined ? null : monthStart(month);
      const closes = label !== undefined && label.kind.startsWith("closes-") && period !== null;
      return [
        utcMidnight(date),
        {
          date,
          kind: closes ? `${formatMonthYear(period)} close` : "Statement",
        },
      ] as const;
    }),
  );
  const checkpoints = new Map(checkpointDates.map((date) => [utcMidnight(date), date] as const));
  return (time) => {
    const statement = byTime.get(time);
    const checkpoint = checkpoints.get(time);
    if (statement !== undefined)
      return dayName(statement.date, checkpoint === undefined ? statement.kind : `${statement.kind} and checkpoint`);
    if (checkpoint !== undefined) return dayName(checkpoint, "Checkpoint");
    return { date: monthLabel(time), kind: null };
  };
}

/** `observationName` for a chart that also draws days with a published price: such a day is named as Performance names it. */
export function modelObservationName(
  model: Pick<OverviewModel, "dates" | "labels" | "now" | "marketValue">,
): (time: number) => ObservationName {
  const nameOf = observationName(model.dates, model.labels);
  const days = new Map(
    (model.marketValue?.stretches ?? []).flatMap((stretch) => stretch.days.map((day) => [day.time, day])),
  );
  const { now } = model;
  const newest = now === null || now.market === null ? null : { at: utcMidnight(now.date), day: now.market };
  return (time) => {
    const day = newest?.at === time ? newest.day : days.get(time);
    const date = dateOf(time);
    return day === undefined || date === null ? nameOf(time) : dayName(date, marketKind(day));
  };
}
