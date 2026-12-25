import type { JSX, RefObject } from "preact";
import { useId, useLayoutEffect, useRef } from "preact/hooks";
import { createMotion, timingFrom } from "../../shared/motion/animate";
import { DRAWINGS, STRIKE } from "../../shared/ui/drawings/icon-drawings";

const OPEN = DRAWINGS.eye[20];
const STRUCK = DRAWINGS["eye-off"][20];

/** How far the eye is struck through (0 open, 1 struck), and how far its lids are open. */
interface Pose {
  readonly shut: number;
  readonly lid: number;
}

const rest = (hidden: boolean): Pose => ({ shut: hidden ? 1 : 0, lid: 1 });
/** Halfway through a glance: the open eye has blinked, the struck one peeks: its slash is nearly gone and its pupil open. */
const glimpse = (hidden: boolean): Pose => (hidden ? { shut: 0.25, lid: 1 } : { shut: 0, lid: 0.1 });
const frame = (pose: Pose): Keyframe => ({ "--eye-shut": String(pose.shut), "--eye-lid": String(pose.lid) });

function drawn(icon: HTMLElement): Pose {
  const style = getComputedStyle(icon);
  return {
    shut: Number(style.getPropertyValue("--eye-shut")),
    lid: Number(style.getPropertyValue("--eye-lid")),
  };
}

const motion = createMotion();

/**
 * The movement of the privacy eye, one at a time and always from where the eye is drawn: into the other state when the
 * amounts are hidden or shown, a glance when a pointer comes, and back when it leaves inside one. A pointer that returns
 * while the eye is still on its way back starts the next glance from there. The pointer that pressed starts no glance
 * until it has left and returned. The poses themselves are motion/state-icons.css.
 */
export function useEyeMotion(hidden: boolean): {
  readonly icon: RefObject<HTMLSpanElement | null>;
  readonly onPointerEnter: (event: PointerEvent) => void;
  readonly onPointerLeave: () => void;
} {
  const icon = useRef<HTMLSpanElement>(null);
  const was = useRef(hidden);
  const playing = useRef<{ readonly animation: Animation | null; readonly kind: "change" | "glance" | "back" } | null>(
    null,
  );
  const moving = (): boolean => playing.current?.animation?.playState === "running";
  const settle = (element: HTMLElement, from: Pose, kind: "change" | "back"): void => {
    const timing = timingFrom(getComputedStyle(element), "--time-layer", "--ease-settle");
    playing.current = {
      animation: motion.play(element, [frame(from), frame(rest(hidden))], timing),
      kind,
    };
  };
  useLayoutEffect(() => {
    if (was.current === hidden || icon.current === null) return;
    was.current = hidden;
    settle(icon.current, moving() ? drawn(icon.current) : rest(!hidden), "change");
  }, [hidden]);
  return {
    icon,
    onPointerEnter: (event) => {
      if (icon.current === null || event.pointerType === "touch") return;
      if (moving() && playing.current?.kind !== "back") return;
      const { duration, easing } = timingFrom(getComputedStyle(icon.current), "--time-layer", "--ease-glide");
      const still = frame(rest(hidden));
      const frames = [
        { ...frame(drawn(icon.current)), easing },
        { ...frame(glimpse(hidden)), easing, offset: 0.45 },
        still,
      ];
      playing.current = {
        animation: motion.play(icon.current, frames, { duration, easing: "linear" }),
        kind: "glance",
      };
    },
    onPointerLeave: () => {
      if (icon.current !== null && moving() && playing.current?.kind === "glance")
        settle(icon.current, drawn(icon.current), "back");
    },
  };
}

/**
 * The open eye and the struck one as one drawing, so either becomes the other. The whole eye is always drawn. The slash
 * shows between two ends that travel, each end a slash laid over the other; a gap is a band that widens out from under it
 * and cuts the lids, down to the lids of the struck drawing. So at rest it is the design's drawing of either state.
 */
export function PrivacyEye(): JSX.Element {
  const id = useId();
  const area = { maskUnits: "userSpaceOnUse", x: -20, y: -20, width: 60, height: 60 } as const;
  return (
    <svg
      viewBox="0 0 20 20"
      width={20}
      height={20}
      fill="currentColor"
      aria-hidden="true"
      data-icon="eye"
      style={`--travel: ${String(STRIKE.travel)}px; --bar: ${String(STRIKE.bar)}px; --gap: ${String(STRIKE.gap)}px`}
    >
      <mask id={`${id}-gaps`} {...area}>
        <rect width="20" height="20" fill="white" />
        <path data-part="gap-first" d={STRIKE.first} stroke="black" />
        <path data-part="gap-second" d={STRIKE.second} stroke="black" />
        <path d={STRUCK.lids.d} fill="white" />
      </mask>
      <mask id={`${id}-slash`} {...area}>
        <path data-part="slash-end" d={STRUCK.slash.d} fill="white" />
      </mask>
      <path data-part="lids" d={OPEN.lids.d} mask={`url(#${id}-gaps)`} style={`--pivot: ${OPEN.lids.pivot}`} />
      <path data-part="pupil" d={OPEN.pupil.d} style={`--pivot: ${OPEN.pupil.pivot}`} />
      <path data-part="slash" d={STRUCK.slash.d} mask={`url(#${id}-slash)`} style={`--pivot: ${OPEN.lids.pivot}`} />
    </svg>
  );
}
