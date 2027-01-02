# Portfolio mobile redesign

Status: **The design target for the Portfolio screen, built on the `portfolio-redesign` branch. Checks on a device, with a screen reader, at 320 pixels and at 200% text are not recorded on this page.**

The rules for the Portfolio screen: the card order, the rules every card shares, each card's content, the treatments that were tried and rejected (so they are not proposed again), the conflicts with other contracts that were settled, and what is still open. Source comments cite its sections by name.

## How to use this page

- The target is **variant D**. The repository holds its pictures, drawn from an invented history so they hold no real fund, amount, date or identifier: [the whole page](images/portfolio-variant-d.png) and [Month on month gain with November selected](images/portfolio-variant-d-gain-november.png), the state with gaining and losing funds. Every figure in them is consistent: the funds add up to the Portfolio value, each gain is value minus net invested, and the bars, by-fund rows, monthly cells and year totals all come from the same month-by-month changes. Where a picture and this page disagree, this page wins. The pictures draw the monotone curve and the statement rings but not the line-end fades or any motion, which still apply.
- The pictures were drawn by generators that have since been retired; `docs/design/images/` keeps them as the record. [Mockup workflow](mockup-workflow.md) covers making pictures of the current UI instead. Mockups drawn over real data stay on the maintainer's machine and never enter the repository; this page names no real fund, amount, date or identifier.
- The [UI system](ui-system.md), [interaction coverage](interaction-coverage.md), the [motion layer](motion-layer.md), [polished by default](polished-by-default.md), [component sources](component-sources.md), privacy hiding and exact financial geometry stay authoritative. A decision here that conflicts with one of them is listed under [Settled conflicts](#settled-conflicts); a new conflict needs a maintainer decision.
- Sizes quoted here are mockup pixels. The mockups are 1080 pixels wide, roughly 2.8 mockup pixels per point, so a 112-pixel button is about 40pt. Translate them onto the existing type, spacing and shape tokens rather than copying the numbers.
- Every figure (by-fund changes, monthly returns, year totals) comes from the canonical shared calculations. The interface never computes its own version.
- A rejected treatment needs a new maintainer decision before it is used.

## Working rules

- **Coherence is the rule.** A decision made for one card applies to every card where the same thing occurs, without asking.
- **No unrequested changes of meaning.** Wording, labels and figures change only on request, or when the change is stated as an assumption.
- **Mock values are always marked as mock.** A mockup or demo never passes invented figures off as real data.
- **Find before you build:** component sourcing follows [component sources](component-sources.md).

## Page structure

From top to bottom:

1. Header
2. Portfolio value card
3. Section bar
4. Performance
5. Holdings, with allocation folded in as a share bar
6. Value of each fund
7. Month on month gain, with "What moved" folded in as "By fund"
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
  6. One row that opens, then the card edge.

  The collapsible row is one shared component, `CardDisclosure` (`shared/controls/card-disclosure.tsx`), so every card's row has the same surface, chevron and motion (2026-12-13; raised instead of ruled off since 2026-12-25, `app/styles/rows.css`). It stays a native disclosure. The approved libraries were searched first: the Astryx Collapsible (a button and region, with no height motion of its own) and the Transitions accordion (a button over a `grid-template-rows` transition) were considered and not ported, because both replace the native disclosure with a button and script state, and FolioDash's disclosures already open and close natively on the morph curve.

  Figures always come before controls and charts.

- **Context line:** extra facts go on one grey line under the title, separated by "·" (for example "4 held · 0 closed"). The exception is the Portfolio value card, whose facts sit on the title line itself.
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
  - **Expand in place:** a raised row as wide as the card, its label at the left and a down chevron at the right edge. The chevron turns to point up when the row is open, as in iOS, Material and web accordions.
  - **Open another view:** a right chevron.
  - **Sort field.**

  The maintainer asked whether the down chevron reads as "already open"; it was kept for consistency.

- **Dividers:** use them in vertical lists where the eye travels from a label on the left to a value on the right. Do not use them inside grids or legends. Two lines that look alike never carry different meanings.
- **Colour only where it encodes something** visible in that card.
- **Figure pairs:** the euro amount is semibold and the stronger of the two. The percentage sits beside it, smaller and lighter. This applies to headlines, Holdings and By fund. The Portfolio value card's ledger is the exception: there the amount and the percentage are the same size and weight, in two aligned columns.
- **Charts share one month scale.** All three charts place the same quarterly labels (for example Oct, Jan, Apr, Jul, Oct with two-digit years) at the same x positions, with the same style and ticks. No other month label appears on any axis, including the selected or current month.
- **Charts share one axis style:**
  - Value labels on the right, right-aligned to the card margin.
  - Faint guides and a baseline. The guides were dotted until 2026-12-25 and are plain hairlines since ([UI history](ui-history.md#charts-of-the-approved-design-2026-12-25)).
  - Quarterly ticks.
  - Round, evenly spaced steps. The axis never labels the latest or highest value (the original showed "56,1k" and "30,9k" at the top); the end dot and the figures above the chart carry it.
  - The hatched backdrop stays on both line charts; the maintainer said "leave the hatch". It covers the whole plot height; in the original it fell short.
- **Dots on line charts (owner, 2026-12-31):** every point of a value line has a dot that says whether its value is a statement, a published price or an estimate ([UI-57](ui-system.md)). It replaces the hollow rings described here, which only known values had.
- **Statement marks on line charts:** every value line has a ring on each recorded statement, as the [design studies](design-studies.md) decided: none when the history has more than 24 statements.
  - The ring is hollow, in the line's colour, with the card colour inside, so the line reads through it.
  - The newest statement keeps its larger solid end dot instead of a ring.
  - Net-invested lines (dashed or dotted) have no rings; they end in a dot only.
  - Variant D's polish pass had removed the rings. The maintainer noticed the loss, and they were restored on both line charts.
- **Value-axis range by chart:**
  - Performance spans a rounded range around its data, not from zero.
  - Value of each fund starts at zero, because it compares funds of very different sizes.
  - Month on month gain is signed, with a solid zero line.
- **No "EUR" tags and no repeated dates.** The last-import date appears once, on the Portfolio value card.

## Colour

- **Blue is the app's accent** (the maintainer's ruling). It marks:
  - the selected range and its underline;
  - the selected granularity;
  - the Performance Portfolio value line, with its fill, end dot and legend key.
- **Navigation selection is neutral, not blue.** The section bar and the tab bar use a filled background with white text.
- **Gains and losses:** green means gain and red means loss, on both the amount and the percentage. The red matches the Portfolio value card's red. Sign and position must also carry the meaning, never colour alone.
- **Fund colours are a system, not a list** (keep blue, green and red reserved; scale without issues; look good). Each fund keeps one colour across the whole page and every screen: share bar, colour keys, lines, dotted lines and end dots.
  - **Reserved colors** (owner, 2026-12-26; this replaces the rule that no fund is green, red or blue): a fund's color never looks like the gain green, the loss red or the accent blue, nor like a lighter or darker shade of them. That is a likeness, not a hue, so olive, sage, wine, terracotta and sky blue may be fund colors, and so may amber. How unlike is a number for each, chosen by eye beside a real gain and loss (`MEANING` in `scripts/lib/fund-palette.ts`).
  - **Contrast:** every slot keeps at least 3:1 against its card in both themes (non-text contrast).
  - **Which fund has which color** (owner, 2026-12-26; this replaces the rule of 2026-12-24, by which a fund kept its color while it was held): the colors are always the best ones for the funds held now. Every number of held funds has its own set, and the held funds take its colors in the ledger's fund order, the order they were first recorded in, which is also the order of the share bar. So a fund bought or sold may change the color of every other one, and nothing else does: not a value, a sort, a search, a filter, a month or a range, nor hiding amounts. It is worked out from the funds alone (`fund-colors.ts`), so nothing is stored and every screen agrees. When a color changes while the app is open it glides, and changes at once under reduced motion. With more than 40 held funds the first colors are used again, and Compare funds tells funds apart.
  - **Sold funds are gray**, in shades spread evenly between two fixed ends (`--fund-sold-strong`, `--fund-sold-soft`), as many as there are sold funds. The first fund ever sold has the strong end, and funds sold one after the other get shades at least a third of the way apart. A new sale may shift the older grays a little. The soft end keeps at least 2:1 on a card in both themes, and the strong end is quieter than every held fund. The deep card, dark in both themes, has its own pair (`--hero-fund-sold-strong`, `--hero-fund-sold-soft`).
  - **Where they are:** fund colors are their own table (`presentation/fund-sets.ts`), separate from the chart series tokens, so the Performance line keeps the accent and Expenses labels are unaffected. Forced-colours mode keeps today's fallback.
  - [The palette, measured and drawn on both themes](images/portfolio-fund-palette.png).

  The set for eight held funds. Magenta, cyan, gold and violet are of the eight the owner chose on 2026-12-26:

  | Color | Name         | Dark      | Light     |
  | ----- | ------------ | --------- | --------- |
  | 1     | Magenta      | `#de7ef4` | `#cb61cf` |
  | 2     | Terracotta   | `#ba5f4e` | `#73352a` |
  | 3     | Cyan         | `#a6ecf4` | `#048a9c` |
  | 4     | Slate        | `#93a0b1` | `#404b5b` |
  | 5     | Gold         | `#f9dc82` | `#9b7b31` |
  | 6     | Steel blue   | `#3485b8` | `#076798` |
  | 7     | Orange-brown | `#ef8010` | `#98500c` |
  | 8     | Violet       | `#c3bdef` | `#8246d2` |

  **How a set is made** (`scripts/lib/fund-families.ts` and `fund-palette.ts`; owner, 2026-12-26, who found the sets before these nearly all pink and purple). It is varied first. There are eleven families: yellow, orange, clay, wine, green, teal, sky, indigo, violet, magenta and quiet neutrals, and no family gives a second color before all are used. Up to ten funds the families of each set are fixed (`SELECTION`), taken from the look the owner liked for its variation; its tones are those of the livelier one the owner liked for its freshness. Pink and purple are about a third of a set at most, or one of two funds. No set up to ten has a green, since nearly all have reds, and in a larger one a green and a red are never side by side, so two funds do not read as a gain and a loss.

  Within that, the smallest distance between any two colors is as large as a search can make it, in OKLab, with normal vision and with the three color blindnesses, in the theme that shows them closest. The search starts from many random sets and exchanges one color at a time, so it is very good and repeatable, not proven to be the best there is. Colors have lively middle tones, and a set goes a little darker or paler only as far as it needs to stay clearly apart (`ROOM`). Every color has 3:1 on every card and keeps its distance from the grays of sold funds. Both themes share the hue, except in the owner's own. Each set is then put in the order that keeps neighbors in the share bar far apart and of different families. One fund alone has the cyan.

  `npm run docs:fund-colors` writes the sets for 1 to 24 funds into `presentation/fund-sets.ts`; it takes a few minutes. For more funds the set for 24 goes on up to 40.

  **What color alone can do:** the closest pair is 28 apart (OKLab distance times 100) among 3 funds, 23 among 4, 11 among 8 and among 10, 8 among 15 and 6 among 24. So color alone is enough up to ten funds, and from the eleventh on it no longer says which line is which; with a color blindness that is so from the seventh. The name does it: the legend and the list name every fund beside its key in one order, a line read or chosen says its name, and Compare funds brings one forward. Dashes are not used for it, since they already mean money put in. The picture above still shows an earlier set.

  Rejected: turning the accent white to keep a fund of the same blue.

- **Text colour:** three roles only:

  | Role      | Mock value | Used for                                 |
  | --------- | ---------- | ---------------------------------------- |
  | Primary   | white      | titles, figures, labels                  |
  | Secondary | `#b3b4b9`  | supporting text                          |
  | Muted     | `#8b8e96`  | meta, axis labels, chevrons, identifiers |

  Near-white in-between greys collapse into primary.

- **Surfaces:** these keep the original app's look. Use the existing surface tokens; the mock values are approximations of them.

  | Surface                   | Treatment                                                                    | Mock value                   |
  | ------------------------- | ---------------------------------------------------------------------------- | ---------------------------- |
  | Page                      | Darkest                                                                      | `#0e0e10`                    |
  | Header and tab bar panels | Their own panel colour, with a hairline border and rounded outer corners     | `#16171b`                    |
  | Ordinary cards            | Card colour with a hairline border, large radius                             | `#1a1b1f`, border `#393a3e`  |
  | Portfolio value card      | The deep card, from ink to blue in both themes, in strata (since 2026-12-25) | `#131935` to `#16327f`       |
  | Holdings fund containers  | A raised card with a hairline between its two parts (since 2026-12-25)       | `#212226`, outline `#2c2d33` |

## Number formatting

- European format, with no space before the symbol: `12˙345,67€`, `+1,59%`, `-1˙234,56€` (the upper dot since 2026-12-29: ui-history.md, "Numbers"). The maintainer dislikes the gap and a symbol wrapping alone onto a new line, so there is no non-breaking space either.
- Every change carries a sign.
- Axis labels use the same format, in round, evenly spaced steps (for example 40k, 42k … 56k, or -1k, 0, +1k, +2k).
- **Dates:**
  - One short form everywhere, without a leading zero: "8 Dec 2026". About this data uses it too ("since 1 Jul 2025"). It replaces "As of 8 December 2026", and the "08 Dec 2026" lines with their double space are removed from the charts.
  - Charts and cards carry no dates of their own; the last-import date appears once, on the Portfolio value card.

## Header

- **Layout:** one row, on every screen. On the left: the back button where the screen has one (the Fund and Months screens), then the title. On the right, in order: the Google sync status chip (only when the connection needs attention, as today), "Get the latest version" (only in the released app, as today), the theme switch and the hide-values button, flush to the edge and vertically centred on the title. The gap between buttons is 16 at mockup scale.
  - The mockup's first button, drawn as a circular arrow, is "Get the latest version", not sync. A phone leaves it out since 2026-12-29 (`docs/design/ui-history.md`, "Phones, 2026-12-29").
  - Every button keeps a 48 by 48 CSS-pixel hit box, the touch-target contract in [web quality](../operations/web-quality.md).
  - The original put the title above the buttons, on two rows.
  - The title is larger than in the original, so it balances the buttons.
- **Panel:** the header keeps its own panel, with rounded bottom corners and a hairline border.
- **Buttons:** squircles, not circles, in the original style.
  - The theme button keeps its original look: a moon on the left and a selected "Auto" segment on the right, slimmer than before.
  - Buttons must not overpower the title.
- **Rejected:** Add statement in the header, a "+"-only button, a plain theme icon without "Auto", and three identical buttons.

## Portfolio value card

The card's name is "Portfolio value": the value of all the funds together. A fund's own page has the same card, named "Fund value": the value of that one fund. One name per scale, so "Portfolio value" never means one fund and "Fund value" never means all of them.

Decision history: the card was named "Fund value" in variant D, replacing "Portfolio value". On 2026-12-13 the maintainer reversed that, so that "Fund value" can name a single fund. The workbook's readable view and every screen that still say "Fund value" for the total move in their own steps, not in this page's pictures; see [Naming migration](#naming-migration).

1. **Title line:** "Portfolio value · <date> · <n> funds", where the date is the latest statement's. Where a published price is newer, the date is that price's and says so: "28 December 2026 · Market · 8 funds", or "· Market · 7 of 8 funds" (owner, 2026-12-30; ui-history.md, "The figures of now"). The title matches the other card titles in size and weight; the date and fund count are muted.
2. **Hero value:** the largest element on the page.
3. **Net invested:** small and quiet, directly under the hero and vertically close to it.
4. **Total gain row:** amount and percentage, the strongest row in the ledger.
5. **Strong divider.**
6. **"Month so far":** the change since the last close. The same words head the Month on month gain card.
7. **"Last month":** from the second-to-last close to the last close.
8. **"Add statement":** a full-width button at the bottom of the card.

**Ledger columns:** amounts are left-aligned on one shared edge, and percentages are left-aligned on a second one. Both columns sit towards the right, so the widest percentage ends close to the card's inner margin.

**Ledger details:**

- Labels sit on the left: "Net invested" small and grey, "Total gain" white, the two month labels grey.
- The Total gain amount and percentage are the strongest figures after the hero.
- The divider under Total gain is strong; the one between the two month rows is fainter.
- A loss is red in both columns; the original showed last month's loss in white.
- The figure still excludes account cash, as before. Only the words "excluding account cash" were removed, so the calculation does not change.
- "Add statement" moved from a pill beside the date at the top right of the card to the full-width button at the bottom.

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

## The card on other screens

A fund's page and Month by month show their own figure in this same card: same surface, title line with a muted date, hero value, Net invested under it, gain row in two aligned columns, strong divider, ledger rows. Mockups are in the maintainer's folder, not the repository; these are the decisions (2026-12-13).

- **A fund's page.** Title "Fund value · <statement date>". Ledger rows: Month on month gain, Share of portfolio (with the fund's colour key). The ISIN is a small line under the title (owner, 2026-12-20). The button is "Copy ISIN", in the Add statement style. The explanation "Net invested is cash in minus cash out. Gain % is measured against it." is the card's one collapsible row, "How it's measured"; its text is unchanged. A closed fund shows Total invested in place of Net invested, and that row says "Total invested is all the money you paid into this fund. Gain % is measured against it." Its Statement history and the comparison table list net invested as zero at the sale, as the chart draws it (FD-038, 2026-12-27).
- **Month by month, the chosen month (FD-046, 2027-01-01; it was the chosen statement before).** Title "Portfolio value", then the month's last day and what its value stands on: "30 November 2026 · Statement", "Market", "Market · 3 of 4 funds" or "Estimated". The gain row is "Total gain". Ledger rows: Month on month gain, Year to date gain, Year on year gain, each with its percentage. The days they are compared with are in the collapsible row "Compared with which days". The funds of that day are Holdings boxes in a "Funds" card; a fund not held by then is left out. Edit turns the card to the month's own last statement, named in the subtitle, because only a statement can be corrected; a month without one has no Edit.
- **The Fund page's Performance chart** keeps the accent line, with the same header, range tabs, statement rings and quarterly axis as Portfolio. Statement history has one grey context line ("12 of 18 statements · newest first"), short dates, and "open another view" rows.
- **Checkpoints.** The device note ("If your sheet is ever restored from this device ...") is the list card's collapsible row, "About checkpoints", not an open caption.
- **Buttons.** Every button is a squircle with the control radius; there are no full pills. Previous, Next, Latest and Save are secondary: the neutral tonal container, with no accent, so blue stays on the selection (range tab, chart line, tinted column, the open statement's ring). Add statement and Copy ISIN are the lighter standard button. Withdraw removes a record, so it is quiet secondary text with a 48 by 48 hit box, not a filled button repeated down the list.
- **One date.** Month by month shows the chosen statement's date in the picker and on the statement card, and nowhere else but the table's own column heading; the caption is "Statement 17 of 18" and the Holdings card says "4 held".
- **The statement ring marks the open statement.** A hollow ring marks the chosen statement in the picker and above its table column. The charts drew the same ring on each statement until 2026-12-31; their dots are now those of UI-57.
- **The point step belongs to the shared line chart.** A fund's Performance card carries the same Day, Week, Month step as Portfolio's, at the right of the range row on the same thin line (the pictures show it chosen at M). It follows the app's rule that it is offered only where a month holds several statements, so a fund whose months each hold one statement hides it, as Portfolio does.
- **One header title size on the sub-screens.** A fund's page, Month by month and Checkpoints use the same title size beside the back button; a title that does not fit takes a second line ("Month by / month") instead of shrinking.
- **Fields and figures.** A field's label is secondary text on every screen (Date, Portfolio value, Note, Statement date). Table and list figures share one size; only the type roles are used (on wide screens 12, 14, 16, 18, 22, 28 and the display size).
- **Order, ruled 2026-12-13.** Month by month leads with the statement, then the picker, the funds and the comparison (owner, 2026-12-29; before, the picker came first). Checkpoints leads with the form. The comparison tables colour amounts and percentages both, as every other card does.
- **Wide screens.** On a fund's page the card sits beside Performance, as Portfolio value does. On Month by month the statement card stands above the picker, the funds beside both in the Holdings grid, and the comparison tables follow across the page.

## Section bar

- One centred row of chips between the Portfolio value card and Performance: **Performance, Holdings, Trends**.
- **Selection:** neutral, with a filled chip and white text. Unselected chips are outlined and grey.
- **Behaviour:** in the app the bar stays pinned under the header, its highlight follows the section on screen, and "Trends" scrolls to Value of each fund.
- **Tap targets:** the visible chip is about 32pt tall, with a 48 by 48 CSS-pixel hit box, as the touch-target contract in [web quality](../operations/web-quality.md) requires.
- **Every screen:** the section bar replaces the page navigation shared with Expenses and Your data, so those screens get it too.
- Month by month and Checkpoints are not in the bar; they live in About this data.
- **Fund color use:** the rule is in `fund-colors.ts`. A series that is one fund carries `fundColor` and the class `fund-held`, or `fund-sold` with its shade, so the Value of each fund lines, their dotted net invested companions and their keys have the fund's color, the same on every card. The Allocation donut keeps stepping down from the accent until step 7 removes it, and the Fund page's own chart keeps the accent line, since it shows one fund.
- **Defaults taken in the build:** the highlight follows the section crossing the middle of the screen, and a tapped chip stays selected while the page glides to its section. On a phone the header scrolls away, so the bar pins 12px under the top, floating on glass like the bottom bar (since 2026-12-26; a flush band with a hairline before). On wider screens the header floats and stays, so the bar pins under it on a glass panel of its own, as wide as the tabs and the share bar with 8px around them (400px; 564px until 2026-12-26, which left the bar wider than the tabs above it) and with 16px corners. The docked share bar of Holdings stands inside that glass, which makes room for it as it arrives (2026-12-25; until then the share bar had a small sheet of its own). The chip labels are the section titles shortened to one word.
- **Rejected:** the two-row "Jump to" card, a scrolling bar that mixes page sections with other views, and "Trends and comparisons" as a chip label.

## Performance

- **Order:**
  1. "Performance" alone on the title line.
  2. The figures.
  3. One control row.
  4. A small gap.
  5. The chart.
  6. Divider and "Chart tools and values".
- **Figures:** "Portfolio value" is primary: large, with a solid blue line key. "Net invested" is secondary: smaller, dimmer, with a grey dashed key. Labels sit above their figures. There is no divider between figures and controls.
- **Range selector:** the maintainer called it "perfect as is".
  - Plain text tabs **1M 3M 6M YtD 1Y All** along a thin line, on the left of the control row.
  - The selected tab is accent blue and semibold, with a short blue underline. Unselected tabs are grey.
- **Granularity selector:** a minimal dot slider at the right of the same row, right-aligned to the axis labels, with no background box.
  - Letters **D W M** above three dots, on the same baseline as the range labels.
  - The track sits on the same line as the range underline, and has no progress fill.
  - The selected step is a blue dot inside a darker disc with a thin ring, and its letter is blue and semibold. Unselected steps are small hollow grey rings with dim letters.
- **Chart:**
  - The Portfolio value line is blue, with a soft blue fill below it.
  - Net invested is a grey dashed step line ending in a grey dot.
  - The Portfolio value line has a dot on each point and a solid end dot (see [the shared rules](#rules-shared-by-every-card)).
- **What changed from the original:**
  - The legend's "Portfolio value" was briefly "Fund value" and is "Portfolio value" again (2026-12-13).
  - The range control changed from a grey segmented bar with a boxed "All" to plain text tabs.
  - Granularity changed from "Daily / Weekly / Monthly" in a segmented pill on its own row to the D W M dot slider on the range row.
- **Removed:**
  - The "Days between statements" choice (Filled or Recorded), shown in the original as a "Statement" row, from the card face. It moves into "Chart tools and values" (see [Settled conflicts](#settled-conflicts)).
  - The summary sentence under the chart ("<month>: n statements, lowest …, highest …, close …").
  - The "Statement" caption.
  - The "EUR" tag and the date.
- **Defaults taken in the build:**
  - The figures show only the lines' values. Checkpoint values are read in the tooltip and the values table, so no empty slot is held for them.
  - Portfolio value is drawn at the title size (22) and semibold; Net invested at the lead size (18) and regular, in the text colour.
  - Each dot of the D W M step is a 48 by 48 tab, named in full (Daily, Weekly, Monthly) for assistive technology. Below 40rem the six range tabs (seven with 3Y) and the three dots do not fit on one row at 48px wide, so they share the row and shrink together, never wrapping: about 35px each at 390, 34 at 375 and 25 at 320, every target keeping its 48px height and a 24px floor. The maintainer decided this on 2026-12-10 ("absolutely no wrap"); the exception is recorded in [web quality](../operations/web-quality.md).
  - The line choice sits under the key inside "Chart tools and values", labelled "Days between statements".
  - The value axis rounds a small buffer around the data outward to the next round step (5k steps on the typical demo), and month labels fall on January, April, July and October over histories longer than eight months, on January alone past three years, and on every month below eight.
  - The same header, figures and axis apply to the Fund page's chart and Value of each fund, because the line chart is shared.
  - The lines behind a chart are soft, never flat (maintainer feedback the same day): the hatch keeps its fade toward the top and bottom and is softened toward the left and right as well, and the dotted guides fade in from the plot's left edge. An even hatch over the full height was tried while building and reverted.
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
    - A white Portfolio value line.
    - A left-side right chevron for the bottom row.
    - "Chart details".

## Holdings

- **Header:**
  - "Holdings" alone on the title line.
  - The context line "<n> held · <n> closed" on the left, with the second count a step dimmer.
  - On the right, "Sort <field>" with a small down chevron, as a light text control, not a box.
- **Share bar:** directly under the header, one segment per fund sized by its share, in the fund colours. This replaces the Allocation card; the maintainer liked it.
- **Fund container:** one rounded outline per fund, with equal gaps between containers and no dividers between funds. The whole container is tappable.
  - **Top part, tinted:**
    - On the left: the nickname (semibold, white), then the full fund name (very small, one line) and the identifier (same size, dimmest). About 9pt is the floor for these.
    - On the right: the value (semibold, white) with its gain percentage beneath (gain divided by net invested), right-aligned with padding equal to the left.
    - The nickname and the value are the only semibold text in the fund.
  - **Lower part, unfilled:** three columns, **Gain**, **Net invested** and **Share**, with small dim labels and regular values. Gain is green or red.
    - Share has a small square colour key in the fund's colour. Square, not round, so it does not read as a status light.
    - The chevron sits at the right end of this row, centred on it.
- **Bottom:** the same gap as between funds, then a row that leads to Month by month. "Recent fund history" stood there until 2027-01-02: every fund's page and Month by month say the same with more.
- **Changed on 2027-01-02 (owner), on Portfolio and in a month alike:** the card of funds is one component (`ui-history.md`, One Holdings card). The total gain, amount and percentage, stands under the value; the lower part holds Net invested and Share; and the share bar stands right above the funds, under the search.
- **Wording:** "closed" (rejected: "sold", "left", "ever held"). "Share", not "Share of portfolio".
- **As built, with the defaults taken:**
  - The fund box is the decided layout at every width (see "One layout at every width" below). The header is the title alone, then "<n> held · <n> closed", with the share bar at every width. The Allocation card, its ring and legend are deleted everywhere.
  - The sort is a light text control ("Sort Value" with a small chevron, "Sort Default" before a choice) over an invisible native picker, so a tap opens the system's own list, at every width.
  - The share bar is one flex segment per held fund, in Holdings' default order and each fund's colour, 10px high with 2px gaps (8px until 2026-12-25). It is hidden from assistive technology: every fund's Share figure carries the same number.
  - The full name line shows only when it differs from the nickname, so a fund whose name was kept as the bank wrote it shows its identifier alone under it. The identifier and the full name are both the muted text colour: a dimmer third step would fall under the 4.5:1 text contrast.
  - The search field (from seven funds) stays between the share bar and the first fund, as the brief says; the old explanatory sentence under the title is gone, with the "<n> held" chip.
  - A closed fund keeps a container: its value, its gain percentage over Total invested, which stands in place of Net invested (FD-038, 2026-12-27), and a dash for Share with no key.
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
- **Where they come from:** derived from the full fund name by default, and the user can rename one. The user's name is stored in a new optional field; when it is empty the derived name is shown.
  - Identity stays the ISIN (FIN-1): a nickname is display text only, never a key, and two funds may share one.
  - The new stored field changes the data model, so it needs its own decision record, a schema and migration plan, and the documented recovery path before it is built. Until then, ship the derived name only.
  - **The derivation rule, a default the maintainer can change:** a name the user chose at import (the shown name differs from the bank's full name) is kept as written. Otherwise the nickname comes from the full name by dropping what is in brackets, the share-class and legal words (UCITS, ETF, ETC, ETN, SICAV, PLC, Acc, Accumulating, Dist, Distributing, Capitalisation, Hedged), the currency codes (USD, EUR, GBP, CHF) and "Class X", then keeping the first three words. A single capital letter at the end (a share class) goes only from a name of more than three words, so "Demo Fund A" and "Demo Fund B" stay apart. A name with nothing left keeps its full name. Examples:

    | Full name                                     | Nickname                |
    | --------------------------------------------- | ----------------------- |
    | Vanguard FTSE All-World UCITS ETF USD Acc     | Vanguard FTSE All-World |
    | Demo Global Equity Fund, Class R Accumulating | Demo Global Equity      |
    | iShares Core MSCI World UCITS ETF (Acc)       | iShares Core MSCI       |
    | Example Short Duration Bond Fund EUR Hedged D | Example Short Duration  |
    | Demo Euro Bonds                               | Demo Euro Bonds         |

    The rule keeps the provider's name and can drop the more telling word ("MSCI World" loses "World"). A list of provider names to drop would fix that, but it is a list to keep up to date, so it is not built.

  - **As built:** the rule is `deriveNickname` in `src/core/portfolio/fund-names.ts`, used by `fundNames` for the short name every screen shows. The stored, user-edited field is not built.

## Value of each fund

- **Order:** title, a two-by-two legend, the chart, then the divider and "Highlight a line".
- **Legend, per fund, from top to bottom:**
  1. The fund nickname in white, smaller and lighter than the value.
  2. A dotted key in the fund colour beside the net-invested amount, small and grey. The words "net invested" are deliberately not shown.
  3. A solid key beside the current value, large, white and semibold, the same size as in Holdings.

  The legend reads "put in this, now worth that". It has no dividers.

- **Chart:**
  - One line per fund, plus a dotted net-invested line for every fund.
  - The value axis starts at 0, except while funds are picked: see "The axis fits the picked funds" below.
  - The hatch stays.
  - Each fund line has a dot on each point and a solid end dot in its colour, and none while the fund is not held; the dotted net-invested lines have neither.
- **Collapsible text:** "Dotted line: net invested. A gap in a line means the fund was not held that month. With funds picked, the scale fits those funds and may not start at zero."
- **Inspection:** the legend figures always show the figures of now, like the Performance figures, and the lines end at that day; reading a point shows the line nearest the pointer in a card of its own: the fund's name over its value (as built below). Once funds are picked, the card reads those, all at once.
- **"Compare funds" holds** (it was "Highlight a line", then "Chart lines" until 2026-12-29) the funds to pick from and the collapsible text above. The two-by-two legend on the card face is not interactive.
- **Any number of funds can be picked (owner, 2026-12-29).** One at a time only repeated what the fund's own page shows; comparing chosen funds is what this card alone can do. The picked lines are drawn stronger, and the others step back in the legend and go from the chart. Reading a date then lists every picked fund with the key to its line and its value that day, wherever the plot is pointed at, and marks each line. A fund with no value that day has a dash and keeps its row, so the card keeps its size. With one fund picked the card is the name over the value, as before. A long card, such as ten funds on a phone, starts higher instead of covering the date. The reset button lets every fund go. The picks are made in the shared `PickMany`, in every chart that offers its lines, so the buttons made for this card alone are gone; `use-picked-lines.ts` holds them. Picks are not remembered after the page is left.
- **The axis fits the picked funds (owner, 2026-12-29).** It behaves as on the fund's own page, but from the lowest to the highest value of the whole selection, what was put into those funds included, so a much larger fund that is not picked no longer flattens them. It need not start at 0 then, and the note in Compare funds says so. The lines that are not picked are not drawn, because on the new scale they may lie outside the plot, and the date slider no longer speaks them. The dotted lines of the picked funds stand at full strength. Lines and axis glide to the new scale on the same camera as a change of period. The time axis stays. Funds sold before the period give nothing but zero to fit, so the whole chart's scale stays and the others only step back. A sold fund's dotted line runs along zero, as on its own page (`shownNetInvested`). The scale is `ChartLayout.fit`, from `linesToFit` in `use-picked-lines.ts`. Performance's picks change no scale: its lines are one portfolio.
- **Rejected:** a three-line caption explaining solid and dotted lines, keys beside names instead of values, and renaming "Net invested" to "Invested".
- **As built:**
  - The legend is `fund-legend.tsx`, drawn in place of the chart's readout through the chart's `figures` slot. It lists held funds only, in Holdings' default order and each fund's colour; a closed fund has no value or net-invested figure to put in a legend, and its gray line is still in the chart and in Highlight a line. The figures are the latest statement's and are masked with the amounts when privacy hides them.
  - **Every line says its name** (owner, 2026-12-24, for the gray lines of sold funds). Pointing at the plot or tapping it marks the nearest line with its dot and halo and names it in the shared inspection card, name over value. One line only while no fund is picked, because ten rows nobody asked for would cover a phone's plot; its name is never cut. From the keyboard, Compare funds names every fund, held or sold, and picks them; exploring the dates then shows the card of the picked lines. The date slider's spoken value still names every line that is read. `LineChart` offers it as `inspectionTooltip="line"`, and `nearest-line.ts` finds the line. No component was ported: it is the card the other charts already use.
  - The axis uses a new `zeroFloor` option on the line chart: it starts at 0, and a value below zero (a fund sold for more than was put into it has a negative net invested) is drawn on the baseline while its exact figure stays in the values card and the table. Charts that fit their data tightly, Performance among them, are unchanged.
  - The old subtitle ("Solid line: a fund's value...") is gone from the card face; its text is now the note inside Highlight a line.

## Month on month gain

- **Header figures:**
  - A grey label: "Month so far" by default (the same words as the Portfolio value card), or the selected month's name (for example "November 2026").
  - The total for that month, large, with its percentage beside it, smaller. It is green for a gain and red for a loss.
  - It is the only large figure in the card.
- **By fund (formerly the What moved card):**
  - A small "By fund" label, then one row per fund: the white nickname on the left, and the change on the right (euros semibold, percentage lighter, green or red). The rows have no chevrons and no dividers.
  - **Tapping a row opens that fund**, as the What moved rows did. There is still no chevron: the row shows it is tappable through its hover, focus and press feedback under [interaction coverage](interaction-coverage.md), and its accessible name says it opens the fund.
  - The original What moved card stressed the percentage and the euro amount the other way round. Its subtitle "Largest changes since last month's close" is gone.
  - Rows are ordered by size of move, largest first, whatever the sign.
  - With many funds, show the largest few plus an "N others" row, so the rows still add up.
  - The rows must come from the same canonical calculation as the bars and add up to the header total. Otherwise they must not be shown as a breakdown.
- **Diverging bars under each row:**
  - Every row has a small rounded centre pill at zero, slightly taller than the track, lined up from row to row.
  - The track is split into a left lane and a right lane, with a small gap either side of the pill.
  - Gains grow right in green and losses grow left in red. Bars are rounded at both ends and start just clear of the pill.
  - The largest move in either direction fills its half, and the rest are proportional. Tiny moves get a short minimum stub.
  - The bars compare size only; the figures carry the sum.
  - The maintainer called the centres "sleek".
- **Chart:**
  - Monthly bars on the shared month scale, thinner than the gaps between them.
  - The selected bar is bright and the others are dimmed.
  - The unfinished current month keeps its bar, after a faint dashed vertical divider and a small extra gap. It has no axis label.
  - The value axis is signed and on the right (for example +2k, +1k, 0, -1k), with a solid zero line.
- **Collapsible text:** "Chart tools and values", holding: "Tap a bar to see that month, by fund. A month has no bar when there is no statement from the month before it." The values table stays inside it.
- **Selecting a month:**
  - The latest month is selected by default.
  - Tapping a bar selects its month. Tapping the selected bar again, or pressing Escape, returns to the latest month.
  - The bars are one keyboard stop; the arrow keys move between months, and Home and End jump to the first and last.
  - A selection survives a range change while its month is still in range; otherwise the latest month is selected again.
- **How many By fund rows:** up to five funds. With more, the five largest moves, then one "<n> others" row with the sum of the rest, which is not tappable.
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
  - Year blocks run newest first. Each year has a white heading with its total on the right in green or red: "Year to date" for the current year, and the plain year for every other year, a partial first year included (its empty months show as missing in the cells; it read "Aug to Dec" until 2026-12-19, which left the year unnamed).
  - Year totals are compounded from the months, never summed. They include the unfinished month, as Year to date does today, and come from the canonical calculation in core.
- **Cells:** each month is a cell with its name on top and its return below. Two rows of six cells (January to June, July to December) keep fixed calendar positions.
  - A half-year with no data is left out. Inside a shown half-year, a month with no return (before the first month that has one before it) is a dimmed cell with its name and a dash.
  - A year with no return is left out. The card shows as soon as one month has a return.
  - The unfinished month has the plain name and full colour of every other, with a thin solid line around it (owner, 2026-12-30). Before, it read "<Mon> so far", with a dashed outline until 2026-12-25 and a drained colour after.
- **Colour:** green and red in four steps each, with thresholds at 0,5%, 1,5% and 3%.
- **Colour key:** under the grid. Its nine equal steps run losses on the left and gains on the right with zero in the middle (eight swatches with a wider gap at zero until 2026-12-25), labelled -3%, -1,5%, -0,5%, 0, +0,5%, +1,5%, +3%. It uses the same layout as the by-fund bars.
- **Collapsible text:** "How it's measured", holding: "Each month is measured from the last day of the month before to its own last day: at your statement of that day, otherwise at the market's prices, otherwise at an estimate. Money paid in or taken out counts at the statement that records it, so when it moved during a month, its percentage is an estimate."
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

## Tab bar

Unchanged from the original: **Portfolio, Expenses, Activity, Import, Your data**, with icons above labels and the active item on a filled, neutral background. The page ends 40 pixels above it.

## Variant D polish

The maintainer commissioned this pass (an "unslop" audit, which found only light issues) and asked for it as variant D. It is applied in the mockups but was not reviewed item by item. Sizes are at mockup scale (1080 pixels wide), not CSS pixels.

- **Type sizes:** nine only, 26, 28, 31, 33, 38, 46, 56, 72 and 100. Map them onto the existing type roles rather than adding new ones.
- **Weights:**
  - Nothing heavier than 600. The page title, the hero value and the Total gain figures are 600; the Total gain label and Add statement are 500.
  - The page title has no added letter spacing.
- **Radius and borders:**
  - Buttons and chips share one control radius, with nested radii inside them (the Auto segment is smaller).
  - No full pills.
  - Button borders are quiet hairlines.
- **Portfolio value card:** a lighter surface step only, with no radial sheen and no top shade. (Superseded 2026-12-25: it is the deep card, `shared/controls/cards/deep-card.css`.)
- **Line charts:** the pass removed the statement rings and kept only end dots. The maintainer reversed that; the rings are back.
- **Direction:**
  - Character: exact, calm, discreet.
  - Signature: the dotted net-invested line, the baseline every value is read against. It is used only for net invested.
- **Left alone:** the hatch, the fund colours, the heatmap, green and red, and the card order.

## Parts of today's screen the mockups did not show

The code has two parts that never appeared in the maintainer's screenshot. The maintainer ruled on both.

- **The Changes card is removed.** It showed Past month, Year to date and Year on year, each in euros and percent with a small trail. Past month is the Portfolio value card's "Month so far"; Year to date is now the Monthly returns year total (a percentage only). Year on year is no longer shown on Portfolio. Its calculations in core stay, except Past month's rolling comparison: no screen showed it, so it left the definitions and core on 2026-12-30.
- **The Needs attention notice goes first, under the header and above the Portfolio value card**, and only when there is something to act on. It follows the shared card rules.

## Settled conflicts

These decisions touched earlier maintainer decisions or contracts. The maintainer ruled on each.

- **The "Days between statements" choice (Filled or Recorded) moves into "Chart tools and values".** The card face no longer shows it. The choice from the [chart history journey](chart-history-journey.md) (maintainer direction 2026-12-06) stays available inside the collapsible row, so nothing it decided is lost. The filled line stays the default, as the 2026-12-06 direction and CleanStack UXC-7 set (maintainer confirmation 2026-12-10); Recorded is chosen inside the row. **Superseded 2026-12-17 (maintainer decision):** the Recorded line and the Filled or Recorded choice are removed; the filled line is the only value line and follows the chosen point step (ui-history.md, "The Filled line follows the point step").
- **Line charts use the decided monotone curve**, with the line-end fades and entrance from the [design studies](design-studies.md). The repository pictures draw the curve; the earlier mockups drew straight segments only because they were drawn by hand.
- **Statement rings stay** on every value line, as in the design studies; variant D's polish pass had removed them (see [Rules shared by every card](#rules-shared-by-every-card)).
- **Header buttons keep their drawn size (about 40pt) with a 48 by 48 CSS-pixel hit box**, as for the section chips; the touch-target contract in [web quality](../operations/web-quality.md) sets 48, not 44.
- **No full pills.** The [UI history](ui-history.md) says buttons, chips and segmented controls are pills; variant D, which the maintainer accepted, uses one control radius with nested radii instead. Amend the UI system's shape rule in the same change that applies it.
- **Shared components change on every screen**: the header, the section bar, the range tabs and the line chart look the same wherever they are used. Each screen that uses one is checked in the same step.
- **The other charts follow the Performance range**, as they do today: Performance, Month on month gain and Value of each fund share one time scale for the chosen range and point step. Time labels are quarterly for 1Y, 3Y and All, monthly for 3M, 6M and YtD, and by the day for 1M, 2W and 1W. The quarterly ticks in the pictures are the All range.

## Defaults set for the build

These cover behaviour the mockups did not decide. These defaults follow the existing contracts and today's code; the maintainer may change any of them.

- **Dates in chart inspection** (the date pill and the values table) keep the padded day ("01 Nov 2026"), so dates stay aligned while a chart is scrubbed. Every other date uses the short form.
- **Portfolio value card states:**
  - When the month's last day is known, by a statement or by a published price for every fund held, the ledger shows one month row named after that month (for example "November"), with no "Last month" row.
  - Until then the month is in progress: "Month so far", measured from the last day of the month before, and "Last month", from its own first day to its last.
  - Every month end inside the history has a value, so no row is left without one (FD-046). "No close for <Month>" is gone.
  - With a single statement, the month rows are left out.
- **Closed funds** sit after held funds in Holdings, in the same container, with secondary-colour figures. Their lines end where they closed.
- **Narrow screens (below 375 pixels):** the range tabs keep their scoped 40-pixel exception in the web quality contract, and the D W M slider moves to its own row under the tabs when the row does not fit. Provisional until narrow screens are designed.
- **Header on phones:**
  - The buttons are drawn 40 by 40 with 8 between them, so their 48 by 48 hit boxes meet and never overlap. The theme switch is 40 tall and keeps two 48-wide halves.
  - Since 2026-12-25 the bar floats inside the page's margin, is 48 tall on every screen, and its title is the body size (16). A title longer than ten characters ("Work expenses", "Update your portfolio", a fund's name) takes up to two lines, then an ellipsis.
  - The sync status does not fit beside the title on a phone, so while it shows it is a small line under it, between the back button and the controls (owner, 2026-12-29; a chip on a row of its own until then). `docs/design/ui-history.md`, "Phones, 2026-12-29", has the measures.
  - On a screen narrower than 368 pixels (336 of bar) the buttons take a second row at the right edge. Provisional until narrow screens are designed.
  - The squircle radius (12, with 8 for the theme switch's thumb) applies to the header's buttons at every width, including the wide window.
- **The section bar** highlights the section on screen; at the top of the page that is Performance, as drawn.

## Open

- **Wording:**
  - If every monthly percentage is an estimate, use "Payments in or out during a month can make its percentage approximate" instead of the "How it's measured" text above.
- **Data and visibility:**
  - Show "closed" only when the count is above zero.
  - Holdings no longer states which statement date its figures come from.
  - Value of each fund: the dotted amounts have no visible label until "Highlight a line" is opened.
  - About this data: "funds ever held" repeats Holdings and is the first candidate to cut. Month by month and Checkpoints are harder to reach at the bottom of the page and may need a quicker route.
- **Collapsible rows:**
  - In variant D their labels are white. Secondary grey was offered and not answered.
  - The expanded state (chevron up, text below) has not been drawn.
- **Header panel:** a flat header without its own panel was suggested and never tried.
- **Performance control row on phones: decided.** One row at every width, never wrapped, as in the picture. Targets shrink in width only, to a 24px floor, with the full 48px height (web quality records the exception). The wrap built first was rejected by the maintainer.
- **Nicknames:** the derivation rule and the decision record for the stored field (see [Nicknames](#nicknames)).
- **Long histories:**
  - Month on month gain with many years of data. Proposed, not answered:
    - A compressed timeline: the latest 12 months at full width, older months thinner and closer, with year markers and a cue where the compression starts.
    - Grouping into quarters when bars get too thin.
  - The maintainer noted that bar width carries no value, so thinner older bars are a legitimate way to scale.
- **Many funds:** the share bar gets slivers; the colour system covers 15 funds before repeating.
- **Month rollover:** what the gain card's header and rows show on the first days of a new month (the Portfolio value card's states are set under [Defaults set for the build](#defaults-set-for-the-build)).
- **Other:**
  - Month on month gain and Monthly returns overlap (euros and percentages by month). They are kept separate for now.
  - An "as of" date next to the Performance figures was suggested and not answered.
- **Not yet designed:**
  - States: values hidden, loading, empty, failed sync, pressed, and expanded rows.
  - Light theme.
  - Narrow screens and 200% text.
  - Motion for the new parts: the share bar, the diverging bars, the year blocks and the collapsible rows.

## Motion

Planned 2026-12-13 for the Portfolio sub-screens. It adds no new motion system: it uses the contract in `docs/design/motion-layer.md` (real layout, never a picture of a layout; transform and opacity only, with the sidebar's registered column as the one exception) and its primitives in `src/interfaces/web/shared/motion/`. The compression ladder is drawn in `~/Downloads/FolioDash-UI-rebuild/03 Funds/6-compression-ladder.png` (its generator has been retired).

**Shrinking is real layout.** Cards are size containers, so a card answers to its own width and not the window's; the same card behaves the same during a sidebar slide, a window resize and a breakpoint. Tracks and ledger rows follow the width on every frame. Where an arrangement changes (two columns to one) the card glides with `layout-glide.ts` instead of jumping.

**Compression is a ladder of layouts, not a scale.** Before its first step the words shorten ([Length Stages](components.md#length-stages)). Type keeps its roles and money is never clipped, scaled or cut with an ellipsis. A card gives up space in this order, each step a different layout at a fixed width threshold with a small hysteresis so a window held at a threshold does not flicker:

- Fund value card: roomy (label, amount and percent in three columns), tight (the percent moves to the card's edge), compact (a row's label moves above its figures, rows take two lines), extreme (the display value steps down to the 28 role). The ledger rows share the spare height at every step.
- Holdings fund box: three facts in a row, then two facts with Share under them (the long name wraps beside the change figure), then a list of facts with the label left and the figure right.
- Last resort: a table (Compare all months, Statement history) scrolls inside its card. After the extreme step the cards go to one column.
- A swapped part eases only its opacity over `--time-state`; nothing animates a size.

**Appearing and disappearing.**

- A fund the chosen statement did not hold leaves, and one it did arrives, with `leaving-rows.ts` and `arriving-rows.ts`.
- A new checkpoint arrives with the checkpoint reveal. Remove lets the row leave, the list closes over its height and a notice offers Undo (the "undo or reverse a transient action" recipe). The write is immediate, and an unknown outcome is never retried blindly.
- The statement figures count when the picker changes. Privacy hiding is immediate (UXC-5).
- A layer (the picker's list, a notice) rises from its trigger and leaves in 65 percent of its arrival time (`--time-exit`).

**Morphing.**

- Opening a fund from a Holdings box is a page change, so a view transition is allowed. Today only the fund's name carries across (`src/interfaces/web/app/fund-continuity.ts`); the box's surface and its value figure, which both screens show, carry across too. Everything else cross-fades, because the two layouts differ.
- A disclosure keeps being the one owner of a moving height, and a sibling card in the row takes its share on the same frame.
- On Month by month the tinted column glides to the newly chosen statement as one element.

**Shared components, in the order they pay back.**

1. The hero value card, one component for Portfolio value, Fund value and Statement: it owns the figure transition and the ladder.
2. The fund box, one component for Holdings and the a month; it already has the rise, hover and press recipes.
3. A selection glide, one primitive that moves an indicator between items, for the range tab underline, the tinted column and the statement ring.
4. The statement ring and the statement picker.
5. The quiet text button, a new variant of the button system that must enter the interaction inventory and the rendered audit before it counts as covered.
6. The card disclosure, already shared.

**Proof when built.** Frame measurements in Chromium and WebKit judged by time (`scripts/lib/steady-slide.ts`), not by frame count; the reduced-motion audit unchanged (UXC-13); the interaction inventory regenerated. Real Safari and a physical device stay unverified until the owner has tested them.

## Motion, built (first part)

Built 2026-12-13, after the fund page:

- **Compression ladder, value cards.** `.value-card` is a size container (`value-card`), so the Portfolio value and Fund value cards answer to their own width. Measured on the demo's widest figures, the rungs differ a little from the drawing: roomy; tight below about 350px of card (the gaps close, the percentage reaches the edge); the display value steps down to the figure role below about 340px, which keeps the 375px phone's card at its display value; compact below about 330px (a row's label moves above its figures); extreme below about 230px (a percentage sits under its amount). With large text on a phone the card is narrower still, in letters, and the display value steps down to the title, lead and body roles below 12.75, 10.5 and 9rem (2026-12-29). Money is never clipped or broken over two lines at any width from 400 to 200px; a figure that still cannot fit scrolls inside the card. Pure CSS has no hysteresis, but nothing animates the change, so a window held on a threshold cannot flicker.
- **Compression ladder, Holdings box.** `.holdings-list > li` is a size container (`holding-box`): three facts in a row, three without the chevron below 18.25rem, two facts with Share under them below 17rem, a list (label left, figure right) below 13rem. Checked at 343, 300, 280, 240, 200 and 170px.
- **Box to card morph.** Opening a fund from a Holdings box carries the box's top surface and its value figure into the Fund value card and its value (`app/fund-continuity.ts`, `arrival.css`), with the title as before; the rest cross-fades. Measured in Chromium on the built app: the surface group grows from 351px to the card's width and the value from 89px over `--time-layer`. A fund opened without a box (a link, the sidebar) names nothing and plays the page's own arrival. Reduced motion uses neither.
- **Not built yet.** The statement picker's own motion, the quiet text button as a shared variant, and frame measurements in WebKit.

## Month by month, built

Built 2026-12-13 from the mockups (`02 MoM`), in `features/overview/months/`:

- **Order and layout.** The chosen month as a value card (`month-card.tsx`), the picker (`month-picker.tsx`), its funds on the Holdings card (`month-funds.tsx`), then Compare all months (`compare-months.tsx`): one column on a phone. Where the page is 62rem wide the month stands above the picker in one column of at most 22.5rem, the funds stand beside both, the two columns end level whichever is longer (2026-12-29), and Compare all months takes a full-width row of its own (its scrolling tables show twice the months they did beside a card, updated 2026-12-19; the picker was a bar across the top until 2026-12-25). The page is a size container (`months`), so a sidebar slide never leaves it between layouts.
- **Shared parts.** The month is the Portfolio value card's parts: `value-card`, `value-ledger`, the compression ladder and the deep card. Titled "Portfolio value" with the month's last day and what it stands on; rows Net invested, Total gain, Month on month gain, Year to date gain, Year on year gain, each with amount and percentage; "Compared with which days" is one collapsed card row; the first month keeps it and says that there is no earlier month, so the card is as tall on every month and the steps under it never move from under a press. The funds stand on the Portfolio's own `HoldingsCard`, titled "January holdings", each opened by three lines: the change of the month, the total gain and the money that moved, which stands there at 0,00€ too. A fund not held by that day is left out, one sold in the month is counted apart, and one sold earlier waits behind "2 closed earlier" (2027-01-02).
- **Figures.** Each box's figures are the fund's at that statement, from the same core metrics as the Portfolio's (`OverviewMonthFund.point`, built in `overview-from-ledger.ts`); nothing in the view calculates.
- **Compare all months.** The Portfolio and Fund tables share one card and scroll together; the chosen statement is tinted and ringed above its column, and the picker carries the same ring. A table that is scrolled by hand comes to rest on whole months (scroll snap on the table under the hand only; the other follows it). One line runs above each group of figures and none inside a pair, a pair's two lines stand together, and the measure is quieter than the name (2026-12-25). "How the marks work" is a collapsed card row; the footnote stays. Previous, Next and Latest are neutral tonal buttons with a hover state; blue is only the selection.
- **Naming.** "Gain since invested" became "Total gain" and, on 2026-12-30, every gain took one name on every screen ([naming contract](../architecture/naming-contract.md), "Names of the figures"); the compared-with sentence and the funds follow the owner's decisions of 2026-12-13.
- **Motion, built 2026-12-13.** The chosen statement's tint is one element behind the tables (`column-selection.tsx`) that glides to the next column over `--time-emphasis` (220ms since 2026-12-25; `--time-layer` before). The card of funds has the Holdings motion (`useHoldingsMotion`): a fund the new statement did not hold stays while it fades, the boxes after it glide up and the card eases to its height; one it did hold fades in. The statement's figures are cued when they change, as every figure is (FD-029, phase 7: a figure on screen is cued, never counted), so the plan's "count when the picker changes" is not built: it would contradict that rule. The picker's ring and the heading ring above a column still move at once.
- **Not built yet.** Real Safari and a physical device stay unverified, as do frame measurements in WebKit.

Two fixes found on the fund page while building it: the chart read its estimate marks from the drawn points, so a weekly or monthly step lost its line (it now reads every statement, as the Portfolio's does), and Copy ISIN moved from a full-width button to a small icon button beside the ISIN. The ISIN, its Copy button and the card's one collapsible row "How it's measured" now share one foot line where the card has room (the row wraps beneath where it has not, and opened it takes a line of its own), so the card holds no extra empty row. (Superseded 2026-12-20, owner: with the card narrowed to a third of the wide row the two could not share a line, so the foot holds only "How it's measured" under a rule across the whole card, at every width; the ISIN, which names the fund and measures nothing, is a small quiet line under the title with its Copy button, above the value.) Record a day and Your week on Expenses stand at one height side by side, and the Expenses disclosures "Where it goes" and "How these summaries work" moved into the Total yearly and average working costs cards as their one collapsible row each (Labels in the page navigation still opens the first).

## A fund's page, built

Built 2026-12-13 from the mockups, on the Portfolio's own parts:

- **The card.** `cards/fund-value-card.tsx` (Fund value) and `cards/portfolio-value-card.tsx` (Portfolio value) share one card, `cards/value-card.tsx`, on the shared deep card, and one ledger, `presentation/cards/value-ledger.tsx`, so the two cards read as one at every width. A fund's card adds a fact row for the share (with the fund's colour key from Holdings) and one for the ISIN, a Copy ISIN button and the one collapsible row "How it's measured". What Copy answered stands right under the share, in the tint of the last figures; a copy that worked is only spoken, and its check turns green (2026-12-25).
- **The page.** On a page of 70rem or more the card is 22.5rem wide and stands beside Performance, both ending level; Value per share and the statement history follow, each across the page (2026-12-26; before, the card took four of the Portfolio's twelve columns). The old figures strip is gone.
- **Performance.** The same chart as Portfolio's with its dots, inspection tooltip, filled height and legend "Fund value" and "Net invested". The Day, Week, Month point step is one shared hook, `use-point-step.ts`, used by both pages, so the step picked on one holds on the other. It is offered only where a month holds several statements or published prices. A step picked by hand holds until another range is picked, then the range's own step is back (owner, 2026-12-26; before, it lasted for the session). Picking the range already chosen changes nothing. Each range has its own: Daily for 1M and 3M, Weekly for 6M, YtD and 1Y, Monthly for 3Y and All (owner, 2026-12-20: Weekly had left 1M a handful of points). A weekly or monthly point stands on an exact date since 2026-12-30 (`ui-history.md`, Chart ranges).
- **Value per share (FD-034, 2026-12-20; called Price per share until 2026-12-26).** The order is the card, Performance, then Value per share at every width: the whole result first, then the fund's own part of it (owner, 2026-12-26). On a wide page Performance sits beside the card and Value per share takes the row below. It is the same shared `LineChart` with its own range tabs and D W M step, both bound to the one shared range, so changing either chart changes both: one line, the euro price of one share. The price is the statement's euro value over the units its saved bank statement lists, read on load and never stored, so a dollar fund is already in euros. Where the count changed with no money moved all the way between two statements (a split, or a payout taken as shares) the line stops and starts again, the point says "Shares changed, no money", and the sentence under the chart's title gives the day and, unless amounts are hidden, the two counts (FD-042). Above two changes in the range shown it gives only how many there were, so it stays one sentence; each point still says its own (2026-12-28). A statement typed by hand keeps the last statement's shares unless the person says something happened in the fund; an older one without shares takes the count of the nearest statement that lists it while no money moved between them (2026-12-27), and otherwise leaves a gap, which is never filled. The price is not a personal amount, so the chart sets `revealsNoAmount` and stays readable when amounts are hidden; units are not shown. Its motion is the page's own: the cards rise in the order of their rows on screen, and the line, rings and range change use the chart's shared choreography, so no new motion was added.
- **Statement history.** One year at a time, chosen in the header, newest first; the newest 12 show until "Show all of <year>" (2026-12-29, replacing "Earlier statements"). Days without their year. Net invested is quiet while it stays the same and bold on the statement that changed it. Two columns where the card has room (47.5rem) and one list narrower, one judge of that width, moved in two beats; each row shares the three columns so the room between them is even. The link to Month by month stays below.
- **Edit on Month by month** opens the last statement dated in the calendar month shown, and is not there for a month that has none (2027-01-02; before, a statement of the first days of a month was edited from the month before it, whose figures it no longer gives).
- **Editing a statement (2026-12-29).** Only where a spreadsheet is connected. "Edit" turns each row into a tile and says under net invested what was put in or taken out; the first statement asks no such question, since its money is an opening balance: see "Money you had put in by then" below. A panel (on a wide window, what is typed on the left and what it changes on the right) holds the statement's value and asks "Did you buy or sell this fund?" with No, Bought, Sold and Both, the words of every import (owner, 2026-12-29), shows the gain and net invested it would give, and saves. A corrected value is kept with the statement's decisions, so the bank statement stays as written and a check of the history still agrees. The saved history does not tell a payout from a sale, so there is no answer for payouts: the line under the question says that a payout goes under Sold. A fund sold earlier is asked only "Did this fund pay you anything after you sold it?", and that money needs a word on what it was. After saving the card says what net invested now is and offers "Put it back". One button, "Edit statement", or "Edit" where there is less room (2027-01-02), is the only way to change a saved statement (owner, 2026-12-29; it was "Fix a mistake" for a few hours, with a pencil). It stands at the head of every card that shows saved statements (presentation/statement-fix): on a fund's Statement history and under Saved statements it turns every row into a tile to pick, under the words "Pick a statement", and reads "Cancel"; on Month by month, which shows one statement, it stands on the Holdings card and turns every fund of that statement, sold ones too, into a tile to pick under the words "Pick a fund", and the panel opens on the fund picked (owner, 2026-12-29; for a few hours it stood on the dark statement card and opened the panel at once). While a fund is picked its card is no link to the fund's page, and its arrow goes. No pencil or other icon stands on it or on the rows. The panel is titled "Edit" with the date. Under its figures are "Use a new file" and "Delete statement", which were a Replace button and a bin on each row of Saved statements. Delete asks in place, with the fields out of the way, says what is recalculated and that it can be put back until the next change, and on a fund's page says that the statement goes for all funds. A chosen file also takes the fields' place, says that it replaces the whole statement, and "Check it" goes to the Import review; typing a statement again is the editing itself. After any change the card says "Saved" and offers "Put it back", also where the change emptied the page (no statement left on Month by month, a fund gone with its only one); a put back that is refused or unknown leaves the words about the change as they were. Focus goes to the card's button, or to "Put it back" where none is left, when what opened the panel is gone. "All funds" is said only of a statement that holds two or more. On Import, "Edit this statement" waits while another change is unanswered, the saved notice goes at once when its statement is changed, and once a new file is chosen the saved values fold away under "What is saved now". Month by month shows the statement after a deleted one, or the one before it. Where the panel opens from a whole statement its Fund picker holds every fund; what is typed for one is kept while another is looked at, each edited fund is marked, and one Save stores them all, so "Put it back" undoes them together. The panel also holds the statement's date (owner, 2026-12-29), which is every fund's: it must stay between the statements on either side and no later than today, and it is saved with whatever figures changed. The date and the fund picker share the top row on a wide window. On the newest statement only, the panel also changes which funds it holds: "+ Add a missing fund", last in the picker, asks its name, optional ISIN, what was paid and its value that day; "Sold all", the last answer of the question there, closes a fund and asks what was received, and going back to another answer brings back what was typed; "I did not sell it" undoes a sale recorded there; and "I bought it again" reopens a fund sold earlier. The panel says under the answers why the fund cannot be taken off instead: "You already had this fund, so it can't be removed." An older statement says "To add or sell a fund, edit your newest statement.", after "You already had this fund, so it can't be removed." where the statement before it lists the fund too (owner, 2026-12-29). A fund's own page has no picker, so it offers selling and buying back but never adding. On the very first statement the field "Money you had put in by then", less anything taken out, stands where the question about money does elsewhere (owner, 2026-12-29); every later net invested, gain and total follows from it, and a saved amount below zero stays as long as it is left alone. "This fund should not be here" takes a fund off one statement, never out of the whole history by surprise (owner, 2026-12-29). It is offered wherever the panel opens, on the first statement that lists the fund, and on no later one, because every statement must say what became of a fund still held; there the reason stands in words, since a button would only fail. Nor is it offered where no other fund is held on the statement, or sold on it. Pressed, the fields give way to what saving will do: "Taken off this statement only", with the statement the fund starts on instead and the money that moves there (an opening amount counts as put in on that date), or, where no other statement lists it, "It leaves your history", with the money that goes too. Where the next statement sold the fund, one sentence says why it stays. Deleting a fund from every statement is not offered here: it would belong on the fund's own page. After saving, every place says which fund is taken off, and that no other statement listed it where that is so, and "Put it back" stays even where nothing of the fund is left. All of it is one save that "Put it back" undoes. On a phone the two figures of the result stand side by side and the gaps close up, so the ordinary, money put in, first statement, sold, add, taken off, delete and new-file views need no scrolling at 332 by 775; the sheet may stand 98% of the screen tall, and its heading and gaps close up.

Checked in the built app on the synthetic demo at 1440 and 375 wide (no sideways overflow), in the unit and browser tests (Chromium, WebKit, Firefox) and in the interactions audit; real Safari and a physical device stay unverified.

## Naming migration

"Fund value" named the portfolio total in variant D, and now names one fund (see [the card's name](#portfolio-value-card)). Moving the rest of the product is done in small steps, each its own change:

1. **This page and the mockups:** done with this section.
2. **Screen text (done 2026-12-13):** the card title, the Performance and chart legends, the Month by month rows ("Total fund value" became "Total portfolio value", with the month card's "Portfolio value"), the About this data glossary, the import screens, and the tests and audit scripts that look text up by name. Identifiers (file names, the chart id `value`) are decided separately under the [naming contract](../architecture/naming-contract.md).
3. **A fund's page (done 2026-12-13):** the card titled "Fund value", built with the Fund page redesign (see [built](#a-funds-page-built)).
4. **The workbook's readable view (done 2026-12-13):** `readable-view.ts` now writes "Portfolio value" as the row label and the column header. `previousReadableViews` lists every layout, at every saved date, with the old "Fund value" text as well, so a tab an earlier build wrote is still recognised as FolioDash's own and rebuilt, never preserved as a person's edit. `tab-ownership.test.ts` proves it with an unmarked tab that says "Fund value".

Other documents that name the card ([UI history](ui-history.md), [Astryx reference](astryx-reference.md), [onboarding acceptance](../operations/onboarding-acceptance.md), [importing history](../operations/importing-history.md), [CleanStack](../architecture/cleanstack.md)) change in step 2, with the screens they describe.

## One layout at every width

A wide Holdings table once left wide screens showing something other than variant D, so Holdings is one set of elements at every width.

- **Fund boxes in a grid.** Every fund is the box of variant D: a tinted top (nickname, full name and identifier; value over gain percent) and a lower row (Gain, Net invested, Share with its colour key, chevron). The boxes sit in `repeat(auto-fill, minmax(min(100%, 17.5rem), 1fr))`, so the card's own width decides the columns: one on a phone, two to four on wide screens. Padding and gaps are 12px (`--space-2-5`), the mockup's, and the identifier lines use the tight leading.
- **Deleted with the table:** the column sort headers, the Total row (the Portfolio value card above is the one place the total is shown), the Held/Closed group rows and the closed-funds fold (closed funds follow the held ones in the same grid), the per-fund `Sparkline` (Value of each fund is where each fund's line is read, so a 96 by 24 copy duplicated it and existed only on wide screens) and `holdingTrends`.
- **One sort.** The "Sort <field>" control is the only sort and shows at every width; its options are `SORT_CHOICES`.
- **One motion set.** A search, a re-sort and a change in the number of columns all move the same boxes: they glide together and the card eases to its new height. The column count changes once while the sidebar slides; the boxes and the card height ease through it in Chromium and WebKit instead of snapping (measured per painted frame at 1100, 1280 and 1440px).

## Wide screens fill what they are given

The rule for every card: a card sharing a row takes the row's height (equal heights keep the edges clean as content changes), and its content either flexes into the space or pins to an edge, never packed at the top with a void after it. A part whose columns follow the card's width never changes what it shows, only how many columns it uses; when a width change moves it, it glides (the one `createRowGlide`, now along both axes, and `useColumnCount` in `shared/motion`).

- **Portfolio value** (wide, beside Performance): the ledger takes the spare height and its rows share it, centred between their rules; the action stays at the foot. Below 70rem the card is its own height and nothing changes.
- **Value of each fund and Month on month gain** end together with every panel closed. Value of each fund is drawn to a set card height with its panels closed (`FUND_CHART_CARD_HEIGHT`, 750 pixels, a little above the monthly card's own height of 684 to 744 measured from 800 to 1920 wide), so its plot takes what the rest of the card leaves. The monthly card takes the row's height and gives the difference to its bars. Both cards stretch to the row, so a card whose plot has reached its cap keeps its background down to the row's end, with its content at the top. Opening a panel in either card grows the row for both, and closing it gives the height back exactly. A stacked phone layout is unchanged. Height the monthly card is given beyond its content is shared: its plot takes half of what lies above its natural height and the six fund rows grow equally by the rest. Value of each fund does the same with the key to its funds: the plot takes at least half of what lies above its natural height and the key's lines take the rest as space under each line, up to 1.15 times the key's own height (1.6 until 2026-12-25). The space is written explicitly (`--spread-pad`) so the parts always add up to the card's height, including while a plot glides. Value of each fund's plot has no shape cap when it matches a taller neighbour (maintainer's request, 2026-12-13), so it fills the card instead of leaving an empty band under its content; the Performance plot keeps its three-quarter cap. The monthly card reads Value of each fund's own need, its set height plus what its panels add (`data-match-height`), never its box, so a panel opening in one card does not make the other grow and shrink back. A panel opening in Value of each fund moves its plot on the same frame, and a panel's last margin stays inside it (`display: flow-root` on `.chart-table`) so the parts add up.
- **Value of each fund legend:** `repeat(auto-fill, minmax(max(6.5rem, 22%), 1fr))`, two columns on a phone and four on a wide card; each fund spans three rows of the legend's own (subgrid), so a wrapped name lines every column's figures up. The legend eases to its new height and the funds glide when the count changes.
- **Monthly returns:** from a card 50rem wide (a container query) a year's two halves sit side by side, one row of twelve cells as wide as a phone's six; narrower they stack as two rows of six. In a card at most 18rem wide inside (a phone of 320, or larger text) six cells are slimmer than their figures, so each half stands in two rows of three (2026-12-25). A year with one half keeps its own cell width.

## Checkpoints, built

Built 2026-12-13 from the mockups (`04 Checkpoints`), in `features/checkpoints/`:

- **Layout.** Two cards in a size container (`checkpoints`): one column on a phone, and from 62rem the form on the left and the list on the right, the kept lists of other workbooks under both. Date and Portfolio value sit side by side, the note and Save take the width, and Save is the screen's one blue action (the neutral tonal button until 2026-12-25), gray while nothing can be saved. On a page-wide single card the three fields and Save share a row.
- **List.** Short dates. On a phone the note stands under its date, and the value and Remove share the row beside them; under 18rem of list width Remove stands under the value. From 36rem the list is a table (Date, Note, Value, Remove) under its column names. The confirmation takes a line of its own, so opening it moves no figure. Withdraw is quiet secondary text.
- **About checkpoints.** The device note is the list card's one collapsible row, its text unchanged.
- **Not drawn in the mockups, kept as built before:** the enabled Save state, the empty list ("No checkpoints yet.") and the confirm step for Remove. A new checkpoint arrives with the reveal and a withdrawn row fades out while the list closes over it (both were already in the app). After a withdrawal the list card shows "Checkpoint withdrawn." with Undo, which records the same date, amount and note again as one ordinary save: once only, blocked like any save, and an unknown outcome is handled as any (nothing is resent). The notice stays until the next save or withdrawal. The confirmation step before Withdraw is kept. Drawn in no mockup, and seen only in the synthetic audit and the browser test, not on a screen.

## Add a statement, the journey (built 2026-12-13)

The owner's brief: the page that adds a statement was left out of the redesign; a statement that changed nothing but its values has no visible one-tap save, and typing amounts is not intuitive; the person should be asked only about what changed, and the whole journey thought through from start to end. The owner chose "no money moved" as the meaning of "without any changes", and two ways in: Import Excel and Enter values.

**Rules of the journey.**

- Ask only what the data cannot tell. The app knows the funds of the last statement, so it asks nothing about them except their new value (and that comes from the file when there is one).
- The common day is one decision: "Did you buy or sell any funds?" with "No" as the first and largest answer, in the card itself at every width (today it hides in a side rail that falls to the bottom on a phone, which is why it feels missing).
- Things the app can detect it asks about on their own, and only then: a fund that is new in this statement (how much was paid in), a fund missing from it (sold completely, and how much was received).
- One stepper, one title and one subtitle for both ways in; no second "Step 1 of 3" and no nested headings.
- A save is never repeated blindly; the unknown-outcome states stay as built (FD-021).

**Screens.**

| #   | Screen               | Shows                                                                                                                                                                        | Asks                                                                                            | Skipped when                                                 |
| --- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 1   | Add a statement      | Title, the last statement's date as the card's context line, the two ways in (Import Excel, Enter values), a quiet "Add earlier history" row when it is available            | The way in                                                                                      | Never                                                        |
| 2a  | Excel                | One button, "Choose Excel files", with its one line of help; then the read result: the date found, each fund with its value, anything that could not be read, in plain words | Confirm the date if it was not found; nothing else                                              | The date is in the file                                      |
| 2b  | Values               | A date (today unless changed) and one row per fund held, each with the last value in grey so a missing figure is visible                                                     | A value per fund (an unchanged fund still needs its figure: a statement is a day's value)       | Never                                                        |
| 3   | Bought and sold      | A summary of what the statement says (value, change since the last statement) and one question: "Did you buy or sell any funds since 15 Nov 2026?"                           | "No" goes to Check; "Yes, I bought or sold" opens a row per fund for what was paid and received | The first statement ever (it asks starting balances instead) |
| 3b  | New or missing funds | Only those funds, each with its own short question                                                                                                                           | The amount paid in, or whether and how it was sold                                              | No fund is new or missing                                    |
| 4   | Saved                | "Statement for 13 Dec 2026 saved and checked", the new value, then two actions: Add another, Back to Portfolio                                                               | Nothing                                                                                         | Never                                                        |

**What changes from today.** The three headings and the two step lines collapse into one title and one stepper (Values, Bought and sold, Check, Saved), the same for both ways in. The shortcut moves from the rail into the question. "Add earlier history" leaves the switch for a quiet row. The success notice offers the next step instead of telling the person to scroll.

**Decided by the owner (2026-12-13).** An unchanged fund may be left blank to mean "same value as the last statement". The page makes that visible so it is remembered: a dashed, quieter row, the last value in grey inside the field (not a 0, which would read as a zero value; this departs from the owner's first idea and is recorded here), and the state in words, "Unchanged" or "New value". A typed 0 stays a zero value. The money step says how many funds are kept at their last value and offers "Back to values". There is no "copy last statement" button, since a whole portfolio is almost never identical to the euro.

**Typing by hand asks about money first (owner, 2026-12-27).** This replaces rows 2b and 3 above for values typed by hand; a bank file keeps them. The form asked for values first and about money after, so a withdrawal could be entered while the fund kept its old value, which showed a gain that never was. The path is now Money, Values, Check, Saved, the same every time: whether money was added or taken out and in which funds, then what each fund is worth with that money beside it, then the whole result before the save. A fund stays empty for "the same value" only when no money moved in it, and the state in words became "No change since" with the last date. The dashed box went with the owner's new look; the quieter fill, the last value in gray and the words stay. No figure is compared with a limit: the earlier warning about a price that moved by 40% or more is gone.

**A share count changes only in a fund something happened in (owner, 2026-12-28, FD-042).** The path is now Funds, Values, Check, Saved. The first question is whether any fund was bought or sold, yes or no in a track; the funds are ticked under a yes. A ticked fund has a card that asks what happened (Bought, Sold, Sold all, or one of three rare things behind Other), then only for the figures that belong to it. Every other fund is one short row with its value: its shares are known, are shown, and cannot be typed over. "Add shares" is there only while no count is known. What one share cost on average is worked out and shown, with a way to correct it. A count that goes against the answer, such as fewer shares after a purchase, is questioned beside the field and again before saving, and never refused. The check says what changed in the words the person chose, and what stays the same. What is typed is kept on the device until it is saved.

**One file is checked before it is saved too (2026-12-29).** "No" used to save at once, so a bank file was the one way in that never showed what it did to the portfolio. Every way now ends on the same screen: "Is this right?", with the value before, what was paid and received, what the funds gained or lost, the new value and one line per fund. It costs one more press on a routine day. "No, go back" returns to the answers as they were left. The code is shared (`steps/statement-check.tsx`).

**Empty money fields mean nothing (owner, 2026-12-14).** A person is not made to type 0,00 to say nothing changed. What was paid or received, left empty, records 0,00, and the field says so under itself ("Left empty counts as 0,00."); something typed that cannot be read is still refused. Sale proceeds stay required, because an empty total for a fully sold fund would record a sale for nothing. What was put into a fund listed for the first time is required too (owner, 2026-12-27): empty used to record 0,00, which showed the whole value as gain. A typed 0 is still accepted. The bank file now asks for it in the words of the hand entry ("Money you have put in so far"), shows "Your gain so far" under it as it is typed, and ends with the same result, on the Check step. On a statement of up to four funds the "Ready to continue?" card is as tall as the cards beside it and rests its action at its foot; on a longer list it keeps its own height and stays in view. What follows the cards (the statement summary, problems, save status) runs under both columns.
