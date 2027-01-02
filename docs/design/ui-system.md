# UI system

Status: **Approved by the owner on 2026-12-30.**

The rules of the interface: only what holds today, with no history. When a rule changes, change it here in the same commit and do not add a dated note; the reason goes in the [UI history](ui-history.md). Each rule has a number, so it can be named in a chat or in the code.

- **Checked** means a command refuses the mistake.
- **By eye** means nothing catches it yet.

Four pages stay the home of their own subject, and this one only points to them:

- **Parts:** [Shared components](components.md), with every shared part and Length Stages in full
- **Movement:** [Motion layer](motion-layer.md)
- **Exact values:** `src/interfaces/web/shared/tokens.css`
- **Why, and how a part was built:** [UI history](ui-history.md)

## 1. Before drawing anything

- **UI-1. Use what exists.** Look in the catalogue first. Extend a part that almost fits; never write a second one. _Checked for buttons, cards, fields, plurals and more (`verify:shared`); otherwise by eye._
- **UI-2. A screen has no look of its own.** It picks parts, orders them and fills in words and figures. _By eye._
- **UI-3. Take a named value, never a number of your own,** for size, space, corner, color, depth and time. _Checked for color and time (`verify:style`); by eye for the rest._

## 2. Text

| Role    | Size       | For                                          |
| ------- | ---------- | -------------------------------------------- |
| Caption | 12px       | Chips, units, table headings, a field's hint |
| Small   | 14px       | Labels, notes, secondary rows                |
| Body    | 16px       | Reading text, main buttons                   |
| Lead    | 18px       | Card and section titles                      |
| Title   | 22px       | Secondary figures, larger headings           |
| Figure  | 28px       | A key figure inside a card                   |
| Display | 32 to 44px | The one headline figure of a screen          |

- **UI-4. Pick a role, never a size.** _By eye._
- **UI-5. Two weights only:** 400 and 600. _By eye._
- **UI-6. Three line heights:** 1.2 for figures, 1.3 for a title that can wrap, 1.5 for text. _By eye._
- **UI-7. Sentence case everywhere.** A label quoted inside a sentence is lower case. _By eye._
- **UI-8. A paragraph is at most 65 characters wide.** _By eye._

## 3. Space and shape

- **UI-9. Space comes from one scale:** 4, 8, 12, 16, 24 and 40px. Cards stand 16px apart. _By eye._
- **UI-10. Corners say what a thing is:** 16px for a card or bar, 12px for a control or row, 8px for a part inside a control. Only dots, thin bars and round number marks are fully round. A button is never a pill. _By eye._
- **UI-11. One edge per card.** Text starts on the title's line, and figures end on the card's right edge. A table or hover fill reaches into the padding instead of indenting its text. _By eye._
- **UI-12. Side by side means level.** Names, boxes and figures of neighbors share their lines. _Tested for the import cards; otherwise by eye._
- **UI-13. Controls fill their row.** They never stack down one side while the other side is empty. _By eye._
- **UI-14. No card inside a card.** _By eye._

## 4. Depth and color

- **UI-15. Raised can be pressed. Sunken holds a choice or something you type.** A card is raised a little too, but never reacts to a pointer, a press or focus. _By eye._
- **UI-16. Blue means the main action, the current choice or the focus ring.** _By eye._
- **UI-17. Color is never the only sign.** A gain or loss has its sign, and a status has its word and shape. _By eye._
- **UI-18. At most one deep blue card per screen.** _By eye._
- **UI-19. Glass is only for bars and floating controls.** Money stands on solid surfaces. _By eye._

## 5. Buttons and controls

- **UI-20. One main button per group.** It is blue and 48px high. Every other button is raised and neutral, and a minor one is quiet. _One Button part is checked; one per group is by eye._
- **UI-21. A finger always gets 48px,** also where the control is drawn at 36 or 40px. _Partly checked by the rendered audits._
- **UI-22. Every control answers** a pointer, a press and focus. A thing that cannot be pressed answers nothing. _The list of controls is checked (`verify:interactions`); how they look is proven by the rendered audit._
- **UI-23. Busy does not look unavailable.** A busy button stays down and solid. An unavailable one is gray and flat. _By eye._
- **UI-24. A field is labelled, with its own surface and outline.** Its error stands with it. _Checked that Field is used._

## 6. Choices and questions

- **UI-25. One of several is a raised thumb in a sunken track.** There are no radio buttons. _Checked._
- **UI-26. Several of many use the same track, with ticks.** A question is never a small tick box. _Partly checked._
- **UI-27. Nothing is chosen until the person chooses,** when the choice is an answer. A setting may start on its default. _By eye._
- **UI-28. A lasting change asks first, on its own button.** The safe answer has the focus. _By eye, once the right button is used._

## 7. Rows

- **UI-29. The chevron says what happens.** Right opens a panel or another screen. Down unfolds here or drops a list, and turns up while it is open (`UnfoldChevron`); it is never a right one turned. Left goes back. Beside a date, left is earlier and right is later. _By eye; the sidebar's is tested._
- **UI-30. Everyday figures and actions are never hidden** behind a row that opens. _By eye._
- **UI-31. Tables read left to right:** the name on the left, figures on the right, one hairline under each row. _By eye._

## 8. Words, figures and dates

- **UI-32. Words shorten before anything moves or is cut** ([Length Stages](components.md#length-stages)). Every length means the same, and as a page narrows a label never gets longer again. _Lengths swapped or stored by hand are checked, and the Holdings card is measured at every width; the rest is by eye._
- **UI-33. Money is never shortened, clipped or cut.** _An amount in a stage is checked; clipping and cutting are by eye._
- **UI-34. A list or group changes length together.** _Tested for the lines of the Holdings card; the rest is by eye._
- **UI-35. An amount and its percentage stay on one line.** _By eye. SignedPair does it._
- **UI-36. Dates are day first,** with no comma after the weekday. _By eye._
- **UI-37. Amounts look like `12˙345,67€`.** Typing accepts a comma or a period for the decimals. _Who may write the mark is tested._
- **UI-38. A missing value is a dash with a reason,** never a zero. _By eye._
- **UI-63. Every digit is equally wide,** everywhere, with nothing to set: the root of `tokens.css` does it for the whole app. A hyphen and the letters keep their own width. _Tested; a second rule about digits is refused._

## 9. Page and width

- **UI-39. One title per page, in the top bar.** Sections use smaller headings that say something new. _By eye._
- **UI-40. A part answers to its own width,** not the window's. A long list says it with `useRoom`, because Safari restyles everything in a size container on every frame of a slide; a small part and a page with charts are size containers. The window decides only the frame, at one of the seven widths below. _The widths, the size containers and what `useRoom` says are checked (`verify:style`); that a part does not ask the window is by eye._

| Name in the code | Width             | What changes there                                        |
| ---------------- | ----------------- | --------------------------------------------------------- |
| `smallPhone`     | 23rem (368px)     | The narrowest phones: letters for words, dots for periods |
| `uprightPhone`   | 30rem (480px)     | A phone held upright: a tool takes the whole row          |
| `widePhone`      | 40rem (640px)     | The chart's periods fill the card's width                 |
| `phone`          | 47.5rem (760px)   | **The phone layout:** one card a row                      |
| `sidebar`        | 64rem (1024px)    | **The sidebar** takes the place of the bottom bar         |
| `twoColumns`     | 70rem (1120px)    | Two columns inside Expenses and Import                    |
| `thirds`         | 73.75rem (1180px) | Cards share a row in thirds                               |

The list is [window-widths.ts](../../src/interfaces/web/shared/ui/window/window-widths.ts). A new width needs the owner's yes first.

- **UI-64. Resizing the window is smooth on every page.** Two things keep it so, and a new page has both by using the shared layout (`dash`, `Card`, `ListGroup`). What the whole page inherits changes in steps at the widths above, never in `vw`. What stands well below the window waits until the resizing is over. _The first is checked (`verify:style`), the second tested. Why, with the figures: [A window resize](motion-layer.md#a-window-resize-2027-01-02)._

- **UI-41. What you see, what you tab through and what is read aloud have the same order.** _By eye._
- **UI-42. The page never scrolls sideways.** A wide table scrolls inside its own place. _Checked by the page overflow audit._

## 10. Messages and saving

- **UI-43. A message is a Notice,** and what to do next is its last line. Its answers stand under the words, or beside them in one compact row. _By eye._
- **UI-44. One sentence for one situation,** the same on every screen. _By eye._
- **UI-45. An unknown save is never called failed or saved.** It offers "Check what happened", never a second try. _Built into SaveOutcome._
- **UI-46. A button that cannot go on says why.** It leads to the first missing answer and marks nothing before the first try. _By eye._

## 11. Movement

- **UI-47. Things move into place and never jump.** Movement uses the shared parts and named times. _Named times are checked._
- **UI-48. An amount is exact in every frame.** It never counts up, and hiding it is immediate. _Partly tested._
- **UI-49. A layout change is real layout,** never a moving picture of it. _Checked for the sidebar._
- **UI-50. Reduced motion means no motion.** _Checked by the reduced motion audit._

## 12. Charts

- **UI-51. Each fact is shown once.** While reading a chart, the card has the values and the date pill has the date. _By eye._
- **UI-52. An estimate is always named,** and its line is quieter than a known value. _By eye._
- **UI-53. The value axis uses round steps.** Its lowest and highest labels are not data points. _Tested._
- **UI-54. Net invested is told apart by its dash,** not only by its color. _By eye._

What a line chart shows. These are core: no gain in speed or simplicity is worth losing one, and a change to any of them needs the owner's yes first, with the loss named in plain words.

- **UI-55. The line follows its step.** Day, Week and Month each draw the line through their own points, so another step changes its shape. By Week and Month the dots alone shape it: nothing hidden bends the line between two of them. _Tested on every line chart and period._
- **UI-56. A point stands on an exact date:** every day by Day, every Sunday by Week, the last day of every month by Month. No statement, price or import moves, replaces or adds one. _Tested._
- **UI-57. Every point has a dot that says how sure its value is:** a statement, a published price or an estimate. The surer it is, the larger, stronger and fuller the dot. _Tested._
- **UI-58. A line begins and ends with a solid dot,** on an estimate too, both as close to the edge of the chart. _Tested, also while the period changes._
- **UI-59. Every period follows the same rules.** Nothing is hidden or changed because a period is long. _Tested._
- **UI-60. The shading stays:** the color under the line, and the line quieter where less is known, with one tone between two points of a week or month. _Tested._
- **UI-61. Before a chart is rebuilt, it is compared with the released one** on every chart, period and step, and every difference is shown to the owner. _By eye._
- **UI-62. A moving chart keeps its own timer.** In Safari a worker draws every moving chart on a timer that belongs to it alone, because that is the only way past Safari's 60 pictures a second. It is separate on purpose and is never merged into a shared timer, moved to the page or put on `requestAnimationFrame`. Neither it nor its test (`charts/worker/own-timer.test.ts`) changes without the owner's yes. _Tested._

## 13. Reports

Every month of the portfolio, and one page for each. Named in the code as Reports: `features/overview/reports/`.

**The list**

- **UI-64. Every month is one row, and the whole row opens its report.** It says the month, what its value stands on, the value, one gain, and the funds that moved most. On the narrowest phones (a list under 22rem) what the value stands on is left to the report and a screen reader, and the chevron goes too. Every figure of a year, and the year's own, ends on one edge: that of the last column. Months stand in a card a year, newest first; a list ordered by size is one card, and then each month says its year. _Tested._
- **UI-65. One gain at a time, until all fit.** A switch chooses Month on month, Year to date, Year on year or Total gain. From 71.5rem of list every gain has its own column and the switch is gone; one fund has that room from 47.5rem. Wherever there are columns they have names, which stay in view while the months scroll past. Under the gain of a year, on the line of what the year covers, stand its net invested and its change in portfolio value (of one fund: in fund value), as a month's report names it; the change is the net invested and the gain together. On a phone they are two lines of their own. _Tested._
- **UI-66. The month in progress has a thin line around it and a plain name.** Nothing is added to the name; a screen reader is told. _By eye; which month it is, is tested._
- **UI-67. Every year has one best month, filled, and one lowest month, outlined,** by the percentage of its Month on month gain. One mark holds the amount and the percentage, and no other gain is marked. A list by size has one of each over all months, by what it is ordered by. The month in progress is not ranked. The marks say nothing about hidden amounts, and a screen reader hears them. _The ranking is tested; the look is by eye._
- **UI-68. The largest moves name one or two funds:** the largest amount and the largest percentage, each with its amount and its percentage, and one line that says "Largest" where one fund is both. The words have three lengths: "Largest amount", "Largest €", "€". The list never uses the full words, at any width, so that a narrower page does not go back to longer ones: `--length-stage: shorter` gives up only the longest length, `shortest` all but the last. _Tested._

**A month's report**

- **UI-69. It answers in this order:** the month's value, what changed since the month before, where that came from, the funds. The two causes, Net invested and the month's gain, add up to the change. _The sum is tested; the order is by eye._
- **UI-70. Another month changes no height.** A line with nothing to say keeps its room, the first month's too, and an end of the history says "None" in its place. So a step can be pressed again without looking. _Tested, and that an end says None too._
- **UI-71. A step takes the place of the month shown,** in the address and in the way back. However many months are stepped through, one press on Back leaves. A report opened by its address goes back to Reports. _Tested._
- **UI-72. Figures step together,** later from the right and earlier from the left; names stand still. _Tested._

**Where it stands**

- **UI-73. In the sidebar Reports stands under Portfolio,** as a full entry with its own icon, one small step further in. On Reports and on a report the thumb is on Reports, and Portfolio keeps its solid blue icon. The chevron at the end of Portfolio folds Reports away, which is remembered; coming to Reports lists it again, and nothing but a press folds it. Folded, the thumb is on Portfolio. _Tested._
- **UI-74. The phone's bar keeps five places** and marks Portfolio there. Reports is reached from Holdings, from About this data, from a month in Month on month gain and from any month in Monthly returns. _By eye._
- **UI-75. A hidden sidebar is one rest at the left edge away.** It slides over the page, which does not move, when a mouse rests at the edge or presses it, and never while a button is held. It goes sooner the farther the mouse has left it, at once on Escape or a press beside it, and turns back when it is caught on its way out. It stays while the keyboard is in it. It travels as one solid piece; nothing in it changes on the way. Its button keeps it, and then only the page moves. A short bar marks the edge. A finger and the keyboard use the button in the top bar. _Tested._

## 14. When you change something

1. Check at phone and desktop width, in light and dark, with amounts hidden and with large text.
2. After changing a control, run `npm run docs:interactions` and the rendered audit.
3. After changing a shared part's description, run `npm run docs:components`.
4. After a visual change, update its entry in `design/map/` in the same commit.
5. After changing the page's elements, run `npm run capture:readme`; the main check does not cover it.
6. Do not use `!important` to win a fight between styles. Fix the order instead.

## Known gaps

Where the app does not follow its own rules yet:

- **UI-3:** `--space-group` and `--space-section` are defined and never used.
