import { type EuroCents, subtractCents } from "../values/money";

/** What a portfolio, or a fund, is worth and holds of the person's own money on one day. */
export interface ValueOnDay {
  readonly value: EuroCents;
  readonly invested: EuroCents;
}

/**
 * How far a value moved between two days, and the part of it that is the person's own money. What is left is the gain
 * made in between: `value` is `invested` and the change in gain together, to the cent. A change that cannot be exact is
 * null.
 */
export interface ValueChange {
  readonly value: EuroCents | null;
  readonly invested: EuroCents | null;
}

export function valueChange(from: ValueOnDay, to: ValueOnDay): ValueChange {
  return {
    value: subtractCents(to.value, from.value),
    invested: subtractCents(to.invested, from.invested),
  };
}
