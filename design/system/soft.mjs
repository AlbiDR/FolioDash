// The finish every icon gets: no corner is left hard. A line is turned into the shape it covers, with its ends cut square,
// and then the tip of every corner, inside and outside, is taken off by one small radius. Straight stays straight.
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = (v) => Math.hypot(v[0], v[1]);
const unit = (v) => { const l = len(v) || 1; return [v[0] / l, v[1] / l]; };
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const mix = (a, b, t) => add(a, sub(b, a), t);
const same = (a, b) => len(sub(a, b)) < 0.012;

// Every piece of a path is held as a curve of four points; `plain` marks a straight one.
const straight = (a, b) => Object.assign([a, mix(a, b, 1 / 3), mix(a, b, 2 / 3), b], { plain: true });
const split = (c, t) => {
  const a = mix(c[0], c[1], t), b = mix(c[1], c[2], t), d = mix(c[2], c[3], t), e = mix(a, b, t), f = mix(b, d, t), g = mix(e, f, t);
  return [Object.assign([c[0], a, e, g], { plain: c.plain }), Object.assign([g, f, d, c[3]], { plain: c.plain })];
};
const point = (c, t) => split(c, t)[0][3];
const size = (c) => { if (c.plain) return len(sub(c[3], c[0])); let l = 0, p = c[0]; for (let i = 1; i <= 24; i++) { const q = point(c, i / 24); l += len(sub(q, p)); p = q; } return l; };
const starts = (c) => unit([1, 2, 3].map((i) => sub(c[i], c[0])).find((v) => len(v) > 1e-6) ?? [1, 0]);
const ends = (c) => unit([2, 1, 0].map((i) => sub(c[3], c[i])).find((v) => len(v) > 1e-6) ?? [1, 0]);
const turned = (c) => Object.assign([...c].reverse(), { plain: c.plain });

/** An arc of a circle as curves of at most a quarter turn each. */
function arc(a, r, large, sweep, b) {
  const half = len(sub(b, a)) / 2, R = Math.max(r, half), h = Math.sqrt(Math.max(R * R - half * half, 0)), u = unit(sub(b, a)), side = large === sweep ? -1 : 1;
  const c = add(mix(a, b, 0.5), [-u[1], u[0]], side * h), from = Math.atan2(a[1] - c[1], a[0] - c[0]);
  let by = Math.atan2(b[1] - c[1], b[0] - c[0]) - from;
  if (sweep && by <= 0) by += 2 * Math.PI;
  if (!sweep && by >= 0) by -= 2 * Math.PI;
  const count = Math.ceil(Math.abs(by) / (Math.PI / 2) - 1e-6), step = by / count, k = (4 / 3) * Math.tan(step / 4) * R;
  const at = (g) => [c[0] + R * Math.cos(g), c[1] + R * Math.sin(g)], out = [];
  for (let i = 0; i < count; i++) {
    const g = from + i * step, e = g + step, p = i ? at(g) : a, q = i === count - 1 ? b : at(e);
    out.push([p, add(p, [-Math.sin(g), Math.cos(g)], k), add(q, [-Math.sin(e), Math.cos(e)], -k), q]);
  }
  return out;
}
function read(d) {
  const paths = [];
  let path, p = [0, 0], first = p;
  for (const [, op, rest] of d.matchAll(/([MLHVACQZ])([^A-Z]*)/g)) {
    const v = (rest.match(/-?\d*\.?\d+/g) ?? []).map(Number), per = { M: 2, L: 2, H: 1, V: 1, A: 7, C: 6, Q: 4, Z: 0 }[op];
    const to = (q, make) => { if (!same(p, q)) path.push(...make(q)); p = q; };
    if (op === "Z") { if (!same(p, first)) path.push(straight(p, first)); else if (path.length) path.at(-1)[3] = first; path.closed = true; p = first; continue; }
    for (let i = 0; i < v.length; i += per) {
      const w = v.slice(i, i + per);
      if (op === "M") { p = first = w; path = []; paths.push(path); }
      else if (op === "A") to([w[5], w[6]], (q) => arc(p, w[0], !!w[3], !!w[4], q));
      else if (op === "C") to([w[4], w[5]], (q) => [[p, [w[0], w[1]], [w[2], w[3]], q]]);
      else if (op === "Q") to([w[2], w[3]], (q) => [[p, mix(p, [w[0], w[1]], 2 / 3), mix(q, [w[0], w[1]], 2 / 3), q]]);
      else to(op === "H" ? [w[0], p[1]] : op === "V" ? [p[0], w[0]] : w, (q) => [straight(p, q)]);
    }
  }
  return paths;
}
const f = (v) => +v.toFixed(3) + 0;
const write = (path) => `M${path[0][0].map(f).join(" ")} ${path.map((c) => (c.plain ? `L${c[3].map(f).join(" ")}` : `C${c.slice(1).map((p) => p.map(f).join(" ")).join(" ")}`)).join(" ")} Z`;

/** One curve moved sideways by h; a bent one is cut in four first, so the result stays true. */
function aside(c, h) {
  if (c.plain) { const u = starts(c), n = [-u[1], u[0]]; return [straight(add(c[0], n, h), add(c[3], n, h))]; }
  const pieces = []; let rest = c;
  for (let i = 4; i > 1; i--) { const [a, b] = split(rest, 1 / i); pieces.push(a); rest = b; }
  pieces.push(rest);
  return pieces.map((s) => {
    const a = starts(s), b = ends(s), p = add(s[0], [-a[1], a[0]], h), q = add(s[3], [-b[1], b[0]], h), k = len(sub(q, p)) / len(sub(s[3], s[0]));
    return [p, add(p, sub(s[1], s[0]), k), add(q, sub(s[2], s[3]), k), q];
  });
}
/** Where two rows of curves cross first, looking back from the end of one and on from the start of the other. */
function meet(before, after) {
  const N = 40;
  for (let i = before.length - 1; i >= 0; i--) for (let j = 0; j < after.length; j++) for (let s = N - 1; s >= 0; s--) {
    const a = point(before[i], s / N), b = point(before[i], (s + 1) / N), ab = sub(b, a);
    for (let t = 0; t < N; t++) {
      const c = point(after[j], t / N), e = sub(point(after[j], (t + 1) / N), c), z = cross(ab, e);
      if (Math.abs(z) < 1e-12) continue;
      const u = cross(sub(c, a), e) / z, v = cross(sub(c, a), ab) / z;
      if (u >= -1e-6 && u <= 1 + 1e-6 && v >= -1e-6 && v <= 1 + 1e-6) return { i, j, s: (s + u) / N, t: (t + v) / N, at: add(a, ab, u) };
    }
  }
}
/** One side of a line: its curves moved by h, with a round turn on the outside of a corner and a plain one inside. */
function side(path, h) {
  const rows = path.map((c) => aside(c, h)), out = [...rows[0]];
  const join = (row, at, before, after) => {
    const turn = Math.atan2(cross(ends(before), starts(after)), dot(ends(before), starts(after)));
    if (Math.abs(turn) < 0.06) { row[0][0] = out.at(-1)[3]; return row; }
    if (turn * h < 0) return [...arc(out.at(-1)[3], Math.abs(h), false, h < 0, row[0][0]), ...row];
    const x = meet(out, row);
    if (!x) return [straight(out.at(-1)[3], row[0][0]), ...row];
    out.length = x.i + 1; out[x.i] = split(out[x.i], x.s)[0]; out[x.i][3] = x.at;
    const kept = row.slice(x.j); kept[0] = split(kept[0], x.t)[1]; kept[0][0] = x.at;
    return kept;
  };
  for (let i = 1; i < path.length; i++) out.push(...join(rows[i], i, path[i - 1], path[i]));
  if (path.closed) {
    const turn = Math.atan2(cross(ends(path.at(-1)), starts(path[0])), dot(ends(path.at(-1)), starts(path[0])));
    if (Math.abs(turn) < 0.06) out.at(-1)[3] = out[0][0];
    else if (turn * h < 0) out.push(...arc(out.at(-1)[3], Math.abs(h), false, h < 0, out[0][0]));
    else { const x = meet(out.slice(-4), out.slice(0, 4)), k = out.length - Math.min(4, out.length) + x.i; out.length = k + 1; out[k] = split(out[k], x.s)[0]; out[k][3] = x.at; out.splice(0, x.j); out[0] = split(out[0], x.t)[1]; out[0][0] = x.at; }
  }
  return out;
}
const area = (path) => path.reduce((sum, c) => { let p = c[0], s = 0; for (let i = 1; i <= 8; i++) { const q = point(c, i / 8); s += cross(p, q); p = q; } return sum + s; }, 0);
const facing = (path, way) => (Math.sign(area(path)) === way ? path : path.map(turned).reverse());
/** The shapes a line of this width covers. Outlines run one way and holes the other, so shapes that cross add up. */
function covered(path, width) {
  const h = width / 2, a = side(path, h), b = side(path, -h);
  if (path.closed) { const [o, i] = Math.abs(area(a)) > Math.abs(area(b)) ? [a, b] : [b, a]; return [facing(o, 1), facing(i, -1)]; }
  const back = b.map(turned).reverse();
  return [facing([...a, straight(a.at(-1)[3], back[0][0]), ...back, straight(back.at(-1)[3], a[0][0])], 1)];
}
/** Takes the tip off every corner: a circle of radius r that touches both sides, smaller where a side is too short for it. */
function ease(path, r) {
  const count = path.length, long = path.map(size), cuts = path.map((c, i) => {
    const next = path[(i + 1) % count], a = ends(c), b = starts(next), turn = Math.atan2(cross(a, b), dot(a, b));
    if (Math.abs(turn) < 0.16) return 0;
    return Math.min(r * Math.tan(Math.abs(turn) / 2), 0.45 * long[i], 0.45 * long[(i + 1) % count]);
  });
  const trimmed = path.map((c, i) => {
    let s = c; const head = cuts[(i + count - 1) % count] / long[i], tail = cuts[i] / long[i];
    if (tail) s = split(s, 1 - tail)[0];
    return head ? split(s, head / (1 - tail))[1] : s;
  });
  return trimmed.flatMap((c, i) => {
    if (!cuts[i]) return [c];
    const next = trimmed[(i + 1) % count], a = ends(c), b = starts(next), turn = Math.abs(Math.atan2(cross(a, b), dot(a, b)));
    const k = (4 / 3) * Math.tan(turn / 4) * (cuts[i] / Math.tan(turn / 2));
    return [c, [c[3], add(c[3], a, k), add(next[0], b, -k), next[0]]];
  });
}
/** A filled shape with its corners eased. */
export const softShape = (d, r) => read(d).map((path) => write(ease(path, r))).join(" ");
/** A drawn line as the filled shape it covers, with its corners eased. */
export const softLine = (d, width, r) => read(d).flatMap((path) => covered(path, width)).map((path) => write(ease(path, r))).join(" ");
