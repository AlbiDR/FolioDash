import { areaShade, sideStops } from "../plot/area-shade";
import { createHold } from "./drawing-glide";
import type { MorphTransform } from "./geometry-morph";
import { readShape } from "./line-shape";

/**
 * The shading under a value line follows the line (area-shade.ts), so while the camera moves it is laid anew for the line
 * as it stands at each moment: its sides fade where the line is seen to end, and its depth is measured on the
 * screen, not in a drawing that is stretched on its way.
 */
export interface HeldShade {
  /** Lays the shading for a drawing that sits at `map` on its way. The line is drawn before it. */
  readonly follow: (map: MorphTransform) => void;
  /** Puts back what was drawn. */
  readonly release: () => void;
}

/** Takes hold of the shading in `root`, a drawing in the plot's coordinates whose foot of the plot is at `foot`. */
export function holdShade(root: Element, foot: number): HeldShade | null {
  const held = [...root.querySelectorAll<SVGGElement>(".area-shade")].map((shade) => ({
    areas: [...shade.querySelectorAll<SVGPathElement>("path.area")],
    fills: [...shade.querySelectorAll<SVGPathElement>("path.area-fill")],
    layers: [...shade.querySelectorAll<SVGPathElement>("path.area-layer")],
    cuts: [...shade.querySelectorAll<SVGPathElement>("path.area-cut")],
    lines: [...(shade.parentElement?.querySelectorAll<SVGPathElement>("path.line") ?? [])],
    gradient: shade.querySelector("linearGradient"),
    stops: [...shade.querySelectorAll("stop")],
  }));
  if (held.length === 0) return null;
  const hold = createHold();
  return {
    follow: (map) => {
      for (const { areas, fills, layers, cuts, lines, gradient, stops } of held) {
        const drawn = areas.map((area) => area.getAttribute("d") ?? "");
        const shade = areaShade(drawn, readShape(drawn), (foot - map.translateY) / map.scaleY, 1 / map.scaleX);
        if (shade === null || gradient === null) continue;
        fills.forEach((fill, index) => {
          hold.set(fill, "d", shade.fills[index] ?? "");
        });
        layers.forEach((layer, index) => {
          hold.set(layer, "d", shade.layers[index] ?? "");
        });
        cuts.forEach((cut, index) => {
          hold.set(cut, "d", lines[index]?.getAttribute("d") ?? "");
        });
        hold.set(gradient, "x1", shade.start.toFixed(3));
        hold.set(gradient, "x2", shade.end.toFixed(3));
        const offsets = sideStops(shade.side);
        stops.forEach((stop, index) => {
          hold.set(stop, "offset", (offsets[index]?.[0] ?? 0).toFixed(5));
        });
      }
    },
    release: () => {
      hold.release();
    },
  };
}
