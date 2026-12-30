import type { TargetedPointerEvent } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { createTrackSlide } from "./track-slide";

const edgesOf = (track: HTMLElement) =>
  [...track.querySelectorAll(":scope > button")].map((option) => option.getBoundingClientRect());

/**
 * Sliding along a track of options, beside tapping one. The thumb follows the finger from option to option (`aimed`), and
 * the choice is made where the finger rests or lets go, so what it changes is not drawn again for every option passed.
 * A press that the browser takes over, to scroll the page, chooses nothing more. Keys and taps stay the buttons' own.
 */
export function useTrackSlide(choose: (option: number) => void) {
  const [aimed, setAimed] = useState<number | null>(null);
  const latest = useRef(choose);
  latest.current = choose;
  const [slide] = useState(() =>
    createTrackSlide({
      aim: setAimed,
      choose: (option) => {
        latest.current(option);
      },
    }),
  );
  const cancel = (): void => {
    slide.end(false);
  };
  useEffect(() => cancel, []);
  return {
    aimed,
    handlers: {
      onPointerDown: (event: TargetedPointerEvent<HTMLElement>) => {
        if (event.isPrimary && event.button === 0) slide.press(event.clientX);
      },
      onPointerMove: (event: TargetedPointerEvent<HTMLElement>) => {
        const track = event.currentTarget;
        if (slide.move(event.clientX, () => edgesOf(track))) track.setPointerCapture(event.pointerId);
      },
      onPointerUp: () => {
        slide.end(true);
      },
      onPointerCancel: cancel,
      onLostPointerCapture: cancel,
    },
  };
}
