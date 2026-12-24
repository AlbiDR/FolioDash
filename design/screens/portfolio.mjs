// Arrangement only: which sections, in what order, how wide.
import { frame, instance } from "../file/lib.mjs";
import { C } from "../parts/components.mjs";
import * as S from "./sections.mjs";

const page = (o) => {
  return frame(null, { ...o, gradient: ["page/top", "page/bottom"], clip: true }); // a card's shadow ends at the screen's edge; no pinned mode: the page's Theme switch decides
};

export function phone(x) {
  const f = page({ name: "Phone", x, y: 0, w: 390, layout: "v", gap: "space/0" });
  const body = frame(f, { name: "Page", layout: "v", gap: "space/3", pad: "space/3" });
  S.notice(body, "Stacked");
  S.intro(body);
  instance(body, C["Value card"], {}, { sizingH: "fill" });
  S.tabs(body, true);
  const w = { width: 358, pad: "space/3" };
  S.performance(body, { ...w, chartHeight: 200 });
  S.holdings(body, { ...w, columns: 1 });
  S.monthlyChange(body, w);
  S.fundValues(body, { ...w, columns: 2, chartHeight: 220 });
  S.monthlyReturns(body, { ...w, columns: 6 });
  S.about(body, w);
  S.demos(body, w);
  instance(frame(body, { name: "Legal", layout: "h", main: "center" }), C.Link, { Kind: "Legal", Label: "Privacy policy" });
  return f;
}

export function desktop(x) {
  const f = page({ name: "Desktop", x, y: 0, w: 1185, layout: "h", gap: "space/4", pad: "space/3", cross: "min" });
  const main = frame(f, { name: "Main", layout: "v", w: 1153, gap: "space/3" });
  S.notice(main, "Row");
  S.intro(main);
  const hero = frame(main, { name: "Hero", layout: "h", gap: "space/4", cross: "min" });
  instance(hero, C["Value card"], { Layout: "Desktop" }, { width: 360 });
  S.performance(hero, { width: 769, pad: "space/4", chartHeight: 240, box: { sizingH: "fixed", w: 769 } });
  S.tabs(main);
  const w = { width: 1153, pad: "space/4" };
  S.holdings(main, { ...w, columns: 3 });
  const trends = frame(main, { name: "Trends", layout: "h", gap: "space/4", cross: "min" });
  S.monthlyChange(trends, { width: 360, pad: "space/4", box: { sizingH: "fixed", w: 360 } });
  S.fundValues(trends, { width: 769, pad: "space/4", columns: 4, chartHeight: 428, box: { sizingH: "fixed", w: 769 } });
  S.monthlyReturns(main, { ...w, columns: 12 });
  S.about(main, w);
  S.demos(main, w);
  return f;
}
