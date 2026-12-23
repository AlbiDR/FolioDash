// The design language, in one place. Sizes are CSS pixels; names follow the live app's shared/tokens.css.
// A color is [light, dark]. Nothing outside this file may use a raw color, size, space or radius.

export const color = {
  // from the live app
  "color/background": ["#eeeeef", "#0e0e10"],
  "color/surface": ["#ffffff", "#1a1b1e"],
  "color/surface-2": ["#f1f1f2", "#232428"],
  "color/text": ["#1b1c1f", "#f1f1f3"],
  "color/muted": ["#5d6066", "#a3a6ad"],
  "color/accent": ["#285bd4", "#6ea0ff"],
  "color/on-accent": ["#ffffff", "#00143d"],
  "color/gain": ["#0b6e48", "#3ddc97"],
  "color/loss": ["#bd2548", "#ff6b8a"],
  "color/hero": ["#1b1c1f", "#2a2c31"],
  "color/on-hero": ["#f6f6f7", "#f6f6f7"],
  "color/hero-muted": ["#b7bac1", "#b7bac1"],
  "color/hero-gain": ["#8ce0ba", "#8ce0ba"],
  "color/hero-loss": ["#ff8fa6", "#ff8fa6"],
  "fund/1": ["#a74b9f", "#e07bd6"],
  "fund/2": ["#008393", "#4ec9dc"],
  "fund/3": ["#9c6901", "#f5b24a"],
  "fund/4": ["#7a5fc3", "#a78bfa"],
  "fund/5": ["#857501", "#e8d45e"],
  "fund/6": ["#a8659f", "#edb9e6"],
  "fund/7": ["#438995", "#b3e7f0"],
  "fund/8": ["#9f7536", "#ffe3bd"],

  // the app's brand mark (brand-mark.tsx): a fixed asset, the same in both themes
  ...Object.fromEntries(Object.entries({ "tile-1": "#5fa0ff", "tile-2": "#2c5ff2", "tile-3": "#0c32c0", "gloss-1": "#ffffff4d", "gloss-2": "#ffffff00", "letter-1": "#ffffff", "letter-2": "#f1f6ff", "letter-3": "#cfdcff", "arc-1": "#ffe49a", "arc-2": "#ffbe3d", "arc-3": "#ff9a0f", shadow: "#0a2a9c" }).map(([k, v]) => ["brand/" + k, [v, v]])),

  // added by Stratamorphism: contours, soft depth, the groove
  "edge/card": ["#10131c2b", "#ffffff2b"],
  "edge/control": ["#7c7f89", "#ffffff6b"], // about 3:1 on a white sheet
  "edge/raised": ["#b4b7bf", "#ffffff40"], // large tappable surfaces and chosen thumbs: a full edge, less weight
  "edge/well": ["#10131c80", "#ffffff58"],
  "edge/primary": ["#1a3f9c", "#c4d8ff"],
  "edge/notice": ["#6a6e7573", "#8e919a73"],
  "edge/hero": ["#ffffff1f", "#ffffff1f"],
  "control/top": ["#ffffff", "#2d2e33"],
  "control/bottom": ["#eeeef0", "#232428"],
  "primary/top": ["#3a6fe6", "#86b0ff"],
  "hero/top": ["#2a2c31", "#34363c"],
  "well/fill": ["#e4e4e8", "#101113"],
  "groove/base": ["#10131c42", "#000000bf"],
  "groove/light": ["#fffffff2", "#ffffff17"],
  "shadow/soft": ["#10131c0f", "#00000059"],
  "shadow/control": ["#10131c29", "#00000070"],
  "shadow/hero": ["#10131c4d", "#0000008c"],
  "shadow/inset": ["#10131c3d", "#000000b3"],
  "shadow/inset-light": ["#ffffff", "#ffffff12"],
  "overlay/scrim": ["#1d1f2470", "#000000a6"],
  "chart/checkpoint": ["#c47500", "#ffb340"],
  "hatch/strong": ["#5d606652", "#a3a6ad3d"],
  "canvas/page": ["#f5f5f5", "#050507"], "mark/best": ["#0b6e4847", "#3ddc9747"], "mark/worst": ["#bd2548b3", "#ff6b8ab3"], "glass/fill": ["#ffffff9e", "#1e1f228c"], "column/chosen": ["#285bd417", "#6ea0ff29"], "hatch/none": ["#5d606600", "#a3a6ad00"],
  "color/warning": ["#8a5200", "#ffbe5c"],
  "warning/fill": ["#fdf0dc", "#33261a"],
  "category/outbound": ["#285bd4", "#6ea0ff"],
  "category/lunch": ["#1d3f8f", "#a9c5ff"],
  "category/inbound": ["#6b8bd8", "#43619c"],
  "category/dinner": ["#6f727a", "#8d8f96"],
  "category/other": ["#8e9199", "#6c6f78"],
  "color/checkpoint": ["#c47500", "#ffb340"],
  "area/top": ["#285bd438", "#6ea0ff38"],
  "area/bottom": ["#285bd400", "#6ea0ff00"],
  "heat/loss-1": ["#ebd9de", "#3d2d34"],
  "heat/loss-2": ["#e6c4cd", "#53343e"],
  "heat/loss-3": ["#e0b0bc", "#693b47"],
  "heat/loss-4": ["#da97a7", "#844353"],
  "heat/gain-1": ["#d5e1de", "#263a35"],
  "heat/gain-2": ["#bed4cd", "#294c40"],
  "heat/gain-3": ["#a7c7bc", "#2b5f4c"],
  "heat/gain-4": ["#8cb7a7", "#2e7559"],
};

export const space = { "space/0": 0, "space/1": 4, "space/2": 8, "space/2-5": 12, "space/3": 16, "space/4": 24, "space/5": 40 };
export const shape = { "shape/xs": 4, "shape/sm": 8, "shape/md": 12, "shape/lg": 16, "shape/full": 999 };
export const size = { "size/control-compact": 36, "size/control": 48, "size/icon": 20, "size/icon-small": 16 };
export const stroke = { hairline: 1, control: 1, focus: 2 };

// Interaction colors, derived: the app tints with the text color, 6% on hover and 10% on press.
const mix = (base, over, t) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(base.slice(i, i + 2), 16) * (1 - t) + parseInt(over.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
for (const [name, base] of [["control", ["control/top", "control/bottom"]], ["primary", ["primary/top", "color/accent"]]])
  for (const [state, t] of [["hover", 0.06], ["press", 0.1]])
    base.forEach((b, i) => { color[`${name}/${state}-${i ? "bottom" : "top"}`] = [0, 1].map((m) => mix(color[b][m], color["color/text"][m], name === "primary" && m === 1 ? 0 : t)); });
// the dark theme's primary is light, so it darkens toward the page instead
for (const [state, t] of [["hover", 0.1], ["press", 0.2]])
  [["top", "primary/top"], ["bottom", "color/accent"]].forEach(([side, b]) => { color[`primary/${state}-${side}`][1] = mix(color[b][1], color["color/background"][1], t); });
color["state/hover"] = ["#1b1c1f0f", "#f1f1f30f"];
color["state/press"] = ["#1b1c1f1a", "#f1f1f31a"];
color["state/halo"] = ["#285bd450", "#6ea0ff60"];

// Type: the app's roles and its two weights (Inter ships 400 to 600).
export const type = {
  "caption/regular": [12, 400], "caption/semibold": [12, 600],
  "small/regular": [14, 400], "small/semibold": [14, 600],
  "body/regular": [16, 400], "body/semibold": [16, 600],
  "lead/semibold": [18, 600],
  "title/semibold": [22, 600],
  "figure/semibold": [28, 600],
  "display/semibold": [32, 600],
  "display-wide/semibold": [48, 600],
};

// Depth: what a surface does in the hierarchy decides which one it takes.
// Each layer is [kind, x, y, blur, color].
export const depth = {
  lift: [["drop", 0, 3, 8, "shadow/control"]],
  halo: [["drop", 0, 0, 6, "state/halo"]],
  card: [["drop", 0, 1, 4, "shadow/soft"], ["drop", 0, 5, 14, "shadow/soft"]],
  control: [["drop", 0, 2, 4, "shadow/control"]],
  hero: [["drop", 0, 7, 20, "shadow/hero"]],
  well: [["inner", 1, 1.5, 3, "shadow/inset"], ["inner", -1, -1, 3, "shadow/inset-light"]],
};
