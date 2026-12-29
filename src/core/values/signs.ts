/**
 * The minus sign every figure is shown with: U+2212, as wide as the plus sign and level with it, which the keyboard's
 * hyphen is not. Display only: stored, exported and exchanged numbers keep the ASCII hyphen.
 */
export const MINUS_SIGN = "\u2212";

/**
 * The mark between thousands every figure is shown with: a dot at the height of the digits' tops (U+02D9). It can be
 * taken neither for a decimal comma nor for a decimal point, so a period someone types can always mean decimals.
 * Display only: stored, exported and exchanged numbers have no thousands mark at all.
 */
export const THOUSANDS_MARK = "\u02d9";

/** Text for elsewhere (a clipboard, a spreadsheet): its figures without the thousands mark, which others cannot read. */
export function withoutThousandsMarks(text: string): string {
  return text.replaceAll(THOUSANDS_MARK, "");
}

/** The digits of a whole number with the thousands mark between its threes: `1234567` is `1˙234˙567`. */
export function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(?:\d{3})+(?!\d))/gu, THOUSANDS_MARK);
}
