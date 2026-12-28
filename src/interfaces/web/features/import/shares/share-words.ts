import { sharePrice } from "../../../../../core/portfolio/share-price";
import type { EuroCents } from "../../../../../core/values/money";
import { MASK } from "../../../presentation/privacy/privacy-choice";
import type { EntryReading, HeldEntry, ShareDoubt } from "../manual/held-fund";
import { happenedTo } from "../manual/held-fund";
import { italianDecimal, plainDecimal } from "../../../presentation/figures/italian-decimal";

/** A count or a cost as a person reads it, from the way it was typed or listed. Null where there is none. */
export function readable(figure: string | null, least = 0): string | null {
  const plain = plainDecimal(figure ?? undefined);
  return plain === null ? null : italianDecimal(plain, least);
}

/** What one share is worth, to the cent. A price of a share is nobody's own amount, so it is never hidden (FD-034). */
function priceOf(value: EuroCents | null, shares: string | null): string | null {
  const price = value === null ? null : sharePrice(value, plainDecimal(shares ?? undefined) ?? undefined);
  return price === null ? null : `${italianDecimal(price.toFixed(2), 2)}€`;
}

/**
 * What one share is worth now and was worth on the last statement. The two are only set beside each other where a share
 * is still the same share: not after a split, and not while the count goes against what was said.
 */
export function priceWords(entry: HeldEntry, reading: EntryReading, value: EuroCents | null): string | null {
  const now = priceOf(value, reading.position.shares);
  if (now === null || reading.doubt !== null) return null;
  const before = happenedTo(entry) === "freeShares" ? null : priceOf(entry.before, entry.position.shares);
  return `${now} a share${before === null ? "" : `, was ${before}`}`;
}

const SAID = {
  bought: ["You bought", "more"],
  sold: ["You sold", "less"],
  freeShares: ["You got more shares", "more"],
} as const;

/** Says that a count goes against what was said. It asks for a look and nothing else. */
export function doubtWords(doubt: ShareDoubt, hidden: boolean): string {
  const [said, than] = SAID[doubt.said];
  return `${said}, so this is usually ${than} than ${hidden ? MASK : doubt.had}. Check it.`;
}
