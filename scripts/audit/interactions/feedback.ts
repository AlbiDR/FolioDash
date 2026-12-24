// What the control survey (survey.ts) compares between two states of a control. The page reports computed styles; this
// decides which differences a person can see and which of them move on a transition. Pure, so the tests run it in Node.
import { readGradient, splitTop } from "../../lib/css-gradient.ts";
import { drawnShadows, drawsNothing, drawsOutline } from "../../lib/drawn-edges.ts";

/** Computed styles by property name, as the page reports them. */
export type Styles = Readonly<Record<string, string>>;

/** The shorthands in a `transition-property` that move a property besides its own name and `all`. */
const MOVED_BY: Readonly<Record<string, readonly string[]>> = {
  "outline-color": ["outline"],
  "outline-width": ["outline"],
  "outline-offset": ["outline"],
  "background-color": ["background"],
};

/** The kinds of value a registered property can move through; `*`, a word, a text or a picture jumps. */
const MOVING_SYNTAX =
  /<(?:length|number|percentage|length-percentage|color|integer|angle|time|resolution|transform-function|transform-list)>/;
const ANY_SYNTAX = /<[a-z-]+>|\*/g;
/**
 * The names in a `transition-property` that can move. A custom property (`--name`) moves only when it is registered, with
 * a syntax the browser can mix; any other one jumps, even with a duration. `registered` holds the syntax by name.
 */
export function movingProperties(animated: readonly string[], registered: Readonly<Record<string, string>>): string[] {
  return animated.filter((name) => {
    if (!name.startsWith("--")) return true;
    const kinds = registered[name]?.match(ANY_SYNTAX) ?? [];
    return kinds.length > 0 && kinds.every((kind) => MOVING_SYNTAX.test(kind));
  });
}

/** False for a gradient whose colors are all clear: it is in the style and nowhere on the screen. */
function drawsPicture(layer: string): boolean {
  const gradient = readGradient(layer);
  return layer !== "none" && !(gradient?.stops.every((stop) => drawsNothing(stop.color)) ?? false);
}

/**
 * The styles with everything that cannot be seen left out: an outline without a color counts as no outline, and so do a
 * shadow layer and a gradient of clear colors only. Otherwise the transparent outline every focused control has for
 * forced colors would pass as feedback.
 */
export function visibleStyles(styles: Styles): Styles {
  const outline = drawsOutline({
    color: styles["outline-color"] ?? "",
    style: styles["outline-style"] ?? "none",
    width: styles["outline-width"] ?? "0",
  });
  return {
    ...styles,
    "box-shadow":
      drawnShadows(styles["box-shadow"] ?? "none")
        .map((layer) => layer.text)
        .join(", ") || "none",
    "background-image":
      splitTop(styles["background-image"] ?? "none", ",")
        .filter(drawsPicture)
        .join(", ") || "none",
    ...(outline
      ? {}
      : { "outline-color": "none", "outline-style": "none", "outline-width": "none", "outline-offset": "none" }),
  };
}

/**
 * True when the control looks different and the difference is animated. `moving` comes from `movingProperties`. A
 * background picture cannot be animated itself, whatever the transition names: it jumps, unless a custom property in it
 * moves. So a changed picture counts only when one of the control's moving custom properties changed with it.
 */
export function animatedFeedback(before: Styles, after: Styles, moving: readonly string[]): boolean {
  const changed = (property: string): boolean => before[property] !== after[property];
  const movedBy = (property: string): boolean =>
    property === "background-image"
      ? moving.some((name) => name.startsWith("--") && changed(name))
      : [property, "all", ...(MOVED_BY[property] ?? [])].some((name) => moving.includes(name));
  return Object.keys(before).some((property) => !property.startsWith("--") && changed(property) && movedBy(property));
}
