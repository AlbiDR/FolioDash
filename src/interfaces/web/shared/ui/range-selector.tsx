// Source: Bklit UI SegmentedControl (github.com/bklit/bklit-ui, apps/web/components/ui/segmented-control.tsx).
// MIT License, Copyright (c) 2026 uixmat. Ported to Preact with FolioDash tokens; departures are recorded in
// docs/design/astryx-reference.md (pattern register) and the library notice is kept in docs/design/component-sources.md.
import type { JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";

interface IndicatorBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  /** Whether the surface slides there: only a new choice or new options do; a re-measure puts it there at once. */
  readonly slide?: boolean;
}

const sameBox = (a: IndicatorBox | null, b: IndicatorBox | null): boolean =>
  a?.left === b?.left && a?.top === b?.top && a?.width === b?.width && a?.height === b?.height;

/**
 * The chosen segment's layout box inside the group (its offset parent, positioned in state-fields.css). Layout offsets
 * ignore transforms, so a press or confirm scale on the segment never moves the surface.
 */
function chosenBox(group: HTMLElement): IndicatorBox | null {
  const chosen = group.querySelector<HTMLElement>(':scope > button[aria-pressed="true"]');
  if (chosen === null || chosen.offsetWidth === 0) return null;
  return { left: chosen.offsetLeft, top: chosen.offsetTop, width: chosen.offsetWidth, height: chosen.offsetHeight };
}

/**
 * A segmented control: one option is always selected. Each segment is as wide as its own label and one surface slides
 * to the chosen segment, measured rather than assumed, so segments of different widths, a second row or a new font
 * still leave it exactly on the choice.
 */
export function RangeSelector<Id extends string>(props: {
  readonly label: string;
  readonly options: readonly { readonly id: Id; readonly label: string }[];
  readonly value: Id;
  readonly onChange: (id: Id) => void;
}): JSX.Element {
  const root = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<IndicatorBox | null>(null);

  // A new choice or a new set of options moves the surface: measured once after that render, and never on a render
  // that changes neither, so a parent re-rendering (a chart under a moving pointer) reads no layout here.
  const optionsKey = props.options.map((option) => `${option.id}\u0000${option.label}`).join("\u0001");
  useLayoutEffect(() => {
    const group = root.current;
    if (group === null) return;
    const next = chosenBox(group);
    setBox((previous) => (sameBox(previous, next) ? previous : next && { ...next, slide: true }));
  }, [props.value, optionsKey]);

  // Between those, a resize or a late font (the resize observer, which runs after layout and so reads no stale
  // geometry) or a new reading direction can move it too. It moves there at once: sliding from a place measured in an
  // older layout would carry it past its group for the length of the slide, widening a narrowed page.
  useLayoutEffect(() => {
    const group = root.current;
    if (group === null) return;
    const update = (): void => {
      const next = chosenBox(group);
      setBox((previous) => (sameBox(previous, next) ? previous : next && { ...next, slide: false }));
    };
    const resize = new ResizeObserver(update);
    const observeSegments = (): void => {
      resize.disconnect();
      resize.observe(group);
      for (const segment of group.querySelectorAll(":scope > button")) resize.observe(segment);
    };
    const mutation = new MutationObserver((records) => {
      if (records.some((record) => record.type === "childList")) observeSegments();
      update();
    });
    mutation.observe(group, { childList: true, attributeFilter: ["dir"] });
    observeSegments();
    return () => {
      resize.disconnect();
      mutation.disconnect();
    };
  }, []);

  return (
    <div
      ref={root}
      class="segmented range-selector motion-range-select"
      role="group"
      aria-label={props.label}
      onKeyDown={(event) => {
        // Browser shortcuts such as Alt+Left (back) are not the selector's keys.
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const index = props.options.findIndex((option) => option.id === props.value);
        const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
        let target: number;
        if (event.key === "ArrowRight") target = (index + (rtl ? -1 : 1) + props.options.length) % props.options.length;
        else if (event.key === "ArrowLeft")
          target = (index + (rtl ? 1 : -1) + props.options.length) % props.options.length;
        else if (event.key === "Home") target = 0;
        else if (event.key === "End") target = props.options.length - 1;
        else return;
        const option = props.options[target];
        if (option === undefined) return;
        event.preventDefault();
        props.onChange(option.id);
        event.currentTarget.querySelectorAll<HTMLButtonElement>(":scope > button")[target]?.focus();
      }}
    >
      {props.options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={option.id === props.value}
          tabIndex={option.id === props.value ? 0 : -1}
          onClick={() => {
            props.onChange(option.id);
          }}
        >
          {option.label}
        </button>
      ))}
      <span
        class="segment-indicator"
        aria-hidden="true"
        hidden={box === null}
        data-instant={box?.slide === true ? undefined : ""}
        style={{
          "--indicator-left": `${String(box?.left ?? 0)}px`,
          "--indicator-top": `${String(box?.top ?? 0)}px`,
          "--indicator-width": `${String(box?.width ?? 0)}px`,
          "--indicator-height": `${String(box?.height ?? 0)}px`,
        }}
      />
    </div>
  );
}
