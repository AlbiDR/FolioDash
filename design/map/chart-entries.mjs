// The parts that appear while a chart is read. Same shape as the entries in component-entries.mjs.
export const chartEntries = {
  "Chart values": {
    app: "InspectionTooltip",
    code: ["presentation/charts/inspection/inspection-tooltip.tsx", "presentation/charts/inspection/inspection-tooltip.css"],
    variants: { Rows: ["One", "Two", "Three"] }, states: [],
    status: "same",
    notes: ["It always stands 8px beside the line, on the side with more room, at the top of the plot, and glides with the pointer. It never covers the line or its dots.", "On a phone, near the middle of the chart, a long name has no room and is shortened with an ellipsis; a figure never is.", "The checkpoint being read is outlined in the text color, its diamond a step larger, and stands in front of the value's dot, because a checkpoint sits on the value's line.", "Where a chart has checkpoints the third row keeps its place while empty, so the card does not change height from one date to the next.", "Funds picked in Compare funds are read together, each in a row that starts with the key to its line; a fund with no value that day has a dash and keeps its row. A card too long for the plot starts higher, so it never covers the date.", "A figure nobody can work out reads Not known; an estimated one is called Estimated on the date pill.", "A day with a published price is called Market on the date pill, or Market · 3 of 4 funds where some have none that day.", "Hidden amounts are masked here too, except a price per share."],
  },
  "Chart dot": {
    app: "CurveDots, on each point of a value line; its size is dotSize and its kind dotKind",
    code: ["presentation/charts/curve/curve-shapes.tsx", "presentation/charts/curve/curve-paint.ts", "presentation/charts/plot/chart-marks.ts", "presentation/charts/charts.css"],
    variants: { Value: ["Statement", "Market", "Estimate"] }, states: [],
    undrawn: ["The dots of Value of each fund: the same three in each fund's own color, at seven ninths of the size"],
    status: "same",
    notes: ["The surer the value, the larger, stronger and fuller its dot (UI-57). A month's close is a statement and has the statement's dot.", "Every point of the chosen step has one, in every period. Both ends of a line have the larger solid dot instead (UI-58).", "All dots of one kind are one path, drawn as touches of a round pen, so a long history stays smooth.", "On a plot under 360px they are 14% smaller; the drawing here is the wide one.", "The date pill says in words what the dot shows."],
  },
  "Date pill": {
    app: "DatePill, over the chart's date slider",
    code: ["presentation/charts/axis/date-pill.tsx", "presentation/charts/chart-date-control.tsx"],
    variants: {}, states: ["Rest", "Focus"],
    status: "same",
    notes: ["The kinds: a month's close, Statement, Market, Checkpoint, Estimated, No holding.", "A kind may come in several lengths, longest first; the pill shows the longest that fits it (LengthStages).", "The keyboard slider is invisible: its focus ring shows on the pill. Arrows move a day, Page Up and Page Down further, Escape lets go.", "Axis names under it step aside."],
  },
};
