// The parts that appear while a chart is read. Same shape as the entries in component-entries.mjs.
export const chartEntries = {
  "Chart values": {
    app: "InspectionTooltip",
    code: ["presentation/charts/inspection/inspection-tooltip.tsx", "presentation/charts/inspection/inspection-tooltip.css"],
    variants: { Rows: ["One", "Two", "Three"] }, states: [],
    status: "same",
    notes: ["It always stands 8px beside the line, on the side with more room, at the top of the plot, and glides with the pointer. It never covers the line or its dots.", "On a phone, near the middle of the chart, a long name has no room and is shortened with an ellipsis; a figure never is.", "The checkpoint being read is outlined in the text color, its diamond a step larger, and stands in front of the value's dot, because a checkpoint sits on the value's line.", "Where a chart has checkpoints the third row keeps its place while empty, so the card does not change height from one date to the next.", "Funds picked in Compare funds are read together, each in a row that starts with the key to its line; a fund with no value that day has a dash and keeps its row. A card too long for the plot starts higher, so it never covers the date.", "A figure nobody can work out reads Not known; an estimated one is called Estimated on the date pill.", "A day with a published price is called Market on the date pill, or Market · 3 of 4 funds where some have none that day.", "Hidden amounts are masked here too, except a price per share."],
  },
  "Date pill": {
    app: "DatePill, over the chart's date slider",
    code: ["presentation/charts/axis/date-pill.tsx", "presentation/charts/chart-date-control.tsx"],
    variants: {}, states: ["Rest", "Focus"],
    status: "same",
    notes: ["The kinds: a month's close, Statement, Checkpoint, Estimated, No holding.", "A kind may come in several lengths, longest first; the pill shows the longest that fits it (LengthStages).", "The keyboard slider is invisible: its focus ring shows on the pill. Arrows move a day, Page Up and Page Down further, Escape lets go.", "Axis names under it step aside."],
  },
};
