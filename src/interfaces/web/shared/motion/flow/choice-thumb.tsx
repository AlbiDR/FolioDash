import type { JSX } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import type { Edges } from "./edge-paths";
import { createFlow, type Flow } from "./flow";
import { type StagedWords, fullWords, stagesOf } from "../../ui/words/length-stages";
import "./choice-thumb.css";

const hundredth = (value: number): number => Math.round(value * 100) / 100;

/** The two edges of every option, inside the track's own edge, to a fraction of a pixel. A scale an ancestor has while it
 * arrives is taken out. The track's own width comes from its style, because `offsetWidth` is a whole number: at a width
 * between two pixels it would read as a scale and move the last option by up to half a pixel. */
function optionEdges(track: HTMLElement, options: readonly Element[]): Edges[] {
  const frame = track.getBoundingClientRect();
  const scale = frame.width / Number.parseFloat(getComputedStyle(track).width) || 1;
  return options.map((option) => {
    const box = option.getBoundingClientRect();
    const place = (x: number): number => hundredth((x - frame.left) / scale - track.clientLeft);
    return [place(box.left), place(box.right)];
  });
}

const same = (a: Edges | null, b: Edges): boolean =>
  a !== null && Math.abs(a[0] - b[0]) < 0.05 && Math.abs(a[1] - b[1]) < 0.05;

/**
 * The raised thumb in a sunken track. It lies over the chosen one of several options and flows to the next (flow.ts). Its
 * parent is the track (`.choice-track`), and the options are the track's buttons, side by side in reading order.
 *
 * With `words` every option's word is drawn a second time above the thumb and seen only where the thumb is, so the accent
 * ends exactly at its edge and the words themselves never move. They are drawn by the stylesheet from an attribute, in a
 * part hidden from assistive technology, so an option is still read, searched and copied once. Without `words` the thumb
 * lies under the options, for a track whose options are drawings.
 *
 * It takes its place without moving on arrival, after a resize or a late font, and under reduced motion.
 *
 * @catalogue Motion
 * @instead a selection mark of a control's own
 */
export function ChoiceThumb(props: {
  /** Which option is chosen, counted from 0; below 0, none is. */
  readonly chosen: number;
  /** The word of every option, in order; of several lengths the shortest is drawn where the place asks for the shortest words. */
  readonly words?: readonly StagedWords[];
}): JSX.Element {
  const thumb = useRef<HTMLSpanElement>(null);
  const words = useRef<HTMLSpanElement>(null);
  const flow = useRef<Flow | null>(null);
  /** Where the thumb last set off for, so a resize that moved nothing does nothing. */
  const aim = useRef<Edges | null>(null);
  const chosen = useRef(props.chosen);
  chosen.current = props.chosen;

  const cells = (): Element[] => [...(words.current?.children ?? [])];
  const settle = (): void => {
    thumb.current?.removeAttribute("data-moving");
    cells().forEach((cell, index) => {
      cell.removeAttribute("data-soft");
      cell.toggleAttribute("data-on", index === chosen.current);
    });
  };
  const measure = (): { readonly goal: Edges; readonly all: readonly Edges[]; readonly width: number } | null => {
    const track = thumb.current?.parentElement;
    if (track === null || track === undefined || track.offsetWidth === 0) return null;
    const all = optionEdges(track, [...track.querySelectorAll("button")]);
    const goal = all[chosen.current];
    if (goal === undefined) return null;
    const { width, borderLeftWidth, borderRightWidth } = getComputedStyle(track);
    return {
      goal,
      all,
      width: Number.parseFloat(width) - Number.parseFloat(borderLeftWidth) - Number.parseFloat(borderRightWidth),
    };
  };
  /** With nothing to lie over, because no option is chosen or the track is not drawn, neither the thumb nor its words show, and
   * the next place is an arrival. */
  const hide = (nothing: boolean): void => {
    for (const part of [thumb.current, words.current]) if (part !== null) part.hidden = nothing;
    if (!nothing) return;
    flow.current?.stop();
    aim.current = null;
    settle();
  };
  /**
   * Only two words have the accent: the one the thumb leaves, until its edge has passed it, and the one it goes to, from
   * where the edge crosses it. A word in between lies on the thumb as it lay in the track. A press on a word that is
   * already under the thumb has no edge to cross it, so that one turns where it is.
   */
  const color = (from: Edges, all: readonly Edges[]): void => {
    cells().forEach((cell, index) => {
      const [start, end] = all[index] ?? [0, 0];
      const under = start < from[1] - 1 && end > from[0] + 1;
      const was = cell.hasAttribute("data-on");
      cell.toggleAttribute(
        "data-soft",
        under && (cell.hasAttribute("data-soft") || (index === chosen.current && !was)),
      );
      cell.toggleAttribute("data-on", index === chosen.current || (was && under));
    });
  };

  const key = props.words?.join("\u0000");
  useLayoutEffect(() => {
    if (thumb.current === null) return;
    flow.current ??= createFlow({ thumb: thumb.current, words: words.current }, settle);
    const now = measure();
    hide(now === null);
    if (now === null) return;
    aim.current = now.goal;
    const from = flow.current.drawn();
    // Also when the options only have new words: there is no way to go, and a flow would keep the thumb from answering.
    if (from === null || same(from, now.goal)) {
      flow.current.put(now.goal);
      return;
    }
    color(from, now.all);
    const own = Math.max(...now.all.map(([start, end]) => end - start));
    const walls: Edges = [Math.min(...now.all.map(([start]) => start)), Math.max(...now.all.map(([, end]) => end))];
    // Before the flow starts: one that ends at once, under reduced motion, clears it again.
    thumb.current.setAttribute("data-moving", "");
    flow.current.to(now.goal, own, walls, now.width);
  }, [props.chosen, key]);

  // A resize, a late font or a new reading direction moves the option under the thumb: it follows at once, because a flow
  // from a place measured in an older layout would run past the track.
  useLayoutEffect(() => {
    const track = thumb.current?.parentElement;
    if (track === null || track === undefined) return undefined;
    const follow = (): void => {
      const now = measure();
      hide(now === null);
      if (now === null || same(aim.current, now.goal)) return;
      aim.current = now.goal;
      flow.current?.put(now.goal);
    };
    const resize = new ResizeObserver(follow);
    resize.observe(track);
    const direction = new MutationObserver(follow);
    direction.observe(document.documentElement, { attributeFilter: ["dir"] });
    return () => {
      resize.disconnect();
      direction.disconnect();
      flow.current?.stop();
    };
  }, []);

  return (
    <>
      <span
        ref={thumb}
        class="choice-thumb"
        aria-hidden="true"
        data-under={props.words === undefined ? "" : undefined}
      />
      {props.words !== undefined && (
        <span ref={words} class="choice-words" aria-hidden="true">
          {props.words.map((word) => {
            const full = fullWords(word);
            return <span key={full} data-word={full} data-short={stagesOf(word).slice(1).at(-1)} />;
          })}
        </span>
      )}
    </>
  );
}
