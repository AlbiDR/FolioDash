export interface AxisLabel {
  readonly key: string;
  readonly text: string;
  readonly x: number;
}

export interface PositionedAxisLabel extends AxisLabel {
  readonly width: number;
  readonly visible: boolean;
}

/**
 * Presentation only: the latest label always stands, and the others stand at one even step back from it: every label, or
 * every second, fourth, eighth and so on, the closest step at which none touches its neighbor. So the dates under a chart
 * never skip one year and keep the next, and half-years, years and pairs of years stay what they are.
 */
export function positionAxisLabels(
  labels: readonly AxisLabel[],
  widths: Readonly<Record<string, number>>,
  left: number,
  right: number,
  gap: number,
): readonly PositionedAxisLabel[] {
  const positioned = labels.map((label) => {
    const width = widths[label.key] ?? label.text.length * gap;
    const fits = Number.isFinite(width) && width >= 0 && width <= right - left;
    const x = fits ? Math.max(left + width / 2, Math.min(right - width / 2, label.x)) : label.x;
    return { ...label, x, width, visible: false, fits };
  });
  const last = positioned[positioned.length - 1];
  if (last === undefined || !last.fits) return positioned;
  for (let step = 1; ; step *= 2) {
    const standing = positioned.filter((_, index) => (positioned.length - 1 - index) % step === 0);
    const clear = standing.every((label, index) => {
      const before = standing[index - 1];
      if (before === undefined) return label.fits;
      // A hair of rounding is not a collision.
      return label.fits && label.x - label.width / 2 >= before.x + before.width / 2 + gap - 1e-6;
    });
    if (!clear) continue;
    for (const label of standing) label.visible = true;
    return positioned;
  }
}

/** Of several neighbouring labels with the same text, only the last is kept, so an axis never repeats a month. */
export function dropRepeatedLabels<Label extends { readonly text: string }>(
  labels: readonly Label[],
): readonly Label[] {
  return labels.filter((label, index) => labels[index + 1]?.text !== label.text);
}

/**
 * Which value ticks print their label. A tick whose rounded label equals the one before it is left unlabelled (its
 * gridline stays), and the highest tick always prints, taking the place of an equal neighbour.
 */
export function printedTickLabels(labels: readonly string[]): readonly boolean[] {
  const printed = labels.map((label, index) => index === 0 || label !== labels[index - 1]);
  const last = labels.length - 1;
  if (last > 0 && !printed[last]) {
    printed[last] = true;
    // The neighbour it equalled gives way, unless that neighbour is the lowest tick, which always prints.
    if (last - 1 > 0) printed[last - 1] = false;
    else printed[last] = false;
  }
  return printed;
}
