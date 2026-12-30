// Part of the page-to-SVG converter (see export-page.ts). Bundled into one script for the page by capture-svg.ts.
// Photoshop and Illustrator name a layer after its `id`, so every group gets a readable, unique one: the element's class
// (already a plain name in this app) plus what it is about, such as the heading inside a card or the fund a tile shows.
// The ids are only labels: nothing refers to them, and `data-el` stays as it was.

/** The longest qualifier, so a layer name stays readable in a panel. */
const MAX_QUALIFIER = 32;
/** How far inside an element its heading may sit for the element to take its name from it. */
const MAX_DEPTH = 2;
/**
 * Headings and name elements, in the order that says what a card or a tile is about. The classes of the expense labels
 * (Lunch, Dinner) hold amounts and whole rows, not the text beside a control, so "label" in their name says nothing here.
 */
const SUBJECT =
  "h1, h2, h3, h4, [class*='name'], [class*='title'], [class*='label']:not([class*='expense-label'], [class*='activity-label'])";

const clean = (text: string): string =>
  text
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export function makeLayerNames() {
  const used = new Set<string>();

  /** How many levels down `inner` sits inside `element`. */
  const depthIn = (element: Element, inner: Element): number => {
    let depth = 0;
    for (let at: Element | null = inner; at !== null && at !== element; at = at.parentElement) depth += 1;
    return depth;
  };

  /**
   * What an element is about: its aria-label, else the first heading or name close inside it, else its own short text.
   * A wrapper whose headings all lie deeper is about none of them, so it is left with its class name alone.
   */
  const subjectOf = (element: Element): string => {
    const labelled = element.getAttribute("aria-label");
    if (labelled !== null && labelled.trim() !== "") return labelled;
    for (const match of element.querySelectorAll(SUBJECT))
      if (depthIn(element, match) <= MAX_DEPTH) return match.textContent.replace(/\s+/g, " ").trim();
    if (element.querySelector(SUBJECT) !== null) return "";
    const text = element.textContent.replace(/\s+/g, " ").trim();
    return text.length <= MAX_QUALIFIER ? text : "";
  };

  /** A unique id for the element's group, from its class name (or tag) and its subject. */
  const layerId = (element: Element, label: string): string => {
    const subject = clean(subjectOf(element)).slice(0, MAX_QUALIFIER).replace(/-+$/, "");
    // `c1`, `c2`... are the ids of clip paths.
    const base = clean(label) === "" ? "layer" : clean(label);
    const name = subject === "" || subject.toLowerCase() === base.toLowerCase() ? base : `${base}_${subject}`;
    const safe = /^c\d+$/.test(name) ? `layer_${name}` : name;
    let id = safe;
    for (let count = 2; used.has(id); count += 1) id = `${safe}_${String(count)}`;
    used.add(id);
    return id;
  };

  return { layerId };
}
