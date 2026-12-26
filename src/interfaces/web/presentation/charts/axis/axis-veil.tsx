import type { JSX, RefObject } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { MASK } from "../../privacy/privacy-choice";
import { createVeil, type Veil } from "../../privacy/veil/veil";
import { labelParts } from "../../privacy/veil/veil-ink";

/** One label on its way: what draws it, the label of the chart it stands over, and where that label was. */
interface Standing {
  readonly veil: Veil;
  readonly words: Text;
  readonly tick: SVGTextElement;
  readonly at: string;
}

const placeOnAxis = (tick: SVGTextElement): string =>
  [tick.getAttribute("x"), tick.getAttribute("y"), tick.ownerSVGElement?.getAttribute("viewBox")].join(" ");

/** Where the letters of a label end, on the line they stand on, in pixels of the page. */
function lettersOf(tick: SVGTextElement): DOMPoint | null {
  const matrix = tick.getScreenCTM();
  const last = tick.getNumberOfChars() - 1;
  return matrix === null || last < 0 ? null : tick.getEndPositionOfChar(last).matrixTransform(matrix);
}

/** A label's words in the page's own text. An empty mark after them says where they end and stand. */
function standIn(words: string): { readonly place: HTMLElement; readonly element: HTMLElement; readonly text: Text } {
  const place = document.createElement("div");
  const element = document.createElement("span");
  const text = document.createTextNode(words);
  element.className = "animated-figure masked";
  element.append(text);
  place.append(element, document.createElement("i"));
  return { place, element, text };
}

/** The labels that stand still and can be seen: one that rides the camera or has stepped aside simply changes. */
function restingLabels(axis: SVGGElement): Map<string, SVGTextElement> {
  const found = new Map<string, SVGTextElement>();
  const box = axis.ownerSVGElement?.getBoundingClientRect();
  if (box === undefined || box.bottom <= 0 || box.top >= window.innerHeight) return found;
  if (axis.closest("[data-empty]") !== null) return found;
  for (const tick of axis.querySelectorAll<SVGGElement>(":scope > [data-tick]")) {
    const text = tick.querySelector("text");
    if (text === null || text.hasAttribute("data-aside") || tick.getAnimations().length > 0) continue;
    found.set(tick.getAttribute("data-tick") ?? "", text);
  }
  return found;
}

/**
 * Hides and shows the labels of a chart's value axis with the movement of every other amount (veil.ts). The labels are
 * SVG text, which Veil cannot draw over, so each gets a stand-in of the same words and place in a layer over the plot
 * for as long as it moves. The label itself says its new words from the frame of the press and waits unseen beneath.
 *
 * @catalogue Charts
 * @instead a value axis whose labels change in one frame when amounts are hidden or shown
 */
export function AxisVeil(props: {
  readonly axis: RefObject<SVGGElement | null>;
  readonly hidden: boolean;
  /** The label of a tick as it reads while amounts are shown. */
  readonly label: (value: number) => string;
}): JSX.Element {
  const { axis, hidden, label } = props;
  const layer = useRef<HTMLDivElement>(null);
  const standing = useRef(new Map<string, Standing>());
  const before = useRef(hidden);

  useLayoutEffect(() => {
    // Another period, size or set of data draws the axis elsewhere: what is on its way ends there and then.
    for (const { veil, tick, at } of [...standing.current.values()])
      if (!tick.isConnected || placeOnAxis(tick) !== at) veil.stop();
    if (before.current === hidden) return;
    before.current = hidden;
    const over = layer.current;
    if (over === null || axis.current === null) return;
    const words = (figure: string): string => (hidden ? MASK : figure);
    const turned: { readonly veil: Veil; readonly figure: string }[] = [];
    // Every label is read before anything is written, then one stand-in is, so the page is laid out twice at most.
    const labels = [...restingLabels(axis.current)].map(([value, tick]) => ({ value, tick, at: lettersOf(tick) }));
    const places: { readonly place: HTMLElement; readonly at: DOMPoint }[] = [];
    for (const { value, tick, at } of labels) {
      const figure = label(Number(value));
      let mine = standing.current.get(value);
      if (mine === undefined) {
        if (at === null) continue;
        const { place, element, text } = standIn(words(figure));
        over.append(place);
        places.push({ place, at });
        tick.setAttribute("data-veiled", "");
        const veil = createVeil(element, {
          parts: labelParts,
          ended: () => {
            standing.current.delete(value);
            tick.removeAttribute("data-veiled");
            place.remove();
          },
        });
        mine = { veil, words: text, tick, at: placeOnAxis(tick) };
        standing.current.set(value, mine);
      } else mine.words.data = words(figure);
      turned.push({ veil: mine.veil, figure });
    }
    // They all lie in one corner, so where the letters of the first one end is where those of every one do.
    const corner = places[0]?.place.lastElementChild?.getBoundingClientRect();
    if (corner !== undefined)
      for (const { place, at } of places)
        place.style.transform = `translate(${String(at.x - corner.right)}px, ${String(at.y - corner.bottom)}px)`;
    for (const { veil, figure } of turned) veil.change(figure, hidden);
  });
  useLayoutEffect(
    () => () => {
      for (const { veil } of [...standing.current.values()]) veil.stop();
    },
    [],
  );
  return <div ref={layer} class="axis-veil" aria-hidden="true" />;
}
