import type { FakeImport } from "../../../../adapters/google/synthetic/fake-google-model";
import { DAY_MILLISECONDS, type IsoDate, fromDayNumber, dayNumber } from "../../../../core/values/iso-date";
import { demoStatements, demoUnits } from "./demo-portfolio";

const HEAD = ["Date", "Close"];
const FREE_DAYS = 365;

/** What one share was worth on each statement of the demo that lists the fund. */
function statedPrices(code: string): readonly { readonly day: number; readonly price: number }[] {
  const units = new Map(demoUnits("typical").map((entry) => [entry.date, entry.units]));
  return demoStatements("typical").flatMap(({ date, statement }) => {
    const fund = statement.funds.find(({ isin }) => isin === code);
    const shares = Number(units.get(date)?.[code] ?? 0);
    return fund === undefined || shares <= 0 ? [] : [{ day: dayNumber(date), price: fund.marketValue / 100 / shares }];
  });
}

const isWeekday = (day: number): boolean => ![0, 6].includes(new Date(day * DAY_MILLISECONDS).getUTCDay());

/**
 * The demo's price service: made-up prices that pass through what the demo's own statements say, with small moves between
 * them. It answers any key and never leaves this window. A fund it does not know gets the answer Google gives for one.
 */
export function demoPrices(formula: string, now: number): FakeImport {
  const [, code = "", from = "", until = ""] =
    /eod\/([^.]+)\.EUFUND\?from=([\d-]+)(?:&to=([\d-]+))?/u.exec(formula) ?? [];
  const stated = statedPrices(code);
  if (stated.length === 0) return { error: "Could not fetch url" };
  const today = Math.floor(now / DAY_MILLISECONDS);
  const start = Math.max(today - FREE_DAYS, dayNumber(from as IsoDate));
  const end = until === "" ? today - 1 : Math.min(today - 1, dayNumber(until as IsoDate));
  const rows: (string | number)[][] = [];
  for (let day = start; day <= end; day++) {
    const date = fromDayNumber(day);
    if (date === null || !isWeekday(day)) continue;
    // A statement made on a weekend has the price of the Friday before it.
    const on = stated.find((entry) => entry.day >= day && entry.day < day + 3 && !hasWeekday(day + 1, entry.day));
    const before = stated.findLast((entry) => entry.day < day);
    const after = stated.find((entry) => entry.day > day);
    if (on !== undefined) rows.push([date, on.price]);
    else if (before !== undefined) {
      const next = after ?? { day: day + 30, price: before.price };
      const share = (day - before.day) / (next.day - before.day);
      const sway = Math.sin(Math.PI * share) * (Math.sin(day * 0.9) + Math.sin(day * 2.3)) * 0.012;
      rows.push([date, (before.price + (next.price - before.price) * share) * (1 + sway)]);
    }
  }
  return [HEAD, ...rows];
}

function hasWeekday(first: number, last: number): boolean {
  for (let day = first; day <= last; day++) if (isWeekday(day)) return true;
  return false;
}
