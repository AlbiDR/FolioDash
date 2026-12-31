import type { CurveScene } from "../curve/curve-paint";
import { DOT_KINDS, type DotKind } from "../plot/chart-marks";
import { dashOf, glideOf, rgb } from "./look";
import type { LinesPicture, PicturedGroup, PicturedMark, Rgb } from "./messages";

function marksOf(group: Element): PicturedMark[] {
  return [...group.querySelectorAll<SVGElement>("[data-mark]")].flatMap((node) => {
    const style = getComputedStyle(node);
    if (style.opacity === "0") return [];
    const [time = NaN, value = NaN] = (node.dataset["mark"] ?? "").split(" ").map(Number);
    const radius = node instanceof SVGCircleElement ? node.r.baseVal.value : null;
    const [fill, edge] = [rgb(style.fill), rgb(style.stroke)];
    return [
      { time, value, first: node.dataset["first"] ?? null, radius, fill, edge, width: parseFloat(style.strokeWidth) },
    ];
  });
}

/** What the chart looks like now, read from its own elements, so the stylesheet stays the one place a look comes from. */
function groupsOf(root: Element): PicturedGroup[] {
  return [...root.querySelectorAll(".chart-series")].map((group) => {
    const own = getComputedStyle(group);
    const line = group.querySelector<SVGElement>("[data-curve]");
    const style = line === null ? null : getComputedStyle(line);
    const look = (kind: DotKind, part: "edge" | "fill"): Rgb | null => {
      const pen = group.querySelector(`[data-dot="stay-${kind}-${part}"]`);
      return pen === null ? null : rgb(getComputedStyle(pen).stroke);
    };
    const color = rgb(own.getPropertyValue("--series-color"));
    const dotted = group.querySelector("[data-dot]") !== null;
    const looks = DOT_KINDS.map((kind) => [kind, { edge: look(kind, "edge") ?? color, fill: look(kind, "fill") }]);
    return {
      line: line?.dataset["curve"] ?? null,
      opacity: glideOf(group, "opacity"),
      color,
      width: glideOf(line ?? group, "strokeWidth"),
      dash: style === null ? [] : dashOf(style),
      round: style?.strokeLinecap === "round",
      graded: group.querySelector(".chart-line-strength") !== null,
      shaded: group.querySelector(".area-fill") !== null,
      dots: dotted ? (Object.fromEntries(looks) as NonNullable<PicturedGroup["dots"]>) : null,
      marks: marksOf(group),
    };
  });
}

/** The scene without what only the page needs, so less is copied. */
const light = (scene: CurveScene): CurveScene => ({
  ...scene,
  lines: scene.lines.map((line) => {
    const curve = { ...line.curve };
    delete curve.daily;
    return { ...line, curve };
  }),
});

/** What a worker needs to draw a line chart on its way. */
export const linesPicture = (root: Element, before: CurveScene, to: CurveScene): LinesPicture => ({
  ...{ kind: "lines", before: light(before), to: light(to) },
  groups: groupsOf(root),
});
