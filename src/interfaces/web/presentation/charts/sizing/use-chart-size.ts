import type { RefObject } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";
import { isSliding } from "../../../shared/motion/sidebar-slide";
import { prefersReducedMotion } from "../../../shared/motion/reduced-motion";
import { boxOf, inChartFrame, joinSettling, settleCharts, type ChartFrameJob } from "./chart-frame";
import { linesOf, naturalHeightOf, openedHeightOf, rowOf, rowsContentHeight, rowsGrown, slack } from "./card-measure";
import { createRowsWay, recountSpread, roomLeft, useRowsChange } from "./rows-way";
import { FILL_MAX_HEIGHT, FILL_MAX_RATIO, LAYOUT } from "../line-chart-layout";

/** The share of a card's spare height that its plot takes when the card has rows that grow beside it. */
const SPREAD_SHARE = 0.5;
/** The change at rest, a pixel fraction per line of a spread list, that is rounding coming back, not a change. */
const REST_ROUNDING = 0.25;
/** How far a glide's goal may differ from its last read and still be the same goal: the card's rounding coming back. */
const GOAL_JITTER = 1.5;
/** How long after a panel in a chart's row last changed height the chart still follows it frame by frame. */
const PANEL_SETTLE_MS = 100;
/** The longest a glide of the plot's height may take once the sidebar is not sliding: it then lands on its goal. */
const GLIDE_CAP_MS = 500;

/**
 * The plot's measured width, and the height it may fill when its card is stretched beside taller neighbours. A width
 * below `minWidth` is drawn at `minWidth` and scaled down by the browser. `floor` is the least height the fill returns;
 * a chart whose own height follows its width passes 0 and keeps the larger of the two. `rowsKey` names what the card's rows
 * that share its height (`data-spread-rows`) belong to: when it changes, the plot follows the room around them.
 */
export function useChartSize(
  container: RefObject<HTMLElement | null>,
  plot: RefObject<SVGSVGElement | null>,
  fillHeight: boolean,
  minWidth = 200,
  floor: number = LAYOUT.height,
  matchHeight?: number,
  rowsKey?: string,
): { readonly width: number; readonly filledHeight: number | null } {
  const [width, setWidth] = useState<number>(LAYOUT.width);
  const [filledHeight, setFilledHeight] = useState<number | null>(null);
  const rows = useRowsChange(rowsKey);
  useLayoutEffect(() => {
    const node = container.current;
    if (node === null) return;
    if (matchHeight === undefined) node.removeAttribute("data-match-height");
    else node.setAttribute("data-match-height", String(matchHeight));
    const contentWidthOf = (): number => {
      const style = getComputedStyle(node);
      return (
        node.getBoundingClientRect().width -
        parseFloat(style.borderLeftWidth) -
        parseFloat(style.borderRightWidth) -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight)
      );
    };
    const contentWidth = contentWidthOf();
    let measuredWidth: number = contentWidth > 0 ? Math.max(minWidth, Math.round(contentWidth)) : LAYOUT.width;
    let cancelFill: (() => void) | null = null;
    // The cards beside the chart change with the layout (a wide window puts the hero beside it, a narrow one stacks every
    // card), so they are read again on every fill: a list kept from a wider layout counted cards now below the chart and
    // grew the plot to its cap.
    let row = fillHeight ? rowOf(node) : null;
    const watched = new Set<Element>();
    /** The number of lines the space written into the rows' `--spread-pad` was shared between. */
    let padLines = 0;
    /** The card's rows that share its spare height with the plot, and what there is to share, written with the plot. */
    let spreadState: {
      readonly node: HTMLElement;
      readonly total: number;
      readonly budget: number;
      readonly lines: number;
    } | null = null;
    /** Where the plot and the rows' extra stood when the glide now running began. */
    let glideStart: { readonly plot: number; readonly extra: number } | null = null;
    /** How far the panels in this card's row (its own and its neighbours') were open at the last fill, and whether that
     * changed since. */
    let lastOpened: number | null = null;
    let panelMoved = false;
    /** When a panel in the row last changed height. */
    let panelMovedAt = Number.NEGATIVE_INFINITY;
    /** Gives the rows what the plot, drawn at `plot`, leaves of the spare height (up to their limit), so the card's
     * parts always add up to its height, while the plot is gliding as well. */
    const applySpread = (plot: number, goalPlot?: number): void => {
      if (spreadState === null) return;
      const { total, budget } = spreadState;
      const finalExtra = Math.max(0, Math.min(budget, total - (goalPlot ?? plot)));
      // While the plot glides, the rows go from what they had when it began to what they will have, by the same share
      // of their way as the plot has made of its own, so each moves one way only: taking whatever the plot had not yet
      // reached made them swell first and shrink back after (closing), and releasing at once was a step (opening).
      const start = glideStart;
      const progress =
        start !== null && goalPlot !== undefined && Math.abs(goalPlot - start.plot) > 1
          ? Math.min(1, Math.max(0, (plot - start.plot) / (goalPlot - start.plot)))
          : null;
      const extra =
        progress === null || start === null
          ? Math.max(0, Math.min(budget, total - plot))
          : start.extra + (finalExtra - start.extra) * progress;
      // At rest, a change under half a pixel is the browser's rounding coming back, not a change: the extra is split
      // between the rows' lines and each line's padding is rounded to the layout grid, so the rows grew by a little more
      // or less than was written, the next read corrected for it, and the card and rows traded a fifth of a pixel on
      // every frame, forever. While a panel moves or the plot glides, every frame is written. Each line's padding is
      // rounded on its own, so the rounding that comes back grows with the lines (six fund rows traded 0.56 pixel, over a
      // half, on every frame): the band is a quarter pixel a line, and never under half a pixel.
      const applied = Number(spreadState.node.getAttribute("data-spread-applied") ?? "0");
      const rounding = Math.max(0.5, REST_ROUNDING * spreadState.lines);
      if (!panelMoved && smoothing === 0 && extra > 0 && applied > 0 && Math.abs(extra - applied) < rounding) return;
      spreadState.node.style.setProperty("--spread-pad", `${String(extra / Math.max(1, spreadState.lines))}px`);
      spreadState.node.setAttribute("data-spread-applied", String(extra));
      padLines = Math.max(1, spreadState.lines);
    };
    /** Spare height the card has beyond the other content, which the plot may take. A plot that already holds its row
     * open past every neighbour gives that height back, and a card that ends above its neighbours may grow to them, so
     * the row ends with its neighbours, not with the plot, unless the plot's cap stops it first. */
    const spare = (): number | null => {
      const svg = plot.current;
      const last = node.lastElementChild;
      // A card that waits out of sight (shared/ui/window/hold-unseen.ts) is not drawn: nothing in it has a size to go by.
      if (svg === null || last === null || node.clientWidth === 0) return null;
      // Reads only, inside the shared frame's read phase; observing a new neighbour writes nothing to the page.
      // Only a card that joins or leaves the row changes what is observed: observing a card again would restart its
      // observation and report it on the next frame, queueing another fill on every frame of a glide.
      const next = rowOf(node);
      const before = row?.neighbours ?? [];
      const after = next?.neighbours ?? [];
      for (const other of before) if (!after.includes(other)) observer.unobserve(other);
      for (const other of after) if (!before.includes(other)) observer.observe(other);
      row = next;
      // Every panel in the row is observed and answered before the frame is painted, its own and its neighbours': a
      // panel's own transition is the motion, and the charts beside it take their share of each of its frames on that
      // frame rather than gliding after it (one owner for a moving height). A neighbour with a set height
      // (`data-match-height`) is also read from its panels, not its box: one closing changes what the row needs without
      // changing either card's size.
      const panels = [node, ...after].flatMap((card) => [...card.querySelectorAll("details")]);
      for (const details of panels) {
        if (!watched.has(details)) {
          watched.add(details);
          observer.observe(details);
        }
      }
      const opened = [node, ...after].reduce((sum, card) => sum + openedHeightOf(card), 0);
      // Moving until a few frames after its last change, not only on the read that saw it change: the row is read more
      // than once a frame (a panel's resize, the shared frame), and a second read in the same frame saw the panel as
      // still, held the plot or started a glide, and the plot caught up in a lump that dipped the card.
      if (lastOpened !== null && Math.abs(opened - lastOpened) > 0.5) panelMovedAt = performance.now();
      lastOpened = opened;
      panelMoved = performance.now() - panelMovedAt < PANEL_SETTLE_MS;
      // Alone in its rows (a stacked phone or tablet layout), there is no neighbour to end with: the plot keeps its
      // standard height instead of the height it last held, which would otherwise hold the card open by itself.
      // A plot narrower than 480 pixels is drawn at 200 high, as a phone's is, so a set card height has the same floor.
      const least = matchHeight !== undefined && measuredWidth < 480 ? 200 : floor;
      if (next === null || next.neighbours.length === 0) return least;
      const style = getComputedStyle(node);
      const box = boxOf(node);
      const inner = node.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      // The room around the rows may be gliding: it counts as high as it will be.
      const gliding = rowsKey === undefined ? 0 : roomLeft(node.querySelector("[data-spread-rows]"));
      const other = boxOf(last).bottom - box.top - parseFloat(style.paddingTop) - boxOf(svg).height - gliding;
      if (matchHeight !== undefined) {
        // The card's height is set, not read from its neighbours: the plot is what the height leaves once the rest of the
        // card is counted with its disclosures closed (whatever height each one has now, so one that is still animating shut counts as it is), so opening one grows the card and closing it gives that back.
        const opened = openedHeightOf(node);
        const frame =
          node.offsetHeight - node.clientHeight + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
        // A neighbour taller than that by itself (its own panel open) is matched, up to the plot's cap, so the card
        // beside an opened panel grows with it instead of staying as it was.
        // The neighbour's plot growing or giving back changes that height without changing its card's, so it is observed.
        for (const card of next.neighbours) {
          // What sets the neighbour's own height, not the height the row gave it: its plot, and each panel that opens in it
          // (a stretched card keeps its height while its panel closes, so its own box says nothing).
          for (const part of card.querySelectorAll("[data-natural-plot], details")) {
            if (!watched.has(part)) {
              watched.add(part);
              observer.observe(part);
            }
          }
        }
        const beside = Math.max(0, ...next.neighbours.map(naturalHeightOf));
        const card = Math.max(matchHeight + opened, beside);
        // Rows that grow (the key to the funds) take part of the height beyond what the plot needs, up to a limit, so the
        // plot is not the only part of the card that follows its neighbour.
        const spread = node.querySelector("[data-spread-rows]");
        const grown = spread === null ? 0 : rowsGrown(spread);
        const total = card - frame - (other - grown);
        let plotHeight = total;
        let budget = 0;
        if (spread !== null) {
          budget =
            linesOf(spread) > 1 ? rowsContentHeight(spread) * (Number(spread.getAttribute("data-spread-cap")) - 1) : 0;
          const above = Math.max(0, total - least);
          plotHeight = least + Math.max(above * SPREAD_SHARE, above - budget);
        }
        // No shape cap here (maintainer's request, 2026-12-13): a card that matches a taller neighbour is filled by its
        // plot rather than left with an empty band below its content; more height spreads the lines further apart.
        const plot = Math.max(least, Math.floor(plotHeight));
        if (spread instanceof HTMLElement) {
          spreadState = { node: spread, total, budget, lines: linesOf(spread) };
          followHeight(spread);
        }
        return plot;
      }
      // A card with rows that grow (`data-spread-rows`) shares its spare height between them and the plot: the rows' own
      // growth is left out of what is measured, and the plot takes half of what lies above its natural height, so the
      // rows take the rest by themselves and a long panel opening beside the card does not stretch the plot alone.
      const rows = node.querySelector("[data-spread-rows]");
      // From the drawing's fixed proportion (`data-natural-ratio`) at the width measured now: the natural height the
      // drawing writes still holds the first render's width on the first fill, before the page paints, and the plot took
      // the whole spare height for a frame.
      const natural = Number(svg.getAttribute("data-natural-ratio") ?? "0") * measuredWidth;
      if (rows !== null && natural > 0 && rows instanceof HTMLElement) {
        const grown = rowsGrown(rows);
        const total = inner - (other - grown) + slack(row);
        const shared = natural + Math.max(0, total - natural) * SPREAD_SHARE;
        spreadState = {
          node: rows,
          total,
          budget: Number.POSITIVE_INFINITY,
          lines: linesOf(rows),
        };
        followHeight(rows);
        return Math.max(
          floor,
          Math.min(FILL_MAX_HEIGHT, Math.round(measuredWidth * FILL_MAX_RATIO), Math.floor(shared)),
        );
      }
      return Math.max(
        floor,
        Math.min(FILL_MAX_HEIGHT, Math.round(measuredWidth * FILL_MAX_RATIO), Math.floor(inner - other + slack(row))),
      );
    };
    /** The filled height now drawn, and where the smoothing below is taking it. */
    let shown: number | null = null;
    let goal: number | null = null;
    /** Whether a step of the glide is waiting for the shared frame (1) or not (0), and the way to call it off. */
    let smoothing = 0;
    let cancelSmoothing: (() => void) | null = null;
    /** When the glide in progress began, outside a sidebar slide, or null. */
    let glideBegan: number | null = null;
    /**
     * While the sidebar slides, and until the height has reached its goal, the height closes on the goal by a quarter of
     * the way a frame, and never by less than a pixel and a half: what the layout beside the chart does in steps (a
     * neighbour's legend wrapping, a heading taking a second line) moves the plot by a few pixels at once, which read as
     * a tremble on the chart, so the plot follows it smoothly instead.
     */
    const approach: ChartFrameJob = () => {
      smoothing = 0;
      cancelSmoothing = null;
      // The goal is read again on every frame of the glide: a card beside a panel that is still opening or closing has
      // a new height each frame, and a glide toward the height it had when it began ended short and had to start over,
      // which showed as the plot settling in several steps.
      // A re-read within a pixel of the goal in force is the card answering the step just written (its height, rounded
      // down, follows the plot's by a pixel), not a new goal: taking it set the plot one pixel the other way, the card
      // answered again, and the glide never reached its goal, drawing the bars 192 and 193 high on every frame for as long
      // as the page stayed open (WebKit, 2026-12-20).
      if (fillHeight && goal !== null) {
        const reread = spare();
        if (reread !== null && Math.abs(reread - goal) > GOAL_JITTER) goal = reread;
      }
      if (goal === null) return undefined;
      const aim = goal;
      const now = performance.now();
      glideBegan = isSliding() ? null : (glideBegan ?? now);
      // A goal that keeps moving under the glide's own writes must not keep it going: past the cap it lands on the goal
      // (WebKit zoomed out, where sizes are fractional, 2026-12-20).
      const from = glideBegan !== null && now - glideBegan > GLIDE_CAP_MS ? aim : (shown ?? aim);
      const gap = aim - from;
      // A step is a read and then a write in the frame every chart shares, so the glide of one chart never makes the
      // browser lay the page out again for the read of the next.
      return () => {
        if (Math.abs(gap) <= 0.5) {
          glideBegan = null;
          shown = aim;
          applySpread(aim);
          setFilledHeight(aim);
          return;
        }
        shown = from + Math.sign(gap) * Math.min(Math.abs(gap), Math.max(1.5, Math.abs(gap) * 0.25));
        applySpread(shown, aim);
        setFilledHeight(shown);
        smoothing = 1;
        cancelSmoothing = inChartFrame(approach);
      };
    };
    const stopGlide = (): void => {
      cancelSmoothing?.();
      cancelSmoothing = null;
      smoothing = 0;
      glideBegan = null;
      glideStart = null;
    };
    /** Sets the filled height to `target`, unless it is within a rounding of the current one. */
    const takeHeight = (target: number | null): void => {
      if (target === null) return;
      // A plot that shares its row with a disclosure glides to its new height too: a panel opening beside it changes the
      // height it may take at once, which was a step of tens of pixels in the drawing.
      // A panel in the row opening or closing moves the plot with it on the same frame: the panel's own animation is
      // the motion, and a plot gliding behind it let the card grow past its row and sink back, and the rows beside it
      // wobble as the two curves met (the monthly card closing its panel, 2026-12-13).
      const still = prefersReducedMotion();
      if ((still || (panelMoved && !isSliding())) && smoothing !== 0) {
        stopGlide();
      }
      // Without movement the plot is at its height at once.
      if (
        !still &&
        (smoothing !== 0 ||
          isSliding() ||
          (fillHeight && !panelMoved && shown !== null && Math.abs(shown - target) > 12))
      ) {
        goal = target;
        if (smoothing === 0) {
          glideStart = {
            plot: shown ?? target,
            extra: Number(spreadState?.node.getAttribute("data-spread-applied") ?? "0"),
          };
          smoothing = 1;
          cancelSmoothing = inChartFrame(approach);
        }
        return;
      }
      setFilledHeight((current) => {
        const next =
          (!panelMoved && current !== null && Math.abs(current - target) <= 2) || (current === null && target === floor)
            ? current
            : target;
        shown = next;
        return next;
      });
      // The rows take what the plot as drawn leaves, not what it was asked for within its rounding.
      applySpread(shown ?? target);
    };
    const fill = (): void => {
      if (fillHeight) takeHeight(spare());
    };
    const rowsWay = createRowsWay((height, there) => {
      shown = height;
      setFilledHeight(height);
      if (there) queueRefill();
    });
    rows.changed = () => {
      const svg = plot.current;
      const list = node.querySelector<HTMLElement>("[data-spread-rows]");
      const room = list?.parentElement;
      if (!fillHeight || svg === null || list === null || room == null) return;
      padLines = recountSpread(list);
      const from = boxOf(svg).height;
      const target = spare();
      // Alone in its row the plot has a height of its own and shares none.
      if (target === null || row === null || row.neighbours.length === 0) return;
      stopGlide();
      const to = Math.max(target, Number(svg.getAttribute("data-natural-plot")));
      // A pixel or two is rounding, as in `takeHeight`: the plot stays.
      const moves = Math.abs(to - from) > 2;
      // The rows have their space at once, before the room is measured for its glide.
      applySpread(moves ? to : from);
      rowsWay.end();
      if (moves) rowsWay.begin(room, from, to);
    };
    // While the page changes width (the sidebar sliding, a breakpoint) or the window is resized, the chart is redrawn at
    // its true width on every frame the width changes, the way Bklit's chart-parent-size does: the drawing follows the
    // card continuously and is never stretched.
    /**
     * Takes the spare height again and gives the box back its natural height if a redraw held it. It runs in the frame
     * every chart shares (chart-frame.ts): the spare height is read before any chart writes, and the measurement leaves
     * the plot's own height out, so reading it while the height is still held gives the same answer.
     */
    const refill = (): (() => void) => {
      cancelFill = null;
      const target = fillHeight && !rowsWay.running() ? spare() : null;
      return () => {
        plot.current?.style.removeProperty("height");
        takeHeight(target);
      };
    };
    const queueRefill = (): void => {
      cancelFill?.();
      cancelFill = inChartFrame(refill);
    };
    /**
     * The height the list sharing its card's spare height was drawn at in the last two frames, from an observer that does
     * nothing else: a read of the list inside the frame that changed its width already sees the new height.
     */
    let drawn: {
      readonly node: Element;
      current: number;
      previous: number;
    } | null = null;
    const heights = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (drawn === null || entry.target !== drawn.node) continue;
        drawn.previous = drawn.current;
        drawn.current = entry.borderBoxSize[0]?.blockSize ?? entry.contentRect.height;
      }
    });
    const followHeight = (rows: HTMLElement): void => {
      if (drawn?.node === rows) return;
      heights.disconnect();
      const height = rows.getBoundingClientRect().height;
      drawn = { node: rows, current: height, previous: height };
      heights.observe(rows);
    };
    /**
     * A new width can put the list's items on more or fewer lines (a legend of four columns becoming three). The space
     * shared into it is set per line, so the same space per line on another number of lines changed its height in one
     * frame (a legend of two lines growing by 117 pixels and easing back over the next twelve). The space is taken again
     * before the frame is painted so that the list keeps the height it was drawn at, as far as its content allows, and
     * the glide that follows carries it to where the layout wants it.
     */
    const keepSpreadHeight = (): void => {
      if (spreadState === null || drawn === null || drawn.node !== spreadState.node) return;
      const { node: rows, budget } = spreadState;
      const lines = linesOf(rows);
      const pad = parseFloat(rows.style.getPropertyValue("--spread-pad"));
      // `padLines` is the count the space in place was shared between: the list's own count may be newer already, read
      // by a fill earlier in this same delivery.
      if (padLines === 0 || lines === padLines || lines === 0 || !(pad > 0)) return;
      const now = rows.getBoundingClientRect().height;
      const height = Math.abs(drawn.current - now) < 0.5 ? drawn.previous : drawn.current;
      const kept = Math.max(0, Math.min(budget, height - (now - pad * lines)));
      rows.style.setProperty("--spread-pad", `${String(kept / lines)}px`);
      rows.setAttribute("data-spread-applied", String(kept));
      padLines = lines;
      spreadState = { ...spreadState, lines };
      // A glide that began earlier in this delivery took the space before this correction as where it starts from, and
      // would put that space back in its first step.
      if (glideStart !== null) glideStart = { ...glideStart, extra: kept };
    };
    // Measured the way every other path measures, not from the observer's entry: the computed padding is rounded to a
    // thousandth and the entry is not, so a width of exactly half a pixel rounded one way here and the other way when a
    // layout morph measured it, and the chart was drawn again one pixel wider as the morph ended.
    const widthOf = (): number => Math.max(minWidth, Math.round(contentWidthOf()));
    /** Redraws at the width there is now. Says whether that is another one. */
    const takeWidth = (): boolean => {
      const nextWidth = widthOf();
      if (nextWidth === measuredWidth) return false;
      const before = measuredWidth;
      measuredWidth = nextWidth;
      rowsWay.end();
      keepSpreadHeight();
      // Until the redraw at the new width lands, the box keeps the height its drawing is computed for: the old
      // drawing's proportions would otherwise change the card's height for that one frame. A plot narrower than
      // `minWidth` is scaled down by the browser and keeps its natural height.
      // Only a drawing made at its true width has a height in pixels to hold: one scaled to its box (the bars) changes
      // height with its width, and holding it at its units' height made it step between two heights on every frame.
      const svg = plot.current;
      if (svg !== null && contentWidthOf() >= minWidth && Math.abs(svg.viewBox.baseVal.width - before) < 1) {
        svg.style.height = `${String(svg.viewBox.baseVal.height)}px`;
      }
      // Redraw now, before this frame is painted: the render runs in the microtask after this delivery, so the drawing
      // is never a frame behind its box. The held height keeps the card's size unchanged by the redraw.
      setWidth(nextWidth);
      return true;
    };
    const observer = new ResizeObserver((entries) => {
      // A neighbour settling, such as a chart beside this one finishing its first layout, changes the row's height.
      // A card that matches a neighbour's height answers it before the frame is painted: waiting for the next frame let
      // the neighbour use a height that was already gone for several frames, which showed as it bouncing.
      if (
        fillHeight &&
        entries.some(
          (other) => other.target !== node && (matchHeight !== undefined || other.target instanceof HTMLDetailsElement),
        )
      ) {
        cancelFill?.();
        refill()();
      } else if (fillHeight && entries.some((other) => other.target !== node)) queueRefill();
      const entry = entries.find((candidate) => candidate.target === node);
      if (entry === undefined || entry.contentRect.width <= 0) return;
      // Without movement every chart takes its place before this frame is painted, not over the next ones.
      if (prefersReducedMotion() && widthOf() !== measuredWidth) {
        settleCharts();
        return;
      }
      if (!takeWidth()) {
        // A height-only change, such as a neighbour reflowing, may leave spare room to use or give back.
        if (fillHeight) queueRefill();
        return;
      }
      // A new width reflows the neighbours: take the spare height again from the new layout on the next frame, since
      // the observed card must not change size inside its own resize delivery. The measurement leaves the plot's own
      // height out, so it shrinks as well as grows without first dropping back to the standard height, which made the
      // plot bounce on every step of a resize.
      queueRefill();
    });
    observer.observe(node);
    const leave = joinSettling({ resize: () => void takeWidth(), fill: refill });
    for (const other of row?.neighbours ?? []) observer.observe(other);
    // Resolve the chart's initial width and fill together before the browser paints.
    setWidth(measuredWidth);
    fill();
    return () => {
      leave();
      cancelSmoothing?.();
      heights.disconnect();
      rowsWay.end();
      observer.disconnect();
      cancelFill?.();
      plot.current?.style.removeProperty("height");
    };
  }, [fillHeight, minWidth, floor]);
  return { width, filledHeight };
}
