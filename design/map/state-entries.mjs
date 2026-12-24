// The components for what goes wrong, waits or is empty (parts-states.mjs, screens/wrong*.mjs), as component-entries.mjs has the rest.
export const stateComponents = {
  "Message": {
    app: "Notice, with IssueList inside; SaveOutcome chooses its tone for a save",
    code: ["shared/controls/notice.tsx", "presentation/save-outcome.tsx", "app/styles/content-and-notices.css"],
    variants: { Tone: ["Info", "Busy", "Success", "Warning", "Error", "Unknown", "Result"] }, states: [],
    status: "change", change: "Adds an Unknown tone, so an unconfirmed save looks neither failed nor like a warning: a quiet card with the sheet's own surface, a gray outline, the question mark and title in the text color, and the blue button as its only color.",
    notes: ["Today the app has no such tone. SaveOutcome shows an unknown save or restore with the error tone, red with an exclamation mark, exactly like a failed one, and Your data does the same with a restore that was not reloaded. Portfolio's unchecked history change, the waiting expense save and the waiting checkpoint take the amber warning tone; the answer beside the expense save button is plain text.", "Which messages are announced, and how, stays as Notice and LiveStatus do it today: an unknown save is still an alert.", "Never replace an unknown outcome with a plain retry."],
  },
  "Issue item": {
    app: "one row of IssueList", code: ["shared/controls/issue-list.tsx"], variants: {}, states: [],
    status: "change", change: "The cell reference gets its own column.", notes: ["IssueList reads \"Cell\" or \"Cells\" aloud before the reference."],
  },
  "Consent check": {
    app: "CheckField as ConsentAction and the import reviews use it", code: ["shared/controls/consent-action.tsx", "shared/controls/check-field.tsx"],
    variants: { Checked: ["No", "Yes"] }, states: ["Rest", "Focus", "Disabled"],
    status: "change", change: "Drawn with the design's outlined box and accent fill.", notes: ["The tick is forgotten when what it was given for changes.", "After a keyboard confirm, focus returns to the box."],
  },
  "Radio choice": {
    app: "one option of RadioChoices", code: ["shared/controls/radio-choices.tsx"],
    variants: { Chosen: ["No", "Yes"] }, states: ["Rest", "Hover", "Focus", "Disabled"],
    status: "change", change: "Drawn with the design's outlined ring and accent dot.", notes: ["Keep the native radio group and its arrow keys."],
  },
  "Text field": {
    app: "Field, and AmountField for money", code: ["shared/controls/field.tsx", "presentation/amount-field.tsx"],
    variants: { State: ["Rest", "Filled", "Focus", "Invalid", "Disabled", "Masked"] }, states: [],
    status: "change", change: "An outlined box with a white fill.", notes: ["Masked is AmountField with amounts hidden: hiding is immediate."],
  },
  "Text area": {
    app: "Field around a textarea", code: ["shared/controls/field.tsx"],
    variants: { State: ["Filled", "Focus", "Disabled"] }, states: [],
    status: "change", change: "An outlined box with a white fill.",
  },
  "Date field": {
    app: "DateField", code: ["presentation/date-field.tsx"],
    variants: { State: ["Filled", "Focus", "Invalid", "Disabled"] }, states: [],
    status: "change", change: "An outlined box with a drawn calendar glyph.", notes: ["The app uses a native date input; its picker is the system's and is not drawn."],
  },
  "Save progress": {
    app: "SaveProgress", code: ["shared/controls/save-progress.tsx"], variants: {}, states: [],
    status: "change", change: "An inset track with an accent fill.", notes: ["The fill moves as statements are confirmed; respect reduced motion."],
  },
  "Tooltip": {
    app: "the native title attribute", code: ["app/toolbar/update-now-button.tsx", "app/toolbar/update-chip.tsx"], variants: {}, states: [],
    status: "new", change: "A drawn tooltip; the app shows the system's.", notes: ["A native title cannot be styled; a drawn one needs hover, focus and touch behavior."],
    unknown: "Whether the app should replace native titles.",
  },
  "Status chip": {
    app: "SourceLabel inside the header's status link", code: ["app/toolbar/source-label.tsx", "app/app.tsx"],
    variants: {}, states: ["Rest", "Hover", "Pressed", "Focus"],
    status: "change", change: "A raised chip; the app's is borderless.", notes: ["Phones show the short words; the full sentence stays for screen readers."],
  },
  "Update chip": {
    app: "UpdateChip", code: ["app/toolbar/update-chip.tsx"], variants: {}, states: [],
    status: "change", change: "A raised chip with the revision in semibold.", notes: ["Pressing dismisses it; its title says when it was built."],
  },
  "Update button": {
    app: "UpdateNowButton", code: ["app/toolbar/update-now-button.tsx"],
    variants: { State: ["Rest", "Ready", "Checking", "Current", "Failed", "Locked"] }, states: [],
    status: "change", change: "The raised squircle of the other header buttons, one drawing per state. A waiting version turns it accent blue and lifts it, in place of the dot.", notes: ["The arrows turn while checking and land on a tick; only the result shows under reduced motion."],
  },
  "Privacy hidden": {
    app: "PrivacyToggle while amounts are hidden", code: ["presentation/privacy/privacy.tsx"],
    variants: {}, states: ["Rest", "Hover", "Pressed", "Focus", "Disabled"],
    status: "change", change: "A raised button with the words beside the eye.", notes: ["aria-pressed follows the state; hiding is immediate."],
  },
  "Empty note": {
    app: ".empty-note", code: ["features/checkpoints/checkpoints-view.tsx"], variants: {"Icon":["None","Portfolio","Expenses","Activity","Statements","Search","Checkpoints"]}, states: [],
    status: "change", change: "Centered muted words with fixed space around them.",
  },
};
