// Page side of the contrast probe, the entry point. axe reads a word against one solid color and answers "cannot tell"
// when it stands on a gradient, or when it cannot follow what lies behind it. Those answers are not failures, so the
// audit used to drop them. This measures every one of them, and a gradient counts as its worst color.
import type axeCore from "axe-core";
import type { ValueCards } from "./value-card.ts";
import { hex, lowestContrast, type Layer } from "./painted-colors.ts";
import { ancestors, colorOf, fadedGroups, layersOf } from "./surfaces.ts";

declare const axe: typeof axeCore & {
  readonly commons: { readonly dom: { readonly getTextElementStack: (element: Element) => Element[][] } };
};

export interface MeasuredWord {
  readonly target: string;
  readonly text: string;
  /** Why axe could not tell. */
  readonly reason: string;
  readonly needed: number;
  readonly onValueCard: boolean;
  /** Null when this probe cannot tell either; `note` says why, and the audit fails. */
  readonly ratio: number | null;
  readonly note: string;
}
export interface WordReport {
  readonly words: readonly MeasuredWord[];
  readonly valueCards: ValueCards;
}

/** Every deep card: the value cards, and the totals of Expenses and Activity on the same surface. */
const DEEP_CARD = ".hero";
/** axe cannot tell the contrast of any word on a card with a picture behind it, so those words must be measured here. */
const hasPicture = (card: Element): boolean =>
  [null, "::before", "::after"].some((part) => getComputedStyle(card, part).backgroundImage !== "none");

/** The boxes of the element's own words, each cut to the middle half of its height, where the letters are. */
function wordBoxes(element: Element): DOMRect[] {
  const boxes = [...element.childNodes]
    .filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim() !== "")
    .flatMap((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return [...range.getClientRects()];
    })
    .filter((box) => box.width > 0 && box.height > 0);
  return (boxes.length > 0 ? boxes : [element.getBoundingClientRect()]).map(
    (box) => new DOMRect(box.x, box.y + box.height / 4, box.width, box.height / 2),
  );
}

/** Something above the word at least this solid is a bar or a pinned cell the word has scrolled under, not a tint. */
const COVERS = 0.5;

interface Surroundings {
  /** The element and everything behind it, from the front to the back. */
  readonly behind: readonly Element[];
  readonly above: readonly Element[];
}

/**
 * Sorts what axe found at the words into what lies behind them and what lies above. axe puts a surface with a negative
 * z-index, such as the pill behind the chosen page in the navigation, in front of the words it lies behind.
 */
function sorted(stack: readonly Element[], element: Element): Surroundings {
  const own = stack.indexOf(element);
  const behind = stack.slice(own);
  const above: Element[] = [];
  for (const surface of stack.slice(0, own)) {
    if (element.contains(surface)) continue;
    const path = ancestors(surface).filter((at) => !at.contains(element));
    const shared = behind.findIndex((at) => at.contains(surface));
    if (shared > 0 && path.some((at) => Number.parseInt(getComputedStyle(at).zIndex, 10) < 0))
      behind.splice(shared, 0, surface);
    else above.push(surface);
  }
  return { behind, above };
}

/** What surrounds each line of the words. Falls back to the ancestors when the words are scrolled out of view. */
function surroundings(element: Element): Surroundings[] {
  const found = axe.commons.dom
    .getTextElementStack(element)
    .filter((stack) => stack.includes(element))
    .map((stack) => sorted(stack, element));
  return found.length > 0 ? found : [{ behind: ancestors(element), above: [] }];
}

function measure(element: Element): { readonly ratio: number; readonly note: string } {
  const style = getComputedStyle(element);
  if (style.backgroundClip.includes("text")) throw new Error("its letters are filled with a picture");
  const blended = ancestors(element).find((at) => getComputedStyle(at).mixBlendMode !== "normal");
  if (blended !== undefined) throw new Error("it is blended into what lies behind it");
  const fill = element instanceof SVGElement ? style.fill : style.webkitTextFillColor;
  const word: Layer = { colors: [colorOf(fill, style.color)], groups: fadedGroups(element) };
  const boxes = wordBoxes(element);
  const stacks = surroundings(element);
  // One stack for each line of the words when axe sees every line; otherwise every line over every stack.
  const measured = stacks
    .flatMap(({ behind, above }, index) =>
      boxes
        .filter((_, line) => stacks.length !== boxes.length || line === index)
        .map((box) => {
          const tints = layersOf(above, box);
          const covered = tints.some((tint) => tint.colors.some((color) => color[3] >= COVERS));
          return lowestContrast(word, layersOf(behind, box), covered ? [] : tints);
        }),
    )
    .reduce((lowest, next) => (next.ratio < lowest.ratio ? next : lowest));
  return { ratio: measured.ratio, note: `${hex(measured.word)} on ${hex(measured.behind)}` };
}

/** Runs axe's contrast rule, measures every word it left undecided, and counts what became of the value card's words. */
export async function measureUndecidedWords(): Promise<WordReport> {
  const result = await axe.run(document, { runOnly: ["color-contrast"], elementRef: true });
  const undecided = result.incomplete.flatMap((rule) => rule.nodes);
  axe.setup(document.documentElement);
  try {
    const words = undecided.map((node): MeasuredWord => {
      const data = (node.any[0]?.data ?? {}) as { messageKey?: string; expectedContrastRatio?: string };
      const element = node.element as Element | undefined;
      const about = {
        target: node.target.map(String).join(" "),
        text: (element?.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40),
        reason: data.messageKey ?? "unknown",
        needed: Number.parseFloat(data.expectedContrastRatio ?? "4.5"),
        onValueCard: element !== undefined && element.closest(DEEP_CARD) !== null,
      };
      try {
        if (element === undefined) throw new Error("axe gave no element");
        return { ...about, ...measure(element) };
      } catch (error) {
        return { ...about, ratio: null, note: error instanceof Error ? error.message : String(error) };
      }
    });
    const cards = [...document.querySelectorAll(DEEP_CARD)].filter((card) => card.getClientRects().length > 0);
    const onCard = (nodes: readonly { readonly element?: unknown }[]): number =>
      nodes.filter(({ element }) => element instanceof Element && element.closest(DEEP_CARD) !== null).length;
    return {
      words,
      valueCards: {
        cards: cards.length,
        withPicture: cards.filter(hasPicture).length,
        judged: onCard([...result.passes, ...result.violations].flatMap((rule) => rule.nodes)),
        measured: words.filter(({ onValueCard }) => onValueCard).length,
      },
    };
  } finally {
    axe.teardown();
  }
}
