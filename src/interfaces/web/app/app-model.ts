import type { SessionState } from "../../../applications/session/session-model";
import type { OverviewModel } from "../features/overview/model/overview-model";
import type { FillingName } from "../shared/ui/drawings/icon-parts";
import { type IsoDate, formatMonthYear, formatMonthBrief } from "../../../core/values/iso-date";
import { demoLedger, demoPortfolio } from "./demo/demo-portfolio";
import { demoCheckpoints } from "./demo/demo-checkpoints";
import { type Checkpoint, chartMarkers } from "../../../core/portfolio/checkpoints";
import { memoizeLast } from "../shared/memo";
import { overviewFromLedger } from "./session/overview-from-ledger";
import type { NavEntry, Route } from "./routes";
import type { StagedWords } from "../shared/ui/words/length-stages";

const TITLES = {
  overview: "Portfolio",
  expenses: "Work expenses",
  activity: "Activity",
  reports: "Reports",
  checkpoints: "Checkpoints",
  import: "Add a statement",
  history: "Import history",
  connection: "Your data",
} as const;

/** The title in the header, which may have a shorter stage; everything else that names the screen uses its full words. */
export function titleOf(route: Route, model: OverviewModel): StagedWords {
  if (route.name === "fund") return model.funds.find((fund) => fund.isin === route.isin)?.name ?? "Fund";
  if (route.name === "report") {
    const month = `${route.month}-01` as IsoDate;
    return [formatMonthYear(month), formatMonthBrief(month)];
  }
  return TITLES[route.name];
}

// The model is redone only when the ledger itself changes, not on a toggle, a range change or a resize.
export const overviewFor = memoizeLast(overviewFromLedger);
export const NO_CHECKPOINTS: readonly Checkpoint[] = [];
export const markersFor = memoizeLast((active: readonly Checkpoint[]) => chartMarkers(active));
export const demoCheckpointsFor = memoizeLast(demoCheckpoints);
export const demoFor = memoizeLast(demoPortfolio);
export const demoLedgerFor = memoizeLast(demoLedger);

export const browserPrivacyStorage = (): Storage => window.localStorage;

interface NavPlace {
  readonly id: NavEntry;
  readonly href: string;
  readonly label: string;
  readonly icon: FillingName;
}

/** The navigation. What lies `within` an entry is listed by the sidebar only: the phone's bar keeps its five items. */
export const NAV: readonly (NavPlace & {
  readonly within?: readonly NavPlace[];
})[] = [
  {
    id: "overview",
    href: "#overview",
    label: "Portfolio",
    icon: "portfolio",
    within: [{ id: "reports", href: "#reports", label: "Reports", icon: "reports" }],
  },
  { id: "expenses", href: "#expenses", label: "Expenses", icon: "expenses" },
  { id: "activity", href: "#activity", label: "Activity", icon: "activity" },
  { id: "import", href: "#import", label: "Import", icon: "import" },
  {
    id: "connection",
    href: "#connection",
    label: "Your data",
    icon: "connection",
  },
];

// The status in its Length Stages. The full sentence is the accessible name everywhere. Where it has no room the short
// words are drawn, always contained in it.
// Only a state that asks something of the person is shown: healthy Google syncing, the demo (which has its own notice)
// and a quick access renewal show nothing.
export function sourceOf(data: SessionState, needsAttention: boolean): StagedWords | null {
  if (data.mode === "signed-out") return null;
  if (needsAttention) return ["Sheet needs attention", "Needs attention"];
  switch (data.connection) {
    case "waiting":
      return ["Saved on this device · tap to sync", "Tap to sync"];
    case "reconnect":
      return ["Reconnect with Google", "Reconnect"];
    case "offline":
      return ["Google unavailable · device copy", "Device copy"];
    default:
      return null;
  }
}

/**
 * What the sample notice names on each screen, in one frame: "Sample <thing>." then "Continue with Google to <next>." `DemoNotice` builds the sentences, so no screen words it differently. Your data is itself the place to
 * connect, so it offers no button.
 */
export function demoNoticeFor(route: Route): {
  thing: string;
  next: string;
  offersConnect: boolean;
  keptNote?: string;
} {
  switch (route.name) {
    case "fund":
      return { thing: "fund", next: "see your own funds", offersConnect: true };
    case "reports":
      return {
        thing: "reports",
        next: "see your own months",
        offersConnect: true,
      };
    case "report":
      return {
        thing: "report",
        next: "see your own months",
        offersConnect: true,
      };
    case "checkpoints":
      return {
        thing: "checkpoint log",
        next: "record your own checkpoints",
        offersConnect: true,
      };
    case "expenses":
      return {
        thing: "expense tracker",
        next: "start your own",
        offersConnect: true,
      };
    case "activity":
      return {
        thing: "activity",
        next: "see your own activity",
        offersConnect: true,
      };
    case "import":
      return {
        thing: "import",
        next: "save the files you review here",
        offersConnect: true,
        keptNote: "Your import review is still here.",
      };
    case "history":
      return {
        thing: "import history",
        next: "import your own history",
        offersConnect: true,
      };
    case "connection":
      return {
        thing: "connection",
        next: "use your own data",
        offersConnect: false,
      };
    default:
      return {
        thing: "portfolio",
        next: "see your own statements",
        offersConnect: true,
      };
  }
}
