/** Splits items into lists by a key, keys in the order first seen and each list in the order given. */
export function groupBy<Item, Key>(items: Iterable<Item>, keyOf: (item: Item) => Key): Map<Key, Item[]> {
  const groups = new Map<Key, Item[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group === undefined) groups.set(key, [item]);
    else group.push(item);
  }
  return groups;
}

/** The allowed option that equals the value, or null when it is not one of them, so untyped text can be narrowed. */
export function optionOf<Option extends string>(allowed: readonly Option[], value: unknown): Option | null {
  return allowed.find((option) => option === value) ?? null;
}
