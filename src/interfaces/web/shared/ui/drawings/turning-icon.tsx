import type { JSX } from "preact";
import { useId, useLayoutEffect, useRef } from "preact/hooks";
import { createMotion } from "../../motion/animate";
import { turnSign } from "./sign-turn";
import { iconParts, type IconDrawing } from "./icon-parts";
import { IconPaths } from "../icons";

const motion = createMotion();

/**
 * One icon that becomes another when its control changes state, such as copy becoming copied. Every drawing the control can
 * show is in it, under its own name, and only the one named by `shown` is there: the parts of the other fold away and its
 * own open out of the same place (motion/state-icon-turns.css). The state itself is true at once and never waits for it.
 * With `working`, the first drawing turns while the action runs, five rounds at most, and its answer turns out of it.
 *
 * A new pair of drawings needs its rules in state-icon-turns.css: how each folds away is its own.
 *
 * @catalogue Motion
 * @instead swapping one icon for another, or a second icon under a new key
 */
export function TurningIcon(
  props: {
    [Size in IconDrawing["size"]]: {
      readonly size: Size;
      readonly icons: readonly Extract<IconDrawing, { readonly size: Size }>["name"][];
      readonly shown: Extract<IconDrawing, { readonly size: Size }>["name"];
    };
  }[IconDrawing["size"]] & {
    /** Whether the action the first drawing stands for is running. Left out, that drawing never turns. */
    readonly working?: boolean;
  },
): JSX.Element {
  const { size, icons, shown, working } = props;
  const id = useId();
  const sign = useRef<SVGGElement>(null);
  const arrived = useRef(false);
  useLayoutEffect(() => {
    // Nothing moves on arrival, unless its action is already running.
    const moves = arrived.current || working === true;
    arrived.current = true;
    if (moves && working !== undefined && sign.current !== null) turnSign(sign.current, working, motion);
  }, [shown, working]);
  return (
    <svg
      viewBox={`0 0 ${String(size)} ${String(size)}`}
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden="true"
      data-icon={shown}
      data-turn={icons.join(" ")}
    >
      {icons.map((name, index) => (
        <g key={name} ref={index === 0 ? sign : null} data-face={name} data-shown={name === shown ? "" : undefined}>
          <IconPaths parts={iconParts({ name, size } as IconDrawing, false)} size={size} id={`${id}-${name}`} />
        </g>
      ))}
    </svg>
  );
}
