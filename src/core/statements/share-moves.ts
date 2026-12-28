import type { StatementUnits } from "../portfolio/share-price";
import { type Decimal, decimalFromParts, decimalToString, parseDecimal } from "../values/decimal";
import { type EuroCents, ZERO_CENTS, toEuroCents } from "../values/money";

/** The shares a statement lists for each fund and what one cost on average, in euros. */
export type ListedShares = Pick<StatementUnits, "units" | "costs">;

const ZERO = BigInt(0);
const TWO = BigInt(2);
const TEN = BigInt(10);
/** Cents have two decimal places. */
const CENT_SCALE = 2;

/**
 * What the share counts of two statements say about the money between them (FD-040). A count says that shares were bought
 * or sold, never what was paid for them: `added` and `worth` are worked out, so they are offered and never saved unasked.
 */
export type ShareMove =
  /** One of the two statements does not list the count, so nothing can be told. */
  | { readonly kind: "unknown" }
  /** The same shares. A cash payout would not show here. */
  | { readonly kind: "same" }
  /** What the shares cost now less what they cost before, without fees. Null where a statement gives no cost in euros. */
  | { readonly kind: "more"; readonly shares: string; readonly added: EuroCents | null }
  /** What the shares that left are worth at this statement's price. What was paid out for them is not in the file. */
  | { readonly kind: "fewer"; readonly shares: string; readonly worth: EuroCents | null };

const scaled = (value: Decimal, scale: number): bigint => value.units * TEN ** BigInt(scale - value.scale);

function minus(left: Decimal, right: Decimal): Decimal {
  const scale = Math.max(left.scale, right.scale);
  return decimalFromParts(scaled(left, scale) - scaled(right, scale), scale);
}

/** A ratio of whole numbers rounded to the nearest one, halves up. Both are zero or more. */
const rounded = (top: bigint, bottom: bigint): bigint => (top * TWO + bottom) / (bottom * TWO);

/** An amount in euros of zero or more, to the nearest cent. */
function toCents(euros: Decimal): EuroCents | null {
  return toEuroCents(Number(rounded(euros.units * TEN ** BigInt(CENT_SCALE), TEN ** BigInt(euros.scale))));
}

function decimalOf(texts: Readonly<Record<string, string>> | undefined, isin: string): Decimal | null {
  const text = texts?.[isin];
  return text === undefined ? null : parseDecimal(text);
}

function costOf(listed: ListedShares, isin: string): Decimal | null {
  const shares = decimalOf(listed.units, isin);
  const cost = decimalOf(listed.costs, isin);
  return shares === null || cost === null
    ? null
    : decimalFromParts(shares.units * cost.units, shares.scale + cost.scale);
}

/** What the shares a statement lists cost altogether: their count at the average cost. Null where either is missing. */
export function paidForShares(listed: ListedShares, isin: string): EuroCents | null {
  const cost = costOf(listed, isin);
  return cost === null ? null : toCents(cost);
}

/** What happened to the shares of one fund between two statements. `value` is what they are worth on the later one. */
export function shareMove(
  before: ListedShares | undefined,
  now: ListedShares | undefined,
  isin: string,
  value: EuroCents,
): ShareMove {
  const had = decimalOf(before?.units, isin);
  const has = decimalOf(now?.units, isin);
  if (before === undefined || now === undefined || had === null || has === null) return { kind: "unknown" };
  const change = minus(has, had);
  if (change.units === ZERO) return { kind: "same" };
  if (change.units > ZERO) {
    const paid = costOf(now, isin);
    const paidBefore = costOf(before, isin);
    const added = paid === null || paidBefore === null ? null : minus(paid, paidBefore);
    return {
      kind: "more",
      shares: decimalToString(change),
      // More shares that cost no more altogether, such as a split, came without new money.
      added: added === null ? null : added.units <= ZERO ? ZERO_CENTS : toCents(added),
    };
  }
  const gone = decimalFromParts(-change.units, change.scale);
  const worth =
    has.units <= ZERO
      ? null
      : toEuroCents(Number(rounded(BigInt(value) * scaled(gone, change.scale), scaled(has, change.scale))));
  return { kind: "fewer", shares: decimalToString(gone), worth };
}

/** An average is worked out to this many decimals of a euro, so what is shown of it is all of it. */
const AVERAGE_DECIMALS = 4;

/**
 * What one share cost on average once `paid` went into the shares held before, as exact decimal text. Shares that came
 * without money cost nothing, so they only spread what was paid over more of them. Selling never changes an average.
 * `before` is null where nothing was held. Null where a count or a cost is missing or cannot be read, or nothing was paid.
 */
export function averagePaid(
  before: { readonly shares: string; readonly cost: string } | null,
  paid: EuroCents,
  now: string,
): string | null {
  const nothing = decimalFromParts(ZERO, 0);
  const [shares, cost] =
    before === null ? [nothing, nothing] : [parseDecimal(before.shares), parseDecimal(before.cost)];
  const count = parseDecimal(now);
  if (shares === null || cost === null || count === null || count.units <= ZERO) return null;
  const scale = Math.max(shares.scale + cost.scale, CENT_SCALE);
  const total =
    scaled(decimalFromParts(shares.units * cost.units, shares.scale + cost.scale), scale) +
    scaled(decimalFromParts(BigInt(paid), CENT_SCALE), scale);
  if (total <= ZERO) return null;
  const average = rounded(total * TEN ** BigInt(count.scale + AVERAGE_DECIMALS), count.units * TEN ** BigInt(scale));
  return average === ZERO ? null : decimalToString(decimalFromParts(average, AVERAGE_DECIMALS));
}
