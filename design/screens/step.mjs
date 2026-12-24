// The chart's point step, shown open inside the Performance card.
import { frame } from "../file/lib.mjs";
import * as S from "./sections.mjs";

const view = (name, x, width, pad, chartHeight) => {
  const f = frame(null, { name, x, y: 0, w: width + 32, layout: "v", pad: "space/3", gradient: ["page/top", "page/bottom"], clip: true });
  S.performance(f, { width, pad, chartHeight, box: { sizingH: "fixed", w: width }, menu: true });
  return f;
};
export const stepBoard = { name: "Chart step", draw: () => [view("Phone", 0, 358, "space/3", 200), view("Desktop", 470, 769, "space/4", 240)] };
