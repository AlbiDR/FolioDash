// The parts that appear while a chart is read. Same shape as the entries in component-entries.mjs.
export const chartEntries = {
  "Chart values": {
    app: "InspectionTooltip",
    code: ["presentation/charts/inspection/inspection-tooltip.tsx", "presentation/charts/charts.css"],
    variants: { Rows: ["One", "Two", "Three"] }, states: [],
    status: "change", change: "As wide as its words, up to the room on its side of the line, instead of at most half the chart, so fewer names are shortened; the names go gray.",
    notes: ["It always stands 8px beside the line, on the side with more room, at the top of the plot, and glides with the pointer. It never covers the line or its dots.", "On a phone, near the middle of the chart, a long name has no room and is shortened with an ellipsis, as today; a figure never is.", "The checkpoint being read is outlined in the text color, its diamond a step larger, and stands in front of the value's dot; today the dot covers most of it, because a checkpoint sits on the value's line.", "Where a chart has checkpoints the third row keeps its place while empty, so the card does not change height from one date to the next.", "A figure nobody can work out reads Not known; an estimated one is called Estimated on the date pill.", "Hidden amounts are masked here too, except a price per share."],
  },
  "Date pill": {
    app: "DatePill, over the chart's date slider",
    code: ["presentation/charts/axis/date-pill.tsx", "presentation/charts/chart-date-control.tsx"],
    variants: {}, states: ["Rest", "Focus"],
    status: "change", change: "The date goes from 16 to 12px semibold, and the pill rises 8px over the axis, clear of the row under the chart.",
    notes: ["The kinds: a month's close, Statement, Checkpoint, Estimated, No holding.", "The keyboard slider is invisible: its focus ring shows on the pill. Arrows move a day, Page Up and Page Down further, Escape lets go.", "Axis names under it step aside."],
  },
};
