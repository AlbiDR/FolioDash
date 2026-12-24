# Shared components

Every shared building block of the interface, on one page: what it is, what it replaces and what it is built from. Look here before writing any field, button, message, status, chart, sentence, hook or motion. If one fits, use it; if it almost fits, extend it rather than writing a second one.

The tables under [Catalogue](#catalogue) are generated from the code. Each building block describes itself where it is written, so the catalogue cannot drift from it: change a description in its source file, then run `npm run docs:components`. `npm run verify:docs` fails while this page is out of date, and while a file in `shared/controls/`, `shared/hooks/` or directly in `presentation/` has no entry.

Why each one looks and behaves as it does is recorded in the [UI system](ui-system.md), and its search across the approved libraries in the [Astryx reference](astryx-reference.md). Motion has its own rules in the [motion layer](motion-layer.md).

## One piece, one component

Owner direction, 2026-12-24: the interface is properly compartmentalized, and everything in it becomes a reusable shared component in the code. This section is the home of that rule; other documents link here.

**The rule.** Every visible piece (a control, card, row, header, chart part, status, message or layout block) exists once, as a component in code. A screen chooses the pieces, puts them in order and fills them with its words and figures. It has no look of its own.

### The compartments

Paths are inside `src/interfaces/web/`. The import law is [CleanStack](../architecture/cleanstack.md) section 4.1 (`ARC-9`, `ARC-11`, `ARC-13`); the last column only repeats what it means for the interface.

| Compartment         | Owns                                                                                              | Lives in                                                                                       | May import                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Tokens              | Color, type, space, radius, depth and motion values                                               | `shared/tokens.css`                                                                            | Nothing                                                         |
| States              | Hover, press, focus, busy, arrival and every other motion                                         | `shared/ui/control-feedback.css`, `shared/ui/motion/`, `presentation/charts/chart-arrival.css` | Tokens                                                          |
| Looks               | How a component is drawn: fill, edge, radius, padding, type role                                  | Beside the component, as `presentation/charts/` does; most older looks are in `app/styles/`    | Tokens                                                          |
| Shared components   | One piece each: its elements, its states, its accessibility                                       | `shared/` when it knows nothing of money, funds or privacy, otherwise `presentation/`          | `shared/`; from `presentation/` also core and applications      |
| Feature composition | Which pieces a screen shows, their order, words, figures and workflow, and the space between them | `features/<name>/`                                                                             | Shared components, core and applications; never another feature |
| Frame               | The top bar, the navigation, routes and wiring                                                    | `app/`                                                                                         | Everything above                                                |

### Used twice, or almost the same

- **Needed again in the same feature:** one component in that feature's folder, used in both places, as `ValueCard` is.
- **Needed by a second feature:** move it down to `presentation/` or `shared/` first, then use it. A feature cannot import another feature.
- **Almost the same:** add a named variant to the component, as `FilePicker` has `look` and `RowLink` has `tone`. Do not copy it, and do not restyle it from a feature's stylesheet.
- **Same look, different behavior:** share the look and keep the components apart, as the design map says for `CardDialog`, `CardDisclosure` and `RowLink`.

### What may stay in a feature

- The composition: data, workflow, wording, and the grid and gaps that place the pieces.
- A part with one use and none of the risks listed under [When to make a new one](#when-to-make-a-new-one). It is still a component with its own name and file, and it still takes its look from shared pieces and tokens.

"Everything" covers such a part too: it is written so that another screen could use it unchanged, and it moves to `presentation/` or `shared/` the moment a second feature needs it. It does not move earlier, because a shared folder full of parts with one use hides the ones to reach for (`PRN-1`).

### One drawing, one component

Each component of the [design file](../../design/README.md) becomes one component in code, and its entry in `design/map/component-entries.mjs` names it and its files. A new pair uses the same words in both: a design component called Fund card would be `FundCard` in `fund-card.tsx` (`STD-1`). Where one drawing stands for several components, or several drawings for one, the entry says so and why.

### What is checked

| Part of the rule                                                                                                              | Today                                                                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Script imports follow the compartments, and no feature imports another                                                        | `npm run verify:repository`                                                                                                                              |
| The patterns listed under [Guardrails](#guardrails) are not written by hand                                                   | `npm run verify:shared`                                                                                                                                  |
| Colors and motion values come from tokens, and motion is written only where States live                                       | `npm run verify:style`                                                                                                                                   |
| Every file directly in `shared/controls/`, `shared/hooks/` or `presentation/` is in the catalogue                             | `npm run verify:docs`                                                                                                                                    |
| Every design component has an entry, its variants and states match the drawing, and the files it names exist                  | `npm run verify:design`                                                                                                                                  |
| A feature's stylesheet only places pieces and draws no look                                                                   | **Not yet enforced.** Stylesheets are not checked for what they draw, for whose classes they restyle, or for who imports them; belongs in `verify:style` |
| A button, card, row or header is not written by hand in a feature                                                             | **Not yet enforced** beyond the Guardrails; each needs its component first, then a rule in `verify:shared`                                               |
| A piece is not built twice                                                                                                    | **Not yet enforced**, review only                                                                                                                        |
| An entry names a component that exists, one for one, with the same name                                                       | **Not yet enforced.** `node design/drift.mjs` prints how many entries name one, and fails on none; belongs in `verify:design`                            |
| Files in subfolders of `shared/controls/` and `presentation/`, and in `shared/ui/` and `shared/motion/`, are in the catalogue | **Not yet enforced**; they are listed when they carry `@catalogue`; belongs in `verify:docs`                                                             |

## When to make a new one

A pattern becomes a shared component when it is used in **two or more places**, or when getting it wrong once would cost one of these:

- **money**: a figure, an amount or a financial write;
- **privacy**: an amount shown while amounts are hidden, or data sent where it should not go;
- **accessibility**: a name, a focus or an announcement a screen reader needs;
- **lost work**: something typed that could vanish without a word;
- **an uncertain save**: a save to Google whose outcome is unknown, which must never be retried blindly;
- **a browser quirk**: something one engine draws or handles differently, fixed once for all;
- **the interaction and motion contract**: hover, press, focus, busy and reduced motion;
- **the words**: the same thing named or said the same way everywhere;
- **security**: sign-in, tokens, or a file from outside.

Make it only when its shape can be predicted. With one use and no risk above, wait for the second use, which shows the real shape. A part that belongs to one screen stays in that screen's feature.

## How to add one

1. Find before you build: search the approved libraries in [component sources](component-sources.md), and record the search.
2. Put it in the lowest layer that can hold it: `shared/` knows nothing of money, funds or privacy; `presentation/` may.
3. In its doc comment, say in the first sentence what it is, then add two tags:

   ```ts
   /**
    * The one field a person picks a date in: a Field around the browser's own date picker.
    *
    * @catalogue Fields and choices
    * @instead a bare `<input type="date">`
    */
   ```

   `@catalogue` names its group below; `@instead` says what it replaces, which is what a reader would otherwise have written.

4. Move every existing copy onto it, then run `npm run docs:components`.

## Guardrails

`npm run verify:shared` (part of `npm run verify`) refuses code that writes by hand what a shared component already owns, and names the component to use. Each rule lives in `scripts/verify/code/shared-policy.ts` with the files allowed to write its pattern, which are the component's own.

| Rule                     | Refuses                                                                       | Use instead                                                     |
| ------------------------ | ----------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `field-control`          | an `<input>`, `<select>` or `<textarea>` that does not take Field's `control` | Field, or the field component for the kind of answer            |
| `date-input`             | `<input type="date">`                                                         | DateField                                                       |
| `checkbox-input`         | `<input type="checkbox">`                                                     | CheckField, or ConsentAction                                    |
| `radio-input`            | `<input type="radio">`                                                        | RadioChoices                                                    |
| `file-input`             | `<input type="file">`                                                         | FilePicker                                                      |
| `browser-confirm`        | the browser's `confirm()`                                                     | ConfirmAction, or ConsentAction                                 |
| `before-unload`          | a `beforeunload` listener                                                     | useLeaveGuard                                                   |
| `plural-by-hand`         | a count that writes its own plural: `` n === 1 ? "1 fund" : `${n} funds` ``   | countOf                                                         |
| `tone-by-hand`           | gain or loss chosen by comparing a figure with zero                           | toneOf or toneClass                                             |
| `focus-after-frame`      | focus moved inside `requestAnimationFrame`, `setTimeout` or `queueMicrotask`  | useFocusAfterRender                                             |
| `reduced-motion-by-hand` | the reduced-motion media query written out                                    | prefersReducedMotion, onReducedMotionChange or useReducedMotion |
| `live-region-by-hand`    | `role="status"`, `role="alert"` or `aria-live` written on an element          | LiveStatus, or a Notice with its role                           |
| `open-row-by-hand`       | a button that holds parts of its own and a chevron                            | OpenRow                                                         |
| `details-by-hand`        | a `<details>` written outside the disclosure files                            | CardDisclosure, Disclosure or InlineDisclosure                  |
| `today-by-hand`          | `new Date()` with nothing given                                               | todayOnDevice, or `Date.now()` for a moment in time             |
| `file-read-by-hand` | `file.text()`, `file.arrayBuffer()` or a `FileReader` on a chosen file | readTextFile or fileBytesLater |
| `issue-list-by-hand` | a `<ul>` or `<ol>` written inside a Notice | IssueList |
| `isin-field-by-hand` | a Field labelled ISIN outside FundDraftFields | FundDraftFields |
| `value-card-by-hand` | an element with the `value-card` class outside ValueCard | ValueCard |
| `missing-value-by-hand` | a `"-"` written in markup, or a dash hidden with nothing said | null to Amount or Percent, or MissingValue |
| `reveal-gate-by-hand` | a button turned off while amounts are hidden, outside a RevealGate | RevealGate |

A rule is added when every copy of its pattern has been moved onto the component, so the check never starts with a list of things to fix later. Comments and strings that only mention a pattern are ignored.

A rule catches the usual way of writing its pattern, not every way. `plural-by-hand` looks for a branch that writes the number itself, so words that only agree with a number written elsewhere ("That month" or "Those months") pass, and so would a helper of a feature's own that takes the words as arguments. Reading a change still matters; the check makes the common copy impossible to miss.

A real exception is written on the lines just above the code, with its reason: `// shared-allow <rule>: <reason>`, or `{/* shared-allow <rule>: <reason> */}` in markup. An exception with no reason excuses nothing, and one with an unknown rule or nothing left to excuse fails the check, so none can outlive the code it excused. There are four. The sort list in [overview-holdings.tsx](../../src/interfaces/web/features/overview/overview-holdings.tsx) is dressed as a short label (Sort Default) rather than a field box; it is the only one, so it stays apart until a second use shows the shape a SelectField variant should take. The jump-to-date picker was an exception too until DateField gained its compact form, with a hidden label. In [app.tsx](../../src/interfaces/web/app/app.tsx) the page takes focus inside the page change's own transition, which the motion layer times. In [checkpoints-view.tsx](../../src/interfaces/web/features/checkpoints/checkpoints-view.tsx) the changes waiting for an answer are a list inside a Notice, but each is drawn as its own sentence with dates and amounts, not a message, so it is not an IssueList. In [expense-entry-form.tsx](../../src/interfaces/web/features/expenses/expense-entry-form.tsx) No costs today is off while amounts are hidden but stands beside the save slot, whose Show amounts to edit shows the amounts for both, so a second stand-in would only repeat it.

## Catalogue

<!-- component-catalogue:start -->

### Fields and choices

Everything a person types, picks, ticks or chooses a file with.

| Component          | What it is                                                                                                                                                          | Use it instead of                                                                  | Built from                    | File                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------- |
| **AmountField**    | The one field a person types a euro amount into: a Field that names the currency, hides the amount with the privacy choice and says what empty means.               | a text input for euros                                                             | Field, Presence, usePrivacy   | [amount-field.tsx](../../src/interfaces/web/presentation/amount-field.tsx)      |
| **CheckField**     | One tick box and the sentence it answers for.                                                                                                                       | a bare `<input type="checkbox">`                                                   | -                             | [check-field.tsx](../../src/interfaces/web/shared/controls/check-field.tsx)     |
| **DateField**      | The one field a person picks a date in: a Field around the browser's own date picker.                                                                               | a bare `<input type="date">`                                                       | Field                         | [date-field.tsx](../../src/interfaces/web/presentation/date-field.tsx)          |
| **Field**          | One labelled control: its label, the control itself, what is wrong and what to enter.                                                                               | a label, hint and error written by hand around a control                           | createMotion, shake, ShowWhen | [field.tsx](../../src/interfaces/web/shared/controls/field.tsx)                 |
| **fileBytesLater** | A chosen file as the import reads it: its name, size and date at once, and its bytes only when asked, so a file that is refused for its name or size is never read. | `new Uint8Array(await file.arrayBuffer())` written beside the file's name and size | -                             | [file-picker.tsx](../../src/interfaces/web/shared/controls/file-picker.tsx)     |
| **FilePicker**     | The one way a person gives the app a file.                                                                                                                          | a bare `<input type="file">`                                                       | ChangeCue, Field              | [file-picker.tsx](../../src/interfaces/web/shared/controls/file-picker.tsx)     |
| **RadioChoices**   | The radio buttons for one answer.                                                                                                                                   | radio buttons written one by one                                                   | -                             | [radio-choices.tsx](../../src/interfaces/web/shared/controls/radio-choices.tsx) |
| **RangeSelector**  | Range tabs: one option is always selected.                                                                                                                          | period tabs or buttons made by hand                                                | -                             | [range-selector.tsx](../../src/interfaces/web/shared/ui/range-selector.tsx)     |
| **readTextFile**   | Reads a chosen file as text, refusing one over `maxBytes` before anything is read, so a wrong choice cannot stall the page.                                         | `file.text()`, or a size check of the screen's own                                 | -                             | [file-picker.tsx](../../src/interfaces/web/shared/controls/file-picker.tsx)     |
| **SelectField**    | The one field a person picks from a list in: a Field around a native select, with our own box and chevron, so it looks the same in every browser.                   | a bare `<select>`                                                                  | Field, Icon                   | [select-field.tsx](../../src/interfaces/web/shared/controls/select-field.tsx)   |

### Actions

Buttons that do something, and the rules that keep doing it safe.

| Component           | What it is                                                                                                                     | Use it instead of                                                             | Built from                                            | File                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **CheckSaveButton** | The way out of an unknown save outcome: it reads the spreadsheet and writes nothing.                                           | a retry after a save whose outcome is unknown                                 | PendingButton                                         | [check-save-button.tsx](../../src/interfaces/web/shared/controls/check-save-button.tsx) |
| **ConfirmAction**   | A button that asks before it acts.                                                                                             | `window.confirm` or a yes-or-no step made by hand                             | Notice, PendingButton, ShowWhen, usePendingAction     | [confirm-action.tsx](../../src/interfaces/web/shared/controls/confirm-action.tsx)       |
| **ConsentAction**   | A button that stays locked until the person ticks a sentence saying what it will do.                                           | a disabled button beside a separate tick box                                  | CheckField, PendingButton, ShowWhen, usePendingAction | [consent-action.tsx](../../src/interfaces/web/shared/controls/consent-action.tsx)       |
| **PendingButton**   | One button for an action that takes time.                                                                                      | a button that keeps its own busy flag                                         | ChangeCue                                             | [pending-button.tsx](../../src/interfaces/web/shared/controls/pending-button.tsx)       |
| **ResetView**       | A small squircle icon that puts a view back to its default: a chart's pinned date or highlighted line, a list's chosen filter. | a "Reset" text button, or a reset control that is always shown and greyed out | createMotion, Icon                                    | [reset-view.tsx](../../src/interfaces/web/shared/controls/actions/reset-view.tsx)       |

### Messages and status

What the app tells the person, and the state something is in.

| Component        | What it is                                                                                                                      | Use it instead of                                                                    | Built from                                                   | File                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| **announce**     | Speaks `message` through the shared region for its urgency.                                                                     | `role="status"`, `role="alert"` or `aria-live` written on an element                 | -                                                            | [announce.ts](../../src/interfaces/web/shared/hooks/announce.ts)                |
| **Banner**       | The one banner above a page: the sample notice and both update notices draw through it, so they share one anatomy and one look. | a message above the page styled by hand                                              | Notice                                                       | [banner.tsx](../../src/interfaces/web/shared/controls/banner.tsx)               |
| **IssueList**    | A list of what a check found, each item with the cells it was found in.                                                         | a `<ul>` of problems or messages written by hand, with cells as "(cell B4)" or "B4:" | -                                                            | [issue-list.tsx](../../src/interfaces/web/shared/controls/issue-list.tsx)       |
| **LiveStatus**   | A line or box whose words a screen reader hears when they change: a status, a count, a result or an error.                      | `role="status"`, `role="alert"` or `aria-live` written on an element                 | -                                                            | [live-status.tsx](../../src/interfaces/web/shared/controls/live-status.tsx)     |
| **Notice**       | What the app tells the person, in one anatomy: a title, the words, then what they can do about it.                              | a message box styled by hand                                                         | -                                                            | [notice.tsx](../../src/interfaces/web/shared/controls/notice.tsx)               |
| **Presence**     | Keeps a notice on screen while it leaves, then gives its space back.                                                            | removing a notice at once, without letting it leave                                  | createMotion, useReducedMotion                               | [presence.tsx](../../src/interfaces/web/shared/ui/presence.tsx)                 |
| **SaveOutcome**  | What a screen shows when a save to the person's spreadsheet did not simply succeed.                                             | a screen's own message for a failed or uncertain save                                | CheckSaveButton, isUncertainSave, Notice, saveText, ShowWhen | [save-outcome.tsx](../../src/interfaces/web/presentation/save-outcome.tsx)      |
| **SaveProgress** | The bar under "Saving…": how many of a run's statements are confirmed saved.                                                    | a progress bar made by hand                                                          | -                                                            | [save-progress.tsx](../../src/interfaces/web/shared/controls/save-progress.tsx) |
| **ScreenIntro**  | The one sentence under a page's title that says what the page is for.                                                           | a lead paragraph written for one screen                                              | -                                                            | [screen-intro.tsx](../../src/interfaces/web/presentation/screen-intro.tsx)      |
| **ShowWhen**     | Content that is there only while its value is: an error, a message, a list, or a plain yes or no.                               | `{value && ...}` for an error, message or list that comes and goes                   | Presence                                                     | [show-when.tsx](../../src/interfaces/web/shared/ui/show-when.tsx)               |
| **StatusTag**    | A state in a word, with its dot.                                                                                                | a status pill, badge or dot styled by hand                                           | -                                                            | [status-tag.tsx](../../src/interfaces/web/shared/controls/status-tag.tsx)       |
| **UpdateChip**   | Which version just arrived, as a quiet chip beside the refresh button.                                                          | a banner for the version that just arrived                                           | -                                                            | [update-chip.tsx](../../src/interfaces/web/app/toolbar/update-chip.tsx)         |

### Layout and navigation

Sections, disclosures, rows that lead elsewhere, and icons.

| Component            | What it is                                                                                                                                                                                  | Use it instead of                                                                       | Built from            | File                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------- |
| **CardDialog**       | The row at the end of a card whose detail opens above the page instead of inside the card.                                                                                                  | a card's show-more row whose content would make the card, or the card beside it, taller | DetailDialog, OpenRow | [card-dialog.tsx](../../src/interfaces/web/shared/controls/dialog/card-dialog.tsx)     |
| **CardDisclosure**   | The collapsible row at the end of every card.                                                                                                                                               | a card's own show-more row                                                              | -                     | [card-disclosure.tsx](../../src/interfaces/web/shared/controls/card-disclosure.tsx)    |
| **DeferredView**     | A screen loaded on demand, with a readable loading state and a way back when loading fails.                                                                                                 | a lazily loaded screen without loading and error states                                 | LiveStatus            | [deferred-view.tsx](../../src/interfaces/web/shared/ui/deferred-view.tsx)              |
| **DetailDialog**     | A panel above the page for detail that would otherwise stretch a card and the cards beside it.                                                                                              | a modal, popup or overlay built by hand                                                 | createMotion, Icon    | [detail-dialog.tsx](../../src/interfaces/web/shared/controls/dialog/detail-dialog.tsx) |
| **Disclosure**       | The secondary "more" disclosure: a native `<details>` whose summary may carry a one-line description.                                                                                       | a `<details>` styled by hand                                                            | -                     | [disclosure.tsx](../../src/interfaces/web/shared/controls/disclosure.tsx)              |
| **Icon**             | A small outline icon that takes its colour from the text.                                                                                                                                   | an SVG icon copied into a component                                                     | -                     | [icons.tsx](../../src/interfaces/web/shared/ui/icons.tsx)                              |
| **InlineDisclosure** | A disclosure inside content: a plain native `<details>` that opens one item in a list in place (an earlier version, a day's fund changes, the readings a sheet was checked with).           | a bare `<details>` inside content                                                       | -                     | [disclosure.tsx](../../src/interfaces/web/shared/controls/disclosure.tsx)              |
| **OpenRow**          | The one row that opens something in place: a whole-width button holding the screen's own parts (a date, a state, a figure), with a chevron at its end.                                      | a button row with its own chevron                                                       | Icon                  | [open-row.tsx](../../src/interfaces/web/shared/controls/open-row.tsx)                  |
| **PageNav**          | The section bar: one centred row of chips on every screen that has sections (portfolio-mobile-redesign.md, Section bar).                                                                    | section links or a section menu made by hand                                            | prefersReducedMotion  | [page-nav.tsx](../../src/interfaces/web/shared/ui/page-nav.tsx)                        |
| **PrivacyLink**      | The one link to the privacy policy.                                                                                                                                                         | a second link to the privacy page                                                       | -                     | [privacy-link.tsx](../../src/interfaces/web/shared/controls/privacy-link.tsx)          |
| **RowLink**          | The one row that leads somewhere else: its label on the card's left text edge, an optional quiet detail, and a chevron on the right edge that leans toward the destination under a pointer. | a link row with its own chevron                                                         | Icon                  | [row-link.tsx](../../src/interfaces/web/shared/controls/row-link.tsx)                  |
| **usePanelClose**    | Closes the DetailDialog a control sits in, with its exit, and then runs `then`: for a choice in the panel that leads somewhere on the page, such as a day that opens in the editor.         | closing a panel from inside it by reaching for its dialog element                       | -                     | [panel-close.ts](../../src/interfaces/web/shared/controls/dialog/panel-close.ts)       |

### Amounts and privacy

Figures that follow the privacy choice, and the gain and loss colours.

| Component            | What it is                                                                                                                                                                       | Use it instead of                                                                              | Built from                             | File                                                                                 |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------ |
| **Amount**           | An amount that follows the privacy choice.                                                                                                                                       | printing a formatted amount directly                                                           | amountText, AnimatedFigure, usePrivacy | [privacy.tsx](../../src/interfaces/web/presentation/privacy/privacy.tsx)             |
| **amountText**       | Text for an amount, with its number hidden when asked.                                                                                                                           | formatting an amount to text without the privacy choice                                        | -                                      | [privacy-choice.ts](../../src/interfaces/web/presentation/privacy/privacy-choice.ts) |
| **AnimatedFigure**   | A figure that counts to its value and eases when it changes, while its exact text stays readable.                                                                                | a figure whose digits are animated by hand                                                     | createMotion, prefersReducedMotion     | [animated-figure.tsx](../../src/interfaces/web/presentation/animated-figure.tsx)     |
| **isUnusableAmount** | Whether a typed amount cannot be used: it is not in Italian notation, or it is below zero.                                                                                       | checking a typed amount by hand                                                                | -                                      | [amount-field.tsx](../../src/interfaces/web/presentation/amount-field.tsx)           |
| **MissingValue**     | A value that is not there: a dash to the eye and words to a screen reader, so it is never read out as a minus sign beside signed figures, nor skipped as if the cell were empty. | a `"-"` written in markup, or a dash hidden from screen readers with nothing said in its place | -                                      | [missing-value.tsx](../../src/interfaces/web/presentation/missing-value.tsx)         |
| **PrivacyToggle**    | The one button that shows or hides every amount on every screen.                                                                                                                 | a second button that shows or hides amounts                                                    | Icon                                   | [privacy.tsx](../../src/interfaces/web/presentation/privacy/privacy.tsx)             |
| **RevealGate**       | An action that needs amounts on screen, such as confirming a correction or choosing a version by its amounts.                                                                    | an action disabled while amounts are hidden, with no reason and no way to show them            | useFocusAfterRender, usePrivacy        | [reveal-gate.tsx](../../src/interfaces/web/presentation/privacy/reveal-gate.tsx)     |
| **toneOf**           | Whether a figure reads as a gain or a loss.                                                                                                                                      | choosing the gain or loss colour by comparing with zero                                        | -                                      | [tone.ts](../../src/interfaces/web/presentation/tone.ts)                             |
| **usePrivacy**       | Whether amounts are hidden now: true while they are.                                                                                                                             | reading the privacy choice from storage                                                        | -                                      | [privacy.tsx](../../src/interfaces/web/presentation/privacy/privacy.tsx)             |

### Charts

The charts a screen places. Their internals stay inside `presentation/charts/`.

| Component         | What it is                                                                                                                                      | Use it instead of                            | Built from                           | File                                                                                  |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------- |
| **chartControls** | The period control in every chart header.                                                                                                       | a chart's own period control                 | RangeSelector                        | [chart-controls.tsx](../../src/interfaces/web/presentation/charts/chart-controls.tsx) |
| **LineChart**     | A multi-series line chart drawn as SVG.                                                                                                         | an SVG line drawn by hand or a chart library | chartControls, ResetView, usePrivacy | [line-chart.tsx](../../src/interfaces/web/presentation/charts/line-chart.tsx)         |
| **MonthlyBars**   | Bars above and below a zero line, gains in the gain colour and losses in the loss colour.                                                       | bars drawn by hand                           | ResetView, toneOf, usePrivacy        | [monthly-bars.tsx](../../src/interfaces/web/presentation/charts/monthly-bars.tsx)     |
| **ShareBar**      | The one share bar: a single row of segments, each as wide as its share, in its own colour, separated by a hairline gap with rounded outer ends. | a stacked bar made by hand                   | -                                    | [share-bar.tsx](../../src/interfaces/web/presentation/charts/share-bar.tsx)           |

### Words

Sentences and counts that must read the same on every screen.

| Component        | What it is                                                                                                    | Use it instead of                                   | Built from | File                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ---------- | ---------------------------------------------------------------------- |
| **countOf**      | A count with its words, in the one form every screen uses: "1 fund", "3 funds", "1 day needs", "2 days need". | writing "1 fund" and "3 funds" by hand              | -          | [count-text.ts](../../src/interfaces/web/presentation/count-text.ts)   |
| **saveText**     | The sentence each screen shows for a save result, by status.                                                  | a screen's own sentence for a save result           | countOf    | [save-text.ts](../../src/interfaces/web/presentation/save-text.ts)     |
| **signInFailed** | A failed sign-in, followed by what it means here: "Nothing was saved." only where nothing could have been.    | a screen's own sentence for a failed Google sign-in | -          | [google-text.ts](../../src/interfaces/web/presentation/google-text.ts) |

### Behaviour

Hooks for saving, checking, focus, locks and unsaved work.

| Component               | What it is                                                                                                                                                  | Use it instead of                                                 | Built from                        | File                                                                                         |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------- |
| **isUncertainSave**     | Whether a save must not be sent again until the spreadsheet has been checked.                                                                               | treating an unknown save as failed, or retrying it                | -                                 | [uncertain-save.ts](../../src/applications/session/uncertain-save.ts)                        |
| **todayOnDevice**       | Today in the person's own calendar, on this device.                                                                                                         | `new Date()` for today's date                                     | -                                 | [date-field.tsx](../../src/interfaces/web/presentation/date-field.tsx)                       |
| **useFocusAfterRender** | Moves focus to an element that a coming render shows, such as a fund row just added or the notice that offers undo.                                         | `requestAnimationFrame` or `setTimeout` before focusing something | -                                 | [use-focus-after-render.ts](../../src/interfaces/web/shared/hooks/use-focus-after-render.ts) |
| **useLeaveGuard**       | Keeps unsaved work from being lost without a word.                                                                                                          | a `beforeunload` listener written by hand                         | useReportedLock                   | [use-leave-guard.ts](../../src/interfaces/web/shared/hooks/use-leave-guard.ts)               |
| **useMediaQuery**       | Whether a CSS media query currently matches, following changes as the window resizes.                                                                       | `matchMedia` read by hand                                         | -                                 | [use-media-query.ts](../../src/interfaces/web/shared/ui/use-media-query.ts)                  |
| **usePendingAction**    | Runs one action at a time: a press while one is running does nothing, and busy always ends, whether the action succeeds, is refused or throws.              | a busy flag kept by hand around an action                         | -                                 | [use-pending-action.ts](../../src/interfaces/web/shared/hooks/use-pending-action.ts)         |
| **useReportedLock**     | Reports a screen's save lock to the app while the screen is shown, and releases it when the screen goes, so a closed screen never leaves navigation locked. | locking navigation without releasing it when the screen closes    | -                                 | [use-reported-lock.ts](../../src/interfaces/web/shared/hooks/use-reported-lock.ts)           |
| **useSaveCheck**        | Asks the person's spreadsheet whether an uncertain save arrived, without writing.                                                                           | writing again to find out whether a save arrived                  | isUncertainSave, usePendingAction | [use-save-check.ts](../../src/interfaces/web/presentation/use-save-check.ts)                 |
| **useStageFocus**       | Moves focus to the start of a step when that step appears, because the button that led there is usually gone and its focus with it.                         | calling `.focus()` by hand when a step appears                    | prefersReducedMotion              | [use-stage-focus.ts](../../src/interfaces/web/shared/hooks/use-stage-focus.ts)               |

### Motion

The shared motion primitives. Every motion goes through them (see the motion layer).

| Component                 | What it is                                                                                                                                            | Use it instead of                                                 | Built from           | File                                                                           |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------ |
| **ChangeCue**             | Wraps content whose meaning changes in place, and cues each change of `value`.                                                                        | a value that swaps in place without a cue                         | -                    | [change-cue.tsx](../../src/interfaces/web/shared/ui/change-cue.tsx)            |
| **createMotion**          | Plays motion on one part of a page, one motion per element, and nothing under reduced motion.                                                         | calling `element.animate` directly                                | prefersReducedMotion | [animate.ts](../../src/interfaces/web/shared/motion/animate.ts)                |
| **onReducedMotionChange** | Calls `listener` each time the person turns reduced motion on or off, with the new answer, and returns the way to stop.                               | a `matchMedia` change listener for reduced motion written by hand | -                    | [reduced-motion.ts](../../src/interfaces/web/shared/motion/reduced-motion.ts)  |
| **prefersReducedMotion**  | Whether the person has asked for reduced motion.                                                                                                      | reading `prefers-reduced-motion` by hand                          | -                    | [reduced-motion.ts](../../src/interfaces/web/shared/motion/reduced-motion.ts)  |
| **shake**                 | Shakes the part of a field that draws its edge, once.                                                                                                 | an error shake made by hand                                       | -                    | [shake.ts](../../src/interfaces/web/shared/motion/shake.ts)                    |
| **useArrivingKeys**       | The rows that arrived since the previous render.                                                                                                      | fading every row in on each render                                | -                    | [arriving-rows.ts](../../src/interfaces/web/shared/motion/arriving-rows.ts)    |
| **useHeightGlide**        | Eases a box from its last height to its new one when `changeKey` changes, so a card that gains or loses rows does not snap and drag what is below it. | a box whose height snaps when rows come and go                    | createMotion         | [height-glide.ts](../../src/interfaces/web/shared/motion/height-glide.ts)      |
| **useLeavingRows**        | Keeps rows that have just left on screen while they fade, then drops them.                                                                            | rows that vanish without leaving                                  | prefersReducedMotion | [leaving-rows.ts](../../src/interfaces/web/shared/motion/leaving-rows.ts)      |
| **usePanelRows**          | The rows of a long list that a DetailDialog shows now.                                                                                                | a long table or list rendered whole inside a DetailDialog         | -                    | [panel-rows.ts](../../src/interfaces/web/shared/controls/dialog/panel-rows.ts) |
| **useReducedMotion**      | Whether reduced motion is on, following the person's choice while the component is shown.                                                             | `useMediaQuery` with the reduced-motion query                     | useMediaQuery        | [reduced-motion.ts](../../src/interfaces/web/shared/motion/reduced-motion.ts)  |
| **useRowGlide**           | Glides the rows under `root` that match `rowSelector` to their new places when `orderKey` changes.                                                    | rows that jump when their order changes                           | -                    | [use-row-glide.ts](../../src/interfaces/web/shared/ui/use-row-glide.ts)        |

<!-- component-catalogue:end -->
