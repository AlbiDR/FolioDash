// The components for what goes wrong, waits or is empty (parts-states.mjs, screens/wrong*.mjs), as component-entries.mjs has the rest.
export const stateComponents = {
  "Message": {
    app: "Notice, with IssueList inside; SaveOutcome chooses its tone for a save",
    code: ["shared/controls/notice.tsx", "presentation/save-outcome.tsx", "app/styles/content-and-notices.css"],
    variants: { Tone: ["Info", "Busy", "Success", "Warning", "Error", "Unknown", "Result"] }, states: [],
    status: "same",
    notes: ["Unknown is an outcome nobody can answer for yet, so it looks neither failed nor saved: a quiet card with the sheet's own surface, a gray outline, the question mark and title in the text color, and the blue button as its only color. SaveOutcome chooses it for every answer isUncertainSave holds back; the waiting expense save, the waiting checkpoint, Portfolio's unchecked history change and an unknown restore in Your data use it too.", "Which messages are announced, and how, is decided by Notice and LiveStatus, not by the look: an unknown save is still an alert.", "The question whether an unknown expense save never arrived stays inside its card in the app; the design draws it as a warning of its own.", "Never replace an unknown outcome with a plain retry."],
  },
  "Issue item": {
    app: "one row of IssueList", code: ["shared/controls/issue-list.tsx"], variants: {}, states: [],
    status: "same", notes: ["IssueList reads \"Cell\" or \"Cells\" aloud before the reference."],
  },
  "Consent check": {
    app: "CheckField with a sentence, which no screen draws now", code: ["shared/controls/choices/check-field.tsx"],
    variants: { Checked: ["No", "Yes"] }, states: ["Rest", "Focus", "Disabled"],
    status: "same", notes: ["The tick is forgotten when what it was given for changes.", "After a keyboard confirm, focus returns to the box."],
  },
  "Text field": {
    app: "Field, and AmountField for money", code: ["shared/controls/field.tsx", "presentation/amount-field.tsx"],
    variants: { State: ["Rest", "Filled", "Focus", "Invalid", "Disabled", "Masked"] }, states: [],
    status: "same", notes: ["Masked is AmountField with amounts hidden: hiding is immediate."],
  },
  "Text area": {
    app: "Field around a textarea", code: ["shared/controls/field.tsx"],
    variants: { State: ["Filled", "Focus", "Disabled"] }, states: [],
    status: "same",
  },
  "Date field": {
    app: "DateField", code: ["presentation/date-field.tsx"],
    variants: { State: ["Filled", "Focus", "Invalid", "Disabled"] }, states: [],
    status: "change", change: "An outlined box with a drawn calendar glyph.", notes: ["The app uses a native date input; its picker is the system's and is not drawn."],
  },
  "Save progress": {
    app: "SaveProgress, drawn by FillBar", code: ["shared/controls/save-progress.tsx", "shared/controls/fill-bar.tsx", "shared/ui/motion/work.css"], variants: {}, states: [],
    status: "same", notes: ["An inset track: the well's fill, edge and depth, with an accent fill.", "FillBar also draws the thin strips of Market prices, 6px high and in each fund's color.", "The fill moves as statements are confirmed; respect reduced motion."],
  },
  "Tooltip": {
    app: "the native title attribute", code: ["app/toolbar/update-now-button.tsx", "app/toolbar/update-chip.tsx"], variants: {}, states: [],
    status: "new", change: "A drawn tooltip; the app shows the system's.", notes: ["A native title cannot be styled; a drawn one needs hover, focus and touch behavior."],
    unknown: "Whether the app should replace native titles.",
  },
  "Status chip": {
    app: "SourceLabel inside the header's status link, and the Leave demo mode button", code: ["app/toolbar/source-label.tsx", "shared/ui/words/length-stages.tsx", "app/app-chrome.tsx", "app/styles/page-chrome.css", "shared/ui/control-feedback.css"],
    variants: {}, states: ["Rest", "Hover", "Pressed", "Focus"],
    status: "same", notes: ["The words are a LengthStages: the full sentence, or the short words when it has no room. A narrow bar of one row shows the short words. On a phone it is a Status line. The full sentence stays for screen readers.", "Drawn 36px high with a 48px hit box.", "Leave demo mode (Leave demo where it has no room) is the same chip with the accent dot and words in the text color; it stands before the status on every screen while demo mode is on."],
  },
  "Status line": {
    app: "the same status link and Leave demo mode button, on a phone", code: ["app/toolbar/source-label.tsx", "app/app-chrome.tsx", "app/styles/phone.css"],
    variants: {}, states: ["Rest", "Hover", "Pressed", "Focus"],
    status: "same", notes: ["Words and a dot under the page title, without a chip around them; the longest words that fit (LengthStages).", "Its hit box is 48px high all the same: it reaches up over the title, which answers no press."],
  },
  "Update chip": {
    app: "UpdateChip", code: ["app/toolbar/update-chip.tsx", "app/styles/page-chrome.css"], variants: {}, states: [],
    status: "same", notes: ["The revision is a link to its commit on GitHub, in a new tab, and the one part that answers a press; the words' title says when it was built.", "It is gone once another page is opened."],
  },
  "Update button": {
    app: "UpdateNowButton", code: ["app/toolbar/update-now-button.tsx", "app/styles/page-chrome.css"],
    variants: { State: ["Rest", "Ready", "Checking", "Current", "Failed", "Locked"] }, states: [],
    status: "same", notes: ["Not on a phone, nor in a bar that large text makes short, where refreshing the page opens a new version.", "The raised squircle of the other header buttons, one drawing per state. A waiting version turns it accent blue until it is loaded, and it stays neutral while a review locks it.", "The arrows turn while checking and turn into the tick or the mark of the answer, and back; only the result shows under reduced motion."],
  },
  "Privacy hidden": {
    app: "PrivacyToggle while amounts are hidden", code: ["presentation/privacy/privacy.tsx", "app/styles/page-chrome.css", "shared/ui/control-feedback.css"],
    variants: {}, states: ["Rest", "Hover", "Pressed", "Focus", "Disabled"],
    status: "same", notes: ["The same neutral raised button as while amounts show, with the crossed-out eye and its words.", "aria-pressed follows the state; hiding is immediate."],
  },
  "Empty note": {
    app: "EmptyNote", code: ["shared/ui/empty-note.tsx"], variants: {"Icon":["None","Portfolio","Expenses","Activity","Statements","Search","Checkpoints"]}, states: [],
    status: "same", notes: ["Every list and chart that can be empty uses it; on Activity it is spoken when a filter leaves nothing."],
  },
};
