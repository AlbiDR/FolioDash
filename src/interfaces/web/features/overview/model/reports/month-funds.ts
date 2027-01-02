import type { EuroCents } from "../../../../../../core/values/money";
import type { FundCardLines } from "../../../../presentation/cards/fund-card";
import { MONTH_GAIN, MONTH_SO_FAR } from "../../../../presentation/figures/gain-names";
import type { StagedWords } from "../../../../shared/ui/words/length-stages";
import type { ListedFund } from "../../holdings-list";
import type { OverviewFund, OverviewMonth, OverviewMonthFund } from "../overview-model";

/** What a month's funds can be ordered by: the change of the month, as an amount or as a percentage. */
export type MonthOrder = "" | "amount" | "percentage";

const CHANGE = [MONTH_GAIN[1], MONTH_GAIN[2]] as const;
const CHANGE_SO_FAR = [MONTH_SO_FAR, "So far"] as const;
/** The longest words the lines of a fund can have beside each other. */
const BESIDE: readonly StagedWords[] = [[MONTH_GAIN[1], CHANGE_SO_FAR[1]]];

/** The money of a month in one line, always there. Money both ways is what was left of it. */
function moneyLine(money: OverviewMonthFund["money"]): FundCardLines["money"] {
  const { opening = null, paid = null, received = null, change = null } = money ?? {};
  if (opening !== null && opening !== 0) return { words: ["Put in by then", "Put in"], cents: opening };
  const out = change !== null && change < 0;
  const both = paid !== 0 && received !== 0;
  const words = out ? (["You received", "Received"] as const) : (["You paid", "Paid"] as const);
  return {
    words: both ? [`${words[0]}, net`, `${words[1]}, net`] : words,
    cents: change === null ? null : (Math.abs(change) as EuroCents),
  };
}

const closedLast = (left: ListedFund, right: ListedFund): number =>
  Number(left.status === "closed") - Number(right.status === "closed");

/** The larger change first, up or down; a fund without one comes last, and equals keep their order. */
function bySize(left: number | null, right: number | null): number {
  if (left === null || right === null) return Number(left === null) - Number(right === null);
  return Math.abs(right) - Math.abs(left);
}

export interface MonthFundsShown {
  /** The funds of the month in their order, the ones sold in it last. */
  readonly listed: readonly ListedFund[];
  /** Funds sold in an earlier month: they had no part in this one. */
  readonly earlier: readonly ListedFund[];
  readonly held: number;
  /** How many of those listed are sold. */
  readonly closed: number;
}

/**
 * The funds of one month with the figures of its last day, and for each the change and the money of the month. Nothing is
 * calculated here. A fund not held by that day is left out.
 */
export function monthFunds(
  funds: readonly OverviewFund[],
  month: OverviewMonth,
  options: {
    /** The month before, which says which funds were sold earlier. Left out, every fund is listed. */
    readonly before?: OverviewMonth | undefined;
    /** The month is not over, so its change is "so far". */
    readonly running: boolean;
    readonly order: MonthOrder;
  },
): MonthFundsShown {
  const rows = new Map(month.funds.map((row) => [row.isin, row]));
  const sold = new Set(options.before?.funds.flatMap(({ isin, status }) => (status === "closed" ? [isin] : [])));
  const shown = funds.flatMap((fund): ListedFund[] => {
    const row = rows.get(fund.isin);
    if (row?.point == null) return [];
    const earlier = row.status === "closed" && sold.has(fund.isin);
    return [
      {
        ...fund,
        status: row.status,
        latest: row.point,
        lines: {
          change: earlier
            ? undefined
            : {
                words: options.running ? CHANGE_SO_FAR : CHANGE,
                cents: row.monthlyGain,
                ratio: row.monthlyGainPercent,
              },
          money: moneyLine(row.money),
          // Without that line its words are short enough for the narrower cards behind the row.
          beside: earlier ? [] : BESIDE,
        },
      },
    ];
  });
  const { order } = options;
  const figure = ({ lines }: ListedFund): number | null =>
    (order === "amount" ? lines?.change?.cents : lines?.change?.ratio) ?? null;
  const ordered = shown.toSorted(
    (left, right) => closedLast(left, right) || (order === "" ? 0 : bySize(figure(left), figure(right))),
  );
  const isEarlier = ({ isin, status }: ListedFund): boolean => status === "closed" && sold.has(isin);
  const listed = ordered.filter((fund) => !isEarlier(fund));
  const held = listed.filter(({ status }) => status !== "closed").length;
  return { listed, earlier: ordered.filter(isEarlier), held, closed: listed.length - held };
}
