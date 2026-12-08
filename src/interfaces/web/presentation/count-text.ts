/**
 * A count with its words, in the one form every screen uses: "1 fund", "3 funds", "1 day needs", "2 days need".
 * `many` is the plural, which is `one` plus "s" unless given.
 */
export function countOf(count: number, one: string, many = `${one}s`): string {
  return `${String(count)} ${count === 1 ? one : many}`;
}
