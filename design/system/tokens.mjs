// The design language, in one place. Sizes are CSS pixels; names follow the live app's shared/tokens.css.
// A color is [light, dark]. Nothing outside this file may use a raw color, size, space or radius.

export const color = {
  // ground, sheets and words: one blue family, each layer up one step lighter
  "color/background": ["#e6e9f0", "#0a0d13"],
  "page/top": ["#eceef3", "#0e1017"],
  "page/bottom": ["#e0e4ec", "#07090e"],
  "color/surface": ["#f6f7fa", "#181c23"],
  "sheet/top": ["#f9fafc", "#1b1f28"],
  "sheet/bottom": ["#f3f5f9", "#161921"],
  "color/surface-2": ["#f1f3f8", "#12151c"],
  "glass/fill": ["#f7f8fbe0", "#191d25e0"],
  "color/text": ["#141924", "#f2f4f8"],
  "color/muted": ["#525a69", "#a6adbb"],
  "color/accent": ["#2456cf", "#7aa6ff"],
  "color/on-accent": ["#ffffff", "#00143d"],
  "color/on-primary": ["#ffffff", "#ffffff"],
  "color/gain": ["#0b6e48", "#3ddc97"],
  "color/loss": ["#b8213f", "#ff8098"],

  // the deep card: ink to blue, then one faint band more for each stratum below the figure
  "hero/top": ["#131935", "#1a2247"],
  "hero/step-1": ["#141b3a", "#1b244e"],
  "hero/step-2": ["#151d42", "#1e2957"],
  "hero/step-3": ["#16204a", "#202d62"],
  "hero/step-4": ["#172353", "#22336f"],
  "hero/step-5": ["#18275d", "#24397c"],
  "hero/step-6": ["#182a68", "#263f8a"],
  "hero/step-7": ["#182e73", "#27469a"],
  "color/hero": ["#16327f", "#274daa"],
  "band/1": ["#497ef70a", "#5f94ff0d"],
  "band/2": ["#497ef712", "#5f94ff17"],
  "band/3": ["#497ef71a", "#5f94ff21"],
  "band/4": ["#497ef721", "#5f94ff2b"],
  "band/lit": ["#bbd1ff21", "#c4d8ff26"],
  "color/on-hero": ["#f6f6f7", "#f6f6f7"],
  "color/hero-muted": ["#b9c4de", "#c0cbe6"],
  "color/hero-gain": ["#8ff0c4", "#8ff0c4"],
  "color/hero-loss": ["#ff8fa6", "#ff8fa6"],

  // funds: never a color that looks like a gain, a loss or the accent, though olive or wine may be one. These are the set for eight held
  // funds, as many as the sample holds; the app has a set for every other number too
  "fund/1": ["#485363", "#95a6be"],
  "fund/2": ["#048a9c", "#a6ecf4"],
  "fund/3": ["#706d06", "#a8a405"],
  "fund/4": ["#166b94", "#4b8eb5"],
  "fund/5": ["#9b7b31", "#f9dc82"],
  "fund/6": ["#8246d2", "#c3bdef"],
  "fund/7": ["#7f3e00", "#b97341"],
  "fund/8": ["#cb61cf", "#de7ef4"],

  // the app's brand mark: a fixed asset, the same in both themes. The tile's panels are drawing data in brand.mjs.
  ...Object.fromEntries(Object.entries({ "tile-1": "#5fa0ff", "tile-2": "#2c5ff2", "tile-3": "#0c32c0", "letter-1": "#ffffff", "letter-2": "#f1f6ff", "letter-3": "#cfdcff", "arc-1": "#ffe49a", "arc-2": "#ffbe3d", "arc-3": "#ff9a0f", shadow: "#0a2a9c" }).map(([k, v]) => ["brand/" + k, [v, v]])),

  // sold funds are gray, in shades between these two (the app's fund-colors.ts decides which)
  "fund/sold-strong": ["#8d919a", "#63676e"],
  "fund/sold-soft": ["#a9adb6", "#4d5158"],
  // the same two on the deep card, which is dark in both themes
  "fund/sold-strong-deep": ["#83868f", "#9ea2aa"],
  "fund/sold-soft-deep": ["#656970", "#82868e"],

  // edges: traced around sheets and rows, full around anything you type in
  "edge/card": ["#3b476314", "#ffffff0f"],
  "edge/divider": ["#3b47631f", "#ffffff14"],
  "edge/control": ["#3b47632e", "#ffffff17"], // a small button's boundary is this and the cut under it (shadow/cut)
  "edge/raised": ["#3b47631a", "#ffffff12"],
  "edge/well": ["#3b47631f", "#ffffff1f"],
  "edge/field": ["#747b8b", "#737a8a"], // over 3:1 on a sheet
  "edge/field-hover": ["#525a69", "#a6adbb"],
  "edge/primary": ["#1a48bc80", "#ffffff2e"],
  "edge/notice": ["#3b47631f", "#ffffff17"],
  "edge/hero": ["#ffffff1a", "#ffffff1f"],

  // controls, and how they answer
  "control/top": ["#ffffff", "#313742"],
  "control/bottom": ["#fbfcfe", "#282d37"],
  "control/hover-top": ["#ffffff", "#3b414f"],
  "control/hover-bottom": ["#f3f6fb", "#313743"],
  "control/press-top": ["#dfe3ec", "#101319"],
  "control/press-bottom": ["#e6e9f0", "#14171e"],
  "primary/top": ["#346aec", "#3f70e2"],
  "primary/bottom": ["#2456cf", "#3160d0"],
  "primary/hover-top": ["#2d62e3", "#3967d2"],
  "primary/hover-bottom": ["#1d4eca", "#2c58c1"],
  "primary/press-top": ["#1943b0", "#2f58b7"],
  "primary/press-bottom": ["#1e4abb", "#244caa"],
  "state/hover": ["#1419240f", "#f2f4f80f"],
  "state/press": ["#1419241a", "#f2f4f81a"],
  "well/fill": ["#e2e6ef", "#05070c"],
  "field/fill": ["#eceef3", "#07090e"],
  "field/fill-focus": ["#ffffff", "#07090e"],
  "column/chosen": ["#2456cf17", "#7aa6ff29"],

  // one light from above: raised tops catch it, sunken tops hold the shade
  "light/sheet": ["#ffffff", "#ffffff1a"],
  "light/row": ["#ffffff", "#ffffff24"],
  "light/control": ["#ffffff66", "#ffffff40"],
  "light/hero": ["#ffffff38", "#ffffff33"],
  "shadow/contact": ["#2c395a1a", "#00000059"],
  "shadow/near": ["#29395f12", "#00000040"],
  "shadow/far": ["#29395f14", "#00000047"],
  "shadow/bar": ["#29395f0f", "#00000038"],
  "shadow/deep": ["#19357833", "#0000004d"],
  "shadow/hero": ["#13276440", "#00000080"],
  "shadow/cut": ["#818ba1", "#000000a6"],
  "shadow/cut-primary": ["#15338a", "#000000a6"],
  "shadow/inset": ["#2e3a552e", "#0000008c"],

  "overlay/scrim": ["#1a213670", "#000000a6"],
  "canvas/page": ["#e6e9f0", "#0a0d13"],
  "color/warning": ["#8a5200", "#ffbe5c"],
  "warning/fill": ["#fdf0dc", "#33261a"],

  // charts and tables
  "chart/checkpoint": ["#c47500", "#ffb340"],
  "color/checkpoint": ["#c47500", "#ffb340"],
  "hatch/strong": ["#4d55660d", "#a5aec20d"],
  "hatch/none": ["#4d556600", "#a5aec200"],
  "area/top": ["#2d5ed44d", "#7caafe4d"],
  "area/mid-1": ["#3666d529", "#73a3fc26"],
  "area/mid-2": ["#3f6dd70f", "#6d9df50d"],
  "area/bottom": ["#3f6dd700", "#6d9df500"],
  "mark/best": ["#0b6e4847", "#3ddc9747"],
  "mark/worst": ["#b8213fb3", "#ff8098b3"],
  "category/outbound": ["#2456cf", "#7aa6ff"],
  "category/lunch": ["#1d3f8f", "#a9c5ff"],
  "category/inbound": ["#6b8bd8", "#43619c"],
  "category/dinner": ["#6f727a", "#8d8f96"],
  "category/other": ["#8e9199", "#6c6f78"],
};
// Monthly returns: gain and loss laid over surface-2 at the app's own four strengths (features/overview/styles/returns.css).
const over = (base, top, t) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(base.slice(i, i + 2), 16) * (1 - t) + parseInt(top.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
// The month still in progress has the same step with 60% of its color taken out: as light as before, so it is not read as a smaller move.
const drained = (hex, t) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), gray = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; return "#" + c.map((x) => Math.round(x * (1 - t) + gray * t).toString(16).padStart(2, "0")).join(""); };
for (const sign of ["loss", "gain"]) [0.12, 0.22, 0.32, 0.44].forEach((t, i) => {
  const step = (color[`heat/${sign}-${i + 1}`] = [0, 1].map((m) => over(color["color/surface-2"][m], color["color/" + sign][m], t)));
  color[`heat/${sign}-${i + 1}-open`] = step.map((hex) => drained(hex, 0.6));
});

export const space = { "space/0": 0, "space/1": 4, "space/2": 8, "space/2-5": 12, "space/3": 16, "space/4": 24, "space/5": 40 };
export const shape = { "shape/xs": 3, "shape/bar": 5, "shape/sm": 8, "shape/md": 12, "shape/lg": 16, "shape/full": 999 };
export const size = { "size/control-compact": 36, "size/control": 48, "size/icon-empty": 40, "size/icon-large": 24, "size/icon": 20, "size/icon-small": 16 };
export const stroke = { hairline: 1, control: 1, focus: 2 };

// Type: the app's roles and its two weights (Inter ships 400 to 600).
export const type = {
  "caption/regular": [12, 400], "caption/semibold": [12, 600],
  "small/regular": [14, 400], "small/semibold": [14, 600],
  "body/regular": [16, 400], "body/semibold": [16, 600],
  "lead/semibold": [18, 600],
  "title/semibold": [22, 600],
  "figure/semibold": [28, 600],
  "display/semibold": [40, 600], // the main figure, phone
  "display-wide/semibold": [44, 600], // and desktop: 999.999,99€ still fits the 360px card
};

// Depth: what a surface does in the hierarchy decides which one it takes.
// Each layer is [kind, x, y, blur, color, spread]. A spread is drawn only on a frame that clips.
export const depth = {
  card: [["drop", 0, 24, 48, "shadow/far"], ["drop", 0, 8, 16, "shadow/near"], ["drop", 0, 2, 4, "shadow/contact"], ["inner", 0, 1, 1, "light/sheet"]],
  bar: [["drop", 0, 6, 14, "shadow/bar"], ["drop", 0, 1, 3, "shadow/contact"], ["inner", 0, 1, 1, "light/sheet"]],
  row: [["drop", 0, 5, 12, "shadow/near"], ["drop", 0, 1, 2, "shadow/contact"], ["inner", 0, 1, 1, "light/row"]],
  float: [["drop", 0, 12, 24, "shadow/far"], ["drop", 0, 4, 8, "shadow/contact"], ["inner", 0, 1, 1, "light/row"]],
  control: [["drop", 0, 5, 10, "shadow/near"], ["drop", 0, 2, 3, "shadow/contact"], ["drop", 0, 1, 0, "shadow/cut"], ["inner", 0, 1, 1, "light/control"]],
  lift: [["drop", 0, 12, 24, "shadow/far"], ["drop", 0, 5, 10, "shadow/contact"], ["drop", 0, 1, 0, "shadow/cut"], ["inner", 0, 1, 1, "light/control"]],
  primary: [["drop", 0, 5, 12, "shadow/deep"], ["drop", 0, 1, 2, "shadow/deep"], ["drop", 0, 1, 0, "shadow/cut-primary"], ["inner", 0, 1, 1, "light/control"]],
  "primary-lift": [["drop", 0, 10, 22, "shadow/deep"], ["drop", 0, 3, 6, "shadow/deep"], ["drop", 0, 1, 0, "shadow/cut-primary"], ["inner", 0, 1, 1, "light/control"]],
  hero: [["drop", 0, 28, 56, "shadow/hero"], ["drop", 0, 10, 20, "shadow/deep"], ["drop", 0, 2, 4, "shadow/contact"], ["inner", 0, 1, 1, "light/hero"]],
  well: [["inner", 0, 2, 5, "shadow/inset"], ["inner", 0, 1, 1, "shadow/inset"]],
  field: [["inner", 0, 2, 4, "shadow/contact"]],
  focus: [["drop", 0, 0, 0, "color/accent", 4], ["drop", 0, 0, 0, "color/surface", 2]],
};
