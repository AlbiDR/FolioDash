import type { JSX } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../shared/motion/animate";
import { playChangeCue } from "../shared/ui/change-cue";
import { prefersReducedMotion } from "../shared/motion/reduced-motion";
import { motionMilliseconds } from "../shared/ui/motion-timing";

interface AnimatedFigureProps {
  readonly value: number | null;
  readonly text: string;
  readonly format: (value: number) => string;
  readonly class?: string;
  readonly masked?: boolean;
  /** What a screen reader says while there is no value, in place of the dash on screen. */
  readonly missing?: string;
}

/**
 * A figure that counts to its value and eases when it changes, while its exact text stays readable.
 *
 * Keep the exact text in the layout and accessibility tree. Only the visual overlay is interpolated.
 *
 * A figure at rest is one span holding its text. The slot and the counting overlay exist only while it counts up on a
 * cold open, and go once it has: a statement or a month matrix shows hundreds of figures, and four elements each made
 * them most of the page, which every theme change and every relayout had to restyle.
 *
 * @catalogue Amounts and privacy
 * @instead a figure whose digits are animated by hand
 */
export function AnimatedFigure(props: AnimatedFigureProps): JSX.Element {
  const element = useRef<HTMLSpanElement>(null);
  const overlay = useRef<HTMLSpanElement>(null);
  const mounted = useRef(false);
  /** Whether the figure counts: set once, before the first paint, when its count-up starts, and cleared when it ends. */
  const [counting, setCounting] = useState(false);
  /** A count-up plays at most once: one that has ended, or was stopped by a change, never starts again. */
  const counted = useRef(false);
  const { value, text, format } = props;
  const spokenMissing = value === null && props.masked !== true ? props.missing : undefined;
  // A figure that changes while it is on screen is cued, never counted, and its exact text is there from the first
  // frame (FD-029, phase 7). Hiding or showing amounts is a privacy change: instant and silent, so it never cues.
  const shown = useRef({ text, masked: props.masked === true });
  const [motion] = useState(() => createMotion());
  useEffect(() => {
    const before = shown.current;
    const masked = props.masked === true;
    shown.current = { text, masked };
    if (before.text === text || before.masked || masked) return;
    const node = element.current;
    if (node === null || node.hasAttribute("data-counting")) return;
    playChangeCue(node, motion);
  }, [text, props.masked, motion]);
  // Decides, before the first paint, whether this figure counts up; the overlay is rendered only if it does.
  useLayoutEffect(() => {
    if (mounted.current) return;
    mounted.current = true;
    const node = element.current;
    if (
      node === null ||
      value === null ||
      !Number.isFinite(value) ||
      value === 0 ||
      typeof KeyframeEffect !== "function" ||
      typeof Animation !== "function" ||
      document.hidden ||
      prefersReducedMotion()
    )
      return;
    // Long statements may contain hundreds of offscreen figures. Animate the ones opening in view.
    const bounds = node.getBoundingClientRect();
    if (bounds.height === 0 || bounds.top >= window.innerHeight || bounds.bottom <= 0) return;
    // A page entered from inside the app shows its figures at once: counting is part of the cold open only.
    if (node.closest('[data-arrival="entered"]') !== null) return;
    // A cell scrolled out of sight inside a wide table is offscreen too: only count what can be seen.
    if (!visibleSideways(node, bounds)) return;
    if (timingFrom(getComputedStyle(node), "--duration-arrival", "--ease-arrival").duration === 0) return;
    setCounting(true);
  }, [value, text, format]);
  // Counts up once the overlay is in place, in the same frame, and takes the overlay away when the count ends.
  useLayoutEffect(() => {
    const node = element.current;
    const counter = overlay.current;
    if (!counting || counted.current || node === null || counter === null || value === null) return;
    const style = getComputedStyle(node);
    const timing = timingFrom(style, "--duration-arrival", "--ease-arrival");
    const effect = new KeyframeEffect(null, [], {
      ...timing,
      delay: motionMilliseconds(style.getPropertyValue("--section-arrival-delay")),
      fill: "both",
    });
    const clock = new Animation(effect, document.timeline);
    let frame = 0;
    let done = false;
    const stop = (): void => {
      cancelAnimationFrame(frame);
      clock.cancel();
      node.removeAttribute("data-counting");
      counter.removeAttribute("data-figure-count");
    };
    const finish = (): void => {
      if (done) return;
      done = true;
      counted.current = true;
      stop();
      setCounting(false);
    };
    const draw = (): void => {
      const progress = effect.getComputedTiming().progress ?? 0;
      if (progress >= 1 || document.hidden || prefersReducedMotion()) {
        finish();
        return;
      }
      counter.setAttribute("data-figure-count", format(value * progress));
      frame = requestAnimationFrame(draw);
    };
    node.setAttribute("data-counting", "");
    clock.play();
    draw();
    // A figure that changes while it counts, or whose amounts are hidden, stops counting at once: the transient digits go
    // in the same frame, and the figure is one span again with its exact text.
    return finish;
  }, [counting, value, text, format]);
  return (
    <span
      ref={element}
      class={`animated-figure ${props.class ?? ""}`}
      role={props.masked === true || spokenMissing !== undefined ? "img" : undefined}
      aria-label={props.masked === true ? "Amount hidden" : spokenMissing}
    >
      {counting ? (
        <span class="figure-slot">
          <span class="figure-exact">{text}</span>
          <span ref={overlay} class="figure-count" aria-hidden="true" />
        </span>
      ) : (
        text
      )}
    </span>
  );
}

/** Whether a figure lies inside every horizontally clipping ancestor, such as a scrolling table, and the viewport. */
function visibleSideways(node: Element, bounds: DOMRect): boolean {
  if (bounds.right <= 0 || bounds.left >= window.innerWidth) return false;
  for (let parent = node.parentElement; parent !== null; parent = parent.parentElement) {
    if (getComputedStyle(parent).overflowX === "visible") continue;
    const clip = parent.getBoundingClientRect();
    if (bounds.right <= clip.left || bounds.left >= clip.right) return false;
  }
  return true;
}

export function formatFigureCount(value: number): string {
  return String(Math.round(value));
}
