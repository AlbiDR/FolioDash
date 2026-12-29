import { useRef, useState } from "preact/hooks";

/** What each item of a list listens to. */
export type Pointing<Key> = (key: Key) => {
  readonly onPointerEnter: (event: PointerEvent) => void;
  readonly onPointerLeave: () => void;
  readonly onFocusIn: (event: FocusEvent) => void;
  readonly onFocusOut: () => void;
};

/** The rule of usePointing, apart from the component that uses it. */
export function createPointing<Key>(onPoint: (key: Key | null) => void): Pointing<Key> {
  let mouse: Key | null = null;
  let keyboard: Key | null = null;
  return (key) => ({
    onPointerEnter: (event) => {
      if (event.pointerType !== "mouse") return;
      mouse = key;
      onPoint(key);
    },
    onPointerLeave: () => {
      if (mouse !== key) return;
      mouse = null;
      onPoint(keyboard);
    },
    onFocusIn: (event) => {
      // A mouse press focuses too, and would leave its item lit after the mouse has gone.
      if (!(event.target instanceof Element) || !event.target.matches(":focus-visible")) return;
      keyboard = key;
      onPoint(key);
    },
    onFocusOut: () => {
      if (keyboard === null) return;
      keyboard = null;
      onPoint(mouse);
    },
  });
}

/**
 * Says which item of a list is pointed at, for a chart that sets its part apart, or null when none is (UXC-16).
 *
 * The mouse and the keyboard each point at one item, and the one used last is told. When it lets go, the other's item is
 * told again. A finger points at nothing, since it only passes on its way to scroll. The styles of the list let each item
 * reach over the gaps beside it, so that crossing one does not blink.
 *
 * @catalogue Behaviour
 * @instead `onPointerEnter` and `onPointerLeave` written on each item of a list
 */
export function usePointing<Key>(onPoint: (key: Key | null) => void): Pointing<Key> {
  const told = useRef(onPoint);
  told.current = onPoint;
  const [pointing] = useState(() =>
    createPointing<Key>((key) => {
      told.current(key);
    }),
  );
  return pointing;
}
