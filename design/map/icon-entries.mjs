// The icon set (icons.mjs) and where the app shows it. shared/ui/icons.tsx draws an icon at the sizes in `inApp`, from
// drawings written into the app by `npm run build:icons`; the motion finds each part by its name, so a part keeps its name.
// [app name or place, status, what changes]
const SOLID = "app/styles/content-and-notices.css (--notice-icon)", TAG = "app/styles/status-tags.css", SWITCH = "app/toolbar/theme-switch.tsx";
export const icons = {
  "portfolio": ["portfolio", "same"], "expenses": ["expenses", "same"], "activity": ["activity", "same"], "import": ["import", "same"], "connection": ["connection", "same"],
  "sidebar": ["sidebar", "same"], "sidebar-closed": ["sidebar, moved by CSS", "same"], // the closed drawing is a pose of the open one, with its numbers in drawings/icon-shapes.css
  "refresh": ["refresh", "same"], "reset": ["reset", "same"], "eye": ["eye", "same"], "eye-off": ["eye-off", "same"],
  "sun": [SWITCH, "same"], "moon": [SWITCH, "same"],
  "theme-auto": [null, "new", "The moon inside the rays of the sun, with the six rays of its open side. It stands beside the word Auto, and alone where the header is under 23rem wide; the app has only the word."],
  "back": ["back", "same"], "chevron": ["chevron", "same"], "chevron-down": ["chevron, turned by CSS", "same"], "chevron-up": ["chevron, turned by CSS", "same"],
  "close": ["close", "same"], "check": ["check", "same"], "copy": ["copy", "same"], "history": ["history", "same"], "alert": ["alert", "same"], "trash": ["trash", "same"],
  "notice-info": [SOLID, "same"], "notice-success": [SOLID, "same"], "notice-warning": [SOLID, "same"], "notice-error": [SOLID, "same"],
  "busy": [SOLID.replace("--notice-icon", "[data-busy]"), "same"],
  "search": [null, "new", "For a search that finds nothing."], "checkpoint": [null, "new", "The diamond of the checkpoint mark on a level line, inside the axes of Portfolio, for an empty list of checkpoints; the 8px diamond in charts and lists stays."],
  "notice-unknown": [null, "new", "A question mark, for a save whose outcome is not known; the app shows it with the error look."], "calendar": [null, "new", "The date field gets its own glyph; the app shows the browser's."],
};
/** The drawings the app holds, as [sizes], written into it by app-icons.mjs. An empty place shows the 24 at 40. */
export const inApp = {
  "portfolio": [24], "expenses": [24], "activity": [24], "import": [20, 24], "connection": [24],
  "sidebar": [20], "refresh": [20], "reset": [20], "eye": [20], "eye-off": [20], "sun": [20], "moon": [20], "back": [16, 20], "chevron": [16, 20],
  "close": [20], "check": [16, 20], "copy": [16], "history": [16], "alert": [20], "trash": [20],
};
/** The same for what its stylesheets cut out as a mask: `--shape-<icon>-<size>` and `--shape-mark-<mark>`. */
export const shapesInApp = {
  icons: { "chevron": [16], "notice-info": [16, 20], "notice-success": [16, 20], "notice-warning": [16, 20], "notice-error": [16, 20], "busy": [16, 20] },
  marks: ["status-done", "status-review", "status-open", "status-new", "status-idle", "statement-ring"],
};
export const marks = {
  "status-done": [TAG, "same"], "status-review": [TAG, "same"], "status-open": [TAG, "same"], "status-new": [TAG, "same"], "status-idle": [TAG, "same"],
  "statement-ring": ["features/overview/styles/first-run-and-months.css (.statement-ring)", "same"], "checkpoint": ["presentation/charts/chart-legend.tsx (SeriesSwatch)", "same"],
};

// In the app, and with no counterpart above. Nothing here is a decision to remove it.
export const appOnly = {
  components: {
    "ConfirmAction": "The question before a destructive action; drawn from Message and Button, not made into a component.",
    "CheckSaveButton, SaveOutcome, SaveProgress": "Unknown and failed saves, and progress. Never replace an unknown outcome with a plain retry.",
    "RevealGate, MissingValue": "Actions that need amounts shown, and a missing figure read out in words.",
    "ResetView": "Puts a chart or a list back to its default.",
    "Disclosure, InlineDisclosure": "Sections that unfold in place. The design draws them open, by hand.",
    "DeferredView, LiveStatus": "Loading, failed loading, and spoken status lines.",
    "Chart tooltip, date pill, crosshair, chosen month": "What a chart shows while it is read.",
    "LineChart, MonthlyBars, DetailDialog's panel, ScreenIntro": "Drawn inside the screens, but not made into components of the design.",
  },
  tokens: {
    "--fund-9 to --fund-15, --series-0, --series-1, --series-3 to --series-7": "Chart colors the sample portfolio does not reach.",
    "--color-border, --color-grid": "Hairlines and chart rules. The design has one divider, edge/divider.",
    "--surface-low, --surface-high, --primary-container, --on-primary-container": "Fills with no use in the design so far.",
    "--glass, --glass-edge, --glass-shadow, --glass-blur, --depth-float": "The floating bars keep glass (glass/fill, 28px blur); they have a depth of their own (depth/bar), and popup panels are drawn solid.",
    "--control-raised-high-top, --control-raised-high-bottom": "The theme switch's thumb; the design uses the plain raised look.",
    "--color-caution, --color-caution-mark, --color-error": "Amber dots and the error color. The design draws invalid fields with color/loss.",
    "--color-inspect-edge, --color-card-edge-lift, --shadow-inspect, --shadow-card, --shadow-card-lift, --depth-flat": "Hover and inspection looks of cards and charts, and the flat tier.",
    "--color-notice, --segment-track, --segment-thumb, --segment-thumb-shadow, --segment-hover": "--color-notice is read by no stylesheet; the segment tokens only by .segmented, which no component draws (except --segment-hover, used by the range tabs).",
    "--control-crowded, --mobile-nav-height, --page-inset, --gap, --card-padding, --shape-xl, the --space tiers": "Layout sizes; the design draws the results as fixed pixels.",
    "--time-*, --ease-*, --motion-*, --duration-*, --text-swap-blur": "Motion, which a mockup cannot show. Unchanged by the design.",
    "--leading-*, --weight-medium, --font-body": "Line heights, the weight of a sidebar item under a pointer, and the font.",
  },
};
