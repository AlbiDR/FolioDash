import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { inChartFrame } from "../sizing/chart-frame";
import { type AxisLabel, positionAxisLabels } from "./axis-labels";

/** The glyph widths measured so far for one font, and the gap that font keeps between labels. */
interface FontGlyphs {
  readonly widths: Map<string, number>;
  readonly gap: number;
}

/** Glyph widths by font and text, shared by every axis: a resize changes which labels fit, never how wide one is. */
const glyphs = new Map<string, FontGlyphs>();
/** Enough for every label a page draws; a font that somehow outgrows it is measured afresh. */
const MOST_TEXTS = 4000;

/** Everything about the font that changes how wide its glyphs are drawn. */
function fontOf(style: CSSStyleDeclaration): string {
  return [
    style.fontStyle,
    style.fontWeight,
    style.fontStretch,
    style.fontSize,
    style.fontFamily,
    style.letterSpacing,
    style.fontVariantNumeric,
  ].join("|");
}

/**
 * Measures the labels' glyphs in one pass, reading every label before anything is written. Labels a closed disclosure
 * hides have no glyphs yet and are left out, so the safe estimates stand for them.
 */
function measureGlyphs(node: SVGGElement): { readonly font: string; readonly glyphs: FontGlyphs } | null {
  const texts = node.querySelectorAll<SVGTextElement>("text[data-axis-key]");
  const first = texts[0];
  if (first === undefined) return null;
  const style = getComputedStyle(first);
  const font = fontOf(style);
  const size = Number.parseFloat(style.fontSize);
  const known = glyphs.get(font);
  const widths = known !== undefined && known.widths.size < MOST_TEXTS ? known.widths : new Map<string, number>();
  for (const text of texts) {
    const content = text.textContent;
    if (widths.has(content)) continue;
    const width = text.getComputedTextLength();
    if (width > 0) widths.set(content, width);
  }
  const measured = {
    widths,
    gap: Number.isFinite(size) && size > 0 ? size : 12,
  };
  // Measured while a font is still on its way, the widths are the fallback font's: they serve this chart until its own
  // font is there, and are not remembered for the next one, which would hear of no new font.
  if (document.fonts.status === "loaded") glyphs.set(font, measured);
  return { font, glyphs: measured };
}

/** The glyphs measured in this font, when they hold every label's text; null while any text is still unmeasured. */
function coveringGlyphs(font: string | null, labels: readonly AxisLabel[]): FontGlyphs | null {
  const known = font === null ? undefined : glyphs.get(font);
  return known !== undefined && labels.every((label) => known.widths.has(label.text)) ? known : null;
}

/** Each label's width from what has been measured, leaving out a label that cannot be measured yet. */
function knownWidths(labels: readonly AxisLabel[], known: FontGlyphs): Record<string, number> {
  const widths: Record<string, number> = {};
  for (const label of labels) {
    const width = known.widths.get(label.text);
    if (width !== undefined) widths[label.key] = width;
  }
  return widths;
}

function sameWidths(left: Readonly<Record<string, number>>, right: Readonly<Record<string, number>>): boolean {
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((key) => left[key] === right[key]);
}

/**
 * Measures real SVG glyphs, including hidden candidates, without changing plotted data. A label's glyphs depend on its
 * text and font, not on where it sits or which other labels fit beside it, so each text is measured once per font and
 * remembered: during a resize the set of labels changes with nearly every width, and measuring each new set laid the
 * page out on every frame. Only a text never seen before is measured, every label of the set in one pass.
 */
export function useAxisLabels(
  labels: readonly AxisLabel[],
  left: number,
  right: number,
  enabled = true,
  /** The clear space between two labels, in the drawing's units; the size of their font when not given. */
  clearance?: number,
) {
  const group = useRef<SVGGElement>(null);
  const [measurement, setMeasurement] = useState<{
    widths: Readonly<Record<string, number>>;
    gap: number;
  }>({
    widths: {},
    gap: 12,
  });
  /** The font the labels were last measured in; read again only when something is measured. */
  const font = useRef<string | null>(null);
  const current = useRef(labels);
  current.current = labels;
  const signature = JSON.stringify(labels.map((label) => [label.key, label.text]));
  useLayoutEffect(() => {
    const node = group.current;
    if (node === null || !enabled) return;
    const take = (widths: Record<string, number>, gap: number): void => {
      setMeasurement((previous) =>
        previous.gap === gap && sameWidths(previous.widths, widths) ? previous : { widths, gap },
      );
    };
    const measure = (): void => {
      const found = measureGlyphs(node);
      if (found === null) return;
      font.current = found.font;
      take(knownWidths(current.current, found.glyphs), found.glyphs.gap);
    };
    // Every text already measured in this font: nothing to read from the page.
    const known = coveringGlyphs(font.current, labels);
    if (known === null) measure();
    else take(knownWidths(labels, known), known.gap);
    let cancel: (() => void) | null = null;
    const schedule = (): void => {
      cancel?.();
      cancel = inChartFrame(() => {
        cancel = null;
        measure();
        return undefined;
      });
    };
    // Labels a closed disclosure hid can be measured once it opens, which resizes the chart.
    const observer = new ResizeObserver(() => {
      if (coveringGlyphs(font.current, current.current) === null) schedule();
    });
    if (node.ownerSVGElement !== null) observer.observe(node.ownerSVGElement);
    // New glyphs arrived: what was measured in the fallback font no longer holds.
    const fontsLoaded = (): void => {
      if (font.current !== null) glyphs.delete(font.current);
      schedule();
    };
    document.fonts.addEventListener("loadingdone", fontsLoaded);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", fontsLoaded);
      cancel?.();
    };
  }, [signature, enabled]);
  return {
    group,
    labels: positionAxisLabels(labels, measurement.widths, left, right, clearance ?? measurement.gap),
  };
}
