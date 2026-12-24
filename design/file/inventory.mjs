// Every screen and popup in the app. Popup names are the words in the code (src/interfaces/web), read 2026-12-22.
// status: "drawn" = new design exists; anything else is listed as still to draw.
export const screens = [
  { page: "Sidebar", live: "Import", designed: true, drawn: "Open sidebar drawn", popups: [], other: ["Collapsed sidebar"] },
  { page: "Navbar", live: "Import", designed: true, drawn: "Phone bar drawn", popups: [], other: [] },
  { page: "Header", live: "Portfolio", designed: true, drawn: "Every screen's title drawn", popups: [], other: ["Update notice and status chips in the header", "Refresh button states in place"] },
  { page: "Portfolio", live: "Portfolio", designed: true, popups: [], drawn: "Page and popups drawn",
    other: ["Empty portfolio", "Statement due, pending change and Sheet attention notices", "No funds match, and no funds held", "Sort choices", "Pinned or hovered chart, highlighted line, empty chart"] },
  { page: "Fund", live: "Fund", designed: true, drawn: "Page and popups drawn", popups: [] , other: ["Sold and bought again (Open Gain and Closed Gain)", "ISIN copied", "Fund not found"] },
  { page: "Month by month", live: "Month by month", designed: true, drawn: "Page and popups drawn", popups: [] , other: ["Amounts hidden, with Show amounts"] },
  { page: "Checkpoints", live: "Checkpoints", designed: true, drawn: "Signed-out page and popup, connected page drawn", popups: [] , other: ["The question after Remove, and Undo", "Unsaved or uncertain save", "Empty list", "Kept from another workbook"] },
  { page: "Expenses", live: "Expenses", designed: true, drawn: "Page and two popups drawn", popups: [],
    other: ["Correction review and unsaved changes", "Weekend, future day and previous versions", "Conflicting versions and empty record", "Several years", "Save and record notices", "Discard and keep amounts (confirm)"] },
  { page: "Activity", live: "Activity", designed: true, drawn: "Page drawn", popups: [], other: ["No match message"] },
  { page: "Import", live: "Import", designed: true, drawn: "First step and connected steps drawn", popups: [], other: ["Excel import stopped or interrupted", "Earlier history: saving, unconfirmed save and start again", "Several sheets in one file, file problems, missing and returning fund questions", "Delete a saved statement, put it back, and replace one", "Restore the history from before this change: ticked, running and restored"] },
  { page: "Import history", live: "Import history", designed: true, drawn: "Signed-out page, signed-in ready, saving and done drawn", popups: [] , other: ["Signed in: stopped", "Not connected and cannot-import messages"] },
  { page: "Your data", live: "Your data", designed: true, drawn: "Signed-out and connected pages drawn", popups: [], other: ["Check, sync and organize results and busy states", "Google client ID field", "Restore previous history (consent)", "Restore from this device (consent)", "Restore expense history and backup (consent)", "Forget this device (confirm)"] },
];
// Not tied to one screen.
export const everywhere = ["Privacy policy page"];
