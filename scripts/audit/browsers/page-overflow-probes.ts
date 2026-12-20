// What the page overflow audit asks each page, as scripts that run inside it, and the reports they return. They are
// strings, not functions, because they run in the browser. The checks that read the reports are in page-overflow.ts.

/** What the page reports: the sizes, the tables that are not contained, and the boxes that pass the right edge. */
export const MEASURE = `(() => {
  const root = document.documentElement;
  const width = root.clientWidth;
  const clips = (value) => value === "auto" || value === "scroll" || value === "hidden" || value === "clip";
  const scrolls = (value) => value === "auto" || value === "scroll";
  const nearest = (element) => {
    for (let parent = element.parentElement; parent !== null; parent = parent.parentElement) {
      if (parent === document.body || parent === root) return null;
      if (clips(getComputedStyle(parent).overflowX)) return parent;
    }
    return null;
  };
  const label = (element) => element.tagName.toLowerCase() + "." + String(element.className).split(" ")[0];
  const uncontained = [];
  for (const table of document.querySelectorAll("table")) {
    const box = table.getBoundingClientRect();
    if (box.width === 0) continue;
    const region = nearest(table);
    const room = region === null ? width : region.clientWidth;
    if (box.width <= room + 0.5) continue;
    if (region === null || !scrolls(getComputedStyle(region).overflowX)) uncontained.push(label(table) + " " + Math.round(box.width) + ">" + Math.round(room));
  }
  const past = [];
  for (const element of document.body.querySelectorAll("*")) {
    const box = element.getBoundingClientRect();
    if (box.width <= 1 || box.height <= 1) continue;
    if (box.right <= width + 0.5) continue;
    if (getComputedStyle(element).position === "fixed") continue;
    if (nearest(element) !== null) continue;
    past.push(label(element) + " right=" + Math.round(box.right));
  }
  return { width, scrollWidth: root.scrollWidth, uncontained, past: past.slice(0, 6) };
})()`;

/**
 * What is moving when a measurement fails, for its message only: every running animation with its target, the
 * properties it animates, how far it is and how long it lasts, and the target's computed transform and translate.
 * Release 47778536322 found boxes shifted 224px in the Safari engine on CI and nowhere else, so a failure now names
 * what moved them. It changes no check and no wait.
 */
export const MOTION = `(() => {
  const label = (node) => node instanceof Element ? node.tagName.toLowerCase() + "." + String(node.className).split(" ")[0] : String(node);
  return document.getAnimations().filter((animation) => animation.playState === "running").slice(0, 12).map((animation) => {
    const effect = animation.effect;
    const target = effect?.target ?? null;
    const timing = effect?.getComputedTiming?.() ?? {};
    const props = [...new Set((effect?.getKeyframes?.() ?? []).flatMap((frame) => Object.keys(frame)))].filter((key) => !["offset", "computedOffset", "easing", "composite"].includes(key));
    const style = target instanceof Element ? getComputedStyle(target) : null;
    const name = animation.animationName ?? animation.transitionProperty ?? animation.id ?? "";
    return label(target) + (effect?.pseudoElement ?? "") + " " + (name ? name + " " : "") + "[" + props.join(",") + "] " +
      Math.round(Number(animation.currentTime ?? 0)) + "/" + Math.round(Number(timing.endTime ?? 0)) + "ms" +
      (style === null ? "" : " transform=" + style.transform + " translate=" + style.translate);
  });
})()`;

/**
 * Why a page is too wide, for a failed measurement's message only: from each box past the right edge (the first three
 * that no ancestor clips), the chain of its widest children down to the one that forces the width, each with its
 * box, its min-content and max-content widths, white-space and the computed sizes that could set it; then whether a
 * view transition is active, the root's theme attributes and the first notice's colours. Min-content and max-content
 * are read by setting the element's width for a moment and putting it back at once; this runs only after a check has
 * failed. Release 47778536322 found the Portfolio laid out 512px wide at 320px in the Safari engine on CI only.
 */
export const WIDEST = `(() => {
  const root = document.documentElement;
  const width = root.clientWidth;
  const label = (node) => node.tagName.toLowerCase() + (typeof node.className === "string" && node.className ? "." + node.className.trim().split(/\\s+/).join(".") : "");
  const intrinsic = (node, value) => {
    const before = node.style.getPropertyValue("width");
    const priority = node.style.getPropertyPriority("width");
    node.style.setProperty("width", value, "important");
    const measured = Math.round(node.getBoundingClientRect().width);
    if (before) node.style.setProperty("width", before, priority); else node.style.removeProperty("width");
    return measured;
  };
  const describe = (node) => {
    const style = getComputedStyle(node);
    const box = node.getBoundingClientRect();
    const parent = node.parentElement === null ? null : getComputedStyle(node.parentElement);
    return label(node) + " box=" + Math.round(box.left) + ".." + Math.round(box.right) + " min=" + intrinsic(node, "min-content") +
      " max=" + intrinsic(node, "max-content") + " ws=" + style.whiteSpace + " width=" + style.width + " min-width=" + style.minWidth +
      " flex-basis=" + style.flexBasis + (node.style.cssText ? " inline=[" + node.style.cssText + "]" : "") +
      (parent !== null && parent.display.includes("grid") ? " in-grid=[" + parent.gridTemplateColumns + "]" : "") +
      (style.display.includes("grid") ? " grid=[" + style.gridTemplateColumns + "]" : "");
  };
  const clipped = (node) => {
    for (let up = node.parentElement; up !== null && up !== document.body && up !== root; up = up.parentElement)
      if (["auto", "scroll", "hidden", "clip"].includes(getComputedStyle(up).overflowX)) return true;
    return false;
  };
  const tops = [];
  for (const node of document.body.querySelectorAll("*")) {
    if (tops.length === 3) break;
    const box = node.getBoundingClientRect();
    if (box.width <= 1 || box.height <= 1 || box.right <= width + 0.5) continue;
    if (getComputedStyle(node).position === "fixed" || clipped(node)) continue;
    if (tops.some((top) => top.contains(node))) continue;
    tops.push(node);
  }
  const chains = tops.map((top) => {
    const chain = [];
    for (let node = top; node !== null && chain.length < 10; ) {
      chain.push(describe(node));
      let widest = null;
      for (const child of node.children) {
        const right = child.getBoundingClientRect().right;
        if (widest === null || right > widest.getBoundingClientRect().right) widest = child;
      }
      node = widest;
    }
    return chain.join(" > ");
  });
  const notice = document.querySelector(".notice");
  const colours = notice === null ? "no notice" : (() => { const style = getComputedStyle(notice); return "background=" + style.backgroundColor + " shadow=" + style.boxShadow + " color=" + style.color; })();
  const attribute = (name) => name + "=" + (root.getAttribute(name) ?? "absent");
  return {
    chains,
    state: "view transition " + (document.activeViewTransition ? "active" : root.matches?.(":active-view-transition") ? "active" : "none") +
      "; " + ["data-theme", "data-theme-quiet", "data-theme-reveal"].map(attribute).join(", ") +
      "; color-scheme=" + getComputedStyle(root).colorScheme + "; notice " + colours,
  };
})()`;

/**
 * Every animation on the page with its target, properties, progress, length and state, for a failed assertion's
 * message only.
 */
export const ANIMATIONS = `document.getAnimations().slice(0, 16).map((animation) => {
  const effect = animation.effect;
  const target = effect?.target ?? null;
  const timing = effect?.getComputedTiming?.() ?? {};
  const props = [...new Set((effect?.getKeyframes?.() ?? []).flatMap((frame) => Object.keys(frame)))].filter((key) => !["offset", "computedOffset", "easing", "composite"].includes(key));
  const name = target instanceof Element ? target.tagName.toLowerCase() + "." + String(target.className).split(" ")[0] : String(target);
  return name + (effect?.pseudoElement ?? "") + " " + (animation.animationName ?? animation.transitionProperty ?? "") + " [" + props.join(",") + "] " +
    Math.round(Number(animation.currentTime ?? 0)) + "/" + Math.round(Number(timing.endTime ?? 0)) + "ms " + animation.playState;
})`;

/**
 * How many frames the page draws in half a second, for a failed assertion's message only: none means the page is not
 * being rendered, so every animation on it sits at its start. The half second is kept by a timer, which runs without
 * frames.
 */
export const FRAMES = `new Promise((done) => {
  let frames = 0;
  let counting = true;
  const tick = () => {
    if (!counting) return;
    frames += 1;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  setTimeout(() => {
    counting = false;
    done(frames);
  }, 500);
})`;

export interface Measurement {
  readonly width: number;
  readonly scrollWidth: number;
  readonly uncontained: readonly string[];
  readonly past: readonly string[];
}

/**
 * The period tabs (Portfolio and Fund). Below 23rem the six tabs share the card's width, an owner-delegated exception
 * recorded in docs/operations/web-quality.md: at least 40px wide there, 48px from 23rem up, and never past the card. The
 * underline is measured from the chosen tab's label (range-selector.tsx), so it must sit exactly under it whatever the
 * width: its left edge and width equal the label's and its bottom the tab's within half a pixel, for the first and the
 * last option, and it is 2px tall. A screen with several selectors (a fund's page has one on each chart) has each measured
 * on its own, `which` being its place among them. (Until the 2026-12-10 redesign this measured a raised surface over the whole button.)
 */
export const selectorScript = (selector: string, which = 0): string => `(() => {
  const group = document.querySelectorAll(${JSON.stringify(selector)})[${String(which)}] ?? null;
  if (group === null) return null;
  const buttons = [...group.querySelectorAll("button")];
  const chosen = buttons.findIndex((button) => button.getAttribute("aria-pressed") === "true");
  const box = group.getBoundingClientRect();
  const line = group.querySelector(":scope > .tab-underline").getBoundingClientRect();
  const target = buttons[chosen].getBoundingClientRect();
  const label = buttons[chosen].querySelector(".range-tab-label").getBoundingClientRect();
  const card = group.closest(".chart,.card").getBoundingClientRect();
  return {
    width: window.innerWidth,
    smallest: Math.min(...buttons.map((button) => button.getBoundingClientRect().width)),
    height: target.height,
    group: box.height,
    drift: Math.abs(line.left - label.left),
    bottomDrift: Math.abs(line.bottom - target.bottom),
    underlineWidthDrift: Math.abs(line.width - label.width),
    underlineHeightDrift: Math.abs(line.height - 2),
    pastCard: Math.max(0, box.right - card.right, ...buttons.map((button) => button.getBoundingClientRect().right - box.right)),
    chosen,
  };
})()`;

/** The tab that has keyboard focus: its ring is drawn, and no container that clips cuts it off. */
export const FOCUS = `(() => {
  const element = document.activeElement;
  if (element === null || element.tagName !== "BUTTON") return null;
  const style = getComputedStyle(element);
  const box = element.getBoundingClientRect();
  const ring = style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0 ? parseFloat(style.outlineWidth) + Math.max(parseFloat(style.outlineOffset), 0) : 0;
  const shadow = style.boxShadow !== "none";
  const reach = Math.max(ring, shadow ? 6 : 0);
  let region = null;
  for (let parent = element.parentElement; parent !== null && parent !== document.body; parent = parent.parentElement) {
    const x = getComputedStyle(parent).overflowX;
    const y = getComputedStyle(parent).overflowY;
    if ([x, y].some((value) => value === "auto" || value === "scroll" || value === "hidden" || value === "clip")) { region = parent; break; }
  }
  const view = region === null ? { left: 0, top: -1e9, right: window.innerWidth, bottom: 1e9 } : region.getBoundingClientRect();
  return {
    drawn: ring > 0 || shadow,
    cut: box.left - reach < view.left - 0.5 || box.right + reach > view.right + 0.5 || box.top - reach < view.top - 0.5 || box.bottom + reach > view.bottom + 0.5,
  };
})()`;

export interface SelectorReport {
  readonly width: number;
  readonly smallest: number;
  readonly height: number;
  readonly group: number;
  readonly drift: number;
  readonly bottomDrift: number;
  readonly underlineWidthDrift: number;
  readonly underlineHeightDrift: number;
  readonly pastCard: number;
  readonly chosen: number;
}

export interface FocusReport {
  readonly drawn: boolean;
  readonly cut: boolean;
}

/**
 * The compact desktop control tier (app/styles/controls-compact.css, docs/operations/web-quality.md). A compact control is
 * drawn 36px or 40px high and carries a hit box, an ::after laid over it. From 1024px: every hit box is at least 48 by 48,
 * the control is no taller than 40px, the hit box is centred on it, no hit box overlaps another control's box, and no
 * hit box is cut by an ancestor that clips or reaches past the window. Below 1024px no control has a hit box at all and the
 * controls are the usual 48px. The one exception is the section bar's chips (web-quality.md, Section bar): they carry a
 * hit box at every width, are not counted as compact, and their hit boxes are held to the same rules at every width.
 */
export const CONTROLS = `(() => {
  // The content of a closed disclosure is not on screen, though some engines still give it a box.
  const closedBeneath = (element) => {
    for (let node = element.parentElement; node !== null; node = node.parentElement) {
      if (node.tagName === "DETAILS" && !node.open) return !(element.tagName === "SUMMARY" && element.parentElement === node);
    }
    return false;
  };
  const targets = [...document.querySelectorAll("a[href],button,summary,input:not([type=hidden]),select,textarea,[role=button],[role=tab]")]
    .filter((element) => {
      const box = element.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && !element.closest("svg") && getComputedStyle(element).visibility !== "hidden" && !element.matches(".skip-link,a.stretched") && !closedBeneath(element);
    });
  const clips = (value) => value === "auto" || value === "scroll" || value === "hidden" || value === "clip";
  const boxes = targets.map((element) => {
    const box = element.getBoundingClientRect();
    const after = getComputedStyle(element, "::after");
    const hit = after.position === "absolute" && after.content !== "none" && after.content !== "normal";
    const top = hit ? parseFloat(after.top) : 0;
    const left = hit ? parseFloat(after.left) : 0;
    const bottom = hit ? parseFloat(after.bottom) : 0;
    const right = hit ? parseFloat(after.right) : 0;
    const rect = { x: box.left + left, y: box.top + top, w: box.width - left - right, h: box.height - top - bottom };
    return { element, box, hit, top, bottom, rect, name: element.tagName.toLowerCase() + "." + (String(element.className).split(" ").filter(Boolean)[0] ?? "") + " " + (element.textContent ?? "").trim().slice(0, 16) };
  });
  const found = { width: window.innerWidth, compact: 0, small: [], tall: [], offCentre: [], overlaps: [], clipped: [], rows: [] };
  for (const item of boxes) {
    if (!item.hit) continue;
    if (!item.element.matches(".page-nav-item")) found.compact += 1;
    if (item.rect.w < 47.5 || item.rect.h < 47.5) found.small.push(item.name + " " + Math.round(item.rect.w) + "x" + Math.round(item.rect.h));
    if (item.box.height > 40.5) found.tall.push(item.name + " " + Math.round(item.box.height) + "px");
    // Beside a taller field in the same row, a compact control shares its vertical centre.
    for (const sibling of item.element.parentElement === null ? [] : [...item.element.parentElement.children]) {
      if (sibling === item.element) continue;
      const near = sibling.getBoundingClientRect();
      const shared = Math.min(item.box.bottom, near.bottom) - Math.max(item.box.top, near.top);
      const holdsTarget = sibling.matches("input,select,textarea,button,a[href]") || sibling.querySelector("input,select,textarea") !== null;
      if (!holdsTarget || near.height < 1 || shared < 0.5 * Math.min(item.box.height, near.height)) continue;
      const apart = Math.abs(item.box.top + item.box.height / 2 - (near.top + near.height / 2));
      if (apart > 0.5) found.rows.push(item.name + " is " + apart.toFixed(1) + "px off the centre of " + sibling.tagName.toLowerCase() + "." + (String(sibling.className).split(" ")[0] ?? ""));
    }
    if (Math.abs(item.top - item.bottom) > 0.5) found.offCentre.push(item.name);
    let region = null;
    for (let parent = item.element.parentElement; parent !== null; parent = parent.parentElement) {
      if (parent === document.body || parent === document.documentElement) break;
      if (clips(getComputedStyle(parent).overflowX) || clips(getComputedStyle(parent).overflowY)) { region = parent; break; }
    }
    const view = region === null ? { left: 0, top: -1e9, right: document.documentElement.clientWidth, bottom: 1e9 } : region.getBoundingClientRect();
    if (item.rect.x < view.left - 0.5 || item.rect.x + item.rect.w > view.right + 0.5 || item.rect.y < view.top - 0.5 || item.rect.y + item.rect.h > view.bottom + 0.5) found.clipped.push(item.name);
    for (const other of boxes) {
      if (other === item || item.element.contains(other.element) || other.element.contains(item.element)) continue;
      const across = Math.min(item.rect.x + item.rect.w, other.rect.x + other.rect.w) - Math.max(item.rect.x, other.rect.x);
      const down = Math.min(item.rect.y + item.rect.h, other.rect.y + other.rect.h) - Math.max(item.rect.y, other.rect.y);
      if (across > 0.5 && down > 0.5) found.overlaps.push(item.name + " / " + other.name);
    }
  }
  return found;
})()`;

export interface ControlReport {
  readonly width: number;
  readonly compact: number;
  readonly small: readonly string[];
  readonly tall: readonly string[];
  readonly offCentre: readonly string[];
  readonly overlaps: readonly string[];
  readonly clipped: readonly string[];
  readonly rows: readonly string[];
}
