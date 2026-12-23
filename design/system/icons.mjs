// The FolioDash icon set. Original drawings for this project; no third-party paths.
// Two masters per icon: 20 (stroke 1.75) and 16 (stroke 1.5), each drawn on its own grid, never scaled from the other.
// An icon is a list of named parts so that each can later move on its own. A part is:
//   { id, d, paint: "stroke" | "fill" | "plate", pivot: [x, y] }
// "plate" is the soft fill shown only in the selected state (same geometry at rest, at zero opacity).

export const STROKE = { 20: 1.75, 16: 1.5 };
export const PLATE_OPACITY = { Light: 0.28, Dark: 0.38 };

const n = (v) => +v.toFixed(2);
export const circle = (cx, cy, r) => `M${n(cx - r)} ${cy} A${r} ${r} 0 1 1 ${n(cx + r)} ${cy} A${r} ${r} 0 1 1 ${n(cx - r)} ${cy} Z`;
export const rr = (x, y, w, h, r) =>
  `M${n(x + r)} ${y} H${n(x + w - r)} A${r} ${r} 0 0 1 ${n(x + w)} ${n(y + r)} V${n(y + h - r)} A${r} ${r} 0 0 1 ${n(x + w - r)} ${n(y + h)} H${n(x + r)} A${r} ${r} 0 0 1 ${x} ${n(y + h - r)} V${n(y + r)} A${r} ${r} 0 0 1 ${n(x + r)} ${y} Z`;

const S = (id, d, pivot) => ({ id, d, paint: "stroke", pivot });
const F = (id, d, pivot) => ({ id, d, paint: "fill", pivot });
const P = (id, d, pivot) => ({ id, d, paint: "plate", pivot });

// ---- lids and slash of the eye, shared by eye and eye-off so the pair keeps one point structure ----
const EYE = {
  20: { lids: [[[2, 10], [3.8, 6.4], [6.6, 4.75], [10, 4.75]], [[10, 4.75], [13.4, 4.75], [16.2, 6.4], [18, 10]], [[18, 10], [16.2, 13.6], [13.4, 15.25], [10, 15.25]], [[10, 15.25], [6.6, 15.25], [3.8, 13.6], [2, 10]]], pupil: [10, 10, 2.6], slash: [3.5, 3.5, 16.5, 16.5], gap: 1.9 },
  16: { lids: [[[1.5, 8], [3, 5.1], [5.25, 3.75], [8, 3.75]], [[8, 3.75], [10.75, 3.75], [13, 5.1], [14.5, 8]], [[14.5, 8], [13, 10.9], [10.75, 12.25], [8, 12.25]], [[8, 12.25], [5.25, 12.25], [3, 10.9], [1.5, 8]]], pupil: [8, 8, 2.1], slash: [2.75, 2.75, 13.25, 13.25], gap: 1.6 },
};
const cubic = (c) => `C${c[1].join(" ")} ${c[2].join(" ")} ${c[3].join(" ")}`;
export const lidsPath = (s) => `M${EYE[s].lids[0][0].join(" ")} ${EYE[s].lids.map(cubic).join(" ")} Z`;

// The struck eye clears a channel beside the slash, on both sides. The SVG does this with a mask (lids keep their
// points, so they can morph); the design file has no mask here, so it takes the same cut as split curves.
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
function split(c, t) {
  const a = lerp(c[0], c[1], t), b = lerp(c[1], c[2], t), d = lerp(c[2], c[3], t), e = lerp(a, b, t), f = lerp(b, d, t), g = lerp(e, f, t);
  return [[c[0], a, e, g], [g, f, d, c[3]]];
}
const slice = (c, t0, t1) => { const head = t1 < 1 ? split(c, t1)[0] : c; return t0 > 0 ? split(head, t0 / t1)[1] : head; };
function cutCurves(curves, keep) {
  let out = "", pen = false;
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
      out += (pen && a === 0 ? "" : ` M${s[0].join(" ")}`) + ` ${cubic(s)}`;
      pen = b === 1;
    }
    if (!runs.length || runs.at(-1)[1] < 1) pen = false;
  }
  return out.trim();
}
const fromSlash = (s, side) => ([x, y]) => {
  const d = (x - y) / Math.SQRT2; // the slash runs on x = y
  return side === undefined ? Math.abs(d) > EYE[s].gap : side * d > EYE[s].gap;
};
// ---- sun and moon: one disc, one bite, eight rays (the app's theme morph keeps working) ----
export const THEME = { 20: { c: 10, disc: 3.5, rays: [5.75, 7.75], moon: 7, bite: [14.25, 5.75, 6] }, 16: { c: 8, disc: 2.75, rays: [4.5, 6.25], moon: 5.75, bite: [11.5, 4.5, 4.9] } };
const rays = (s) => Array.from({ length: 8 }, (_, i) => {
  const { c, rays: [a, b] } = THEME[s], t = (i * Math.PI) / 4, at = (r) => `${n(c + r * Math.cos(t))} ${n(c + r * Math.sin(t))}`;
  return S("ray-" + i, `M${at(a)} L${at(b)}`, [c, c]);
});
function crescent(s) {
  const { c, moon: R, bite: [bx, by, r] } = THEME[s];
  const dx = bx - c, dy = by - c, d = Math.hypot(dx, dy), a = (R * R - r * r + d * d) / (2 * d), h = Math.sqrt(R * R - a * a);
  const mx = c + (a * dx) / d, my = c + (a * dy) / d;
  const p1 = [n(mx + (h * dy) / d), n(my - (h * dx) / d)], p2 = [n(mx - (h * dy) / d), n(my + (h * dx) / d)];
  // long way round the disc from the upper point to the right-hand one, then back along the bite
  return `M${p1.join(" ")} A${R} ${R} 0 1 0 ${p2.join(" ")} A${r} ${r} 0 0 1 ${p1.join(" ")} Z`;
}

const chevron = (pts) => [S("chevron", pts[0], pts[1])];

const master = (s20, s16) => ({ 20: s20, 16: s16 });
export const ICONS = {
  // ---- navigation: outline at rest, the same drawing plus a plate when selected ----
  portfolio: master(
    [P("area", "M6.5 13 L9.5 9.75 L12 11.75 L16.75 6.25 V14 H6.5 Z", [6.5, 14]), S("axis", "M3 3.5 V15 A2 2 0 0 0 5 17 H17", [3, 17]), S("trend", "M6.5 13 L9.5 9.75 L12 11.75 L16.75 6.25", [6.5, 13])],
    [P("area", "M5.5 10 L7.75 7.5 L9.75 9 L13.25 5 V11 H5.5 Z", [5.5, 11]), S("axis", "M2.5 2.5 V12 A1.5 1.5 0 0 0 4 13.5 H13.75", [2.5, 13.5]), S("trend", "M5.5 10 L7.75 7.5 L9.75 9 L13.25 5", [5.5, 10])],
  ),
  expenses: (() => {
    const big = "M5.75 2.75 H14.25 A1.75 1.75 0 0 1 16 4.5 V17.25 L13 15.75 L10 17.25 L7 15.75 L4 17.25 V4.5 A1.75 1.75 0 0 1 5.75 2.75 Z";
    const small = "M4.5 2 H11.5 A1.5 1.5 0 0 1 13 3.5 V14 L10.5 12.75 L8 14 L5.5 12.75 L3 14 V3.5 A1.5 1.5 0 0 1 4.5 2 Z";
    return master(
      [P("plate", big, [10, 10]), S("paper", big, [10, 2.75]), S("line-1", "M7.25 7 H12.75", [7.25, 7]), S("line-2", "M7.25 10.75 H10.25", [7.25, 10.75])],
      [P("plate", small, [8, 8]), S("paper", small, [8, 2]), S("line-1", "M5.75 5.5 H10.25", [5.75, 5.5]), S("line-2", "M5.75 8.5 H8.25", [5.75, 8.5])],
    );
  })(),
  activity: master(
    [P("rail", rr(2, 2.5, 4, 15, 2), [4, 10]), ...[5.25, 10, 14.75].flatMap((y, i) => [F("node-" + (i + 1), circle(4, y, 1.15), [4, y]), S("row-" + (i + 1), `M8.75 ${y} H17`, [8.75, y])])],
    [P("rail", rr(1.25, 1.75, 3.5, 12.5, 1.75), [3, 8]), ...[4, 8, 12].flatMap((y, i) => [F("node-" + (i + 1), circle(3, y, 1), [3, y]), S("row-" + (i + 1), `M7 ${y} H13.75`, [7, y])])],
  ),
  import: (() => {
    const tray = "M3 12.5 V14.75 A2.25 2.25 0 0 0 5.25 17 H14.75 A2.25 2.25 0 0 0 17 14.75 V12.5";
    const trayS = "M2.5 10 V11.75 A1.75 1.75 0 0 0 4.25 13.5 H11.75 A1.75 1.75 0 0 0 13.5 11.75 V10";
    return master(
      [P("plate", tray + " Z", [10, 17]), S("shaft", "M10 3 V12", [10, 3]), S("head", "M6.5 8.5 L10 12 L13.5 8.5", [10, 12]), S("tray", tray, [10, 17])],
      [P("plate", trayS + " Z", [8, 13.5]), S("shaft", "M8 2.25 V9.5", [8, 2.25]), S("head", "M5 6.75 L8 9.75 L11 6.75", [8, 9.75]), S("tray", trayS, [8, 13.5])],
    );
  })(),
  connection: (() => {
    const a = "M8.5 11.5 A3.54 3.54 0 0 0 13.5 11.5 L16 9 A3.54 3.54 0 0 0 11 4 L9.9 5.1";
    const b = "M11.5 8.5 A3.54 3.54 0 0 0 6.5 8.5 L4 11 A3.54 3.54 0 0 0 9 16 L10.1 14.9";
    const as = "M6.75 9.25 A2.83 2.83 0 0 0 10.75 9.25 L12.75 7.25 A2.83 2.83 0 0 0 8.75 3.25 L7.85 4.15";
    const bs = "M9.25 6.75 A2.83 2.83 0 0 0 5.25 6.75 L3.25 8.75 A2.83 2.83 0 0 0 7.25 12.75 L8.15 11.85";
    return master(
      [P("plate", `${a} Z ${b} Z`, [10, 10]), S("link-a", a, [10, 10]), S("link-b", b, [10, 10])],
      [P("plate", `${as} Z ${bs} Z`, [8, 8]), S("link-a", as, [8, 8]), S("link-b", bs, [8, 8])],
    );
  })(),

  // ---- toolbar ----
  sidebar: master(
    [P("column", "M5.75 3.5 H7.75 V16.5 H5.75 A3 3 0 0 1 2.75 13.5 V6.5 A3 3 0 0 1 5.75 3.5 Z", [2.75, 10]), S("outline", rr(2.75, 3.5, 14.5, 13, 3), [10, 10]), S("divider", "M7.75 3.5 V16.5", [7.75, 10]), S("chevron", "M13.5 7.5 L11 10 L13.5 12.5", [12.25, 10])],
    [P("column", "M4.5 2.75 H6.25 V13.25 H4.5 A2.5 2.5 0 0 1 2 10.75 V5.25 A2.5 2.5 0 0 1 4.5 2.75 Z", [2, 8]), S("outline", rr(2, 2.75, 12, 10.5, 2.5), [8, 8]), S("divider", "M6.25 2.75 V13.25", [6.25, 8]), S("chevron", "M11 6 L9 8 L11 10", [10, 8])],
  ),
  "sidebar-closed": master(
    [S("outline", rr(2.75, 3.5, 14.5, 13, 3), [10, 10]), S("divider", "M6 3.5 V16.5", [6, 10]), S("chevron", "M11 7.5 L13.5 10 L11 12.5", [12.25, 10])],
    [S("outline", rr(2, 2.75, 12, 10.5, 2.5), [8, 8]), S("divider", "M5 2.75 V13.25", [5, 8]), S("chevron", "M9 6 L11 8 L9 10", [10, 8])],
  ),
  refresh: master(
    [S("arc-top", "M3.5 10 A6.5 6.5 0 0 1 14.6 5.4 L16.25 7.05", [10, 10]), S("head-top", "M16.5 3.5 V7.3 H12.7", [16.5, 7.3]), S("arc-bottom", "M16.5 10 A6.5 6.5 0 0 1 5.4 14.6 L3.75 12.95", [10, 10]), S("head-bottom", "M3.5 16.5 V12.7 H7.3", [3.5, 12.7])],
    [S("arc-top", "M2.75 8 A5.25 5.25 0 0 1 11.7 4.3 L13 5.6", [8, 8]), S("head-top", "M13.25 2.75 V5.85 H10.15", [13.25, 5.85]), S("arc-bottom", "M13.25 8 A5.25 5.25 0 0 1 4.3 11.7 L3 10.4", [8, 8]), S("head-bottom", "M2.75 13.25 V10.15 H5.85", [2.75, 10.15])],
  ),
  reset: master(
    [S("arc", "M3.75 10 A6.25 6.25 0 1 0 5.6 5.55 L3.75 7.4", [10, 10]), S("head", "M3.5 3.5 V7.65 H7.65", [3.5, 7.65])],
    [S("arc", "M3 8 A5 5 0 1 0 4.45 4.45 L3 5.9", [8, 8]), S("head", "M2.75 2.75 V6.15 H6.15", [2.75, 6.15])],
  ),
  eye: master(
    [S("lids", lidsPath(20), [10, 10]), F("pupil", circle(10, 10, 2.6), [10, 10])],
    [S("lids", lidsPath(16), [8, 8]), F("pupil", circle(8, 8, 2.1), [8, 8])],
  ),
  "eye-off": master(
    [S("lids", cutCurves(EYE[20].lids, fromSlash(20)), [10, 10]), S("slash", "M3.5 3.5 L16.5 16.5", [3.5, 3.5])],
    [S("lids", cutCurves(EYE[16].lids, fromSlash(16)), [8, 8]), S("slash", "M2.75 2.75 L13.25 13.25", [2.75, 2.75])],
  ),
  sun: master(
    [F("disc", circle(10, 10, 3.5), [10, 10]), ...rays(20)],
    [F("disc", circle(8, 8, 2.75), [8, 8]), ...rays(16)],
  ),
  moon: master([F("disc", crescent(20), [10, 10])], [F("disc", crescent(16), [8, 8])]),
  back: master(chevron(["M12.25 4.75 L7 10 L12.25 15.25", [10, 10]]), chevron(["M10 3.75 L5.75 8 L10 12.25", [8, 8]])),
  chevron: master(chevron(["M7.75 4.75 L13 10 L7.75 15.25", [10, 10]]), chevron(["M6 3.75 L10.25 8 L6 12.25", [8, 8]])),
  "chevron-down": master(chevron(["M4.75 7.75 L10 13 L15.25 7.75", [10, 10]]), chevron(["M3.75 6 L8 10.25 L12.25 6", [8, 8]])),
  "chevron-up": master(chevron(["M4.75 12.25 L10 7 L15.25 12.25", [10, 10]]), chevron(["M3.75 10 L8 5.75 L12.25 10", [8, 8]])),
  close: master(
    [S("stroke-a", "M5.25 5.25 L14.75 14.75", [10, 10]), S("stroke-b", "M14.75 5.25 L5.25 14.75", [10, 10])],
    [S("stroke-a", "M4.25 4.25 L11.75 11.75", [8, 8]), S("stroke-b", "M11.75 4.25 L4.25 11.75", [8, 8])],
  ),
  check: master([S("tick", "M4 10.5 L8.25 14.75 L16 6", [8.25, 14.75])], [S("tick", "M3 8.5 L6.5 12 L13 4.75", [6.5, 12])]),
  copy: master(
    [S("sheet-front", rr(7, 7, 10, 10, 2.5), [12, 12]), S("sheet-back", "M4.5 13 A1.5 1.5 0 0 1 3 11.5 V5 A2 2 0 0 1 5 3 H11.5 A1.5 1.5 0 0 1 13 4.5", [8, 8])],
    [S("sheet-front", rr(5.75, 5.75, 8, 8, 2), [9.75, 9.75]), S("sheet-back", "M3.25 10.25 A1 1 0 0 1 2.25 9.25 V4 A1.75 1.75 0 0 1 4 2.25 H9.25 A1 1 0 0 1 10.25 3.25", [6, 6])],
  ),
  history: master(
    [S("face", circle(10, 10, 7.25), [10, 10]), S("hands", "M10 6 V10 L12.75 11.75", [10, 10])],
    [S("face", circle(8, 8, 6), [8, 8]), S("hands", "M8 4.75 V8 L10.25 9.5", [8, 8])],
  ),
  alert: (() => {
    const oct = (s, c, r) => { const k = r * 0.4142, q = s; const P = (x, y) => `${n(c + x)} ${n(c + y)}`;
      return `M${P(-k + q, -r)} L${P(k - q, -r)} Q${P(k, -r)} ${P(k + q * 0.7, -r + q * 0.7)} L${P(r - q * 0.7, -k - q * 0.7)} Q${P(r, -k)} ${P(r, -k + q)} L${P(r, k - q)} Q${P(r, k)} ${P(r - q * 0.7, k + q * 0.7)} L${P(k + q * 0.7, r - q * 0.7)} Q${P(k, r)} ${P(k - q, r)} L${P(-k + q, r)} Q${P(-k, r)} ${P(-k - q * 0.7, r - q * 0.7)} L${P(-r + q * 0.7, k + q * 0.7)} Q${P(-r, k)} ${P(-r, k - q)} L${P(-r, -k + q)} Q${P(-r, -k)} ${P(-r + q * 0.7, -k - q * 0.7)} L${P(-k - q * 0.7, -r + q * 0.7)} Q${P(-k, -r)} ${P(-k + q, -r)} Z`; };
    return master(
      [S("shield", oct(1.4, 10, 7.5), [10, 10]), S("bar", "M10 6.5 V10.5", [10, 6.5]), F("dot", circle(10, 13.5, 1.15), [10, 13.5])],
      [S("shield", oct(1.1, 8, 6.25), [8, 8]), S("bar", "M8 5 V8.5", [8, 5]), F("dot", circle(8, 11, 1), [8, 11])],
    );
  })(),
};

// ---- notices: solid, because they state something; the mark is cut out of the body so one color is enough ----
const dotHole = (cx, cy, r) => `M${n(cx - r)} ${cy} A${r} ${r} 0 1 0 ${n(cx + r)} ${cy} A${r} ${r} 0 1 0 ${n(cx - r)} ${cy} Z`;
const pill = (x, y, w, h) => { const r = w / 2; return `M${n(x)} ${n(y + r)} V${n(y + h - r)} A${r} ${r} 0 0 0 ${n(x + w)} ${n(y + h - r)} V${n(y + r)} A${r} ${r} 0 0 0 ${n(x)} ${n(y + r)} Z`; };
const tickHole = "M5.6 10.55 L8.6 13.55 Q9.2 14.1 9.8 13.55 L14.5 8.85 Q15 8.2 14.4 7.6 Q13.8 7.05 13.2 7.6 L9.2 11.6 L6.9 9.3 Q6.3 8.75 5.65 9.3 Q5.05 9.9 5.6 10.55 Z";
const tri = "M8.45 3.4 Q10 1.1 11.55 3.4 L18.3 15.1 Q19.4 17.5 16.8 17.5 H3.2 Q0.6 17.5 1.7 15.1 Z";
const OCT = "M7.2 2 H12.8 Q13.5 2 14 2.5 L17.5 6 Q18 6.5 18 7.2 V12.8 Q18 13.5 17.5 14 L14 17.5 Q13.5 18 12.8 18 H7.2 Q6.5 18 6 17.5 L2.5 14 Q2 13.5 2 12.8 V7.2 Q2 6.5 2.5 6 L6 2.5 Q6.5 2 7.2 2 Z";
const solid = (body, ...holes) => {
  // 16 is the 20 drawing redrawn at 0.8: a solid shape keeps its weight, so it needs no separate hinting here
  const d = [body, ...holes].join(" ");
  const small = d.replace(/([A-Z])([^A-Z]*)/g, (_, c, rest) => {
    const v = rest.match(/-?\d*\.?\d+/g) || [];
    return c + v.map((x, i) => (c === "A" && [2, 3, 4].includes(i % 7) ? x : n(x * 0.8))).join(" ") + " ";
  }).trim();
  return master([{ ...F("body", d, [10, 10]), rule: "evenOdd" }], [{ ...F("body", small, [8, 8]), rule: "evenOdd" }]);
};
Object.assign(ICONS, {
  "notice-info": solid(circle(10, 10, 8), dotHole(10, 6.3, 1.25), pill(8.9, 8.6, 2.2, 6)),
  "notice-success": solid(circle(10, 10, 8), tickHole),
  "notice-warning": solid(tri, pill(8.9, 6.4, 2.2, 6), dotHole(10, 14.6, 1.2)),
  "notice-error": solid(OCT, pill(8.9, 5.2, 2.2, 6.4), dotHole(10, 14, 1.25)),
  // an outcome nobody can answer for yet: a question mark cut out of the same round body as information
  "notice-unknown": solid(circle(10, 10, 8), "M7.2 8 C7.2 6.3 8.4 5 10 5 C11.7 5 12.9 6.2 12.9 7.7 C12.9 8.9 12.2 9.5 11.6 10 C11.1 10.4 11 10.6 11 11 C11 11.6 10.6 12 10 12 C9.4 12 9 11.6 9 11 C9 9.9 9.6 9.3 10.2 8.8 C10.7 8.4 10.9 8.2 10.9 7.7 C10.9 7.2 10.5 6.9 10 6.9 C9.5 6.9 9.2 7.4 9.1 8 C9 8.6 8.6 9 8.1 9 C7.5 9 7.2 8.6 7.2 8 Z", dotHole(10, 14.2, 1.2)),
  calendar: master(
    [S("outline", rr(3.25, 4.25, 13.5, 12.5, 3), [10, 10]), S("rule", "M3.25 8.5 H16.75", [10, 8.5]), S("rings", "M7 2.75 V5.75 M13 2.75 V5.75", [10, 4.25])],
    [S("outline", rr(2.5, 3.25, 11, 10.25, 2.5), [8, 8]), S("rule", "M2.5 6.75 H13.5", [8, 6.75]), S("rings", "M5.5 2 V4.5 M10.5 2 V4.5", [8, 3.25])],
  ),
  busy: master(
    [{ ...S("track", circle(10, 10, 7), [10, 10]), opacity: 0.25 }, S("arc", "M10 3 A7 7 0 0 1 17 10", [10, 10])],
    [{ ...S("track", circle(8, 8, 5.75), [8, 8]), opacity: 0.25 }, S("arc", "M8 2.25 A5.75 5.75 0 0 1 13.75 8", [8, 8])],
  ),
});

// ---- status marks: 8px, shape as well as color (the words beside them still carry the meaning) ----
export const MARKS = {
  "status-done": { color: "color/gain", d: circle(4, 4, 3.5) },
  "status-review": { color: "color/warning", d: "M3.15 0.75 Q4 -0.65 4.85 0.75 L8.05 6.1 Q8.9 7.6 7.2 7.6 H0.8 Q-0.9 7.6 -0.05 6.1 Z" },
  "status-open": { color: "color/muted", d: circle(4, 4, 2.75), hollow: 1.5 },
  "status-new": { color: "color/accent", d: circle(4, 4, 3.5) },
  "status-idle": { color: "color/muted", d: circle(4, 4, 3.5) },
  "statement-ring": { color: "color/accent", d: circle(4, 4, 3), hollow: 2 },
  checkpoint: { color: "color/checkpoint", d: "M3.3 0.7 Q4 0 4.7 0.7 L7.3 3.3 Q8 4 7.3 4.7 L4.7 7.3 Q4 8 3.3 7.3 L0.7 4.7 Q0 4 0.7 3.3 Z" },
};

export const NAV = ["portfolio", "expenses", "activity", "import", "connection"];
export const sizeKey = (px) => (px <= 16 ? 16 : 20);

/** One icon as standalone SVG markup, in currentColor. `selected` shows the plate. */
export function svg(name, size = 20, { selected = false, plate = PLATE_OPACITY.Light, px = size } = {}) {
  const key = sizeKey(size);
  const body = ICONS[name][key].filter((p) => p.paint !== "plate" || selected).map((p) => {
    const common = `data-part="${p.id}" d="${p.d}"`;
    if (p.paint === "plate") return `<path ${common} fill="currentColor" opacity="${plate}"/>`;
    if (p.paint === "fill") return `<path ${common} fill="currentColor"${p.rule ? ' fill-rule="evenodd"' : ""}/>`;
    return `<path ${common} fill="none" stroke="currentColor" stroke-width="${STROKE[key]}" stroke-linecap="round" stroke-linejoin="round"${p.opacity ? ` opacity="${p.opacity}"` : ""}/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${key} ${key}">${body}</svg>`;
}
