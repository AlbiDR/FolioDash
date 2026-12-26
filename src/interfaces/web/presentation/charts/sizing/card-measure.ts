import { boxOf } from "./chart-frame";

/** How far above or below a row's edge a card may sit and still belong to that row (a hovered card is lifted). */
const ROW_TOLERANCE = 8;

const cells = new WeakMap<HTMLElement, HTMLElement>();

/** The ancestor of `node` that is a cell of a grid. It is found by walking up once and checked by one style read after:
 * it only changes if a breakpoint turns the grid into something else. */
function cellOf(node: HTMLElement): HTMLElement {
  const known = cells.get(node);
  const grid = known?.parentElement;
  if (known !== undefined && grid !== null && grid !== undefined && getComputedStyle(grid).display.endsWith("grid")) {
    return known;
  }
  let cell: HTMLElement = node;
  while (cell.parentElement !== null && !getComputedStyle(cell.parentElement).display.endsWith("grid")) {
    cell = cell.parentElement;
  }
  cells.set(node, cell);
  return cell;
}

/** The chart's grid cell and the cells beside it in the same rows, if it sits in a grid. */
export function rowOf(node: HTMLElement): { readonly cell: Element; readonly neighbours: readonly Element[] } | null {
  const cell = cellOf(node);
  const grid = cell.parentElement;
  if (grid === null) return null;
  const box = boxOf(cell);
  const neighbours = [...grid.children].filter((other) => {
    if (other === cell) return false;
    const top = boxOf(other).top;
    // A card lifted by its hover feedback sits a pixel or two above its row; the next row starts a whole gap below.
    return top >= box.top - ROW_TOLERANCE && top < box.bottom - ROW_TOLERANCE;
  });
  return { cell, neighbours };
}

/**
 * How far the lowest neighbour in the chart's rows reaches below the chart's cell. Negative when the plot holds the row
 * open past every neighbour, which is height to give back; positive when the cell is not stretched and ends above them,
 * which is height the plot may take, up to its cap. Then a card the plot cannot fill ends at its content.
 */
export function slack(row: ReturnType<typeof rowOf>): number {
  if (row === null || row.neighbours.length === 0) return 0;
  const bottom = Math.max(...row.neighbours.map((other) => boxOf(other).top + naturalHeightOf(other)));
  return bottom - boxOf(row.cell).bottom;
}

/**
 * The height a `data-spread-rows` list would have with no spare height shared into it: its height less the space this
 * hook added under its lines (`data-spread-applied`), which the hook alone writes, so it is known and never measured.
 */
export function rowsContentHeight(rows: Element): number {
  return boxOf(rows).height - Number(rows.getAttribute("data-spread-applied") ?? "0");
}

/** How much taller than their content the rows of `rows` are, because they were given spare height. */
export function rowsGrown(rows: Element): number {
  return Math.max(0, boxOf(rows).height - rowsContentHeight(rows));
}

/** The number of lines a grid of items is laid out in. */
export function linesOf(rows: Element): number {
  // Layout positions, not the painted boxes: the rows rise into place as the page arrives, and counting lines from
  // where they were drawn mid-rise split the space between the wrong number of lines.
  // The pictures of rows that leave (step-camera.ts) take no line.
  const items = [...rows.children].filter((item) => !item.classList.contains("step-copy"));
  return new Set(items.map((item) => Math.round(boxOf(item).top))).size;
}

/**
 * A neighbouring card's height without what its own plot has taken beyond the plot's natural height (the plot says
 * that height in `data-natural-plot`). A card whose plot fills its row is as tall as the row; this is the height it
 * would end at by itself, which does not change with what this chart does, so reading it cannot feed back.
 */
/** How much taller a card's disclosures make it than with all of them closed, as they stand now (mid-animation too). */
export function openedHeightOf(card: Element): number {
  return [...card.querySelectorAll("details")].reduce((sum, details) => {
    const summary = details.querySelector("summary");
    return sum + Math.max(0, boxOf(details).height - (summary === null ? 0 : boxOf(summary).height));
  }, 0);
}

export function naturalHeightOf(card: Element): number {
  const top = boxOf(card).top;
  // Height the card's rows were given beyond their content is spare, not content, in a card whose plot fills its row.
  const grown = [...card.querySelectorAll("[data-spread-rows]")].reduce((sum, rows) => sum + rowsGrown(rows), 0);
  // A card holding a chart directly (stretched to its row, its background fills the space below its content) ends where
  // its content ends, which does not depend on the row.
  // A card whose height is set (`matchHeight`) needs that height and what its open panels add, whatever its plot is
  // doing: reading its box instead caught it for a moment taller than it would be, as its panel grew before the plot gave
  // way, and the card beside it grew toward that and back.
  const matched = card.matches("[data-match-height]") ? card : card.querySelector(":scope > [data-match-height]");
  if (matched !== null) {
    return (
      Number(matched.getAttribute("data-match-height")) + openedHeightOf(matched) + boxOf(matched).top - boxOf(card).top
    );
  }
  const figure = card.querySelector(":scope > figure.chart");
  const end = figure?.lastElementChild;
  if (figure !== null && end !== null && end !== undefined) {
    const style = getComputedStyle(figure);
    return boxOf(end).bottom + parseFloat(style.paddingBottom) + parseFloat(style.borderBottomWidth) - top;
  }
  const plotNode = card.querySelector("[data-natural-plot]");
  // Where its last content ends, not where the row ends: a card stretched to its row has spare height below its content
  // until its own plot and rows take it, and counting that spare as content held the row at its old height.
  const holder = card.lastElementChild;
  const last = holder?.lastElementChild ?? holder;
  const cardStyle = getComputedStyle(card);
  const height =
    (last === null
      ? boxOf(card).height
      : boxOf(last).bottom + parseFloat(cardStyle.paddingBottom) + parseFloat(cardStyle.borderBottomWidth) - top) -
    grown;
  if (plotNode === null) return height;
  const natural = Number(plotNode.getAttribute("data-natural-plot"));
  return height - Math.max(0, boxOf(plotNode).height - natural);
}
