import { execFileSync } from "node:child_process";
import process from "node:process";

// Every rendered check CI runs, in lanes. A lane is one CI job, and the engine it needs decides where that job runs:
// Chrome lanes on the plain Linux runner, which ships Google Chrome, and WebKit and Firefox lanes in the Playwright image
// that check-and-release.yml pins, which ships those engines with their system libraries. So no job installs a browser or a system
// package. The lanes are balanced by measured time (docs/operations/github-actions.md#lanes): rebalance them when an
// audit grows or arrives, and keep a new audit in the lane of the engine it needs.
//   npm run audit:rendered                      every lane, one after another, as CI runs them in parallel
//   npm run audit:rendered -- chrome-page-overflow   one lane
//   node scripts/audit/rendered.ts --lanes chrome    the CI matrix of one engine family (chrome or playwright)
//   node scripts/audit/rendered.ts --lanes playwright --without firefox   the same without the lanes of one engine, which
//                                                    a push to beta leaves to the release and the weekly run

type Engine = "chrome" | "webkit" | "firefox";
/** An npm script and the arguments passed to it after `--`. */
type Command = readonly [script: string, ...args: string[]];

interface Lane {
  readonly engine: Engine;
  readonly commands: readonly Command[];
  /** The lane records video, which needs Playwright's ffmpeg. The Playwright image has it; a Chrome lane fetches it. */
  readonly video?: true;
}

// Each lane is a runner, about 20 seconds of setup and a share of the account's concurrent jobs. Beside the lanes run
// verify, CodeQL, the screenshots and, in the weekly run, the dense history and the dependency update: fourteen lanes
// make nineteen jobs at most at once, under the twenty a free account runs at once.
const MAX_LANES = 14;

const RECOVERY: readonly Command[] = [
  ["audit:backfill-recovery"],
  ["audit:expense-recovery"],
  ["audit:expense-restore"],
  ["audit:sale-closure"],
  ["audit:quick-import"],
  ["audit:points-control"],
  ["audit:account-outcomes"],
  ["audit:overview-signals"],
  ["audit:checkpoints"],
];

export const LANES: Readonly<Record<string, Lane>> = {
  "chrome-interactions-portfolio": { engine: "chrome", commands: [["audit:interactions", "portfolio"]] },
  "chrome-interactions-records-and-reload": {
    engine: "chrome",
    commands: [["audit:interactions", "records"], ["audit:reload-stability"]],
  },
  "chrome-phone-and-cross-engine": {
    engine: "chrome",
    commands: [
      ["audit:interactions", "phone"],
      ["audit:cross-engine", "Chrome, Pixel"],
    ],
    video: true,
  },
  "chrome-accessibility-and-recovery": {
    engine: "chrome",
    commands: [["audit:accessibility"], ["audit:reduced-motion"], ...RECOVERY],
  },
  "chrome-choreography-and-polish": {
    engine: "chrome",
    commands: [["audit:choreography"], ["audit:portfolio-polish"]],
  },
  "chrome-page-overflow": { engine: "chrome", commands: [["audit:page-overflow", "Chrome"]] },
  "chrome-hover-and-components": {
    engine: "chrome",
    commands: [
      ["audit:hover-frames", "Chrome"],
      ["audit:page-loading", "Chrome"],
      ["audit:app-update", "Chrome"],
      ["test:browser", "--project", "chromium"],
    ],
  },
  // The Safari engine is the owner's own, so it runs on every push, in lanes cut to about the same length: the page
  // overflow audit in two shares and the rest in three lanes.
  "webkit-page-overflow-first-half": {
    engine: "webkit",
    commands: [["audit:page-overflow", "Safari engine", "--shard", "1/2"]],
  },
  "webkit-page-overflow-second-half": {
    engine: "webkit",
    commands: [["audit:page-overflow", "Safari engine", "--shard", "2/2"]],
  },
  "webkit-cross-engine": { engine: "webkit", commands: [["audit:cross-engine", "Safari engine"]], video: true },
  "webkit-hover-and-page-loading": {
    engine: "webkit",
    commands: [
      ["audit:hover-frames", "Safari engine"],
      ["audit:page-loading", "Safari engine"],
      ["audit:app-update", "Safari engine"],
    ],
  },
  "webkit-components": { engine: "webkit", commands: [["test:browser", "--project", "webkit"]] },
  "firefox-page-overflow": { engine: "firefox", commands: [["audit:page-overflow", "Firefox"]] },
  "firefox-cross-engine": {
    engine: "firefox",
    commands: [
      ["audit:cross-engine", "Firefox"],
      ["test:browser", "--project", "firefox"],
    ],
    video: true,
  },
};

const ENGINE_NAMES: Readonly<Record<Engine, string>> = { chrome: "Chrome", webkit: "WebKit", firefox: "Firefox" };

/** "chrome-page-overflow" reads "Chrome: page overflow" as a CI job name. */
function title(name: string, lane: Lane): string {
  return `${ENGINE_NAMES[lane.engine]}: ${name.slice(lane.engine.length + 1).replaceAll("-", " ")}`;
}

/** Runs every command of every lane given, and reports each failure at the end: one failed audit never hides another. */
function run(lanes: readonly string[]): void {
  const failed: string[] = [];
  for (const name of lanes) {
    for (const [script, ...args] of LANES[name]?.commands ?? []) {
      const command = ["run", script, ...(args.length > 0 ? ["--", ...args] : [])];
      try {
        execFileSync("npm", command, { stdio: "inherit" });
      } catch {
        failed.push(`${name}: npm ${command.join(" ")}`);
      }
    }
  }
  if (failed.length > 0) {
    console.error(`Rendered audits failed:\n${failed.join("\n")}`);
    process.exitCode = 1;
  }
}

const [first, second] = process.argv.slice(2);
if (Object.keys(LANES).length > MAX_LANES)
  throw new Error(`Rendered audits need at most ${String(MAX_LANES)} lanes; see MAX_LANES.`);
if (first === "--lanes") {
  const withoutAt = process.argv.indexOf("--without");
  const without = withoutAt === -1 ? undefined : process.argv[withoutAt + 1];
  const family = Object.entries(LANES).filter(
    ([, lane]) =>
      lane.engine !== without &&
      (second === "chrome" ? lane.engine === "chrome" : second === "playwright" && lane.engine !== "chrome"),
  );
  if (family.length === 0) throw new Error(`Unknown engine family: ${String(second)}. Use chrome or playwright.`);
  const include = family.map(([name, lane]) => ({ lane: name, title: title(name, lane), video: lane.video === true }));
  console.log(JSON.stringify({ include }));
} else if (first === undefined) {
  run(Object.keys(LANES));
} else if (LANES[first] !== undefined) {
  run([first]);
} else {
  throw new Error(`Unknown rendered audit lane: ${first}. Use one of ${Object.keys(LANES).join(", ")}.`);
}
