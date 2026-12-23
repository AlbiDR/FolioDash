// The icon set (icons.mjs): shared/ui/icons.tsx draws one 24-grid drawing at any size; the design draws each icon twice,
// for 20 and 16. [app name or place, status, what changes]
const REDRAWN = "Redrawn on its own 20 and 16 grids.", PLATE = "Redrawn on its own 20 and 16 grids, with a soft fill when it is the current page.";
const SOLID = "app/styles/content-and-notices.css (--notice-icon)", TAG = "app/styles/status-tags.css";
export const icons = {
  "portfolio": ["overview", "change", PLATE], "expenses": ["expenses", "change", PLATE], "activity": ["activity", "change", PLATE], "import": ["import", "change", PLATE], "connection": ["connection", "change", PLATE],
  "sidebar": ["sidebar", "change", REDRAWN], "sidebar-closed": [null, "new", "The hidden sidebar gets its own drawing; the app uses one icon for both."],
  "refresh": ["refresh", "change", REDRAWN + " The app's motion moves four parts in pairs; keep parts it can move."], "reset": ["reset", "change", REDRAWN],
  "eye": ["eye", "change", REDRAWN], "eye-off": ["eye-off", "change", REDRAWN],
  "sun": ["app/toolbar/theme-switch.tsx", "change", REDRAWN + " It must still turn into the moon."], "moon": ["app/toolbar/theme-switch.tsx", "change", REDRAWN],
  "back": ["back", "change", REDRAWN], "chevron": ["chevron", "change", REDRAWN],
  "chevron-down": ["chevron, turned by CSS", "change", "A drawing of its own; the app turns one chevron, which also lets it animate."], "chevron-up": ["chevron, turned by CSS", "change", "As chevron-down."],
  "close": ["close", "change", REDRAWN], "check": ["check", "change", REDRAWN], "copy": ["copy", "change", REDRAWN], "history": ["history", "change", REDRAWN], "alert": ["alert", "change", REDRAWN + " An eight-sided shield instead of a circle."],
  "notice-info": [SOLID, "change", REDRAWN], "notice-success": [SOLID, "change", REDRAWN], "notice-warning": [SOLID, "change", REDRAWN], "notice-error": [SOLID, "change", "An eight-sided shape instead of a circle."],
  "notice-unknown": [null, "new", "A question mark, for a save whose outcome is not known; the app shows it with the error look."], "calendar": [null, "new", "The date field gets its own glyph; the app shows the browser's."],
  "busy": [SOLID.replace("--notice-icon", "[data-busy]"), "change", "Drawn as an icon; the app spins a border, which stops under reduced motion."],
};
export const marks = {
  "status-done": [TAG, "change", "7px instead of 8px."], "status-review": [TAG, "change", "A triangle instead of a dot."], "status-open": [TAG, "change", "7px across instead of 8px."], "status-new": [TAG, "change", "7px instead of 8px."], "status-idle": [TAG, "change", "7px instead of 8px."],
  "statement-ring": ["features/overview/styles/first-run-and-months.css (.statement-ring)", "same"], "checkpoint": ["presentation/charts/chart-legend.tsx (SeriesSwatch)", "change", "Rounded corners on the diamond."],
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
    "ShareBar, LineChart, MonthlyBars, DetailDialog's panel, ScreenIntro": "Drawn inside the screens, but not made into components of the design.",
  },
  tokens: {
    "--fund-9 to --fund-15, --series-0, --series-1, --series-3 to --series-7": "Chart colors the sample portfolio does not reach.",
    "--color-border, --color-grid": "Hairlines and chart rules. The design uses edge/card and the groove; which dividers keep the hairline is not settled.",
    "--surface-low, --surface-high, --primary-container, --on-primary-container": "Fills with no use in the design so far.",
    "--glass, --glass-edge, --glass-shadow, --glass-blur, --depth-float": "The floating bars keep glass (glass/fill, 28px blur); the edge and shadow take the card's look, and popup panels are drawn solid.",
    "--control-raised-high-top, --control-raised-high-bottom": "The theme switch's thumb; the design uses the plain raised look.",
    "--color-caution, --color-caution-mark, --color-error": "Amber dots and the error color. The design draws invalid fields with color/loss.",
    "--color-inspect-edge, --color-card-edge-lift, --shadow-inspect, --shadow-card, --shadow-card-lift, --depth-flat": "Hover and inspection looks of cards and charts, and the flat tier.",
    "--color-notice, --segment-track, --segment-thumb, --segment-thumb-shadow, --segment-hover": "--color-notice is read by no stylesheet; the segment tokens only by .segmented, which no component draws (except --segment-hover, used by the range tabs).",
    "--control-crowded, --mobile-nav-height, --page-inset, --gap, --card-padding, --shape-xl, the --space tiers": "Layout sizes; the design draws the results as fixed pixels.",
    "--time-*, --ease-*, --motion-*, --duration-*, --text-swap-blur": "Motion, which a mockup cannot show. Unchanged by the design.",
    "--leading-*, --weight-medium, --font-body": "Line heights, the weight of a sidebar item under a pointer, and the font.",
  },
};
