import type { RefObject } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../animate";
import { prefersReducedMotion } from "../reduced-motion";
import { namesOn, type Place, placeOf, wayOf } from "./name-places";
import "./traveling-names.css";

/**
 * Lets a name that two stages of a task share go from its place on the one to its place on the other, while the stages
 * themselves slide (step-camera.ts): a fund that was ticked in a list becomes the title of its own card. Both places carry
 * `data-travels` with what they name. The surface is the box the names are placed in (`position: relative`).
 *
 * What travels is a drawing. The name itself is in its place from the first frame, for focus, for a search and for a
 * screen reader, and is seen again when its drawing arrives. A name that is off the window on either stage simply comes
 * with its stage, and under reduced motion every one does. Call it after the hook that slides the stages.
 *
 * @catalogue Motion
 * @instead a heading that is swapped for the same words at another place
 */
export function useTravelingNames(surface: RefObject<HTMLElement | null>, at: string): void {
  const [state] = useState(() => ({
    motion: createMotion(),
    at,
    before: null as Map<string, Place> | null,
    running: new Map<HTMLElement, HTMLElement>(),
  }));
  const stop = (): void => {
    for (const [drawing, name] of state.running) {
      state.motion.stop(drawing);
      state.motion.stop(name);
      drawing.remove();
    }
    state.running.clear();
  };
  // Read while rendering: the page still shows the stage that leaves.
  if (state.at !== at && surface.current !== null && !prefersReducedMotion()) {
    const box = surface.current;
    state.before = new Map([...namesOn(box)].map(([key, name]) => [key, placeOf(name, box)]));
  }
  useLayoutEffect(() => {
    const { before, motion } = state;
    const box = surface.current;
    state.before = null;
    if (state.at === at) return;
    state.at = at;
    stop();
    if (before === null || box === null) return;
    const timing = timingFrom(getComputedStyle(box), "--time-layer", "--ease-morph");
    // Read for all of them, then written for all of them, so the page is laid out once.
    const ways = [...namesOn(box)].flatMap(([key, name]) => {
      const from = before.get(key);
      if (from === undefined) return [];
      const { font, color, letterSpacing } = getComputedStyle(name);
      const { width } = name.getBoundingClientRect();
      return [{ key, name, from, to: placeOf(name, box), look: { font, color, letterSpacing }, width }];
    });
    for (const { key, name, from, to, look, width } of ways) {
      for (const old of box.querySelectorAll<HTMLElement>(`.step-copy [data-travels="${CSS.escape(key)}"]`))
        old.style.visibility = "hidden";
      const drawing = document.createElement("span");
      drawing.className = "traveling-name";
      drawing.ariaHidden = "true";
      drawing.dataset["words"] = name.textContent;
      Object.assign(drawing.style, look);
      drawing.style.left = `${String(to.left)}px`;
      drawing.style.top = `${String(to.top)}px`;
      drawing.style.width = `${String(Math.ceil(width))}px`;
      box.append(drawing);
      const way = motion.play(drawing, [wayOf(from, to), { translate: "0 0", scale: "1" }], timing);
      if (way === null) {
        drawing.remove();
        continue;
      }
      motion.play(name, [{ opacity: 0 }, { opacity: 0 }], timing);
      state.running.set(drawing, name);
      way.finished.then(
        () => {
          drawing.remove();
          state.running.delete(drawing);
        },
        () => undefined,
      );
    }
  }, [at]);
  useLayoutEffect(() => stop, []);
}
