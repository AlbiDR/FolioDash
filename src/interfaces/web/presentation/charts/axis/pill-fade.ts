/** Half the date pill's width, in the chart's drawing units. Axis labels this close to the pill are hidden. */
export const PILL_HALF_WIDTH = 44;
/** How far beyond the pill a label takes to fade back to full strength. */
export const PILL_FADE_BUFFER = 20;

/**
 * How strongly an axis label shows while the date pill sits at `pillX`: not at all under the pill or when it names the
 * same date, rising evenly to full strength over the buffer beside it. With no pill every label shows fully.
 */
export function labelOpacity(
  label: { readonly text: string; readonly x: number },
  pill: { readonly x: number; readonly text: string } | null,
): number {
  if (pill === null) return 1;
  if (label.text === pill.text) return 0;
  const distance = Math.abs(label.x - pill.x);
  if (distance < PILL_HALF_WIDTH) return 0;
  if (distance < PILL_HALF_WIDTH + PILL_FADE_BUFFER) return (distance - PILL_HALF_WIDTH) / PILL_FADE_BUFFER;
  return 1;
}
