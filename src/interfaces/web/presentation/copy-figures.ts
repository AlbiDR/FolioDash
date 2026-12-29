import { withoutThousandsMarks } from "../../../core/values/signs";

/**
 * What is copied from the page comes without the upper dot, which no other program reads as a number: `12˙345,67€` is
 * pasted as `12345,67€`. A field copies its own text, which the app reads back either way.
 *
 * @catalogue Amounts and privacy
 * @instead a `copy` handler of one screen
 */
export function copyPlainFigures(event: ClipboardEvent): void {
  const selected = window.getSelection()?.toString() ?? "";
  const plain = withoutThousandsMarks(selected);
  if (plain === selected || event.clipboardData === null) return;
  event.clipboardData.setData("text/plain", plain);
  event.preventDefault();
}
