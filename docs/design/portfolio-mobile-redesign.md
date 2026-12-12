# Portfolio mobile redesign

Status: **Accepted by the owner as the design target, 2026-12-10, and built on the `portfolio-redesign` branch (all twelve steps of the implementation brief, by 2026-12-12).** Every decision below was taken on static mockups, not in the app. Checks on a device, with a screen reader, at 320 pixels and at 200% text are not recorded on this page.

This page records every decision taken while redesigning the mobile Portfolio screen across the design sessions of 2026-12-09 and 2026-12-10, so the implementation can apply all of them without rerunning the reviews. It lists what was decided, what was rejected (so it is not proposed again) and what is still open.

## How to use this page

- Implement **variant D**, the final mockup. Variant C is the same screen before the polish pass described under [Variant D polish](#variant-d-polish). Variants A and B were the owner's earlier drafts, kept only for reference.
- **The picture of the target** is in this repository, drawn from an invented history so it holds no real fund, amount, date or identifier:
  - [Variant D, the whole page](images/portfolio-variant-d.png), in its default state.
  - [Monthly change in gain with November selected](images/portfolio-variant-d-gain-november.png), the state with gaining and losing funds.

  Every figure in them is consistent: the funds add up to the Fund value, each gain is value minus net invested, and the bars, by-fund rows, monthly cells and year totals all come from the same month-by-month changes. Where a picture and this page disagree, this page wins. The pictures draw the monotone curve and the statement rings but not the line-end fades or any motion, which still apply.

- The pictures are drawn by `scripts/docs/mockups/portfolio-mockup.ts` from the invented history in `portfolio-mockup-data.ts`; `npm run docs:mockups` redraws them. [Mockup workflow](mockup-workflow.md) says how to do the same for another screen.
- The owner's working mockups, drawn over their own data, stay on their machine and never enter the repository. This page names no real fund, amount, date or identifier; examples use made-up values.
- [The implementation brief](portfolio-redesign-implementation.md) maps each card to today's code and sets the build order and the proof each step needs.
- FolioDash's own contracts stay authoritative: the [UI system](ui-system.md), [interaction coverage](interaction-coverage.md), the [motion layer](motion-layer.md), [polished by default](polished-by-default.md), [component sources](component-sources.md), privacy hiding and exact financial geometry. Where a decision here conflicts with one of them, it is listed under [Settled conflicts](#settled-conflicts) with the owner's ruling; any new one needs an owner decision and does not silently override them.
- Sizes quoted here are mockup pixels. The mockups are 1080 pixels wide, roughly 2.8 mockup pixels per point, so a 112-pixel button is about 40pt. Translate them onto the existing type, spacing and shape tokens rather than copying the numbers.
- [From the original screen to variant D](#from-the-original-screen-to-variant-d) lists every visible difference between the screen as shipped and variant D, so the implementation can check that each one is applied.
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
- **Figure pairs:** the euro amount is semibold and the stronger of the two. The percentage sits beside it, smaller and lighter. This applies to headlines, Holdings and By fund. The Fund value card's ledger is the exception: there the amount and the percentage are the same size and weight, in two aligned columns.
- **Charts share one month scale.** All three charts place the same quarterly labels (for example Oct, Jan, Apr, Jul, Oct with two-digit years) at the same x positions, with the same style and ticks. No other month label appears on any axis, including the selected or current month.
- **Charts share one axis style:**
  - Value labels on the right, right-aligned to the card margin.
  - Faint dotted guides and a baseline.
  - Quarterly ticks.
  - Round, evenly spaced steps. The axis never labels the latest or highest value (the original showed "56,1k" and "30,9k" at the top); the end dot and the figures above the chart carry it.
  - The hatched backdrop stays on both line charts; the owner said "leave the hatch". It covers the whole plot height; in the original it fell short.
- **Statement marks on line charts:** every value line has a ring on each recorded statement, as the [design studies](design-studies.md) decided: none when the history has more than 24 statements.
  - The ring is hollow, in the line's colour, with the card colour inside, so the line reads through it.
  - The newest statement keeps its larger solid end dot instead of a ring.
  - Net-invested lines (dashed or dotted) have no rings; they end in a dot only.
  - Variant D's polish pass had removed the rings. On 2026-12-10 the owner noticed the loss, and they were restored on both line charts.
- **Value-axis range by chart:**
  - Performance spans a rounded range around its data, not from zero.
  - Value of each fund starts at zero, because it compares funds of very different sizes.
  - Monthly change in gain is signed, with a solid zero line.
- **No "EUR" tags and no repeated dates.** The last-import date appears once, on the Fund value card.

## Colour

- **Blue is the app's accent** (the owner's ruling). It marks:
  - the selected range and its underline;
  - the selected granularity;
  - the Performance Fund value line, with its fill, end dot and legend key.
- **Navigation selection is neutral, not blue.** The section bar and the tab bar use a filled background with white text.
- **Gains and losses:** green means gain and red means loss, on both the amount and the percentage. The red matches the Fund value card's red. Sign and position must also carry the meaning, never colour alone.
- **Fund colours are a system, not a list** (owner direction 2026-12-10: keep blue, green and red reserved; scale without issues; look good). Each fund keeps one colour across the whole page and every screen: share bar, colour keys, lines, dotted lines and end dots.
  - **Reserved colours:** the accent blue, the gain green and the loss red are never a fund colour. Every fund colour keeps an OKLab distance of at least 0.08 from each of them.
  - **Five hue anchors**, in this order so neighbouring slots differ most: magenta, cyan, orange, purple, yellow. The first four are the colours the owner approved on the mockups.
  - **Three tiers derived by rule** from each anchor in OKLCH: base (the anchor), pale (lightness +0.12, chroma halved) and deep (lightness -0.14, chroma ×0.85). That gives 15 slots: the five base colours, then the five pale, then the five deep.
  - **Light theme:** the same hues at fixed lightness (base 0.56, pale 0.63, deep 0.45), chroma reduced to stay in gamut. Provisional until the light theme is designed.
  - **Contrast:** every slot keeps at least 3:1 against its card in both themes (non-text contrast).
  - **Slot order:** a fund's slot is its position in Holdings' default order, held funds first and closed funds after them. With more than 15 funds the slots repeat from 1, and "Highlight a line" tells funds apart.
  - **Tokens:** fund colours are their own tokens, separate from the chart series tokens, so the Performance line keeps the accent and Expenses categories are unaffected. Forced-colours mode keeps today's fallback.
  - [The palette, measured and drawn on both themes](images/portfolio-fund-palette.png).

  | Slot | Name         | Dark      | Light     |
  | ---- | ------------ | --------- | --------- |
  | 1    | Magenta      | `#e07bd6` | `#a74b9f` |
  | 2    | Cyan         | `#4ec9dc` | `#008393` |
  | 3    | Orange       | `#f5b24a` | `#9c6901` |
  | 4    | Purple       | `#a78bfa` | `#7a5fc3` |
  | 5    | Yellow       | `#e8d45e` | `#857501` |
  | 6    | Pale magenta | `#edb9e6` | `#b16eaa` |
  | 7    | Pale cyan    | `#b3e7f0` | `#4a96a3` |
  | 8    | Pale orange  | `#ffe3bd` | `#ac803f` |
  | 9    | Pale purple  | `#c9bef7` | `#8d7bc6` |
  | 10   | Pale yellow  | `#f2eab4` | `#978a3f` |
  | 11   | Deep magenta | `#aa58a2` | `#83297d` |
  | 12   | Deep cyan    | `#349aaa` | `#03616c` |
  | 13   | Deep orange  | `#bf8933` | `#734c02` |
  | 14   | Deep purple  | `#7c65be` | `#5c3e9f` |
  | 15   | Deep yellow  | `#b7a747` | `#625603` |

  The closest pairs are pale orange and pale yellow, and deep orange and deep yellow; they only meet in portfolios of ten funds or more.

  Rejected: blue for a fund (it clashed with the accent), mint for a fund (it clashed with gains), and turning the accent white to keep a blue fund.

- **Text colour:** three roles only:

  | Role      | Mock value | Used for                                 |
  | --------- | ---------- | ---------------------------------------- |
  | Primary   | white      | titles, figures, labels                  |
  | Secondary | `#b3b4b9`  | supporting text                          |
  | Muted     | `#8b8e96`  | meta, axis labels, chevrons, identifiers |

  Near-white in-between greys collapse into primary.

- **Surfaces:** these keep the original app's look. Use the existing surface tokens; the mock values are approximations of them.

  | Surface                   | Treatment                                                                | Mock value                   |
  | ------------------------- | ------------------------------------------------------------------------ | ---------------------------- |
  | Page                      | Darkest                                                                  | `#0e0e10`                    |
  | Header and tab bar panels | Their own panel colour, with a hairline border and rounded outer corners | `#16171b`                    |
  | Ordinary cards            | Card colour with a hairline border, large radius                         | `#1a1b1f`, border `#393a3e`  |
  | Fund value card           | A lighter surface step with no border, no sheen and no shade             | `#2b2c31`                    |
  | Holdings fund containers  | A hairline outline; only the top part is tinted                          | `#212226`, outline `#2c2d33` |

## Number formatting

- European format, with no space before the symbol: `12.345,67€`, `+1,59%`, `-1.234,56€`. The owner dislikes the gap and a symbol wrapping alone onto a new line, so there is no non-breaking space either.
- Every change carries a sign.
- Axis labels use the same format, in round, evenly spaced steps (for example 40k, 42k … 56k, or -1k, 0, +1k, +2k).
- **Dates:**
  - One short form everywhere, without a leading zero: "8 Dec 2026" (owner decision 2026-12-10). About this data uses it too ("since 1 Jul 2025"). It replaces "As of 8 December 2026", and the "08 Dec 2026" lines with their double space are removed from the charts.
  - Charts and cards carry no dates of their own; the last-import date appears once, on the Fund value card.

## Header

- **Layout:** one row, on every screen (owner decision 2026-12-10). On the left: the back button where the screen has one (the Fund and Months screens), then the title. On the right, in order: the Google sync status chip (only when the connection needs attention, as today), "Get the latest version" (only in the released app, as today), the theme switch and the hide-values button, flush to the edge and vertically centred on the title. The gap between buttons is 16 at mockup scale.
  - The mockup's first button, drawn as a circular arrow, is "Get the latest version", not sync.
  - Every button keeps a 48 by 48 CSS-pixel hit box, the touch-target contract in [web quality](../operations/web-quality.md).
  - The original put the title above the buttons, on two rows.
  - The title is larger than in the original, so it balances the buttons.
- **Panel:** the header keeps its own panel, with rounded bottom corners and a hairline border.
- **Buttons:** squircles, not circles, in the original style.
  - The theme button keeps its original look: a moon on the left and a selected "Auto" segment on the right, slimmer than before.
  - Buttons must not overpower the title.
- **Rejected:** Add statement in the header, a "+"-only button, a plain theme icon without "Auto", and three identical buttons.

## Fund value card

The card's name is "Fund value"; it replaces "Portfolio value" everywhere. One name per concept.

1. **Title line:** "Fund value · <latest statement date> · <n> funds". The title matches the other card titles in size and weight; the date and fund count are muted.
2. **Hero value:** the largest element on the page.
3. **Net invested:** small and quiet, directly under the hero and vertically close to it.
4. **Total gain row:** amount and percentage, the strongest row in the ledger.
5. **Strong divider.**
6. **"Month so far":** the change since the last close. The same words head the Monthly change in gain card (owner decision 2026-12-10).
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

## Section bar

- One centred row of chips between the Fund value card and Performance: **Performance, Holdings, Trends**.
- **Selection:** neutral, with a filled chip and white text. Unselected chips are outlined and grey.
- **Behaviour:** in the app the bar stays pinned under the header, its highlight follows the section on screen, and "Trends" scrolls to Value of each fund.
- **Tap targets:** the visible chip is about 32pt tall, with a 48 by 48 CSS-pixel hit box, as the touch-target contract in [web quality](../operations/web-quality.md) requires.
- **Every screen:** the section bar replaces the page navigation shared with Expenses and Your data, so those screens get it too (owner decision 2026-12-10).
- Month by month and Checkpoints are not in the bar; they live in About this data.
- **Fund colours in step 6 (2026-12-10):** the 15 `--fund-N` tokens and the slot rule were built first (`fund-colours.ts`). Step 6 puts them to use: a series that is one fund carries `fundSlot` and the class `fund-N`, so the Value of each fund lines, their dotted net invested companions and their keys take the fund's colour from Holdings' default order, the same on every card. The Allocation donut keeps stepping down from the accent until step 7 removes it, and the Fund page's own chart keeps the accent line, since it shows one fund.
- **Defaults taken when it was built (2026-12-10):** the highlight follows the section crossing the middle of the screen, and a tapped chip stays selected while the page glides to its section. On a phone the header scrolls away, so the bar pins at the top as a flush band with a hairline under it while pinned. On wider screens the header floats and stays, so the bar pins under it as a glass capsule around the chips. The chip labels are the section titles shortened to one word.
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
- **Chart:**
  - The Fund value line is blue, with a soft blue fill below it.
  - Net invested is a grey dashed step line ending in a grey dot.
  - The Fund value line has statement rings and a solid end dot (see [the shared rules](#rules-shared-by-every-card)).
- **What changed from the original:**
  - The legend's "Portfolio value" became "Fund value".
  - The range control changed from a grey segmented bar with a boxed "All" to plain text tabs.
  - Granularity changed from "Daily / Weekly / Monthly" in a segmented pill on its own row to the D W M dot slider on the range row.
- **Removed:**
  - The "Days between statements" choice (Filled or Recorded), shown in the original as a "Statement" row, from the card face. It moves into "Chart tools and values" (see [Settled conflicts](#settled-conflicts)).
  - The summary sentence under the chart ("<month>: n statements, lowest …, highest …, close …").
  - The "Statement" caption.
  - The "EUR" tag and the date.
- **Defaults taken when it was built (2026-12-10):**
  - The figures show only the lines' values. Checkpoint values are read in the tooltip and the values table, so no empty slot is held for them.
  - Fund value is drawn at the title size (22) and semibold; Net invested at the lead size (18) and regular, in the text colour.
  - Each dot of the D W M step is a 48 by 48 tab, named in full (Daily, Weekly, Monthly) for assistive technology. Below 40rem the six range tabs (seven with 3Y) and the three dots do not fit on one row at 48px wide, so they share the row and shrink together, never wrapping: about 35px each at 390, 34 at 375 and 25 at 320, every target keeping its 48px height and a 24px floor. The owner decided this on 2026-12-10 ("absolutely no wrap"); the exception is recorded in [web quality](../operations/web-quality.md).
  - The line choice sits under the key inside "Chart tools and values", labelled "Days between statements".
  - The value axis rounds a small buffer around the data outward to the next round step (5k steps on the typical demo), and month labels fall on January, April, July and October over histories longer than eight months, on January alone past three years, and on every month below eight.
  - The same header, figures and axis apply to the Fund page's chart and Value of each fund, because the line chart is shared.
  - The lines behind a chart are soft, never flat (owner feedback the same day): the hatch keeps its fade toward the top and bottom and is softened toward the left and right as well, and the dotted guides fade in from the plot's left edge. An even hatch over the full height was tried while building and reverted.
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
    - On the right: the value (semibold, white) with its gain percentage beneath (gain divided by net invested), right-aligned with padding equal to the left.
    - The nickname and the value are the only semibold text in the fund.
  - **Lower part, unfilled:** three columns, **Gain**, **Net invested** and **Share**, with small dim labels and regular values. Gain is green or red.
    - Share has a small square colour key in the fund's colour. Square, not round, so it does not read as a status light.
    - The chevron sits at the right end of this row, centred on it.
- **Bottom:** the same gap as between funds, a divider, then "Recent fund history" as the collapsible row.
- **Wording:** "closed" (rejected: "sold", "left", "ever held"). "Share", not "Share of portfolio".
- **Built in step 7 (2026-12-10), with the defaults taken:**
  - The fund box is the decided layout at every width (changed 2026-12-12, see "One layout at every width" below; step 7 first kept a wide table beside it). The header is the title alone, then "<n> held · <n> closed", with the share bar at every width. The Allocation card, its ring and legend are deleted everywhere.
  - The sort is a light text control ("Sort Value" with a small chevron, "Sort Default" before a choice) over an invisible native picker, so a tap opens the system's own list, at every width.
  - The share bar is one flex segment per held fund, in Holdings' default order and each fund's colour, 8px high with 2px gaps. It is hidden from assistive technology: every fund's Share figure carries the same number.
  - The full name line shows only when it differs from the nickname, so a fund whose name was kept as the bank wrote it shows its identifier alone under it. The identifier and the full name are both the muted text colour: a dimmer third step would fall under the 4.5:1 text contrast.
  - The search field (from seven funds) stays between the share bar and the first fund, as the brief says; the old explanatory sentence under the title is gone, with the "<n> held" chip.
  - A closed fund keeps a container: its value, an empty gain percentage and a dash for Share with no key.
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
- **Where they come from (owner decision 2026-12-10):** derived from the full fund name by default, and the user can rename one. The user's name is stored in a new optional field; when it is empty the derived name is shown.
  - Identity stays the ISIN (FIN-1): a nickname is display text only, never a key, and two funds may share one.
  - The new stored field changes the data model, so it needs its own decision record, a schema and migration plan, and the documented recovery path before it is built. Until then, ship the derived name only.
  - **The derivation rule, proposed and built as a default (2026-12-10; the owner can change it):** a name the user chose at import (the shown name differs from the bank's full name) is kept as written. Otherwise the nickname comes from the full name by dropping what is in brackets, the share-class and legal words (UCITS, ETF, ETC, ETN, SICAV, PLC, Acc, Accumulating, Dist, Distributing, Capitalisation, Hedged), the currency codes (USD, EUR, GBP, CHF) and "Class X", then keeping the first three words. A single capital letter at the end (a share class) goes only from a name of more than three words, so "Demo Fund A" and "Demo Fund B" stay apart. A name with nothing left keeps its full name. Examples:

    | Full name                                     | Nickname                |
    | --------------------------------------------- | ----------------------- |
    | Vanguard FTSE All-World UCITS ETF USD Acc     | Vanguard FTSE All-World |
    | Demo Global Equity Fund, Class R Accumulating | Demo Global Equity      |
    | iShares Core MSCI World UCITS ETF (Acc)       | iShares Core MSCI       |
    | Example Short Duration Bond Fund EUR Hedged D | Example Short Duration  |
    | Demo Euro Bonds                               | Demo Euro Bonds         |

    The rule keeps the provider's name and can drop the more telling word ("MSCI World" loses "World"). A list of provider names to drop would fix that, but it is a list to keep up to date, so it is not built.

  - **Built in step 6:** the rule is `deriveNickname` in `src/core/portfolio/fund-names.ts`, used by `fundNames` for the short name every screen shows. The stored, user-edited field is not built.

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
  - Each fund line has statement rings and a solid end dot in its colour; the dotted net-invested lines have neither.
- **Collapsible text:** "Dotted line: net invested. A gap in a line means the fund was not held that month."
- **Inspection:** the legend figures always show the latest statement, like the Performance figures; reading a point shows it in the chart's own values card, as today.
- **"Highlight a line" holds** the legend buttons that highlight one fund, as the [UI system](ui-system.md) describes, and the collapsible text below. The two-by-two legend on the card face is not interactive.
- **Rejected:** a three-line caption explaining solid and dotted lines, keys beside names instead of values, and renaming "Net invested" to "Invested".
- **Built in step 8 (2026-12-10):**
  - The legend is `fund-legend.tsx`, drawn in place of the chart's readout through the chart's `figures` slot. It lists held funds only, in Holdings' default order and each fund's colour; a closed fund has no value or net-invested figure to put in a legend, and its line is still in the chart and in Highlight a line. The figures are the latest statement's and are masked with the amounts when privacy hides them.
  - The axis uses a new `zeroFloor` option on the line chart: it starts at 0, and a value below zero (a fund sold for more than was put into it has a negative net invested) is drawn on the baseline while its exact figure stays in the values card and the table. Charts that fit their data tightly, Performance among them, are unchanged.
  - The old subtitle ("Solid line: a fund's value...") is gone from the card face; its text is now the note inside Highlight a line.

## Monthly change in gain

- **Header figures:**
  - A grey label: "Month so far" by default (the same words as the Fund value card), or the selected month's name (for example "November 2026").
  - The total for that month, large, with its percentage beside it, smaller. It is green for a gain and red for a loss.
  - It is the only large figure in the card.
- **By fund (formerly the What moved card):**
  - A small "By fund" label, then one row per fund: the white nickname on the left, and the change on the right (euros semibold, percentage lighter, green or red). The rows have no chevrons and no dividers.
  - **Tapping a row opens that fund** (owner decision 2026-12-10), as the What moved rows did. There is still no chevron: the row shows it is tappable through its hover, focus and press feedback under [interaction coverage](interaction-coverage.md), and its accessible name says it opens the fund.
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
  - The owner called the centres "sleek".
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

### Step 9 as built, 2026-12-10

- **Model.** `features/overview/model/month-change.ts` is pure: for a month it returns the label ("Month so far" for the latest month while it has no closing statement, otherwise the month and year), the total and percentage, and the By fund rows from `OverviewMonth.funds`. The rows are ordered by absolute size, the first five are named, the rest are summed into one "n others" row that opens nothing, and the rows are returned only when they add up to the month's total exactly, otherwise none, so a breakdown is never invented. Bar lengths are the share of the largest move, with a minimum stub of 6%.
- **Card.** `monthly-change-card.tsx` owns the chosen month; `month-change-rows.tsx` draws the header, the rows and the diverging bars. A row is a link to `#fund/ISIN` with the accessible name "<nickname>, open fund"; the sum row is plain text. There is no chevron and no divider; hover shows a surface, press scales by `--motion-press`, and a ring marks keyboard focus (`state-content.css`).
- **Bars.** `MonthlyBars` gained `figures` (replaces its own readout), `onChoose`, `pendingKey`, `note` and `formatAxisValue`. A tap on a bar chooses its month, a tap on the chosen bar again lets go, and Escape inside the chart lets go as before. The unfinished month sits after a dashed divider and an extra gap and has no axis label. A signed value axis (round steps, solid zero line, faint guides) is on the right and masks its numbers when amounts are hidden.
- **Layout consequence.** The rail beside Holdings now holds About this data alone, so at intermediate widths it spans the dashboard instead of leaving half a row empty. The "Trends and comparisons" heading and subtitle are gone and the Trends section-bar button now focuses the card's title.
- **Checked:** the model tests, the Portfolio journey (card, rows adding up, a tap on a bar and a second tap), the layout audit at each width, and the usual gate. **Not checked:** the card on a physical phone, and keyboard arrow stepping through months against the new selection in a screen reader.

## Monthly returns

- **Layout:** no sideways scrolling.
  - Year blocks run newest first. Each year has a white heading with its total on the right in green or red: "Year to date" for the current year, and "<first month with a return> to Dec" for a partial first year (the first statement's month has no return, so in a history starting in July it reads "Aug to Dec").
  - Year totals are compounded from the months, never summed. They include the unfinished month, as Year to date does today, and come from the canonical calculation in core (see the [implementation brief](portfolio-redesign-implementation.md)).
- **Cells:** each month is a cell with its name on top and its return below. Two rows of six cells (January to June, July to December) keep fixed calendar positions.
  - A half-year with no data is left out. Inside a shown half-year, a month with no return (before the first statement, or with no close before it) is a dimmed cell with its name and a dash.
  - A year with no return is left out. The card shows as soon as one month has a return.
  - The unfinished month has a dashed outline and reads "<Mon> so far".
- **Colour:** green and red in four steps each, with thresholds at 0,5%, 1,5% and 3%.
- **Colour key:** under the grid. Its eight swatches run losses on the left and gains on the right, with a wider gap at zero, labelled -3%, -1,5%, -0,5%, 0, +0,5%, +1,5%, +3%. It uses the same layout as the by-fund bars.
- **Collapsible text:** "How it's measured", holding: "Each month is measured from the previous month's close. When money was paid in or taken out during a month, its percentage is an estimate."
- **Rejected:**
  - The sideways-scrolling table.
  - The caption "A darker cell is a larger move", which was wrong: stronger colour is the larger move.
  - Open captions under the grid.

### Step 10 as built, 2026-12-10

- **Model.** `model/returns-grid.ts` is pure: `returnsYears` lays the month-on-month changes out as year blocks, newest first, from the month each statement reports, with fixed calendar positions (January to June, July to December). Each year's total is core's `computeYearTotals` (`OverviewModel.yearTotals`), never summed or compounded from the cells, so the current year's total is exactly Year to date. A half-year with no return and a year with no return are left out. `returnBand` colours a move in four steps from its size alone, at 0,5%, 1,5% and 3%.
- **Card.** `returns-card.tsx`: a heading with the total on the right ("Year to date", "<Mon> to Dec" for a first year that began part-way, otherwise the year), two rows of six self-labelled cells, a dimmed dash cell for a month with no return (with a hidden "no return" for assistive technology), a dashed outline and "<Mon> so far" for the unfinished month, the eight-swatch key with a wider gap at zero, and "How it's measured" in a collapsible row. The sideways-scrolling table, its subtitle and the "Cash timing" footnote are gone.
- **Rule change:** the card now shows as soon as one month has a return, not from two calendar years of history; the audits say so.
- **Checked:** model tests, the signals and holdings journeys, the usual gate. **Not checked:** a physical phone, and the contrast of the strongest band against the text in both themes beyond the accessibility audit.

## About this data

- **Position:** at the bottom of the page, as reference material.
- **Content:** the title, then the context line "<n> statements since <first date> · <n> funds ever held". Then three rows:
  - **Month by month**, with a right chevron.
  - **Checkpoints**, with a right chevron.
  - **What the numbers mean**, with a down chevron, last.
- **Rejected:** three full-width fact rows, and a three-column statistics strip.

### Step 11 as built, 2026-12-11

- **Card.** `about-data-card.tsx` is the last card on the page, full width. Its context line reads "<n> statements since 15 Jan 2023 · <n> funds ever held" (one statement and one fund in the singular, the date in the one brief form from `formatDateBrief`). Month by month and Checkpoints are rows with a right chevron; What the numbers mean is last, opens in place and holds the plain meanings, the exact definitions and the note about month closes, with its chevron on the right pointing down and turning up when open.
- **Removed:** the free-standing "What the numbers mean" footer and the rail beside Holdings, which held only this card. Holdings now spans the dashboard's width at every size, so there is no half-row to fill and the intermediate-width rail rules are gone.
- **Checked:** the Portfolio journey (last card, context line, rows, the details opening), the layout audit at each width, and the usual gate. **Not checked:** a physical phone.

### Step 12 as built, 2026-12-11

The sweep measured every Portfolio card against "Rules shared by every card" in the rendered page and fixed what differed:

- **One collapsible row.** Chart tools and values (both bar and line charts), Highlight a line, Recent fund history, How it's measured and What the numbers mean now share one rule (`state-controls.css`): a divider above, the label on the card's left text edge, a down chevron on the right edge that turns up when open. Before, five of the six had a left chevron and none had a divider.
- **No open captions, no stale subtitles.** Recent fund history lost its description ("Value and net invested for up to three recent statements"), which the decisions cut. The "<n> of <n> funds. Filters holdings and recent fund history" line under the Holdings search is now visually hidden but still announced as a status.
- **One month scale.** The monthly bars label the same months as the line charts, by one shared rule (`monthScaleStep`): January only past three years, January, April, July and October past eight months, every month below that. The month in progress has no label. Each bar now carries its reporting month serial for this.
- **Figure pairs.** In Holdings and By fund the percentage is now smaller and lighter than the euro amount beside it; the Fund value ledger keeps its documented exception.
- **Already compliant, measured:** nothing heavier than 600 anywhere on the page, no "EUR" tag, one left text edge for every card title, no other removed subtitle left.
- **Not swept here:** type sizes mapped to the nine mockup sizes, and the radius and hairline pass of variant D, were not re-derived; they were applied card by card in steps 2 to 11.

## Tab bar

Unchanged from the original: **Portfolio, Expenses, Activity, Import, Your data**, with icons above labels and the active item on a filled, neutral background. The page ends 40 pixels above it.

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
- **Line charts:** the pass removed the statement rings and kept only end dots. The owner reversed that on 2026-12-10; the rings are back.
- **Direction:**
  - Character: exact, calm, discreet.
  - Signature: the dotted net-invested line, the baseline every value is read against. It is used only for net invested.
- **Left alone:** the hatch, the fund colours, the heatmap, green and red, and the card order.

## Parts of today's screen the mockups did not show

The code has two parts that never appeared in the owner's screenshot. The owner ruled on both on 2026-12-10.

- **The Changes card is removed.** It showed Past month, Year to date and Year on year, each in euros and percent with a small trail. Past month is the Fund value card's "Month so far"; Year to date is now the Monthly returns year total (a percentage only). Year on year is no longer shown on Portfolio. Its calculations in core stay, untouched.
- **The Needs attention notice goes first, under the header and above the Fund value card**, and only when there is something to act on. It follows the shared card rules.

## Settled conflicts

These decisions touched earlier owner decisions or contracts. The owner ruled on each on 2026-12-10.

- **The "Days between statements" choice (Filled or Recorded) moves into "Chart tools and values".** The card face no longer shows it. The choice from the [chart history journey](chart-history-journey.md) (owner direction 2026-12-06) stays available inside the collapsible row, so nothing it decided is lost. The filled line stays the default, as the 2026-12-06 direction and CleanStack UXC-7 set (owner confirmation 2026-12-10); Recorded is chosen inside the row.
- **Line charts use the decided monotone curve**, with the line-end fades and entrance from the [design studies](design-studies.md). The repository pictures draw the curve; the earlier mockups drew straight segments only because they were drawn by hand.
- **Statement rings stay** on every value line, as in the design studies; variant D's polish pass had removed them (see [Rules shared by every card](#rules-shared-by-every-card)).
- **Header buttons keep their drawn size (about 40pt) with a 48 by 48 CSS-pixel hit box**, as for the section chips; the touch-target contract in [web quality](../operations/web-quality.md) sets 48, not 44.
- **No full pills.** The [UI system](ui-system.md) says buttons, chips and segmented controls are pills; variant D, which the owner accepted, uses one control radius with nested radii instead. Amend the UI system's shape rule in the same change that applies it.
- **Shared components change on every screen** (owner decision 2026-12-10): the header, the section bar, the range tabs and the line chart look the same wherever they are used. Each screen that uses one is checked in the same step.
- **The other charts follow the Performance range** (owner decision 2026-12-10), as they do today: Performance, Monthly change in gain and Value of each fund share one time scale for the chosen range and point step. Time labels are quarterly for 1Y, 3Y and All, monthly for 3M, 6M and YTD, and weekly for 1M. The quarterly ticks in the pictures are the All range.

## Defaults set for the build

The dry run of these documents on 2026-12-10 found behaviour nobody had decided. These defaults follow the existing contracts and today's code; the owner may change any of them.

- **Dates in chart inspection** (the date pill and the values table) keep the padded day ("01 Nov 2026"), so dates stay aligned while a chart is scrubbed. Every other date uses the short form.
- **Fund value card states:**
  - When the latest statement closes its month, the ledger shows one month row named after that month (for example "November"), with no "Last month" row.
  - When the month before has no close, the "Month so far" row reads "No close for <Month>" in the secondary colour, as today's card does.
  - With a single statement, the month rows are left out.
- **Closed funds** sit after held funds in Holdings, in the same container, with secondary-colour figures. Their lines end where they closed.
- **Narrow screens (below 375 pixels):** the range tabs keep their scoped 40-pixel exception in the web quality contract, and the D W M slider moves to its own row under the tabs when the row does not fit. Provisional until narrow screens are designed.
- **Header on phones (set while building step 2, 2026-12-10):**
  - The buttons are drawn 40 by 40 with 8 between them, so their 48 by 48 hit boxes meet and never overlap. The theme switch is 40 tall and keeps two 48-wide halves.
  - The title uses the title size (22). A title longer than ten characters ("Work expenses", "Update your portfolio", a fund's name) takes up to two lines at the lead size (18), or the body size (16) beside a back button, then an ellipsis. The bar is 56 tall on every screen.
  - The sync status chip does not fit beside the title at 375, so while it shows it takes its own row under the title, with its short word on one line. The bar is one row again when the status clears.
  - Below 336 pixels the buttons take a second row at the right edge. Provisional until narrow screens are designed.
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
- **Performance control row on phones: decided 2026-12-10.** One row at every width, never wrapped, as in the picture. Targets shrink in width only, to a 24px floor, with the full 48px height (web quality records the exception). The wrap built first was rejected by the owner.
- **Nicknames:** the derivation rule and the decision record for the stored field (see [Nicknames](#nicknames)).
- **Long histories:**
  - Monthly change in gain with many years of data. Proposed, not answered:
    - A compressed timeline: the latest 12 months at full width, older months thinner and closer, with year markers and a cue where the compression starts.
    - Grouping into quarters when bars get too thin.
  - The owner noted that bar width carries no value, so thinner older bars are a legitimate way to scale.
- **Many funds:** the share bar gets slivers; the colour system covers 15 funds before repeating.
- **Month rollover:** what the gain card's header and rows show on the first days of a new month (the Fund value card's states are set under [Defaults set for the build](#defaults-set-for-the-build)).
- **Other:**
  - Monthly change in gain and Monthly returns overlap (euros and percentages by month). They are kept separate for now.
  - An "as of" date next to the Performance figures was suggested and not answered.
- **Not yet designed:**
  - States: values hidden, loading, empty, failed sync, pressed, and expanded rows.
  - Light theme.
  - Narrow screens and 200% text.
  - Motion for the new parts: the share bar, the diverging bars, the year blocks and the collapsible rows.

## From the original screen to variant D

Every visible difference between the screen as shipped on 2026-12-09 and variant D, top to bottom. Use it as a checklist during implementation. Each row's reasoning is in its section above.

| Area                          | Original                                                                                                                                                                                                                              | Variant D                                                                                                                                                                                         |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page order                    | Header, summary card, Performance, Jump to, Holdings, Allocation, What moved, About this data, "Trends and comparisons" heading, Monthly change in gain, Value of each fund, Monthly returns, "What the numbers mean" footer, tab bar | Header, Fund value, section bar, Performance, Holdings, Value of each fund, Monthly change in gain, Monthly returns, About this data, tab bar                                                     |
| Header                        | Title on its own row above three round buttons                                                                                                                                                                                        | One row: larger title on the left, three squircle buttons on the right                                                                                                                            |
| Summary card name             | None; the hero was labelled "Total fund value excluding account cash"                                                                                                                                                                 | "Fund value · <date> · <n> funds"                                                                                                                                                                 |
| Summary card date             | "As of <long date>" beside an Add statement pill at the top                                                                                                                                                                           | Short date on the title line; Add statement is a full-width button at the bottom                                                                                                                  |
| Summary card order            | Value, this month, last month, Total gain, then Net invested and Funds held side by side                                                                                                                                              | Value, Net invested, Total gain, divider, Month so far, Last month, Add statement                                                                                                                 |
| Month rows                    | Figures above their labels, with dates in the labels; last month's loss in white                                                                                                                                                      | Labels on the left, amounts and percentages in two aligned columns, no dates; losses red                                                                                                          |
| Summary card surface          | Lighter card with a radial sheen                                                                                                                                                                                                      | The same lighter surface, with no sheen                                                                                                                                                           |
| Navigation                    | A "Jump to" card after Performance with five wrapping chips, including Month by month and Checkpoints                                                                                                                                 | A centred, pinned section bar with three chips before Performance; Month by month and Checkpoints moved into About this data                                                                      |
| Performance header            | "Performance EUR"                                                                                                                                                                                                                     | "Performance"                                                                                                                                                                                     |
| Performance controls          | Segmented range bar; a date beside a Daily/Weekly/Monthly pill; a "Statement" row with a Filled/Recorded toggle                                                                                                                       | Text range tabs and the D W M dot slider on one row; no date and no toggle                                                                                                                        |
| Performance legend            | "Portfolio value" and Net invested, with a divider below                                                                                                                                                                              | "Fund value" (primary) and Net invested (secondary), with no divider                                                                                                                              |
| Performance summary           | A sentence with the month's statement count, lowest, highest and close                                                                                                                                                                | Removed                                                                                                                                                                                           |
| Performance axes              | Top label was the exact latest value; one month label                                                                                                                                                                                 | Round, even steps; five quarterly labels shared with every chart                                                                                                                                  |
| Chart markers                 | A dot or ring on every statement                                                                                                                                                                                                      | A hollow ring on every statement of a value line and a solid end dot; none on net-invested lines                                                                                                  |
| Disclosure rows               | A right chevron before the label, no divider; captions open below                                                                                                                                                                     | A divider, the label at the left edge and a down chevron at the right; captions hidden inside                                                                                                     |
| Holdings header               | Title with a "4 held" pill, a three-line description, then a boxed "Sort holdings" field                                                                                                                                              | Title, then "<n> held · <n> closed" with a light "Sort <field>" control on the same line, then the share bar                                                                                      |
| Holdings funds                | The full name in bold over two lines, an identifier, and value and change on the right; Gain and Net invested side by side, with Share of portfolio below; dividers between funds                                                     | A container per fund: nickname, small full name and identifier, value and change in a tinted top part; Gain, Net invested and Share in one row below, with the chevron; no dividers between funds |
| Holdings footer               | "Recent fund history" with a description under it                                                                                                                                                                                     | "Recent fund history" collapsible row, with no description                                                                                                                                        |
| Allocation                    | Its own card: a blue-shaded donut with the fund count in the centre and a dotted list                                                                                                                                                 | Removed; a share bar in Holdings and a colour key beside each Share                                                                                                                               |
| What moved                    | Its own card with a subtitle, full names and chevrons                                                                                                                                                                                 | "By fund" rows inside Monthly change in gain, with diverging bars and no chevrons                                                                                                                 |
| About this data               | Subtitle, three fact rows (statements, first statement, funds ever held), Month by month                                                                                                                                              | One context line, then Month by month, Checkpoints and What the numbers mean                                                                                                                      |
| "Trends and comparisons"      | A heading and subtitle between cards                                                                                                                                                                                                  | Removed                                                                                                                                                                                           |
| Monthly change in gain header | A subtitle and hint, the date, "Statement", "Change in gain", then the figure                                                                                                                                                         | "Month so far" or the selected month, then the total and percentage                                                                                                                               |
| Monthly change in gain chart  | Full-colour bars, no value axis, irregular month labels                                                                                                                                                                               | Dimmed bars with the selected one bright, a signed value axis, the shared labels, and a divider before the current month                                                                          |
| Value of each fund            | "EUR", a three-sentence explanation, the date, "Statement", and a legend of key, full name and value                                                                                                                                  | A two-by-two legend: nickname, dotted key with net invested, solid key with value; the axis from zero                                                                                             |
| Monthly returns               | Explanation above a table with a Year column and month columns, oldest year first, scrolling sideways                                                                                                                                 | Year blocks newest first with year totals, self-labelled month cells in two rows of six, a colour key, and "How it's measured"                                                                    |
| What the numbers mean         | A footer on full-width dividers                                                                                                                                                                                                       | The last row of About this data                                                                                                                                                                   |
| Fund colours                  | Blue, mint, orange and purple in the charts; the donut in shades of blue                                                                                                                                                              | Magenta, cyan, orange and purple everywhere                                                                                                                                                       |
| Numbers                       | A space before € and % (`12.345,67 €`, `+1,59 %`)                                                                                                                                                                                     | No space (`12.345,67€`, `+1,59%`)                                                                                                                                                                 |
| Tab bar                       | Five items with Portfolio active                                                                                                                                                                                                      | Unchanged                                                                                                                                                                                         |

## One layout at every width (2026-12-12)

The wide Holdings table was a default taken in step 7, not an owner decision, and it left wide screens showing something other than variant D. Holdings is now one set of elements at every width.

- **Fund boxes in a grid.** Every fund is the box of variant D: a tinted top (nickname, full name and identifier; value over gain percent) and a lower row (Gain, Net invested, Share with its colour key, chevron). The boxes sit in `repeat(auto-fill, minmax(min(100%, 17.5rem), 1fr))`, so the card's own width decides the columns: one on a phone, two to four on wide screens. Padding and gaps are 12px (`--space-2-5`), the mockup's, and the identifier lines use the tight leading.
- **Deleted with the table:** the column sort headers, the Total row (the Fund value card above is the one place the total is shown), the Held/Closed group rows and the closed-funds fold (closed funds follow the held ones in the same grid), the per-fund `Sparkline` (Value of each fund is where each fund's line is read, so a 96 by 24 copy duplicated it and existed only on wide screens) and `holdingTrends`.
- **One sort.** The "Sort <field>" control is the only sort and shows at every width; its options are `SORT_CHOICES`.
- **One motion set.** A search, a re-sort and a change in the number of columns all move the same boxes: they glide together and the card eases to its new height. The column count changes once while the sidebar slides; the boxes and the card height ease through it in Chromium and WebKit instead of snapping (measured per painted frame at 1100, 1280 and 1440px).

## Wide screens fill what they are given (2026-12-12)

The rule for every card: a card sharing a row takes the row's height (equal heights keep the edges clean as content changes), and its content either flexes into the space or pins to an edge, never packed at the top with a void after it. A part whose columns follow the card's width never changes what it shows, only how many columns it uses; when a width change moves it, it glides (the one `createRowGlide`, now along both axes, and `useColumnCount` in `shared/motion`).

- **Fund value** (wide, beside Performance): the ledger takes the spare height and its rows share it, centred between their rules; the action stays at the foot. Below 70rem the card is its own height and nothing changes.
- **Value of each fund legend:** `repeat(auto-fill, minmax(max(6.5rem, 22%), 1fr))`, two columns on a phone and four on a wide card; each fund spans three rows of the legend's own (subgrid), so a wrapped name lines every column's figures up. The legend eases to its new height and the funds glide when the count changes.
- **Monthly returns:** from a card 50rem wide (a container query) a year's two halves sit side by side, one row of twelve cells as wide as a phone's six; narrower they stack as two rows of six. A year with one half keeps its own cell width.
