/**
 * A count with its words, in the one form every screen uses: "1 fund", "3 funds", "1 day needs", "2 days need".
 * `many` is the plural, which is `one` plus "s" unless given.
 *
 * @catalogue Words
 * @instead writing "1 fund" and "3 funds" by hand
 */
export function countOf(count: number, one: string, many = `${one}s`): string {
  return `${String(count)} ${count === 1 ? one : many}`;
}

const SPELLED = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];

/**
 * The same count at the start of a title, where a small number is a word: "One change", "Two statements", "12 changes".
 *
 * @catalogue Words
 * @instead a digit at the start of a title
 */
export function titleCountOf(count: number, one: string, many?: string): string {
  return countOf(count, one, many).replace(/^\d+/u, (digits) => SPELLED[count] ?? digits);
}
