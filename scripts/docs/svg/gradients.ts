// Part of the page-to-SVG converter (see export-page.ts). Bundled into one script for the page by capture-svg.ts.
import { num, type Context } from "./context.ts";

interface Stop {
  readonly colour: string | null;
  readonly offset: number | null;
}

/** CSS gradients as SVG gradients, in the page's own coordinates: linear, and radial with an ellipse or circle at a point. */
export function makeGradients(
  ctx: Context,
  colour: (css: string) => string | null,
  splitTop: (text: string, separator: string) => string[],
) {
  const { defs, note, next } = ctx;

  const stopsOf = (args: readonly string[]): Stop[] =>
    args.map((entry) => {
      const parts = splitTop(entry, " ");
      const last = parts[parts.length - 1] ?? "";
      const hasPosition = parts.length > 1 && /^-?[\d.]+%$/.test(last);
      return {
        colour: colour(hasPosition ? parts.slice(0, -1).join(" ") : entry),
        offset: hasPosition ? Number.parseFloat(last) / 100 : null,
      };
    });
  /** A transparent stop is a colour for a gradient, so it is spelled out rather than skipped. */
  const stopMarkup = (stops: readonly Stop[]): string =>
    stops
      .map((stop, index) => {
        const offset = stop.offset ?? index / (stops.length - 1);
        const value = stop.colour ?? "rgba(0,0,0,0)";
        const opacity = /^rgba\(([^)]*)\)$/.exec(value)?.[1]?.split(",")[3];
        const solid = value.replace(/^rgba\(([^,]*),([^,]*),([^,]*),[^)]*\)$/, "rgb($1,$2,$3)");
        return `<stop offset="${num(offset)}" stop-color="${solid}"${opacity === undefined ? "" : ` stop-opacity="${opacity}"`}/>`;
      })
      .join("");

  const linear = (argsText: string, x: number, y: number, w: number, h: number): string | null => {
    const args = splitTop(argsText, ",");
    let angle = 180;
    const first = args[0] ?? "";
    if (/^-?[\d.]+deg$/.test(first)) {
      angle = Number.parseFloat(first);
      args.shift();
    } else if (first.startsWith("to ")) {
      const table: Record<string, number> = {
        top: 0,
        right: 90,
        bottom: 180,
        left: 270,
        "top right": 45,
        "right top": 45,
        "bottom right": 135,
        "right bottom": 135,
        "bottom left": 225,
        "left bottom": 225,
        "top left": 315,
        "left top": 315,
      };
      angle = table[first.slice(3)] ?? 180;
      args.shift();
    }
    const stops = stopsOf(args);
    if (stops.length < 2) return null;
    const radians = (angle * Math.PI) / 180;
    const dx = Math.sin(radians);
    const dy = -Math.cos(radians);
    const length = Math.abs(w * dx) + Math.abs(h * dy);
    const cx = x + w / 2;
    const cy = y + h / 2;
    const id = `g${String(next())}`;
    defs.push(
      `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${num(cx - (dx * length) / 2)}" y1="${num(cy - (dy * length) / 2)}" x2="${num(cx + (dx * length) / 2)}" y2="${num(cy + (dy * length) / 2)}">${stopMarkup(stops)}</linearGradient>`,
    );
    return `url(#${id})`;
  };

  const position = (word: string, size: number): number => {
    if (word === "left" || word === "top") return 0;
    if (word === "right" || word === "bottom") return size;
    if (word === "center") return size / 2;
    return word.endsWith("%") ? (Number.parseFloat(word) * size) / 100 : Number.parseFloat(word) || 0;
  };

  /** `radial-gradient([circle|ellipse] [farthest-corner] [at x y], stops)`: the other sizes are reported, not guessed. */
  const radial = (argsText: string, x: number, y: number, w: number, h: number): string | null => {
    const args = splitTop(argsText, ",");
    let circle = false;
    let cx = x + w / 2;
    let cy = y + h / 2;
    if (/^(circle|ellipse|closest|farthest|at )/.test(args[0] ?? "")) {
      const words = splitTop(args.shift() ?? "", " ");
      if (
        words.some(
          (word) => /^(closest|farthest-side)/.test(word) || (/^[\d.]+px$/.test(word) && !words.includes("at")),
        )
      )
        return null;
      circle = words.includes("circle");
      const at = words.indexOf("at");
      if (at >= 0) {
        cx = x + position(words[at + 1] ?? "center", w);
        cy = y + position(words[at + 2] ?? "center", h);
      }
    }
    const stops = stopsOf(args);
    if (stops.length < 2) return null;
    const farX = Math.max(cx - x, x + w - cx);
    const farY = Math.max(cy - y, y + h - cy);
    const rx = circle ? Math.hypot(farX, farY) : farX * Math.SQRT2;
    const ry = circle ? Math.hypot(farX, farY) : farY * Math.SQRT2;
    const id = `g${String(next())}`;
    defs.push(
      `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(${num(cx)} ${num(cy)}) scale(${num(rx)} ${num(ry)})">${stopMarkup(stops)}</radialGradient>`,
    );
    return `url(#${id})`;
  };

  /** The paint for one CSS background layer, or null when it is a kind this does not draw. */
  const gradient = (image: string, x: number, y: number, w: number, h: number): string | null => {
    const match = /^(linear|radial)-gradient\((.*)\)$/s.exec(image);
    if (match?.[2] === undefined) return null;
    const painted = match[1] === "linear" ? linear(match[2], x, y, w, h) : radial(match[2], x, y, w, h);
    if (painted === null) note(`${match[1] ?? ""} gradient not drawn`);
    return painted;
  };

  return { gradient };
}
