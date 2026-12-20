// Splits a list of independent tasks across CI jobs: `--shard 2/3` runs every third task starting at the second. The
// order of the list is the balance, so a caller orders its tasks to even out the shares (docs/operations/github-actions.md).

export interface Shard {
  /** Zero-based position of this share. */
  readonly index: number;
  readonly count: number;
}

export const WHOLE: Shard = { index: 0, count: 1 };

/** `2/3` as the second of three shares. Anything else, including a share past the count, throws. */
export function parseShard(text: string): Shard {
  const match = /^(\d+)\/(\d+)$/.exec(text.trim());
  const number = Number(match?.[1]);
  const count = Number(match?.[2]);
  if (match === null || count < 1 || number < 1 || number > count)
    throw new Error(`A shard reads "2/3" (the second of three); got "${text}".`);
  return { index: number - 1, count };
}

/** The `--shard i/n` option in an argument list, or the whole list when it is absent. */
export function shardFrom(args: readonly string[]): Shard {
  const at = args.indexOf("--shard");
  if (at === -1) return WHOLE;
  const value = args[at + 1];
  if (value === undefined) throw new Error("--shard needs a value such as 1/2.");
  return parseShard(value);
}

/** The items of one share: every `count`th item from `index`. Together the shares hold each item exactly once. */
export function pick<Item>(items: readonly Item[], shard: Shard): Item[] {
  return items.filter((_, position) => position % shard.count === shard.index);
}
