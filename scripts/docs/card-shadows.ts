// Page side of the README capture (capture-readme.ts): how far the shadows of a screen reach, whatever the tokens that
// hold them are called. Bundled into one script for the page by scripts/lib/page-script.ts.
import { drawnShadows, type DrawnShadow } from "../lib/drawn-edges.ts";

/** How far an outer shadow reaches past its box on the side where it reaches farthest. */
const reachOf = ({ inset, x, y, blur, spread }: DrawnShadow): number =>
  inset ? 0 : Math.max(Math.abs(x), Math.abs(y)) + blur + spread;

const painted = (include: string): Element[] =>
  [...document.querySelectorAll(include)]
    .flatMap((root) => [root, ...root.querySelectorAll("*")])
    .filter((element) => element.checkVisibility({ visibilityProperty: true }));

/** The farthest any shadow inside the named elements reaches, in whole pixels. */
export function farthestShadow(include: string): number {
  const reaches = painted(include).flatMap((element) => drawnShadows(getComputedStyle(element).boxShadow).map(reachOf));
  return Math.ceil(Math.max(0, ...reaches));
}

/** Takes away every shadow layer that reaches farther than `limit`, and keeps the edges and the close ones. */
export function dropWideShadows(include: string, limit: number): void {
  const changes = painted(include).flatMap((element) => {
    const layers = drawnShadows(getComputedStyle(element).boxShadow);
    const kept = layers.filter((layer) => reachOf(layer) <= limit);
    return kept.length === layers.length || !(element instanceof HTMLElement) ? [] : [{ element, kept }];
  });
  // Written after every element is read, so a shadow that is inherited through a variable is judged as it was drawn.
  for (const { element, kept } of changes)
    element.style.setProperty("box-shadow", kept.map((layer) => layer.text).join(", ") || "none", "important");
}
