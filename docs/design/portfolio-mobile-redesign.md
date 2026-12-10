# Portfolio mobile redesign

Status: **Accepted by the owner as the design target, 2026-12-10. Not implemented.** Every decision below was taken on static mockups, not in the app. Nothing here has been checked in a browser, on a device, with a screen reader, at 320 pixels or at 200% text.

This page records every decision taken while redesigning the mobile Portfolio screen across the design sessions of 2026-12-09 and 2026-12-10, so the implementation can apply all of them without rerunning the reviews. It lists what was decided, what was rejected (so it is not proposed again) and what is still open.

## How to use this page

- Implement **variant D**, the final mockup. Variant C is the same screen before the polish pass described under [Variant D polish](#variant-d-polish). Variants A and B were the owner's earlier drafts, kept only for reference.
- The mockups and their generators are the owner's local files and are not in this repository. They used invented and anonymised figures. This page deliberately names no real fund, amount, date or identifier; examples use made-up values.
- FolioDash's own contracts stay authoritative: the [UI system](ui-system.md), [interaction coverage](interaction-coverage.md), the [motion layer](motion-layer.md), [polished by default](polished-by-default.md), [component sources](component-sources.md), privacy hiding and exact financial geometry. Where a decision here conflicts with one of them, it is listed under [Conflicts to resolve](#conflicts-to-resolve) and needs an owner decision; it does not silently override them.
- Every figure in the new layout (by-fund changes, monthly returns, year totals) comes from the canonical shared calculations. The interface never computes its own version.
- A rejected treatment needs a new owner decision before it is used. Do not re-propose it as an improvement.

## Working rules the owner set

These apply to the implementation as much as they did to the mockups.

- **Coherence is the rule, not a question.** A decision made for one card applies to every card where the same thing occurs. Apply it everywhere without asking.
- **No unrequested changes of meaning.** Wording, labels and figures change only when the owner asked, or when the change is stated as an assumption.
- **Mock values are always marked as mock.** A mockup or demo never passes invented figures off as real data.
- **Find before you build:** component sourcing follows [component sources](component-sources.md).

## Page structure

From top to bottom:

1. Header
2. Fund value card
3. Section bar
4. Performance
5. Holdings, with allocation folded in as a share bar
6. Value of each fund
7. Monthly change in gain, with "What moved" folded in as "By fund"
8. Monthly returns
9. About this data, with "What the numbers mean" as its last row
10. Tab bar

- **Inside cards:** every element is inside a card except the header, the section bar and the tab bar. No headings sit between cards.
- **Removed:** the "Jump to" card (replaced by the section bar), the Allocation card, the What moved card, the "Trends and comparisons" heading and its subtitle, and the free-standing "What the numbers mean" footer.
- **Gaps:** cards are 40 pixels apart at mockup scale (the mockup is 1080 pixels wide), and the last card ends the same distance above the tab bar.
- **Order rationale:** Value of each fund comes straight after Holdings, so the page reads "each fund now", then "each fund over time".

## Rules shared by every card

- **Order inside a card:**
  1. Title.
  2. Context line.
  3. Figures.
  4. Controls.
  5. Chart and its key.
  6. Divider.
  7. One collapsible row, then the card edge.

  Figures always come before controls and charts.
- **Context line:** extra facts go on one grey line under the title, separated by "·" (for example "4 held · 0 closed"). The exception is the Fund value card, whose facts sit on the title line itself.
- **No open captions.** Every explanation and tap hint sits inside the card's collapsible row. Never put a note under a list: it reads as belonging to the last item.
- **Cut duplicate subtitles and instructions.** These were removed and stay removed:
  - "Select a fund to explore"
  - "Where these figures come from"
  - "How much your gain changed each month"
  - "Value and net invested for up to three recent statements"
  - "Latest statement"
  - "Figures from the latest statement"
  - the share-bar caption
- **One left text edge across all cards.** Chevrons sit on one shared right-hand vertical.
- **Three kinds of row:**
  - **Expand in place:** a divider above, the label at the left text edge, and a down chevron at the right edge. The chevron turns to point up when the row is open, as in iOS, Material and web accordions.
  - **Open another view:** a right chevron.
  - **Sort field.**

  The owner asked whether the down chevron reads as "already open"; it was kept for consistency.
- **Dividers:** use them in vertical lists where the eye travels from a label on the left to a value on the right. Do not use them inside grids or legends. Two lines that look alike never carry different meanings.
- **Colour only where it encodes something** visible in that card.
- **Figure pairs:** the euro amount is semibold and the stronger of the two. The percentage sits beside it, smaller and lighter. This applies to headlines, Holdings and By fund.
- **Charts share one month scale.** All three charts place the same quarterly labels (for example Oct, Jan, Apr, Jul, Oct with two-digit years) at the same x positions, with the same style and ticks. No other month label appears on any axis, including the selected or current month.
- **Charts share one axis style:**
  - Value labels on the right, right-aligned to the card margin.
  - Faint dotted guides and a baseline.
  - Quarterly ticks.
  - The hatched backdrop stays on both line charts; the owner said "leave the hatch".
- **No "EUR" tags and no repeated dates.** The last-import date appears once, on the Fund value card.

## Colour

- **Blue is the app's accent** (the owner's ruling). It marks:
  - the selected range and its underline;
  - the selected granularity;
  - the Performance Fund value line, with its fill, end dot and legend key.
- **Navigation selection is neutral, not blue.** The section bar and the tab bar use a filled background with white text.
- **Gains and losses:** green means gain and red means loss, on both the amount and the percentage. The red matches the Fund value card's red. Sign and position must also carry the meaning, never colour alone.
- **Fund colours avoid the three reserved hues**: blue (accent), green (gain) and red (loss). Each fund keeps one colour across the whole page: share bar, colour keys, lines, dotted lines and end dots. Slots follow Holdings' default order:

  | Slot | Colour | Mock value |
  |---|---|---|
  | 1 | Magenta | `#e07bd6` |
  | 2 | Cyan | `#4ec9dc` |
  | 3 | Orange | `#f5b24a` |
  | 4 | Purple | `#a78bfa` |

  More funds need a longer palette that follows the same rule.

  Rejected: blue for a fund (it clashed with the accent), mint for a fund (it clashed with gains), and turning the accent white to keep a blue fund.
- **Text colour:** three roles only:

  | Role | Mock value | Used for |
  |---|---|---|
  | Primary | white | titles, figures, labels |
  | Secondary | `#b3b4b9` | supporting text |
  | Muted | `#8b8e96` | meta, axis labels, chevrons, identifiers |

  Near-white in-between greys collapse into primary.

## Number formatting

- European format, with no space before the symbol: `12.345,67€`, `+1,59%`, `-1.234,56€`. The owner dislikes the gap and a symbol wrapping alone onto a new line, so there is no non-breaking space either.
- Every change carries a sign.
- Axis labels use the same format.

## Header

- **Layout:** the "Portfolio" title on the left. On the right, in order: sync, theme and hide-values buttons, flush to the edge and vertically centred on the title. The gap between buttons is 16 at mockup scale.
- **Buttons:** squircles, not circles, in the original style.
  - The theme button keeps its original look: a moon on the left and a selected "Auto" segment on the right, slimmer than before.
  - Buttons must not overpower the title.
- **Rejected:** Add statement in the header, a "+"-only button, a plain theme icon without "Auto", and three identical buttons.

## Fund value card

The card's name is "Fund value"; it replaces "Portfolio value" everywhere. One name per concept.

1. **Title line:** "Fund value · <last import date> · <n> funds". The title matches the other card titles in size and weight; the date and fund count are muted.
2. **Hero value:** the largest element on the page.
3. **Net invested:** small and quiet, directly under the hero and vertically close to it.
4. **Total gain row:** amount and percentage, the strongest row in the ledger.
5. **Strong divider.**
6. **"Month so far":** the change since the last close.
7. **"Last month":** from the second-to-last close to the last close.
8. **"Add statement":** a full-width button at the bottom of the card.

**Ledger columns:** amounts are left-aligned on one shared edge, and percentages are left-aligned on a second one. Both columns sit towards the right, so the widest percentage ends close to the card's inner margin.

**Removed:** "Excluding account cash", the separate funds-held row (the count is on the title line), dates on the ledger labels, and ▲ and ▼ markers.

**Rejected:**
- Layout:
  - Two-by-two tiles.
  - A green gain pill.
  - Dimmed decimals.
  - Variant B's three-column row.
  - Gain moved under the value with the label after it.
  - Net invested above the hero.
  - An explicit "invested + gain = value" equation layout.
  - "Net invested in 4 funds".
- Column alignment:
  - Right-aligned columns.
  - Amounts left-aligned with percentages right-aligned.
- Month labels:
  - "This month so far, <date>"
  - "This month, to <date>"
  - "This month" / "Last month"
  - Month names
  - "Since this month" / "Since last month" (wrong meaning)
  - "Since last close"
  - "So far this month" / "All of last month"
  - "Previous close"

  Paired labels should be about the same length.

## Section bar

- One centred row of chips between the Fund value card and Performance: **Performance, Holdings, Trends**.
- **Selection:** neutral, with a filled chip and white text. Unselected chips are outlined and grey.
- **Behaviour:** in the app the bar stays pinned under the header, its highlight follows the section on screen, and "Trends" scrolls to Value of each fund.
- **Tap targets:** the visible chip is about 32pt tall, and its tap area extends towards 44pt.
- Month by month and Checkpoints are not in the bar; they live in About this data.
- **Rejected:** the two-row "Jump to" card, a scrolling bar that mixes page sections with other views, and "Trends and comparisons" as a chip label.

## Performance

- **Order:**
  1. "Performance" alone on the title line.
  2. The figures.
  3. One control row.
  4. A small gap.
  5. The chart.
  6. Divider and "Chart tools and values".
- **Figures:** "Fund value" is primary: large, with a solid blue line key. "Net invested" is secondary: smaller, dimmer, with a grey dashed key. Labels sit above their figures. There is no divider between figures and controls.
- **Range selector:** the owner called it "perfect as is".
  - Plain text tabs **1M 3M 6M YTD 1Y All** along a thin line, on the left of the control row.
  - The selected tab is accent blue and semibold, with a short blue underline. Unselected tabs are grey.
- **Granularity selector:** a minimal dot slider at the right of the same row, right-aligned to the axis labels, with no background box.
  - Letters **D W M** above three dots, on the same baseline as the range labels.
  - The track sits on the same line as the range underline, and has no progress fill.
  - The selected step is a blue dot inside a darker disc with a thin ring, and its letter is blue and semibold. Unselected steps are small hollow grey rings with dim letters.
- **Removed:** the Estimated/Statements toggle (see [Conflicts to resolve](#conflicts-to-resolve)), the summary sentence under the chart, the "Statement" caption, the "EUR" tag and the date.
- **Rejected:**
  - For the controls:
    - Two full-width control rows.
    - A grey segmented bar or outlined chips for the range.
    - "Max" and "This year".
  - For granularity:
    - A Day/Week/Month segmented pill.
    - A "Month" dropdown.
    - A labelled "One point per" row.
    - A vertical slider.
    - Letters below the dots.
    - A white selected state.
  - For the chart and the bottom row:
    - A white Fund value line.
    - A left-side right chevron for the bottom row.
    - "Chart details".

## Holdings

- **Header:**
  - "Holdings" alone on the title line.
  - The context line "<n> held · <n> closed" on the left, with the second count a step dimmer.
  - On the right, "Sort <field>" with a small down chevron, as a light text control, not a box.
- **Share bar:** directly under the header, one segment per fund sized by its share, in the fund colours. This replaces the Allocation card; the owner liked it.
- **Fund container:** one rounded outline per fund, with equal gaps between containers and no dividers between funds. The whole container is tappable.
  - **Top part, tinted:**
    - On the left: the nickname (semibold, white), then the full fund name (very small, one line) and the identifier (same size, dimmest). About 9pt is the floor for these.
    - On the right: the value (semibold, white) with its change percentage beneath, right-aligned with padding equal to the left.
    - The nickname and the value are the only semibold text in the fund.
  - **Lower part, unfilled:** three columns, **Gain**, **Net invested** and **Share**, with small dim labels and regular values. Gain is green or red.
    - Share has a small square colour key in the fund's colour. Square, not round, so it does not read as a status light.
    - The chevron sits at the right end of this row, centred on it.
- **Bottom:** the same gap as between funds, a divider, then "Recent fund history" as the collapsible row.
- **Wording:** "closed" (rejected: "sold", "left", "ever held"). "Share", not "Share of portfolio".
- **Rejected:**
  - Separation:
    - Dividers between funds.
    - A divider under the header.
    - An in-row separator line.
    - A tinted metrics panel.
    - Metrics floating below the panel.
  - Chevron position: in the top part, or centred on the whole container.
  - Colour marks: a left colour stripe (it looked AI-made) and a round colour dot.
  - Other:
    - A boxed Sort field with a heading.
    - "Latest statement".
    - Footnotes under the list.

## Nicknames

- **Where they appear:** each fund shows a short nickname everywhere: the share bar, Value of each fund and By fund. The full name and the identifier appear only in Holdings, under the nickname.
- **Where they come from:** not decided (see [Open](#open)).

## Value of each fund

- **Order:** title, a two-by-two legend, the chart, then the divider and "Highlight a line".
- **Legend, per fund, from top to bottom:**
  1. The fund nickname in white, smaller and lighter than the value.
  2. A dotted key in the fund colour beside the net-invested amount, small and grey. The words "net invested" are deliberately not shown.
  3. A solid key beside the current value, large, white and semibold, the same size as in Holdings.

  The legend reads "put in this, now worth that". It has no dividers.
- **Chart:**
  - One line per fund, plus a dotted net-invested line for every fund.
  - The value axis starts at 0.
  - The hatch stays.
  - Only the end of each line has a dot.
- **Collapsible text:** "Dotted line: net invested. A gap in a line means the fund was not held that month."
- **In the app:** the legend values will probably follow the point being inspected.
- **Rejected:** a three-line caption explaining solid and dotted lines, keys beside names instead of values, and renaming "Net invested" to "Invested".

## Monthly change in gain

- **Header figures:**
  - A grey label: "This month so far" by default, or the selected month's name (for example "November 2026").
  - The total for that month, large, with its percentage beside it, smaller. It is green for a gain and red for a loss.
  - It is the only large figure in the card.
- **By fund (formerly the What moved card):**
  - A small "By fund" label, then one row per fund: the white nickname on the left, and the change on the right (euros semibold, percentage lighter, green or red).
  - Rows are ordered by size of move, largest first, whatever the sign.
  - With many funds, show the largest few plus an "N others" row, so the rows still add up.
  - The rows must come from the same canonical calculation as the bars and add up to the header total. Otherwise they must not be shown as a breakdown.
- **Diverging bars under each row:**
  - Every row has a small rounded centre pill at zero, slightly taller than the track, lined up from row to row.
  - The track is split into a left lane and a right lane, with a small gap either side of the pill.
  - Gains grow right in green and losses grow left in red. Bars are rounded at both ends and start just clear of the pill.
  - The largest move in either direction fills its half, and the rest are proportional. Tiny moves get a short minimum stub.
  - The bars compare size only; the figures carry the sum.
  - The owner called the centres "sleek".
- **Chart:**
  - Monthly bars on the shared month scale, thinner than the gaps between them.
  - The selected bar is bright and the others are dimmed.
  - The unfinished current month keeps its bar, after a faint dashed vertical divider and a small extra gap. It has no axis label.
  - The value axis is signed and on the right (for example +2k, +1k, 0, -1k), with a solid zero line.
- **Collapsible text:** "Chart tools and values", holding: "Tap a bar to see that month, by fund. A month has no bar when there is no statement from the month before it."
- **Rejected:**
  - By-fund bars:
    - Bars as a share of the total (impossible when a month mixes gains and losses).
    - Bars growing from the left.
    - Best-to-worst order.
    - One long zero line through all rows.
    - Square bar ends.
    - Colour keys in the rows.
    - A two-by-two grid.
    - Rows below the chart.
  - Chart:
    - A selected-month label on the axis.
    - Hiding regular labels to make room.
    - Removing the current month's bar.

## Monthly returns

- **Layout:** no sideways scrolling.
  - Year blocks run newest first. Each year has a white heading with its total on the right in green or red: "Year to date" for the current year, and "<first month> to Dec" for a partial first year.
  - Year totals are compounded from the months, never summed.
- **Cells:** each month is a cell with its name on top and its return below. Two rows of six cells (January to June, July to December) keep fixed calendar positions.
  - A half-year with no data is left out.
  - The unfinished month has a dashed outline and reads "<Mon> so far".
- **Colour:** green and red in four steps each, with thresholds at 0,5%, 1,5% and 3%.
- **Colour key:** under the grid. Its eight swatches run losses on the left and gains on the right, with a wider gap at zero, labelled -3%, -1,5%, -0,5%, 0, +0,5%, +1,5%, +3%. It uses the same layout as the by-fund bars.
- **Collapsible text:** "How it's measured", holding: "Each month is measured from the previous month's close. When money was paid in or taken out during a month, its percentage is an estimate."
- **Rejected:**
  - The sideways-scrolling table.
  - The caption "A darker cell is a larger move", which was wrong: stronger colour is the larger move.
  - Open captions under the grid.

## About this data

- **Position:** at the bottom of the page, as reference material.
- **Content:** the title, then the context line "<n> statements since <first date> · <n> funds ever held". Then three rows:
  - **Month by month**, with a right chevron.
  - **Checkpoints**, with a right chevron.
  - **What the numbers mean**, with a down chevron, last.
- **Rejected:** three full-width fact rows, and a three-column statistics strip.

## Variant D polish

The owner commissioned this pass (an "unslop" audit, which found only light issues) and asked for it as variant D. It is applied in the mockups but was not reviewed item by item. Sizes are at mockup scale (1080 pixels wide), not CSS pixels.

- **Type sizes:** nine only, 26, 28, 31, 33, 38, 46, 56, 72 and 100. Map them onto the existing type roles rather than adding new ones.
- **Weights:**
  - Nothing heavier than 600. The page title, the hero value and the Total gain figures are 600; the Total gain label and Add statement are 500.
  - The page title has no added letter spacing.
- **Radius and borders:**
  - Buttons and chips share one control radius, with nested radii inside them (the Auto segment is smaller).
  - No full pills.
  - Button borders are quiet hairlines.
- **Fund value card:** a lighter surface step only, with no radial sheen and no top shade.
- **Line charts:** end dots only (see [Conflicts to resolve](#conflicts-to-resolve)).
- **Direction:**
  - Character: exact, calm, discreet.
  - Signature: the dotted net-invested line, the baseline every value is read against. It is used only for net invested.
- **Left alone:** the hatch, the fund colours, the heatmap, green and red, and the card order.

## Conflicts to resolve

These decisions touch earlier owner decisions or contracts. Settle each one before implementing it.

- **Estimated/Statements toggle removed.** This reverses the line-choice control in the [chart history journey](chart-history-journey.md) (owner direction 2026-12-06). Decide which line the chart draws, and whether the choice moves into "Chart tools and values".
- **End dots only.** This conflicts with the statement rings of the chart look decided in the [design studies](design-studies.md), which mark recorded statements when there are at most 24. Rings mark which points are recorded rather than drawn between statements, so removing them needs an explicit decision.
- **Mockup lines are straight.** The decided monotone curve, line-end fades and entrance from the [design studies](design-studies.md) still apply unless the owner says otherwise.
- **Header button size.** The buttons are about 40pt, below the 44pt touch target. Keep the visual size and extend the tap area, as for the section chips.

## Open

- **Wording:**
  - "Month so far" (Fund value card) and "This month so far" (gain card) are not yet harmonised.
  - If every monthly percentage is an estimate, use "Payments in or out during a month can make its percentage approximate" instead of the "How it's measured" text above.
- **Data and visibility:**
  - Show "closed" only when the count is above zero.
  - Holdings no longer states which statement date its figures come from.
  - Value of each fund: the dotted amounts have no visible label until "Highlight a line" is opened.
  - About this data: "funds ever held" repeats Holdings and is the first candidate to cut. Month by month and Checkpoints are harder to reach at the bottom of the page and may need a quicker route.
- **Collapsible rows:**
  - In variant D their labels are white. Secondary grey was offered and not answered.
  - The expanded state (chevron up, text below) has not been drawn.
- **Nicknames:** where they come from (set by the user, derived from the name, or both), and the stored field to hold them, are a product decision.
- **Long histories:**
  - Monthly change in gain with many years of data. Proposed, not answered:
    - A compressed timeline: the latest 12 months at full width, older months thinner and closer, with year markers and a cue where the compression starts.
    - All charts following the Performance range.
    - Grouping into quarters when bars get too thin.
  - The owner noted that bar width carries no value, so thinner older bars are a legitimate way to scale.
- **Many funds:** the share bar gets slivers and needs a longer palette.
- **Month rollover:** what the gain card's header and rows show on the first days of a new month.
- **Other:**
  - Monthly change in gain and Monthly returns overlap (euros and percentages by month). They are kept separate for now.
  - An "as of" date next to the Performance figures was suggested and not answered.
- **Not yet designed:**
  - States: values hidden, loading, empty, failed sync, pressed, and expanded rows.
  - Light theme.
  - Narrow screens and 200% text.
  - Motion for the new parts: the share bar, the diverging bars, the year blocks and the collapsible rows.
