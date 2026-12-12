import type { MorphTransform } from "./geometry-morph";

/**
 * The fill under a value line fades out toward the baseline with a gradient laid over the fill's own box. Under the
 * camera that box is stretched with the drawing, and the baseline, which the settled chart has at the foot of the plot,
 * flies below the clip: the visible foot of the fill would then be its dense upper part, a strong colour down to the
 * axis, until the move ended and the fade snapped into place. A held fade is laid in the drawing's own coordinates from
 * the top of its fill to wherever the foot of the plot is in them at each moment, so the fill fades out exactly where the
 * settled chart's does, all the way.
 */
export interface HeldFade {
  /** Lays the fade for a drawing that sits at `map` on its way. */
  readonly follow: (map: MorphTransform) => void;
  /** Puts every gradient back as it was drawn. */
  readonly release: () => void;
}

/** True when a style's paint names `reference` (`#id`), whether the browser wrote it as url(#id) or url("#id"). */
export function refersTo(style: string, reference: string): boolean {
  return [")", '"', "'"].some((end) => style.includes(`${reference}${end}`));
}

/** The gradients of a drawing's fills that a held fade drives: the whole drawing's, or its copy's (ids renamed). */
const FILL_FADES = 'linearGradient[id*="-area-fade"]';

/**
 * Takes hold of the fill fades in `root`, a drawing in the plot's coordinates whose foot of the plot is at `foot`.
 * Returns null when it has none.
 */
export function holdFillFade(root: Element, foot: number): HeldFade | null {
  const held = [...root.querySelectorAll<SVGLinearGradientElement>(FILL_FADES)].flatMap((gradient) => {
    const reference = `#${gradient.id}`;
    const tops = [...root.querySelectorAll<SVGPathElement>("path.area")]
      .filter((area) => refersTo(area.getAttribute("style") ?? "", reference))
      .map((area) => area.getBBox().y);
    if (tops.length === 0) return [];
    return [{ gradient, top: Math.min(...tops) }];
  });
  if (held.length === 0) return null;
  for (const { gradient, top } of held) {
    gradient.setAttribute("gradientUnits", "userSpaceOnUse");
    gradient.setAttribute("x1", "0");
    gradient.setAttribute("x2", "0");
    gradient.setAttribute("y1", String(top));
  }
  return {
    follow: (map) => {
      for (const { gradient, top } of held) {
        // Where the foot of the plot is in the drawing's own coordinates; never at or above the top of the fill.
        const bottom = Math.max(top + 1, (foot - map.translateY) / map.scaleY);
        gradient.setAttribute("y2", bottom.toFixed(3));
      }
    },
    release: () => {
      for (const { gradient } of held) {
        gradient.removeAttribute("gradientUnits");
        gradient.setAttribute("y1", "0");
        gradient.setAttribute("y2", "1");
      }
    },
  };
}
