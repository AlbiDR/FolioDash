// Which outlines and shadows of a computed style can be seen. An outline of `transparent` and a shadow in a color without
// alpha are both present in the style and invisible on the screen, so a check that only asks whether there is one can
// never fail. Pure text reading, so a page script can bundle it and the tests can run it in Node.
import { splitTop } from "./css-gradient.ts";

const LENGTH = /^-?[\d.]+(?:px)?$/;

/** True for a computed color that draws nothing: `transparent`, `rgba(0, 0, 0, 0)`, `color(srgb 1 1 1 / 0)`. */
export function drawsNothing(color: string): boolean {
  return color === "transparent" || /^rgba\([^)]*,\s*0(?:\.0+)?\)$|\/\s*(?:none|0(?:\.0+)?%?)\s*\)$/.test(color);
}

export interface DrawnShadow {
  /** The layer as the style writes it, to compare one state with another. */
  readonly text: string;
  readonly color: string;
  readonly inset: boolean;
  readonly x: number;
  readonly y: number;
  readonly blur: number;
  readonly spread: number;
}

/** The layers of a computed `box-shadow` that can be seen, front first. */
export function drawnShadows(boxShadow: string): DrawnShadow[] {
  if (boxShadow === "none" || boxShadow === "") return [];
  return splitTop(boxShadow, ",").flatMap((text) => {
    const words = splitTop(text, " ");
    const color = words.find((word) => word !== "inset" && !LENGTH.test(word)) ?? "currentcolor";
    const [x = 0, y = 0, blur = 0, spread = 0] = words.filter((word) => LENGTH.test(word)).map(Number.parseFloat);
    if (drawsNothing(color) || [x, y, blur, spread].every((length) => length === 0)) return [];
    return [{ text, color, inset: words.includes("inset"), x, y, blur, spread }];
  });
}

export interface Outline {
  readonly color: string;
  readonly style: string;
  readonly width: string;
}

/** Whether a computed outline can be seen. */
export const drawsOutline = ({ color, style, width }: Outline): boolean =>
  style !== "none" && Number.parseFloat(width) > 0 && !drawsNothing(color);
