// Words and visible rows of Portfolio's popups, copied verbatim from the live capture (Live/SVG/Portfolio), synthetic data.
export const performance = {
  title: "Performance: chart details",
  intro: "Portfolio value against net invested. Each point is the last statement of a month.",
  help: ["Explore dates with the slider. Escape, or the reset icon beside the chart, returns it to its default view.",
    "Pick one or more lines to make them stand out. The scale stays the same. Lines between statements are drawn smoothly; only the marked points are recorded values."],
  recorded: "Every plotted date in the selected range. An empty cell means no observation for that series on that date.",
  rows: [["26 January 2022", "January 2022 close", "23˙650,48€", "22˙300,00€"], ["27 February 2022", "February 2022 close", "24˙160,86€", "22˙300,00€"],
    ["27 March 2022", "March 2022 close", "35˙976,29€", "34˙280,00€"], ["17 April 2022", "Statement", "35˙422,09€", "33˙080,00€"],
    ["25 May 2022", "May 2022 close", "35˙201,81€", "32˙519,57€"], ["28 June 2022", "June 2022 close", "33˙862,91€", "30˙849,57€"],
    ["28 July 2022", "July 2022 close", "40˙538,75€", "38˙289,57€"], ["26 August 2022", "August 2022 close", "40˙411,23€", "38˙289,57€"],
    ["19 September 2022", "Statement", "39˙591,39€", "38˙289,57€"], ["28 October 2022", "October 2022 close", "46˙190,06€", "45˙889,57€"]],
};
export const change = {
  title: "Month on month gain: chart details",
  intro: "Tap a bar to see that month, by fund. A month has no bar when there is no statement from the month before it.",
  help: ["Explore months with the slider. Escape, or the reset icon beside the chart, returns it to its default view."],
  recorded: "Every plotted month in the selected range. An empty cell means the value is unavailable.",
  rows: [["26 January 2022", "January 2022 close", " "], ["27 February 2022", "February 2022 close", "510,38€"], ["27 March 2022", "March 2022 close", "−164,57€"],
    ["17 April 2022", "Statement", "645,80€"], ["25 May 2022", "May 2022 close", "340,15€"], ["28 June 2022", "June 2022 close", "331,10€"],
    ["28 July 2022", "July 2022 close", "−764,16€"], ["26 August 2022", "August 2022 close", "−127,52€"],
    ["19 September 2022", "Statement", "−819,84€"], ["28 October 2022", "October 2022 close", "−1˙001,33€"], ["28 November 2022", "November 2022 close", "−1˙519,60€"]],
};
export const chartLinesNote = "Dotted line: net invested. A gap in a line means the fund was not held that month. With funds picked, the scale fits those funds and may not start at zero.";
export const returns = { title: "Returns: how they’re measured", body: "Each month is measured from the previous month’s close. Money paid in or taken out counts at the statement that records it, so when it moved during a month, its percentage is an estimate." };
export const definitions = [
  ["Portfolio value", "What your funds are worth on the latest bank statement. Cash in the account is not included."],
  ["Net invested", "Money you paid in, minus money you took out."],
  ["Total gain", "Portfolio value minus net invested. It includes profit already made on funds you sold."],
  ["Month on month gain", "How much the gain changed since the previous month's close."],
  ["Past month", "Change in gain between actual statements around one calendar month apart."],
  ["Year to date gain", "How much the gain changed since last December's close."],
  ["Year on year gain", "How much the gain changed since the same month's close last year."],
  ["Percentages", "Gain is divided by net invested, or by everything you paid in for a fund you have sold. Period percentages are time-weighted: money you add or take out counts at the statement that records it, so they show how your funds did, whatever your timing. None is a yearly rate."],
];
export const exact = [
  ["Portfolio value", "The bank's funds-only total. Account cash is not included."],
  ["Net invested", "Cash paid in minus full proceeds received, including funds you have sold."],
  ["Total gain", "Value minus net invested. Includes results already realised from sold funds. The percentage is on net invested; it is not annualised."],
  ["Past month", "Change in gain over actual statement dates, using the nearest opening statement within seven days of one calendar month earlier. The percentage is time-weighted: money added or taken out counts at the statement that records it."],
  ["Year to date gain", "Change in gain since last December's close, or this year's first January statement when there is none. The percentage is time-weighted across the statements in between: money added or taken out counts at the statement that records it."],
  ["Year on year gain", "Change in gain since the close of the same month last year. The percentage is time-weighted across the statements in between: money added or taken out counts at the statement that records it."],
];
// about-data-card.tsx, under the exact definitions
export const definitionsNote = "Monthly reporting uses month closes: a month’s close is its last statement, and an early export counts as the month it closes. Past month uses actual statement dates. A dash means the figure cannot be calculated.";
