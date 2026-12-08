// Value labels sit on the right, inside the card, as in Apple's Stocks.
export const LAYOUT = {
  width: 720,
  height: 300,
  margin: { top: 12, right: 78, bottom: 28, left: 8 },
} as const;
/** The tallest the plot grows to fill a card, so a very tall neighbour cannot stretch it past a readable shape. */
export const FILL_MAX_HEIGHT = 600;
/** Nor taller than three quarters of its width: a time series stays a wide shape even when its neighbour is tall. A
 * card the plot cannot fill ends at its content instead of holding an empty band (sizing/use-chart-size.ts). */
export const FILL_MAX_RATIO = 0.75;
// Series share one line style and differ only by colour: they are the same measure from different sources.
// The palette repeats after this many series.
const STYLE_COUNT = 8;

export function styleClass(index: number, slot: number | null): string {
  return `series-${String((slot ?? index) % STYLE_COUNT)}`;
}

/** A series' colour slot plus its dashed look: the one class string every mark of that series carries. */
export function seriesClass(index: number, entry: { readonly slot: number | null; readonly dashed: boolean }): string {
  return `${styleClass(index, entry.slot)}${entry.dashed ? " dashed" : ""}`;
}
