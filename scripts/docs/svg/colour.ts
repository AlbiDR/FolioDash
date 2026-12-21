// Part of the page-to-SVG converter (see export-page.ts). Bundled into one script for the page by capture-svg.ts.
import { num } from "./context.ts";

/** Colours are written as rgb()/rgba(), which every SVG editor reads. */
export function makeColour(note: (key: string) => void): {
  readonly colour: (css: string) => string | null;
  readonly splitTop: (text: string, separator: string) => string[];
} {
  // ---- colours: every colour is written as rgb()/rgba(), which every SVG editor reads.
  const probe = document.createElement("canvas");
  probe.width = 1;
  probe.height = 1;
  const probeContext = probe.getContext("2d", { willReadFrequently: true });
  const colours = new Map<string, string | null>();
  const colour = (css: string): string | null => {
    const known = colours.get(css);
    if (known !== undefined) return known;
    let result: string | null = null;
    if (css === "none" || css === "currentcolor" || css === "") {
      colours.set(css, null);
      return null;
    }
    const legacy = /^rgba?\(([^)]*)\)$/.exec(css);
    const modern = /^color\(srgb ([^)]*)\)$/.exec(css);
    if (legacy?.[1] !== undefined) {
      const parts = legacy[1].split(/[\s,/]+/).filter((part) => part !== "");
      const alpha = parts[3] === undefined ? 1 : Number.parseFloat(parts[3]);
      result = alpha === 0 ? null : `rgba(${parts.slice(0, 3).join(",")},${num(alpha)})`;
    } else if (modern?.[1] !== undefined) {
      const [channels = "", alphaText] = modern[1].split("/");
      const rgb = channels
        .trim()
        .split(/\s+/)
        .map((part) => Math.round(Number.parseFloat(part) * 255));
      const alpha = alphaText === undefined ? 1 : Number.parseFloat(alphaText);
      result = alpha === 0 ? null : `rgba(${rgb.join(",")},${num(alpha)})`;
    } else if (css !== "" && css !== "transparent" && probeContext !== null) {
      probeContext.clearRect(0, 0, 1, 1);
      probeContext.fillStyle = css;
      probeContext.fillRect(0, 0, 1, 1);
      const pixel = probeContext.getImageData(0, 0, 1, 1).data;
      result =
        (pixel[3] ?? 0) === 0
          ? null
          : `rgba(${String(pixel[0] ?? 0)},${String(pixel[1] ?? 0)},${String(pixel[2] ?? 0)},${num((pixel[3] ?? 0) / 255)})`;
      note("colour read through a canvas");
    }
    colours.set(css, result);
    return result;
  };

  // ---- splitting CSS lists at top-level commas or spaces, so rgba(1, 2, 3) stays whole.
  const splitTop = (text: string, separator: string): string[] => {
    const parts: string[] = [];
    let depth = 0;
    let current = "";
    for (const char of text) {
      if (char === "(") depth++;
      if (char === ")") depth--;
      if (depth === 0 && (separator === " " ? char === " " : char === separator)) {
        if (current.trim() !== "") parts.push(current.trim());
        current = "";
      } else current += char;
    }
    if (current.trim() !== "") parts.push(current.trim());
    return parts;
  };

  return { colour, splitTop };
}
