import type { RefObject } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../animate";
import { onReducedMotionChange, prefersReducedMotion } from "../reduced-motion";
import "./step-camera.css";
import {
  arrivalFrames,
  departureFrames,
  type Drawn,
  PICKER_IN,
  PICKER_OUT,
  planStep,
  stepDirection,
} from "./step-plan";

/** One part as it was drawn before the step, with the copy of it that leaves. */
interface Left extends Drawn {
  readonly says: string;
  readonly copy: HTMLElement;
  readonly parent: HTMLElement;
  /** The box it is placed in. */
  readonly host: HTMLElement;
  /** Its place across the surface and down that box, and its size, without the movement it had. */
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** What a part says. One that only keeps its room says nothing. */
function saysOf(part: HTMLElement): string {
  if (getComputedStyle(part).visibility === "hidden") return "";
  return part instanceof HTMLInputElement ? part.value : part.textContent.trim();
}

const isPicker = (part: HTMLElement): boolean => part instanceof HTMLInputElement && part.type === "date";

function drawnOf(part: Element): Drawn {
  const style = getComputedStyle(part);
  const x = Number.parseFloat(style.translate);
  return { x: Number.isFinite(x) ? x : 0, opacity: Number.parseFloat(style.opacity) };
}

/** What a part may have from its place among its siblings, which a copy at another place would lose. */
const LOOK = [
  "font",
  "font-variant-numeric",
  "letter-spacing",
  "color",
  "text-align",
  "white-space",
  "padding",
  "visibility",
] as const;

/** The box a part is placed in. An element that has no box of its own cannot hold a copy in place. */
function hostOf(part: HTMLElement): HTMLElement {
  let host = part.parentElement ?? part;
  while (host.parentElement !== null && getComputedStyle(host).display === "contents") host = host.parentElement;
  return host;
}

/** What names an element or speaks for it. The states that only change how it is drawn, such as a pressed choice, stay. */
const NAMES =
  /^(id|name|for|role|tabindex|aria-(?!(pressed|checked|selected|current|expanded|disabled|invalid)$).*|data-spoken|data-veiled)$/;

/** A picture of a part: nothing in it has a name, takes the focus or can be read as text. */
function pictureOf(part: HTMLElement): HTMLElement {
  const copy = part.cloneNode(true) as HTMLElement;
  // What a clone does not take along of a list is which of its options is chosen.
  const lists = part.querySelectorAll("select");
  copy.querySelectorAll("select").forEach((list, index) => {
    list.selectedIndex = lists[index]?.selectedIndex ?? -1;
  });
  for (const extra of copy.querySelectorAll(".visually-hidden, .veil, .step-copy, dialog")) extra.remove();
  for (const element of [copy, ...copy.querySelectorAll<HTMLElement>("*")])
    for (const { name } of [...element.attributes]) if (NAMES.test(name)) element.removeAttribute(name);
  const texts = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
  const words: Text[] = [];
  while (texts.nextNode()) words.push(texts.currentNode as Text);
  for (const text of words) {
    if (text.data.trim() === "" || text.parentElement instanceof HTMLOptionElement) continue;
    const ink = document.createElement("step-ink");
    ink.dataset["c"] = text.data;
    text.replaceWith(ink);
  }
  if (copy instanceof HTMLInputElement) copy.value = (part as HTMLInputElement).value;
  const style = getComputedStyle(part);
  for (const property of LOOK) copy.style.setProperty(property, style.getPropertyValue(property));
  // As a share of the text size: a length would be handed on to every smaller line in the picture.
  copy.style.lineHeight = String(Number.parseFloat(style.lineHeight) / Number.parseFloat(style.fontSize));
  copy.classList.add("step-copy");
  copy.ariaHidden = "true";
  copy.inert = true;
  return copy;
}

/** Every part on the surface by its selector and its number there, so a part is found again when its element is new. */
function partsOf(surface: HTMLElement, selectors: readonly string[]): Map<string, HTMLElement> {
  const parts = new Map<string, HTMLElement>();
  for (const selector of selectors) {
    let number = 0;
    for (const part of surface.querySelectorAll<HTMLElement>(selector))
      if (part.closest(".step-copy") === null) parts.set(`${selector} ${String(number++)}`, part);
  }
  return parts;
}

function leftOf(part: HTMLElement, surface: DOMRect): Left | null {
  const parent = part.parentElement;
  const says = saysOf(part);
  if (parent === null || says === "") return null;
  const box = part.getBoundingClientRect();
  if (box.width === 0) return null;
  const drawn = drawnOf(part);
  const host = hostOf(part);
  const from = host.getBoundingClientRect();
  return {
    ...drawn,
    says,
    copy: pictureOf(part),
    parent,
    host,
    left: box.left - drawn.x - surface.left,
    top: box.top - from.top,
    width: box.width,
    height: box.height,
  };
}

/**
 * Where parts stand in another part, as the words of a row do, only one of the two moves: the words while their row keeps
 * its place and height, or else the whole row. These are the keys of the others.
 */
function settledIn(
  surface: HTMLElement,
  before: ReadonlyMap<string, Left>,
  now: ReadonlyMap<string, HTMLElement>,
): ReadonlySet<string> {
  const names = new Map<Element, string>([...now].map(([key, part]) => [part, key]));
  const settled = new Set<string>();
  const stays = new Map<Element, boolean>();
  for (const [key, part] of now) {
    let holder = part.parentElement;
    while (holder !== null && holder !== surface && !names.has(holder)) holder = holder.parentElement;
    if (holder === null || holder === surface) continue;
    const name = names.get(holder) ?? "";
    let still = stays.get(holder);
    if (still === undefined) {
      const old = before.get(name);
      const box = holder.getBoundingClientRect();
      const top = box.top - hostOf(holder).getBoundingClientRect().top;
      still = old !== undefined && Math.abs(old.top - top) < 1 && Math.abs(old.height - box.height) < 1;
      stays.set(holder, still);
    }
    settled.add(still ? name : key);
  }
  return settled;
}

function createStepCamera(selectors: readonly string[]) {
  const motion = createMotion();
  const copies = new Map<HTMLElement, { readonly key: string; readonly says: string; readonly host: HTMLElement }>();
  let step = 0;

  const drop = (copy: HTMLElement): void => {
    motion.stop(copy);
    copy.remove();
    const host = copies.get(copy)?.host;
    copies.delete(copy);
    if (host !== undefined && ![...copies.values()].some((other) => other.host === host))
      delete host.dataset["stepHost"];
  };
  const stop = (surface: HTMLElement | null): void => {
    step += 1;
    for (const copy of [...copies.keys()]) drop(copy);
    if (surface === null) return;
    for (const part of partsOf(surface, selectors).values()) motion.stop(part);
    delete surface.dataset["stepping"];
  };

  return {
    stop,
    /** A person who types sees what they type, not where it came from. */
    settle(surface: HTMLElement, typed: EventTarget | null): void {
      if (typed instanceof Node)
        for (const part of partsOf(surface, selectors).values()) if (part.contains(typed)) motion.stop(part);
    },
    look(surface: HTMLElement): Map<string, Left> {
      const seen = new Map<string, Left>();
      const box = surface.getBoundingClientRect();
      for (const [key, part] of partsOf(surface, selectors)) {
        const left = leftOf(part, box);
        if (left !== null) seen.set(key, left);
      }
      return seen;
    },
    move(surface: HTMLElement, before: ReadonlyMap<string, Left>, direction: 1 | -1): void {
      const style = getComputedStyle(surface);
      const timing = timingFrom(style, "--time-notice", "--ease-morph");
      const way = direction * Number.parseFloat(style.getPropertyValue("--motion-rise"));
      const now = partsOf(surface, selectors);
      const settled = settledIn(surface, before, now);
      const plan = planStep(
        new Map([...before].filter(([key]) => !settled.has(key))),
        new Map(
          [...now]
            .filter(([key]) => !settled.has(key))
            .map(([key, part]) => [
              key,
              {
                says: saysOf(part),
                picker: isPicker(part),
                typing: part === document.activeElement,
                inArrival: part.closest('.presence[data-settled="false"]') !== null,
              },
            ]),
        ),
        [...copies].map(([copy, { key, says }]) => ({ key, says, copy })),
      );
      const arrivals: [HTMLElement, Drawn][] = [];
      for (const { key, back } of plan.arrivals) {
        const part = now.get(key);
        if (part === undefined) continue;
        arrivals.push([part, back === null ? { x: way, opacity: 0 } : drawnOf(back)]);
        if (back !== null) drop(back);
      }
      const departures: Left[] = [];
      for (const key of [...plan.departures, ...plan.pickers]) {
        const left = before.get(key);
        if (left === undefined || !left.parent.isConnected) continue;
        departures.push(left);
        copies.set(left.copy, { key, says: left.says, host: left.host });
      }
      if (arrivals.length === 0 && departures.length === 0) return;

      // Written, read, then written again, each for all of them, so the page is laid out twice and not once per part.
      for (const { copy, parent, host, width, height } of departures) {
        host.dataset["stepHost"] = "";
        copy.style.width = `${String(width)}px`;
        copy.style.height = `${String(height)}px`;
        parent.append(copy);
      }
      // Across, a copy starts where it was on the surface: a box as wide as its words has moved with the new ones.
      const across = surface.getBoundingClientRect().left;
      const offsets = departures.map(({ copy, host, left, top }) => {
        const at = copy.getBoundingClientRect();
        const from = host.getBoundingClientRect();
        return [across + left - at.left, from.top + top - at.top] as const;
      });
      departures.forEach(({ copy }, index) => {
        const [left, top] = offsets[index] ?? [0, 0];
        copy.style.left = `${String(left)}px`;
        copy.style.top = `${String(top)}px`;
      });

      const mine = ++step;
      surface.dataset["stepping"] = "";
      const running: Promise<unknown>[] = [];
      for (const [part, from] of arrivals) {
        const animation = motion.play(part, arrivalFrames(from), timing);
        if (animation !== null) running.push(animation.finished.catch(() => undefined));
      }
      for (const key of plan.pickers) {
        const part = now.get(key);
        const animation = part === undefined ? null : motion.play(part, PICKER_IN, timing);
        if (animation !== null) running.push(animation.finished.catch(() => undefined));
      }
      for (const { copy, x, opacity } of departures) {
        const frames = isPicker(copy) ? PICKER_OUT : departureFrames({ x, opacity }, way);
        const animation = motion.play(copy, frames, { ...timing, fill: "forwards" });
        const gone = (): void => {
          drop(copy);
        };
        if (animation === null) gone();
        else running.push(animation.finished.then(gone, () => undefined));
      }
      void Promise.all(running).then(() => {
        if (step === mine) delete surface.dataset["stepping"];
      });
    },
  };
}

/**
 * Moves what a step changes on a surface, through time or through the stages of a longer task: the words and figures at `selectors` that say something else at the
 * new `at` come in a short way from the side of the step (later from the right, earlier from the left), and a picture of
 * the old ones goes out on the other side, both on one clock. What says the same stays where it is. The new words and
 * figures are there in the frame of the press, exact and never counted, and only their drawing travels. Another step
 * midway goes on from where everything is drawn, and a step back brings back what was leaving.
 *
 * A part that holds other parts, such as a row, moves whole when it comes, goes or takes another place or height; while it
 * stays, only they move.
 *
 * `hidden` is the privacy choice: a change of it ends the movement in the same task, so no copy of an amount outlives it.
 * Text in its place can also name what another camera moves, so that a change of that is left to the other camera.
 * `at` sorts as text, so what comes later must sort later. A whole stage is one part: name the one that is shown.
 * Typing into a part ends that part's movement. Nothing moves on arrival or under reduced motion.
 *
 * @catalogue Motion
 * @instead a week, day or stage that swaps in one frame
 */
export function useStepCamera(
  surface: RefObject<HTMLElement | null>,
  at: string,
  selectors: readonly string[],
  hidden: boolean | string,
): void {
  const [state] = useState(() => ({
    camera: createStepCamera(selectors),
    at,
    hidden,
    before: null as Map<string, Left> | null,
  }));
  // Read while rendering: the page still shows what the step leaves, and once this render is in place it is gone.
  if (state.at !== at && state.hidden === hidden && surface.current !== null && !prefersReducedMotion())
    state.before = state.camera.look(surface.current);
  useLayoutEffect(() => {
    if (state.hidden !== hidden) state.camera.stop(surface.current);
    const { before } = state;
    if (before !== null && state.hidden === hidden && surface.current !== null)
      state.camera.move(surface.current, before, stepDirection(state.at, at));
    state.before = null;
    state.at = at;
    state.hidden = hidden;
  }, [at, hidden]);
  useLayoutEffect(() => {
    const node = surface.current;
    const typed = (event: Event): void => {
      if (node !== null) state.camera.settle(node, event.target);
    };
    node?.addEventListener("input", typed);
    const stopListening = onReducedMotionChange((reduced) => {
      if (reduced) state.camera.stop(surface.current);
    });
    return () => {
      node?.removeEventListener("input", typed);
      stopListening();
      state.camera.stop(null);
    };
  }, []);
}
