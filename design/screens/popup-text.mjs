// Words and visible rows of Portfolio's popups, copied verbatim from the live capture (Live/SVG/Portfolio), synthetic data.
export const performance = {
  title: "Performance: chart details",
  intro: "Portfolio value against net invested. Each point is the last statement of a month.",
  help: ["Explore dates with the slider. Escape, or the reset icon beside the chart, returns it to its default view.",
    "Select a legend name to highlight its line. Select it again to show all equally. The scale stays the same. Lines between statements are drawn smoothly; only the marked points are recorded values."],
  recorded: "Every plotted date in the selected range. An empty cell means no observation for that series on that date.",
  rows: [["26 January 2022", "January 2022 close", "24.128,43€", "22.300,00€"], ["27 February 2022", "February 2022 close", "24.650,99€", "22.300,00€"],
    ["27 March 2022", "March 2022 close", "32.015,33€", "30.300,00€"], ["17 April 2022", "Statement", "32.671,48€", "30.800,00€"],
    ["25 May 2022", "May 2022 close", "28.538,12€", "25.222,39€"], ["28 June 2022", "June 2022 close", "28.027,11€", "25.222,39€"],
    ["28 July 2022", "July 2022 close", "30.773,35€", "29.022,39€"], ["26 August 2022", "August 2022 close", "30.784,84€", "29.022,39€"],
    ["19 September 2022", "Statement", "30.937,99€", "29.272,39€"], ["28 October 2022", "October 2022 close", "32.852,23€", "33.972,39€"]],
};
export const change = {
  title: "Change in gain: chart details",
  intro: "Tap a bar to see that month, by fund. A month has no bar when there is no statement from the month before it.",
  help: ["Explore months with the slider. Escape, or the reset icon beside the chart, returns it to its default view."],
  recorded: "Every plotted month in the selected range. An empty cell means the value is unavailable.",
  rows: [["26 January 2022", "January 2022 close", " "], ["27 February 2022", "February 2022 close", "522,56€"], ["27 March 2022", "March 2022 close", "−635,66€"],
    ["17 April 2022", "Statement", "156,15€"], ["25 May 2022", "May 2022 close", "1.444,25€"], ["28 June 2022", "June 2022 close", "−511,01€"],
    ["28 July 2022", "July 2022 close", "−1.053,76€"], ["26 August 2022", "August 2022 close", "11,49€"],
    ["19 September 2022", "Statement", "−96,85€"], ["28 October 2022", "October 2022 close", "−2.785,76€"], ["28 November 2022", "November 2022 close", "−2.042,11€"]],
};
export const chartLinesNote = "Dotted line: net invested. A gap in a line means the fund was not held that month.";
export const returns = { title: "Returns: how they’re measured", body: "Each month is measured from the previous month’s close. Money paid in or taken out counts at the statement that records it, so when it moved during a month, its percentage is an estimate." };
export const definitions = [
  ["Portfolio value", "What your funds are worth on the latest bank statement. Cash in the account is not included."],
  ["Net invested", "Money you paid in, minus money you took out."],
  ["Gain", "Portfolio value minus net invested. It includes profit already made on funds you sold."],
  ["Past month", "Change in gain between actual statements around one calendar month apart."],
  ["Year to date", "How much the gain changed since last December's close."],
  ["Year on year", "How much the gain changed since the same month's close last year."],
  ["Percentages", "Gain is divided by net invested, or by everything you paid in for a fund you have sold. Period percentages are time-weighted: money you add or take out counts at the statement that records it, so they show how your funds did, whatever your timing. None is a yearly rate."],
];
export const exact = [
  ["Portfolio value", "The bank's funds-only total. Account cash is not included."],
  ["Net invested", "Cash paid in minus full proceeds received, including funds you have sold."],
  ["Current gain", "Value minus net invested. Includes results already realised from sold funds. The percentage is on net invested; it is not annualised."],
  ["Past month", "Change in gain over actual statement dates, using the nearest opening statement within seven days of one calendar month earlier. The percentage is time-weighted: money added or taken out counts at the statement that records it."],
  ["Year to date", "Change in gain since last December's close, or this year's first January statement when there is none. The percentage is time-weighted across the statements in between: money added or taken out counts at the statement that records it."],
  ["Year on year", "Change in gain since the close of the same month last year. The percentage is time-weighted across the statements in between: money added or taken out counts at the statement that records it."],
];
// about-data-card.tsx, under the exact definitions
export const definitionsNote = "Monthly reporting uses month closes: a month’s close is its last statement, and an early export counts as the month it closes. Past month uses actual statement dates. A dash means the figure cannot be calculated.";
