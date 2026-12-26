// Source: Astryx useAnnounce (@astryxdesign/core 0.7.28, src/hooks/useAnnounce.ts) and its FieldStatus announcement.
// MIT License, Copyright (c) 2026 Meta Platforms, Inc. Ported with FolioDash's names; departures are recorded in
// docs/design/astryx-reference.md (pattern register) and the library notice is kept in docs/design/component-sources.md.
// Departures: FolioDash opens no modal dialog, so the route into a modal's own region is left out; the regions take the
// shared `visually-hidden` class; and the words to speak are read from what is shown (see `spokenText`).

/** How a message is spoken: `polite` waits its turn, `urgent` interrupts and is kept for errors. */
export type Urgency = "polite" | "urgent";

/** Screen readers need this long to read a message. Clearing it then keeps stale words out of the page. */
const CLEAR_DELAY_MS = 2000;

interface Region {
  readonly element: HTMLElement;
  /** Messages written before the region shows them: one frame shows them together, in order, each once. */
  waiting: string[];
  frame: number | null;
  clear: ReturnType<typeof setTimeout> | null;
}

let regions: Record<Urgency, Region> | null = null;

function createRegion(urgency: Urgency): Region {
  const element = document.createElement("div");
  element.className = "visually-hidden";
  element.dataset.announcer = urgency;
  element.setAttribute("role", urgency === "urgent" ? "alert" : "status");
  element.setAttribute("aria-live", urgency === "urgent" ? "assertive" : "polite");
  element.setAttribute("aria-atomic", "true");
  document.body.append(element);
  return { element, waiting: [], frame: null, clear: null };
}

/**
 * The two regions every message is spoken through, made once and kept on the page. Many screen readers do not speak a
 * live region that arrives together with its words, but do speak a change of words in one that is already there, so
 * call this as soon as a screen that may speak is shown.
 */
export function prepareAnnouncer(): void {
  if (regions === null) regions = { polite: createRegion("polite"), urgent: createRegion("urgent") };
  // A test's cleanup can take a region off the page; it is put back.
  for (const region of Object.values(regions)) if (!region.element.isConnected) document.body.append(region.element);
}

/**
 * Speaks `message` through the shared region for its urgency. The region is emptied first and the words are written in
 * the next frame, so a message equal to the last one is still heard; messages in the same frame are joined in order and
 * an identical repeat is kept once. The words are cleared a little later, so nobody finds them there afterwards.
 *
 * @catalogue Messages and status
 * @instead `role="status"`, `role="alert"` or `aria-live` written on an element
 */
export function announce(message: string, urgency: Urgency = "polite"): void {
  const words = message.replace(/\s+/gu, " ").trim();
  if (words === "") return;
  prepareAnnouncer();
  const region = (regions as Record<Urgency, Region>)[urgency];
  if (!region.waiting.includes(words)) region.waiting.push(words);
  if (region.frame === null) {
    region.element.textContent = "";
    region.frame = requestAnimationFrame(() => {
      region.frame = null;
      region.element.textContent = region.waiting.join(" ");
      region.waiting = [];
    });
  }
  if (region.clear !== null) clearTimeout(region.clear);
  region.clear = setTimeout(() => {
    region.clear = null;
    region.element.textContent = "";
  }, CLEAR_DELAY_MS);
}

/**
 * The words a screen reader would read in `root`: text, a labelled image by its label (a hidden amount is "Amount
 * hidden", never its mask), and nothing a part hides from it, a button inside it says, or a part inside it that speaks
 * for itself (it carries `data-spoken` with its urgency).
 */
export function spokenText(root: Element): string {
  return wordsIn(root, (part) => getComputedStyle(part).display !== "inline");
}

/** Changes whenever the spoken words do, and asks for no style: that would make a page that opens wait for its layout. */
export function spokenKey(root: Element): string {
  return wordsIn(root, () => true);
}

function wordsIn(root: Element, standsApart: (part: Element) => boolean): string {
  const parts: string[] = [];
  const walk = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push(node.textContent ?? "");
      return;
    }
    if (!(node instanceof Element)) return;
    if (node.getAttribute("aria-hidden") === "true" || node instanceof HTMLButtonElement) return;
    if (node.hasAttribute("data-spoken")) return;
    const label = node.getAttribute("aria-label");
    if (label !== null && node.getAttribute("role") === "img") {
      parts.push(` ${label} `);
      return;
    }
    const block = standsApart(node);
    if (block) parts.push(" ");
    for (const child of Array.from(node.childNodes)) walk(child);
    if (block) parts.push(" ");
  };
  for (const child of Array.from(root.childNodes)) walk(child);
  return parts.join("").replace(/\s+/gu, " ").trim();
}
