// Every screen and popup in the app. Popup names are the words in the code (src/interfaces/web), read 2026-12-22.
// status: "drawn" = new design exists; anything else is listed as still to draw.
export const screens = [
  { page: "Sidebar", live: "Import", designed: true, drawn: "Open sidebar drawn", popups: [], other: ["Collapsed sidebar: only the button that brings it back is drawn"] },
  { page: "Navbar", live: "Import", designed: true, drawn: "Phone bar drawn", popups: [], other: [] },
  { page: "Header", live: "Portfolio", designed: true, drawn: "Every screen's title, and each status, long title and hidden amounts in place, drawn", popups: [], other: ["Theme chosen by hand", "Refresh button states in place"] },
  { page: "Portfolio", live: "Portfolio", designed: true, popups: [], drawn: "Page and popups drawn",
    other: ["A line highlighted on Performance"] }, // its other states: the boards Portfolio states, Reading a chart, Empty and loading, Sign-in and status
  { page: "Fund", live: "Fund", designed: true, drawn: "Page and popups drawn", popups: [] , other: [] }, // its other states: the boards Fund states, Reading a chart, Empty and loading
  { page: "Reports", live: "Reports", designed: true, drawn: "The list with its best and lowest marks, both popups, both orders, one fund, the tablet's columns and hidden amounts drawn", popups: [], other: ["One fund on a wide page"] },
  { page: "Report", live: "Report", designed: true, drawn: "One month and its popups, the first month, a month in progress, money in and out, editing and hidden amounts drawn", popups: [], other: [] }, // its other states: the board Report states
  { page: "Checkpoints", live: "Checkpoints", designed: true, drawn: "Signed-out page and popup, connected page, every save answer and refusal, Remove and Undo, empty list and Kept from another sheet drawn", popups: [] , other: [] },
  { page: "Expenses", live: "Expenses", designed: true, drawn: "Page, two popups, a day being typed when signed in, and the boards Day entry, Day corrections and Expense summaries drawn", popups: [],
    other: ["Records not checked yet: the year's cards", "The arrows on the two workday buttons of a weekend"] },
  { page: "Activity", live: "Activity", designed: true, drawn: "Page, no match, all three orders, a total not fully known and hidden amounts drawn", popups: [], other: [] },
  { page: "Import", live: "Import", designed: true, drawn: "First step, connected steps, replacing, deleting and putting back a statement, and the board Cash questions drawn", popups: [], other: ["Excel import stopped by a save that failed or is unknown (the pause with nothing uncertain and the interrupted check are drawn on Longer saves)", "Your history: the import that this device cannot keep, and the question before an unfinished one is discarded", "Type a month: a day already saved, and what is still wrong", "Several sheets in one file while a statement is being replaced (Sheet to import)", "Your history: a file that gives no day at all, a day after today, and two statements for one day", "All saved statements shown (Show the newest only)", "A change to a saved statement: refused, not saved or not confirmed", "Restore the history from before this change: ticked, running and restored"] },
  { page: "Import history", live: "Import history", designed: true, drawn: "Signed-out page, signed-in ready, saving, attaching, paused, unknown, cannot import and done drawn", popups: [] , other: [] },
  { page: "Your data", live: "Your data", designed: true, drawn: "Signed-out and connected pages, every task opened, every answer to Is my data safe, check and organize answers, every restore, the expense backup and Forget this device drawn", popups: [], other: [] },
];
// Not tied to one screen.
export const everywhere = ["Privacy policy page"];
