// The FolioDash icon set. Original drawings for this project; no third-party paths.
//
// The idea comes from the brand mark: heavy bars with their ends cut square and the tip of every corner taken off. Bars are
// one eighth of the icon's size, and two pieces that are meant to be apart stand at least half a bar apart. A shape that is
// closed in life is closed here: a gap in a clock's ring or beside a lens reads as damage.
//   A line drawing is something you can do or go to. A solid drawing states something: where you are, or what happened.
//
// Each size is drawn on its own grid, never scaled from another: 16 (bar 2) beside words, 20 (bar 2.5) in controls and
// notices, 24 (bar 3) for navigation. An empty place shows the 24 enlarged to 40 (bar 5). LARGE lists the icons that
// have both.
// An icon is a list of named parts so that each can move on its own. A part is:
//   { id, d, paint: "stroke" | "fill" | "plate", pivot: [x, y], rule?, opacity?, only? }
// "plate" is drawn only in the solid drawing; `only: "rest"` marks a part the solid drawing leaves out, because the
// plate has it cut through instead. Everything else is the same in both, so the change can be animated.
// The drawings below are written with hard corners. At the end of this file every part goes through soft.mjs: a "stroke"
// becomes the shape it covers, which leaves only "fill" and "plate", and `line` keeps the line it was drawn with, for motion.

import { softLine, softShape } from "./soft.mjs";

export const STROKE = { 40: 5, 24: 3, 20: 2.5, 16: 2 };
export const PLATE_OPACITY = { Light: 1, Dark: 1 };
const SOFT = 6; // a corner is eased by a sixth of the bar, as in the brand mark

const n = (v) => +v.toFixed(2);
export const circle = (cx, cy, r) => `M${n(cx - r)} ${cy} A${r} ${r} 0 1 1 ${n(cx + r)} ${cy} A${r} ${r} 0 1 1 ${n(cx - r)} ${cy} Z`;
export const rr = (x, y, w, h, r) =>
  `M${n(x + r)} ${n(y)} H${n(x + w - r)} A${r} ${r} 0 0 1 ${n(x + w)} ${n(y + r)} V${n(y + h - r)} A${r} ${r} 0 0 1 ${n(x + w - r)} ${n(y + h)} H${n(x + r)} A${r} ${r} 0 0 1 ${n(x)} ${n(y + h - r)} V${n(y + r)} A${r} ${r} 0 0 1 ${n(x + r)} ${n(y)} Z`;

const S = (id, d, pivot) => ({ id, d, paint: "stroke", pivot });
const F = (id, d, pivot) => ({ id, d, paint: "fill", pivot });
const P = (id, d, pivot) => ({ id, d, paint: "plate", pivot, rule: "evenOdd" });
const atRest = (part) => ({ ...part, only: "rest" });
/** A bar or a cut: its corners are eased by a sixth of its thickness, as in the brand mark. */
const slab = (x, y, w, h) => rr(x, y, w, h, n(Math.min(w, h) / SOFT));
/** A square standing on its corner, `h` from its middle to a corner before the corners are eased. */
function gem(x, y, h, r) {
  const k = r * Math.SQRT1_2, at = (a, b) => `${n(a)} ${n(b)}`, turn = (a, b) => `A${r} ${r} 0 0 1 ${at(a, b)}`;
  return `M${at(x - k, y - h + k)} ${turn(x + k, y - h + k)} L${at(x + h - k, y - k)} ${turn(x + h - k, y + k)} L${at(x + k, y + h - k)} ${turn(x - k, y + h - k)} L${at(x - h + k, y + k)} ${turn(x - h + k, y - k)} Z`;
}
const poly = (...points) => "M" + points.map((p) => p.join(" ")).join(" L") + " Z";
const polar = (c, r, deg) => [n(c + r * Math.cos((deg * Math.PI) / 180)), n(c + r * Math.sin((deg * Math.PI) / 180))];
const arc = (c, r, from, to) => `M${polar(c, r, from).join(" ")} A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${polar(c, r, to).join(" ")}`;

// ---- lids and slash of the eye, shared by eye and eye-off so the pair keeps one point structure ----
export const EYE = {
  20: { lids: [[[2.25, 10], [4, 6.5], [6.75, 4.75], [10, 4.75]], [[10, 4.75], [13.25, 4.75], [16, 6.5], [17.75, 10]], [[17.75, 10], [16, 13.5], [13.25, 15.25], [10, 15.25]], [[10, 15.25], [6.75, 15.25], [4, 13.5], [2.25, 10]]], pupil: [10, 10, 2.5], slash: [3, 3, 17, 17], gap: 3.35 },
  16: { lids: [[[1.75, 8], [3, 5.25], [5.25, 3.75], [8, 3.75]], [[8, 3.75], [10.75, 3.75], [13, 5.25], [14.25, 8]], [[14.25, 8], [13, 10.75], [10.75, 12.25], [8, 12.25]], [[8, 12.25], [5.25, 12.25], [3, 10.75], [1.75, 8]]], pupil: [8, 8, 2], slash: [2.25, 2.25, 13.75, 13.75], gap: 2.65 },
};
const cubic = (c) => `C${c[1].join(" ")} ${c[2].join(" ")} ${c[3].join(" ")}`;
export const lidsPath = (s) => `M${EYE[s].lids[0][0].join(" ")} ${EYE[s].lids.map(cubic).join(" ")} Z`;

// The struck eye touches the slash once on each side: at the upper end the lid above the slash runs into it and the one
// below stands clear, at the lower end the other way round. So it is one piece, and the same upside down.
// The SVG does this with a mask (lids keep their points, so they can morph); the design file has no mask here, so it takes
// the same cut as split curves.
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
function split(c, t) {
  const a = lerp(c[0], c[1], t), b = lerp(c[1], c[2], t), d = lerp(c[2], c[3], t), e = lerp(a, b, t), f = lerp(b, d, t), g = lerp(e, f, t);
  return [[c[0], a, e, g], [g, f, d, c[3]]];
}
const slice = (c, t0, t1) => { const head = t1 < 1 ? split(c, t1)[0] : c; return t0 > 0 ? split(head, t0 / t1)[1] : head; };
function cutCurves(curves, keep) {
  const paths = []; // each is one unbroken stretch of the lids
  let pen = false;
  for (const c of curves) {
    const runs = [];
    let start = null;
    for (let i = 0; i <= 200; i++) {
      const t = i / 200, p = slice(c, 0, Math.max(t, 0.0001))[3], ok = keep(p);
      if (ok && start === null) start = t;
      if (!ok && start !== null) { runs.push([start, t - 0.005]); start = null; }
    }
    if (start !== null) runs.push([start, 1]);
    for (const [a, b] of runs) {
      if (b - a < 0.02) continue;
      const s = slice(c, a, b).map((p) => p.map(n));
      if (pen && a === 0) paths[paths.length - 1] += ` ${cubic(s)}`;
      else paths.push(`M${s[0].join(" ")} ${cubic(s)}`);
      pen = b === 1;
    }
    if (!runs.length || runs.at(-1)[1] < 1) pen = false;
  }
  const [x, y] = curves[0][0]; // the lids start at a corner: join the last stretch to the first there, or it shows a notch
  if (pen && paths.length > 1 && paths[0].startsWith(`M${x} ${y} `)) paths[0] = paths.pop() + paths[0].slice(`M${x} ${y}`.length);
  return paths.join(" ");
}
const fromSlash = (s) => ([x, y]) => { // the slash runs on x = y; `side` is how far the point lies on the side that has the gap at its end of the slash
  const side = ((x - y) / Math.SQRT2) * (x + y < s ? -1 : 1);
  return side < 0.02 || side > EYE[s].gap;
};

// ---- sun, Auto and moon: one disc, one bite, ten rays, so each can turn into the others ----
// The rays are the only thin and round pieces in the set: square ones read as too chunky. Each is one solid shape: round
// at its outer end, slightly wider at its inner end, which is cut along the circle of the sun and has softened corners, so
// that on Auto the eye completes the sun that is not drawn. Auto is the moon inside those rays, off center toward the
// lower left, with the six rays of its open side.
// `rays` is their reach from the middle; `ray` their width inside, their width outside and the radius of the soft corners;
// `tip` rounds the two tips of the moon.
export const THEME = {
  20: { c: 10, disc: 4, rays: [5.2, 8.95], ray: [2.1, 1.575, 0.3], moon: 8, bite: [14.75, 5.25, 6.5], tip: 0.3, auto: { c: [9, 11], disc: 5.25, rays: [6.4, 9.65] } },
  16: { c: 8, disc: 3.2, rays: [4.2, 7.1], ray: [1.68, 1.26, 0.24], moon: 6.5, bite: [12, 4, 5.25], tip: 0.24, auto: { c: [7.2, 8.8], disc: 4.2, rays: [5.15, 7.7] } },
  24: { c: 12, disc: 4.8, rays: [6.25, 10.7], ray: [2.52, 1.89, 0.36], moon: 9.6, bite: [17.7, 6.3, 7.8], tip: 0.36, auto: { c: [10.8, 13.2], disc: 6.3, rays: [7.7, 11.6] } },
};
/** Ten rays, 36 degrees apart. Auto keeps the six it lists, each turned 9 degrees on from its place in the sun. */
export const RAY = { count: 10, step: 36, auto: [6, 7, 8, 9, 0, 1], turn: 9 };
function ray(i, [cx, cy], [a, b], [inner, outer, soft], turn = 0) {
  const g = ((i * RAY.step + turn) * Math.PI) / 180, at = ([x, y]) => `${+(cx + x * Math.cos(g) - y * Math.sin(g)).toFixed(3)} ${+(cy + x * Math.sin(g) + y * Math.cos(g)).toFixed(3)}`;
  // drawn pointing right, from the middle: the side runs from the corner of the inner end and touches the round tip
  const tip = outer / 2, end = b - tip, corner = [Math.sqrt(a * a - (inner * inner) / 4), inner / 2], [vx, vy] = [end - corner[0], -corner[1]];
  const slope = Math.atan2(vy, vx) + Math.asin(tip / Math.hypot(vx, vy)), u = [Math.cos(slope), Math.sin(slope)], out = [-u[1], u[0]];
  // the soft corner is a circle that touches the side from within and the sun's circle from outside
  const h = corner[0] * out[0] + corner[1] * out[1] - soft, q = Math.sqrt((a + soft) ** 2 - h * h), mid = [q * u[0] + h * out[0], q * u[1] + h * out[1]];
  const foot = mid.map((v) => (v * a) / (a + soft)), side = [mid[0] + soft * out[0], mid[1] + soft * out[1]], top = [end + tip * out[0], tip * out[1]];
  const other = ([x, y]) => [x, -y], r = +tip.toFixed(3);
  return F("ray-" + i, `M${at(foot)} A${a} ${a} 0 0 0 ${at(other(foot))} A${soft} ${soft} 0 0 1 ${at(other(side))} L${at(other(top))} A${r} ${r} 0 0 1 ${at(top)} L${at(side)} A${soft} ${soft} 0 0 1 ${at(foot)} Z`, [cx, cy]);
}
/** The moon: a disc (c, R) with a round bite (b, r) out of it. Each of its two tips is an arc of radius f that touches both circles from inside. */
function moon([cx, cy], R, [bx, by], r, f) {
  const n3 = (v) => +v.toFixed(3), d = Math.hypot(bx - cx, by - cy), p = R - f, q = r + f, x = (p * p - q * q + d * d) / (2 * d), y = Math.sqrt(p * p - x * x), e = [(bx - cx) / d, (by - cy) / d];
  const tip = (side) => { const m = [cx + x * e[0] - side * y * e[1], cy + x * e[1] + side * y * e[0]], to = (o, k) => `${n3(o[0] + (m[0] - o[0]) * k)} ${n3(o[1] + (m[1] - o[1]) * k)}`; return { out: to([cx, cy], R / p), bite: to([bx, by], r / q) }; };
  const right = tip(1), up = tip(-1);
  // from the right-hand tip the long way round the disc, over the upper tip, and back along the bite
  return `M${right.out} A${R} ${R} 0 1 1 ${up.out} A${f} ${f} 0 0 1 ${up.bite} A${n3(r)} ${n3(r)} 0 0 0 ${right.bite} A${f} ${f} 0 0 1 ${right.out} Z`;
}
const sun = (s) => { const { c, disc, rays, ray: w } = THEME[s]; return [F("disc", circle(c, c, disc), [c, c]), ...Array.from({ length: RAY.count }, (_, i) => ray(i, [c, c], rays, w))]; };
const auto = (s) => {
  const { ray: w, tip, auto: { c: [cx, cy], disc: R, rays } } = THEME[s], off = 0.76 * R * Math.SQRT1_2; // the bite opens to the upper right
  return [F("disc", moon([cx, cy], R, [cx + off, cy - off], 0.82 * R, tip), [cx, cy]), ...RAY.auto.map((i) => ray(i, [cx, cy], rays, w, RAY.turn))];
};
const dark = (s) => { const { c, moon: R, bite: [bx, by, r], tip } = THEME[s]; return [F("disc", moon([c, c], R, [bx, by], r, tip), [c, c])]; };

const chevron = (pts) => [S("chevron", pts[0], pts[1])];
const master = (s20, s16, s24) => ({ 20: s20, 16: s16, ...(s24 ? { 24: s24 } : {}) });

// ---- the five places, and what each is made of at one size ----
const portfolio = (bar, axis, drawn, foot) => {
  // Where the soft tip of a square end reaches: a circle that touches the end and the side of the line. The area drops
  // straight down from there. On the left it leaves the upper side of the line, on the right the end itself, so its own soft
  // corner is the same circle.
  const tip = ([p, q], at, side) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]), [ux, uy] = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], back = (bar / SOFT) * (Math.abs(ux) + Math.abs(uy) - 1);
    return [at[0] - (side * bar * uy) / 2 - side * back, at[1] + (side * bar * ux) / 2 + back * (side > 0 ? ux / uy : uy / ux)];
  };
  const ends = (t) => [tip(t, t[0], -1), tip(t.slice(-2), t.at(-1), 1)];
  // beside the upright axis stands the same space as above the level one, and the last tip stops where that axis does;
  // spreading the points tilts the ends a little, so it is done until both tips stand where they belong
  const at = axis.match(/[\d.]+/g).map(Number), space = at.at(-2) - bar / 2 - foot, from = at[0] + bar / 2 + space, to = at.at(-1);
  let trend = drawn;
  for (let i = 0; i < 6; i++) { const [[l], [r]] = ends(trend); trend = trend.map(([x, y]) => [from + ((x - l) * (to - from)) / (r - l), y]); }
  trend = trend.map((p) => p.map((v) => +v.toFixed(3)));
  const line = "M" + trend.map((p) => p.join(" ")).join(" L"), a = trend[0], [l, r] = ends(trend).map(([, y]) => +y.toFixed(3));
  return [P("area", poly([from, l], [from + bar, n(l + (bar * (trend[1][1] - a[1])) / (trend[1][0] - a[0]))], ...trend.slice(1), [to, r], [to, foot], [from, foot]), [a[0], foot]), S("axis", axis, [at[0], foot]), S("trend", line, [a[0], foot])];
};
// a sheet torn along its foot: the outer edge, the inner edge one bar in, and two written lines
function receipt(bar, [x0, x1, top, foot, tooth, r], marks, holes) {
  const c = (x0 + x1) / 2, q = (x1 - x0) / 4, k = tooth / q, up = bar * Math.hypot(1, k), i0 = x0 + bar, i1 = x1 - bar, ri = Math.max(r - bar, 0.5);
  const outer = `M${x0 + r} ${top} H${x1 - r} A${r} ${r} 0 0 1 ${x1} ${top + r} V${foot} L${x1 - q} ${foot - tooth} L${c} ${foot} L${x0 + q} ${foot - tooth} L${x0} ${foot} V${top + r} A${r} ${r} 0 0 1 ${x0 + r} ${top} Z`;
  // the plate covers the whole sheet, edge included: two fills that only touch show a hairline in Safari
  const inner = `M${i0 + ri} ${top + bar} H${i1 - ri} A${ri} ${ri} 0 0 1 ${i1} ${top + bar + ri} V${n(foot - k * bar - up)} L${x1 - q} ${n(foot - tooth - up)} L${c} ${n(foot - up)} L${x0 + q} ${n(foot - tooth - up)} L${i0} ${n(foot - k * bar - up)} V${top + bar + ri} A${ri} ${ri} 0 0 1 ${i0 + ri} ${top + bar} Z`;
  return [
    P("plate", [outer, ...holes.map((h) => slab(...h))].join(" "), [c, c]), { ...F("paper", `${outer} ${inner}`, [c, top]), rule: "evenOdd" },
    ...marks.map((m, i) => atRest(F("line-" + (i + 1), slab(...m), [m[0], m[1] + m[3] / 2]))),
  ];
}
// rows: [y centers], [node x, row x, right end], bar, thickness when solid, node width when solid
// Every line part has a solid twin with the same corners in the same order, so a row can thicken in place. Both grow from
// the edge they share.
const log = (ys, [x0, x1, x2], bar, thick, node) => ys.flatMap((y, i) => {
  const k = i + 1, at = [[x0, y], [x1, y]], gap = x0 + node + bar / 2;
  return [
    P("node-solid-" + k, slab(x0, y - thick / 2, node, thick), at[0]), P("row-solid-" + k, slab(gap, y - thick / 2, x2 - gap, thick), at[1]),
    atRest(F("node-" + k, slab(x0, y - bar / 2, bar, bar), at[0])), atRest(F("row-" + k, slab(x1, y - bar / 2, x2 - x1, bar), at[1])),
  ];
});
// a page with its corner cut: its outline drawn `e` further out, and the line of it
function sheetOf(bar, [x0, x1, y0, y1, r, fold]) {
  const h = bar / 2, o = r + h, k = n(h * (Math.SQRT2 - 1)); // the outer edge of the drawn outline, corner by corner
  const sheet = (e, q, cut) => `M${n(x1 - cut)} ${y0 - e} H${x0 + r} A${q} ${q} 0 0 0 ${x0 - e} ${y0 + r} V${y1 - r} A${q} ${q} 0 0 0 ${x0 + r} ${y1 + e} H${x1 - r} A${q} ${q} 0 0 0 ${x1 + e} ${y1 - r} V${n(y0 + cut)} Z`;
  return { plate: sheet(h, o, fold - k), line: sheet(0, r, fold) };
}
// a page with a plus on it: something you bring in. Solid, the plus is cut out of the page.
function page(bar, place, [cx, cy, arm]) {
  const h = bar / 2, { plate, line } = sheetOf(bar, place);
  const cut = `M${cx - h} ${cy - arm} H${cx + h} V${cy - h} H${cx + arm} V${cy + h} H${cx + h} V${cy + arm} H${cx - h} V${cy + h} H${cx - arm} V${cy - h} H${cx - h} Z`;
  return [P("plate", `${plate} ${cut}`, [cx, cy]), S("page", line, [cx, cy]), atRest(S("plus", `M${cx} ${cy - arm} V${cy + arm} M${cx - arm} ${cy} H${cx + arm}`, [cx, cy]))];
}
// a page with three bars on it: what a month came to. Solid, the bars are cut out of the page, a little wider. Bars: [left, top]
function report(bar, place, bars, [width, foot], grown) {
  const { plate, line } = sheetOf(bar, place), c = [(place[0] + place[1]) / 2, (place[2] + place[3]) / 2];
  const holes = bars.map(([x, top]) => slab(x - grown / 2, top - grown / 2, width + grown, foot - top + grown));
  return [
    P("plate", [plate, ...holes].join(" "), c), S("page", line, c),
    ...bars.map(([x, top], i) => atRest(F("bar-" + (i + 1), slab(x, top, width, foot - top), [x + width / 2, foot]))),
  ];
}
// two halves of a link and the bar that joins them, drawn level and turned 45 degrees
function link(c, far, r, open, half, bar, clear) {
  const turn = (d) => d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => { const [u, v] = [x - c, y - c]; return `${n(c + (u + v) * Math.SQRT1_2)} ${n(c + (v - u) * Math.SQRT1_2)}`; });
  const side = (s) => { const X = (x) => c + s * x, sweep = s < 0 ? 0 : 1; return `M${X(open)},${c - r} L${X(far - r)},${c - r} A${r} ${r} 0 0 ${sweep} ${X(far - r)},${c + r} L${X(open)},${c + r}`; };
  const w = half + clear, h = bar / 2 + clear, cut = (s) => `M${c + s * open},${c - h} L${c + s * w},${c - h} L${c + s * w},${c + h} L${c + s * open},${c + h} Z`;
  return [P("plate", turn(`${side(-1)} Z ${cut(-1)} ${side(1)} Z ${cut(1)}`), [c, c]), S("link-a", turn(side(1)), [c, c]), S("link-b", turn(side(-1)), [c, c]), S("bar", turn(`M${c - half},${c} L${c + half},${c}`), [c, c])];
}

export const ICONS = {
  // ---- navigation: a line drawing, struck solid where you are ----
  portfolio: master(
    portfolio(2.5, "M2.75 1.5 V15.25 A2 2 0 0 0 4.75 17.25 H18.5", [[7, 12.5], [10.75, 8.25], [13.5, 11], [17.75, 5.75]], 14.75),
    portfolio(2, "M2 1 V12.5 A1.5 1.5 0 0 0 3.5 14 H15", [[5.5, 9.75], [8.5, 6.5], [10.75, 8.75], [14.25, 4.5]], 12),
    portfolio(3, "M3.5 2 V18 A2.5 2.5 0 0 0 6 20.5 H22", [[8.5, 14.75], [13, 9.75], [16.25, 13], [21.25, 7]], 17.5),
  ),
  expenses: master(
    receipt(2.5, [3, 17, 1.5, 18.5, 2.5, 2.5], [[7, 6, 6, 1.75], [7, 9.5, 3.5, 1.75]], [[6.5, 5.75, 7, 2], [6.5, 9.5, 4, 2]]),
    receipt(2, [2, 14, 1, 15, 2, 2], [[5.5, 4.5, 5, 1.5], [5.5, 7.5, 3, 1.5]], [[5, 4.5, 6, 1.75], [5, 7.75, 3.5, 1.75]]),
    receipt(3, [3.5, 20.5, 2, 22, 3, 3], [[8.5, 7, 7, 2], [8.5, 11, 4, 2]], [[7.75, 6.75, 8.5, 2.5], [7.75, 11.25, 4.75, 2.5]]),
  ),
  reports: master(
    report(2.5, [3.75, 16.25, 2.75, 17.25, 2, 5], [[6.5, 11.5], [9.25, 8.5], [12, 10]], [1.5, 14.5], 0.25),
    report(2, [3, 13, 2, 14, 1.5, 4], [[5, 9.25], [7.25, 6.75], [9.5, 8]], [1.25, 11.75], 0.25),
    report(3, [5, 19, 3.5, 20.5, 2.5, 5.5], [[7.75, 13.5], [11, 9.75], [14.25, 11.75]], [2, 17.25], 0.5),
  ),
  activity: master(log([3.75, 10, 16.25], [1.5, 7, 18.5], 2.5, 4.5, 4.5), log([3, 8, 13], [1, 5.5, 15], 2, 4, 4), log([4.5, 12, 19.5], [2, 8.5, 22], 3, 5, 5)),
  import: master(
    page(2.5, [3.75, 16.25, 2.75, 17.25, 2, 5], [10, 10.75, 3.25]),
    page(2, [3, 13, 2, 14, 1.5, 4], [8, 8.5, 2.75]),
    page(3, [5, 19, 3.5, 20.5, 2.5, 5.5], [12, 13, 4]),
  ),
  connection: master(link(10, 8.25, 4, 1, 3.25, 2.5, 1), link(8, 6.75, 3.25, 0.75, 2.5, 2, 0.75), link(12, 9.75, 4.75, 1, 3.75, 3, 1.25)),

  // ---- toolbar ----
  sidebar: master(
    [S("outline", rr(2.75, 2.75, 14.5, 14.5, 2), [10, 10]), F("column", "M4.75 2.5 H6.5 V17.5 H4.75 A2 2 0 0 1 2.75 15.5 V4.5 A2 2 0 0 1 4.75 2.5 Z", [2.75, 10]), S("chevron", "M13.6 6.15 L9.75 10 L13.6 13.85", [11.75, 10])],
    [S("outline", rr(2, 2, 12, 12, 1.5), [8, 8]), F("column", "M3.5 2 H5 V14 H3.5 A1.5 1.5 0 0 1 2 12.5 V3.5 A1.5 1.5 0 0 1 3.5 2 Z", [2, 8]), S("chevron", "M11 4.75 L7.75 8 L11 11.25", [9.5, 8])],
  ),
  "sidebar-closed": master(
    [S("outline", rr(2.75, 2.75, 14.5, 14.5, 2), [10, 10]), F("column", "M4.75 2.5 H5.25 V17.5 H4.75 A2 2 0 0 1 2.75 15.5 V4.5 A2 2 0 0 1 4.75 2.5 Z", [2.75, 10]), S("chevron", "M8.1 6.15 L11.95 10 L8.1 13.85", [10, 10])],
    [S("outline", rr(2, 2, 12, 12, 1.5), [8, 8]), F("column", "M3.5 2 H4 V14 H3.5 A1.5 1.5 0 0 1 2 12.5 V3.5 A1.5 1.5 0 0 1 3.5 2 Z", [2, 8]), S("chevron", "M6.5 4.75 L9.75 8 L6.5 11.25", [8, 8])],
  ),
  refresh: master(
    [S("arc-top", arc(10, 6.75, 190, 325), [10, 10]), F("head-top", poly([18, 1.75], [18, 8.5], [11.25, 8.5]), [15.75, 6.25]), S("arc-bottom", arc(10, 6.75, 10, 145), [10, 10]), F("head-bottom", poly([2, 18.25], [2, 11.5], [8.75, 11.5]), [4.25, 13.75])],
    [S("arc-top", arc(8, 5.5, 190, 325), [8, 8]), F("head-top", poly([14.5, 1.25], [14.5, 6.75], [9, 6.75]), [12.75, 5]), S("arc-bottom", arc(8, 5.5, 10, 145), [8, 8]), F("head-bottom", poly([1.5, 14.75], [1.5, 9.25], [7, 9.25]), [3.25, 11])],
  ),
  reset: master(
    [S("arc", arc(10, 7, -140, 170), [10, 10]), F("head", poly([1.75, 1.75], [1.75, 8.5], [8.5, 8.5]), [4, 6.25])],
    [S("arc", arc(8, 5.75, -140, 170), [8, 8]), F("head", poly([1.25, 1.25], [1.25, 6.75], [6.75, 6.75]), [3, 5])],
  ),
  eye: master(
    [S("lids", lidsPath(20), [10, 10]), F("pupil", circle(...EYE[20].pupil), [10, 10])],
    [S("lids", lidsPath(16), [8, 8]), F("pupil", circle(...EYE[16].pupil), [8, 8])],
  ),
  "eye-off": master(
    [S("lids", cutCurves(EYE[20].lids, fromSlash(20)), [10, 10]), S("slash", "M3 3 L17 17", [3, 3])],
    [S("lids", cutCurves(EYE[16].lids, fromSlash(16)), [8, 8]), S("slash", "M2.25 2.25 L13.75 13.75", [2.25, 2.25])],
  ),
  sun: master(sun(20), sun(16), sun(24)),
  "theme-auto": master(auto(20), auto(16), auto(24)), // beside the word Auto, and alone where the header has no room for the word
  moon: master(dark(20), dark(16), dark(24)),
  back: master(chevron(["M12.75 4 L6.75 10 L12.75 16", [10, 10]]), chevron(["M10.25 3.25 L5.5 8 L10.25 12.75", [8, 8]])),
  chevron: master(chevron(["M7.25 4 L13.25 10 L7.25 16", [10, 10]]), chevron(["M5.75 3.25 L10.5 8 L5.75 12.75", [8, 8]])),
  "chevron-down": master(chevron(["M4 7.25 L10 13.25 L16 7.25", [10, 10]]), chevron(["M3.25 5.75 L8 10.5 L12.75 5.75", [8, 8]])),
  "chevron-up": master(chevron(["M4 12.75 L10 6.75 L16 12.75", [10, 10]]), chevron(["M3.25 10.25 L8 5.5 L12.75 10.25", [8, 8]])),
  close: master(
    [S("stroke-a", "M4 4 L16 16", [10, 10]), S("stroke-b", "M16 4 L4 16", [10, 10])],
    [S("stroke-a", "M3.25 3.25 L12.75 12.75", [8, 8]), S("stroke-b", "M12.75 3.25 L3.25 12.75", [8, 8])],
  ),
  check: master([S("tick", "M2.75 10 L7.75 15 L17.25 4.75", [7.75, 15])], [S("tick", "M2.25 8 L6.25 12 L13.75 3.75", [6.25, 12])]),
  // the back sheet turns its last two corners before it stops, so the eye closes it behind the front one
  copy: master(
    [S("sheet-front", rr(7.75, 7.75, 9.5, 9.5, 1.75), [12.5, 12.5]), S("sheet-back", "M5.25 12.5 H4.75 A2 2 0 0 1 2.75 10.5 V4.75 A2 2 0 0 1 4.75 2.75 H10.5 A2 2 0 0 1 12.5 4.75 V5.25", [7.625, 7.625])],
    [S("sheet-front", rr(6, 6, 8, 8, 1.25), [10, 10]), S("sheet-back", "M4 10 H3.5 A1.5 1.5 0 0 1 2 8.5 V3.5 A1.5 1.5 0 0 1 3.5 2 H8.5 A1.5 1.5 0 0 1 10 3.5 V4", [6, 6])],
  ),
  history: master(
    [S("face", circle(10, 10, 7.25), [10, 10]), S("hands", "M10 5.5 V10 L13 12.5", [10, 10])],
    [S("face", circle(8, 8, 6), [8, 8]), S("hands", "M8 4.5 V8 L10.25 10", [8, 8])],
  ),
  alert: (() => {
    const oct = (c, r) => poly(...Array.from({ length: 8 }, (_, i) => polar(c, r / Math.cos(Math.PI / 8), 22.5 + i * 45)));
    return master(
      [S("shield", oct(10, 7.25), [10, 10]), S("bar", "M10 5.75 V10.5", [10, 5.75]), F("dot", slab(8.75, 12, 2.5, 2.25), [10, 13.25])],
      [S("shield", oct(8, 6), [8, 8]), S("bar", "M8 4.5 V8.5", [8, 4.5]), F("dot", slab(7, 9.75, 2, 1.75), [8, 10.75])],
    );
  })(),
};

// ---- notices: solid, because they state something; the mark is cut out of the body so one color is enough ----
/** The outline of a bent bar, for cutting a tick out of a body. */
function bent([a, b, c], w) {
  const unit = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; };
  const u = unit(a, b), v = unit(b, c), h = w / 2, off = (p, d, s) => [n(p[0] - d[1] * h * s), n(p[1] + d[0] * h * s)];
  const mid = (s) => { const m = [-(u[1] + v[1]), u[0] + v[0]], l = Math.hypot(...m), k = h / ((-u[1] * m[0] + u[0] * m[1]) / l); return [n(b[0] + (m[0] / l) * k * s), n(b[1] + (m[1] / l) * k * s)]; };
  return poly(off(a, u, 1), mid(1), off(c, v, 1), off(c, v, -1), mid(-1), off(a, u, -1));
}
const solid = (...sizes) => master(...sizes.map(([c, ...paths]) => [{ ...F("body", paths.join(" "), [c, c]), rule: "evenOdd" }]));
const octagon = (c, r) => { const q = r * 0.13, p = Array.from({ length: 8 }, (_, i) => polar(c, r / Math.cos(Math.PI / 8), 22.5 + i * 45)); // corners eased
  return p.map((at, i) => { const [a, b] = [p[(i + 7) % 8], p[(i + 1) % 8]].map((o) => { const l = Math.hypot(o[0] - at[0], o[1] - at[1]); return [n(at[0] + ((o[0] - at[0]) / l) * q), n(at[1] + ((o[1] - at[1]) / l) * q)]; }); return `${i ? "L" : "M"}${a.join(" ")} Q${at.join(" ")} ${b.join(" ")}`; }).join(" ") + " Z"; };
const query = (c, y, R, r, stem, foot) => { const h = stem / 2, meet = n(y + Math.sqrt(R * R - h * h)); // a hook of one thickness, then its stem
  return `M${c - R} ${y} A${R} ${R} 0 1 1 ${n(c + h)} ${meet} V${foot} H${n(c - h)} V${n(y + r)} H${c} A${r} ${r} 0 1 0 ${c - r} ${y} Z`; };
Object.assign(ICONS, {
  "notice-info": solid([10, circle(10, 10, 8.5), slab(8.75, 4.75, 2.5, 2.5), slab(8.75, 8.75, 2.5, 6.5)], [8, circle(8, 8, 7), slab(7, 3.75, 2, 2), slab(7, 7, 2, 5.25)]),
  "notice-success": solid([10, circle(10, 10, 8.5), bent([[5.75, 10], [8.75, 13], [14.25, 7.25]], 2.5)], [8, circle(8, 8, 7), bent([[4.5, 8], [7, 10.5], [11.5, 5.75]], 2)]),
  "notice-warning": solid(
    [10, "M8.1 2.6 A2.2 2.2 0 0 1 11.9 2.6 L18.75 14.7 A2.2 2.2 0 0 1 16.85 18 H3.15 A2.2 2.2 0 0 1 1.25 14.7 Z", slab(8.75, 6.25, 2.5, 5.25), slab(8.75, 13, 2.5, 2.5)],
    [8, "M6.45 2 A1.8 1.8 0 0 1 9.55 2 L15.15 11.8 A1.8 1.8 0 0 1 13.6 14.5 H2.4 A1.8 1.8 0 0 1 0.85 11.8 Z", slab(7, 5, 2, 4), slab(7, 10.25, 2, 2)]),
  "notice-error": solid([10, octagon(10, 8.5), slab(8.75, 4.75, 2.5, 6.25), slab(8.75, 12.75, 2.5, 2.5)], [8, octagon(8, 7), slab(7, 3.75, 2, 5), slab(7, 10.25, 2, 2)]),
  // an outcome nobody can answer for yet: a question mark cut out of the same round body as information
  "notice-unknown": solid([10, circle(10, 10, 8.5), query(10, 7.75, 3.75, 1.65, 2.1, 12), slab(8.95, 13.35, 2.1, 2.1)], [8, circle(8, 8, 7), query(8, 6.1, 3.1, 1.35, 1.75, 9.6), slab(7.12, 10.6, 1.75, 1.75)]),
  // a solid head, and one day standing clear on the page
  calendar: master(
    [S("outline", rr(2.75, 4.25, 14.5, 13, 2), [10, 10.75]), F("rule", slab(2.75, 4.25, 14.5, 4), [10, 6.25]), S("rings", "M6.25 1.5 V5 M13.75 1.5 V5", [10, 4.25]), F("day", slab(10.5, 10.5, 3.5, 3.5), [12.25, 12.25])],
    [S("outline", rr(2, 3.5, 12, 10.5, 1.5), [8, 8.75]), F("rule", slab(2, 3.5, 12, 3), [8, 5]), S("rings", "M5 1 V4 M11 1 V4", [8, 3.5]), F("day", slab(8.5, 8.5, 2.5, 2.5), [9.75, 9.75])],
    [S("outline", rr(3.5, 5.5, 17, 15, 2.5), [12, 13]), F("rule", slab(3.5, 5.5, 17, 4.5), [12, 7.5]), S("rings", "M7.5 2 V6 M16.5 2 V6", [12, 5]), F("day", slab(12.5, 12.5, 4, 4), [14.5, 14.5])],
  ),
  busy: master(
    [{ ...S("track", circle(10, 10, 7.25), [10, 10]), opacity: 0.3 }, S("arc", arc(10, 7.25, -90, 0), [10, 10])],
    [{ ...S("track", circle(8, 8, 6), [8, 8]), opacity: 0.3 }, S("arc", arc(8, 6, -90, 0), [8, 8])],
  ),
  // ---- added: in the app without a drawing here, and what the empty places need ----
  search: master(
    [S("lens", circle(8.25, 8.25, 5.5), [8.25, 8.25]), S("handle", "M12.1 12.1 L18 18", [12.1, 12.1])],
    [S("lens", circle(6.5, 6.5, 4.5), [6.5, 6.5]), S("handle", "M9.7 9.7 L14.5 14.5", [9.7, 9.7])],
    [S("lens", circle(9.75, 9.75, 6.5), [9.75, 9.75]), S("handle", "M14.35 14.35 L21.5 21.5", [14.35, 14.35])],
  ),
  // a value somebody put there: the diamond of the checkpoint mark, set on a level line. The axis is the portfolio's own,
  // and the line has the four points of its trend, so the trend can pull level and the diamond land on it.
  checkpoint: master(
    [S("axis", "M2.75 1.5 V15.25 A2 2 0 0 0 4.75 17.25 H18.5", [2.75, 17.25]), S("value-line", "M5.75 8 L10.5 8 L13.5 8 L18.5 8", [12.25, 8]), F("diamond", gem(12.25, 8, 5.25, 0.75), [12.25, 8])],
    [S("axis", "M2 1 V12.5 A1.5 1.5 0 0 0 3.5 14 H15", [2, 14]), S("value-line", "M4.5 6.5 L8.25 6.5 L10.75 6.5 L15 6.5", [9.75, 6.5]), F("diamond", gem(9.75, 6.5, 4.25, 0.6), [9.75, 6.5])],
    [S("axis", "M3.5 2 V18 A2.5 2.5 0 0 0 6 20.5 H22", [3.5, 20.5]), S("value-line", "M7 9.5 L12.75 9.5 L16.25 9.5 L22 9.5", [14.5, 9.5]), F("diamond", gem(14.5, 9.5, 6.25, 0.9), [14.5, 9.5])],
  ),
});

// ---- status marks: 8px, shape as well as color (the words beside them still carry the meaning) ----
/** A round hole: the circle drawn the other way round, so it is cut out whatever the fill rule. */
const hole = (c, r) => `M${c - r} ${c} A${r} ${r} 0 1 0 ${c + r} ${c} A${r} ${r} 0 1 0 ${c - r} ${c} Z`;
export const MARKS = {
  "status-done": { color: "color/gain", d: bent([[0.75, 4], [3.1, 6.35], [7.4, 1.6]], 2) },
  "status-review": { color: "color/warning", d: "M3.13 0.75 A1 1 0 0 1 4.87 0.75 L7.87 6 A1 1 0 0 1 7 7.5 H1 A1 1 0 0 1 0.13 6 Z" },
  "status-open": { color: "color/muted", d: circle(4, 4, 3), hollow: 2 },
  "status-new": { color: "color/accent", d: circle(4, 4, 4) },
  "status-idle": { color: "color/muted", d: circle(4, 4, 2) }, // a list's bullet; never a bar, which reads as a minus beside an amount
  checkpoint: { color: "color/checkpoint", d: "M3.29 0.71 A1 1 0 0 1 4.71 0.71 L7.29 3.29 A1 1 0 0 1 7.29 4.71 L4.71 7.29 A1 1 0 0 1 3.29 7.29 L0.71 4.71 A1 1 0 0 1 0.71 3.29 Z" },
};

// ---- the finish: no hard corner is left, in any icon ----
const finish = (bar) => ({ paint, d, ...part }) =>
  paint === "stroke" ? { ...part, paint: "fill", d: softLine(d, bar, bar / SOFT), line: { d, width: bar } } : { ...part, paint, d: softShape(d, bar / SOFT) };
for (const art of Object.values(ICONS)) for (const size of Object.keys(art)) art[size] = art[size].map(finish(STROKE[size]));
for (const mark of Object.values(MARKS)) mark.d = softShape(mark.d, STROKE[16] / SOFT);

// ---- the enlarged drawing for empty places ----
const enlarge = (d, k) => d.replace(/([A-Z])([^A-Z]*)/g, (_, c, rest) => c + (rest.match(/-?\d*\.?\d+/g) ?? []).map((v, i) => (c === "A" && [2, 3, 4].includes(i % 7) ? v : n(v * k))).join(" ") + " ").trim();
for (const art of Object.values(ICONS)) if (art[24]) art[40] = art[24].map((p) => ({ ...p, d: enlarge(p.d, 40 / 24), ...(p.line && { line: { d: enlarge(p.line.d, 40 / 24), width: STROKE[40] } }), pivot: p.pivot.map((v) => n((v * 40) / 24)) }));

export const NAV = ["portfolio", "reports", "expenses", "activity", "import", "connection"];
export const LARGE = Object.keys(ICONS).filter((name) => ICONS[name][24]);
export const sizeKey = (px) => (px <= 16 ? 16 : px < 24 ? 20 : px < 40 ? 24 : 40);
/** Whether a part belongs to the drawing: the line one, or the solid one when `selected`. */
export const shown = (part, selected) => (selected ? part.only !== "rest" : part.paint !== "plate");

/** One icon as standalone SVG markup, in currentColor. `selected` gives the solid drawing. */
export function svg(name, size = 20, { selected = false, plate = PLATE_OPACITY.Light, px = size } = {}) {
  const key = ICONS[name][sizeKey(size)] ? sizeKey(size) : 20;
  const body = ICONS[name][key].filter((p) => shown(p, selected)).map((p) => {
    const common = `data-part="${p.id}" d="${p.d}"`, rule = p.rule ? ' fill-rule="evenodd"' : "";
    if (p.paint === "plate") return `<path ${common} fill="currentColor"${rule}${plate < 1 ? ` opacity="${plate}"` : ""}/>`;
    return `<path ${common} fill="currentColor"${rule}${p.opacity ? ` opacity="${p.opacity}"` : ""}/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${key} ${key}">${body}</svg>`;
}
