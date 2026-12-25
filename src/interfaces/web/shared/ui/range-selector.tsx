// Source: Bklit UI SegmentedControl (github.com/bklit/bklit-ui, apps/web/components/ui/segmented-control.tsx).
// MIT License, Copyright (c) 2026 uixmat. Ported to Preact with FolioDash tokens; departures are recorded in
// docs/design/astryx-reference.md (pattern register) and the library notice is kept in docs/design/component-sources.md.
// Since the Portfolio redesign (docs/design/portfolio-mobile-redesign.md, Performance) the measured indicator is drawn as
// a short underline under the chosen tab's label instead of a raised surface behind the whole segment, and the same
// control draws the point step as a row of dots (the "dots" look): one control, one keyboard and state contract.
import type { JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Button } from "../controls/actions/button";

interface IndicatorBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  /** Whether the underline slides there: only a new choice or new options do; a re-measure puts it there at once. */
  readonly slide?: boolean;
}

const sameBox = (a: IndicatorBox | null, b: IndicatorBox | null): boolean =>
  a?.left === b?.left && a?.top === b?.top && a?.width === b?.width;

/** A tab's own scale (press feedback or the confirmation pulse), so a measurement can undo it. */
function scaleOf(element: Element): number {
  const value = Number.parseFloat(getComputedStyle(element).scale);
  return Number.isFinite(value) && value > 0 ? value : 1;
}

/**
 * Where the chosen tab's label sits inside the group (its containing block, positioned in state-fields.css): the
 * underline is as wide as the label and lies on the tab's bottom edge, the thin line every tab draws. The label is
 * centred at a fractional position, so it is read from its drawn box, to the hundredth of a pixel, not from whole-pixel
 * offsets. A tab scales about its centre (press, confirmation), which keeps the label's centre where it is, so only the
 * width is divided by that scale; and the group's own drawn width against its layout width undoes any scale an ancestor
 * applies while it arrives. The bottom edge is a layout offset, which no transform moves.
 */
function chosenBox(group: HTMLElement): IndicatorBox | null {
  const chosen = group.querySelector<HTMLElement>(':scope > button[aria-pressed="true"]');
  if (chosen === null || chosen.offsetWidth === 0) return null;
  const label = chosen.querySelector<HTMLElement>(":scope > .range-tab-label");
  if (label === null) return null;
  const frame = group.getBoundingClientRect();
  const drawn = label.getBoundingClientRect();
  // The computed width is the fractional layout width, which no transform changes (the group has no padding or border).
  const ancestor = frame.width / Number.parseFloat(getComputedStyle(group).width) || 1;
  const width = drawn.width / ancestor / scaleOf(chosen);
  const centre = (drawn.left + drawn.width / 2 - frame.left) / ancestor - group.clientLeft;
  const hundredth = (value: number): number => Math.round(value * 100) / 100;
  return {
    left: hundredth(centre - width / 2),
    top: chosen.offsetTop + chosen.offsetHeight,
    width: hundredth(width),
  };
}

/**
 * Range tabs: one option is always selected. Plain text tabs along a thin line; the chosen one is accent and semibold
 * with a short accent underline that slides to it, measured rather than assumed, so tabs of different widths, a second
 * row or a new font still leave it exactly under the choice. Each tab reserves its semibold width, so choosing one never
 * moves its neighbours.
 *
 * The "dots" look draws each option as a letter over a dot on the same thin line, with no underline (the Performance
 * point step, D W M): the chosen dot is an accent disc in a thin ring and its letter accent and semibold. Each option
 * then shows its `short` letter and is named by its full label.
 *
 * @catalogue Fields and choices
 * @instead period tabs or buttons made by hand
 */
export function RangeSelector<Id extends string>(props: {
  readonly label: string;
  readonly options: readonly { readonly id: Id; readonly label: string; readonly short?: string }[];
  readonly value: Id;
  readonly onChange: (id: Id) => void;
  readonly look?: "tabs" | "dots";
}): JSX.Element {
  const dots = props.look === "dots";
  const root = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<IndicatorBox | null>(null);

  // A new choice or a new set of options moves the underline: measured once after that render, and never on a render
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
    const observeTabs = (): void => {
      resize.disconnect();
      resize.observe(group);
      for (const tab of group.querySelectorAll(":scope > button")) resize.observe(tab);
    };
    const mutation = new MutationObserver((records) => {
      if (records.some((record) => record.type === "childList")) observeTabs();
      update();
    });
    mutation.observe(group, { childList: true, attributeFilter: ["dir"] });
    observeTabs();
    return () => {
      resize.disconnect();
      mutation.disconnect();
    };
  }, []);

  return (
    <div
      ref={root}
      class={`range-selector range-tabs motion-range-select${dots ? " range-dots" : ""}`}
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
        <Button
          level="bare"
          key={option.id}
          aria-pressed={option.id === props.value}
          tabIndex={option.id === props.value ? 0 : -1}
          onClick={() => {
            props.onChange(option.id);
          }}
        >
          {dots ? (
            <>
              <span class="range-dot-letter" aria-hidden="true" data-label={option.short ?? option.label}>
                {option.short ?? option.label}
              </span>
              <span class="range-dot" aria-hidden="true" />
              <span class="visually-hidden">{option.label}</span>
            </>
          ) : (
            <span class="range-tab-label" data-label={option.label}>
              {option.label}
            </span>
          )}
        </Button>
      ))}
      <span
        class="tab-underline"
        aria-hidden="true"
        hidden={box === null}
        data-instant={box?.slide === true ? undefined : ""}
        style={{
          "--indicator-left": `${String(box?.left ?? 0)}px`,
          "--indicator-top": `${String(box?.top ?? 0)}px`,
          "--indicator-width": `${String(box?.width ?? 0)}px`,
        }}
      />
    </div>
  );
}
