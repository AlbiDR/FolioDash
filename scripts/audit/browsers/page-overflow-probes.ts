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
 * One of several options in a track: a chart's period and Activity's view (range-selector.tsx). The thumb is measured from
 * the chosen option, so all four of its sides must match that option's within half a pixel, for the first and the last
 * option and at every width. Every option keeps a hit box 48px high, and the track stays in its card. A screen with several
 * selectors (a fund's page has one on each chart) has each measured on its own, `which` being its place among them.
 */
export const selectorScript = (selector: string, which = 0): string => `(() => {
  const group = document.querySelectorAll(${JSON.stringify(selector)})[${String(which)}] ?? null;
  if (group === null) return null;
  const buttons = [...group.querySelectorAll("button")];
  const chosen = buttons.findIndex((button) => button.getAttribute("aria-pressed") === "true");
  const box = group.getBoundingClientRect();
  const thumb = group.querySelector(":scope > .choice-thumb").getBoundingClientRect();
  const target = buttons[chosen].getBoundingClientRect();
  const hit = getComputedStyle(buttons[chosen], "::after");
  const card = (group.closest(".chart,.card") ?? group.closest(".dash")).getBoundingClientRect();
  return {
    width: window.innerWidth,
    smallest: Math.min(...buttons.map((button) => button.getBoundingClientRect().width)),
    height: target.height - parseFloat(hit.top) - parseFloat(hit.bottom),
    group: box.height,
    drift: Math.max(...["left", "right", "top", "bottom"].map((side) => Math.abs(thumb[side] - target[side]))),
    pastCard: Math.max(0, box.right - card.right, ...buttons.map((button) => button.getBoundingClientRect().right - box.right)),
    chosen,
  };
})()`;

export interface SelectorReport {
  readonly width: number;
  readonly smallest: number;
  /** The height of the chosen option's hit box. */
  readonly height: number;
  readonly group: number;
  /** How far the thumb is from the chosen option, on the worst of its four sides. */
  readonly drift: number;
  readonly pastCard: number;
  readonly chosen: number;
}

/**
 * The compact desktop control tier (app/styles/controls-compact.css, docs/operations/web-quality.md). A compact control is
 * drawn 40px high and carries a hit box, an ::after laid over it. From 1024px: every hit box is at least 48 by 48,
 * the control is no taller than 40px (48px beside a primary, and a primary itself), a button that waits unseen and unpressable is left out, the hit box is centred on it, no hit box overlaps another control's box, and no
 * hit box is cut by an ancestor that clips or reaches past the window. Below 1024px a button has no hit box and is the usual 48px.
 * The parts web-quality.md names as smaller at every width (the options in a track, the icon buttons, the amounts button and
 * the chips of the top bar) carry a hit box at every width, are not counted as compact, and are held to the same rules at
 * every width. Nor is a sidebar item counted: it is on every wide screen, so counting it would let a screen's own compact
 * controls go missing unseen.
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
      return box.width > 0 && box.height > 0 && !element.closest("svg") && getComputedStyle(element).visibility !== "hidden" && !element.matches(".skip-link,a.stretched") && getComputedStyle(element).pointerEvents !== "none" && !closedBeneath(element);
    });
  const clips = (value) => value === "auto" || value === "scroll" || value === "hidden" || value === "clip";
  // The bottom bar floats over the page, so a control under it now is no overlap as long as scrolling to the end of the page
  // brings it out above the bar. What is pinned to the window itself does not scroll clear, so it always counts.
  const pinned = (element) => {
    for (let node = element; node !== null; node = node.parentElement) {
      if (["fixed", "sticky"].includes(getComputedStyle(node).position)) return true;
    }
    return false;
  };
  const bar = document.querySelector(".main-nav");
  const floats = bar !== null && getComputedStyle(bar).position === "fixed" && window.innerWidth < 1024;
  const root = document.documentElement;
  const left = root.scrollHeight - window.innerHeight - window.scrollY;
  const clears = (a, b) => {
    if (!floats || bar.contains(a.element) === bar.contains(b.element)) return false;
    const under = bar.contains(a.element) ? b : a;
    return !pinned(under.element) && under.rect.y + under.rect.h - left <= bar.getBoundingClientRect().top;
  };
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
    if (!item.element.matches(".choice-track button,.icon-button,.privacy-toggle,.nav-link,.status-chip")) found.compact += 1;
    // On a phone a chart's seven periods share the card's width, down to 24px, and on the narrowest ones a step beside the
    // chart's title is 40px wide (web-quality.md).
    const shares = (size, below) => window.innerWidth < below && item.element.matches("[data-size=" + size + "] > button");
    const floor = shares("range", 640) ? 23.5 : shares("step", 368) ? 39.5 : 47.5;
    if (item.rect.w < floor || item.rect.h < 47.5) found.small.push(item.name + " " + Math.round(item.rect.w) + "x" + Math.round(item.rect.h));
    // Beside the primary, which keeps its 48px, the secondary answer is as tall as it (controls-compact.css).
    // One that comes and goes stands in a room of its own (show-when.tsx), and that room is what stands beside the primary.
    const place = item.element.parentElement?.matches(".presence > .presence-content") ? item.element.closest(".presence") : item.element;
    const besidePrimary = place.parentElement?.querySelector(":scope > .primary, :scope > .reveal-gate > .primary") != null;
    if (item.box.height > (besidePrimary ? 48.5 : 40.5)) found.tall.push(item.name + " " + Math.round(item.box.height) + "px");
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
      if (clears(item, other)) continue;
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
