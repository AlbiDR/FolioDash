import type { InkStyle } from "./veil-ink";

/** What an amount's place on the page says about the way it is drawn: read once, before anything is drawn. */
export interface Place {
  readonly style: InkStyle;
  /** Something follows it on its line, which its own line must not run over. */
  readonly followed: boolean;
  /** The color of the figure, also while the amount itself already has the color of the mask. */
  readonly ink: string;
  /** How far down the screen it stands, in pixels. */
  readonly top: number;
}

/** The blocks that are left undrawn out of sight (list-row.css), each with whether it is: read once for all its amounts. */
const blocks = new Map<Element, boolean>();

/** Whether an amount stands in a block out of sight. Reading the amount itself would make the browser lay that block out. */
function inFarBlock(element: Element): boolean {
  const block = element.closest(".drawn-in-sight");
  if (block === null) return false;
  const known = blocks.get(block);
  if (known !== undefined) return known;
  const { top, bottom } = block.getBoundingClientRect();
  const far = bottom <= 0 || top >= window.innerHeight;
  blocks.set(block, far);
  return far;
}

/** Forgets where the blocks stood, once every amount of a press has been read. */
export function forgetBlocks(): void {
  blocks.clear();
}

/** Whether a figure can be seen: inside the window and inside every ancestor that clips it sideways, such as a table. */
function inView(element: Element, bounds: DOMRect): boolean {
  if (bounds.width === 0 || bounds.bottom <= 0 || bounds.top >= window.innerHeight) return false;
  if (bounds.right <= 0 || bounds.left >= window.innerWidth) return false;
  if (!element.checkVisibility({ visibilityProperty: true })) return false;
  for (let parent = element.parentElement; parent !== null; parent = parent.parentElement) {
    if (getComputedStyle(parent).overflowX === "visible") continue;
    const clip = parent.getBoundingClientRect();
    if (bounds.right <= clip.left || bounds.left >= clip.right) return false;
  }
  return true;
}

/** Whether words or figures stand after `element` on its line: they move up in the frame it is hidden. */
function isFollowed(element: Element): boolean {
  for (let node = element; ; node = node.parentElement as Element) {
    const next = node.nextSibling;
    if (next !== null && (next.textContent ?? "").trim() !== "") return true;
    const parent = node.parentElement;
    if (parent === null || !getComputedStyle(parent).display.startsWith("inline")) return false;
  }
}

/** Where the text of an amount starts and ends across the page, without what is drawn over it. */
export function textSpan(text: Text): readonly [left: number, right: number] {
  const letters = document.createRange();
  letters.selectNodeContents(text);
  const { left, right } = letters.getBoundingClientRect();
  return [left, right];
}

const styles = new Map<string, InkStyle>();

/** The measures of the text of `element`, taken from the page once for each style there is. */
function inkStyle(style: CSSStyleDeclaration): InkStyle {
  const size = parseFloat(style.fontSize);
  const key = [style.fontFamily, style.fontWeight, String(size), style.letterSpacing].join(" ");
  const known = styles.get(key);
  if (known !== undefined) return known;
  const probe = document.createElement("veil-ink");
  probe.className = "veil-probe";
  probe.ariaHidden = "true";
  probe.style.fontFamily = style.fontFamily;
  probe.style.fontWeight = style.fontWeight;
  probe.style.fontSize = style.fontSize;
  probe.style.letterSpacing = style.letterSpacing;
  document.body.append(probe);
  const room = (character: string): number => {
    probe.textContent = character.repeat(20);
    return (probe.getBoundingClientRect().width / size) * 5;
  };
  const spacing = ((parseFloat(style.letterSpacing) || 0) / size) * 100;
  const measured = {
    key,
    size,
    pitch: room("\u2022"),
    spacing,
    digit: room("0"),
    point: room("\u02d9"),
    comma: room(","),
  };
  probe.remove();
  // Measured before the page's own font has arrived, it is right for now only.
  if (document.fonts.status === "loaded") styles.set(key, measured);
  return measured;
}

/** Reads the place of an amount, or null when nobody can see it, so it simply changes. */
export function placeOf(element: HTMLElement, hidden: boolean): Place | null {
  if (inFarBlock(element)) return null;
  const bounds = element.getBoundingClientRect();
  if (!inView(element, bounds)) return null;
  const style = getComputedStyle(element);
  const figure = hidden && element.parentElement !== null ? getComputedStyle(element.parentElement) : style;
  return { style: inkStyle(style), followed: isFollowed(element), ink: figure.color, top: bounds.top };
}
